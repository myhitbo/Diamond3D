'use client';

import {
  Component,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type MutableRefObject,
  type ReactNode,
} from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { CameraControls, Environment, PerformanceMonitor, useEnvironment, useGLTF } from '@react-three/drei';
import ContactShadow from './ContactShadow';
import { createStudioEnvironment } from './studioEnvironment';
import { METAL_STUDIO_URL } from '@/lib/configurator/studio';
import type { ScenePiece, StoneTint } from '@/lib/configurator/assembly';
import type { ColorStone, StoneLook } from '@/config/colorStones';
import { stoneIslands } from '@/lib/configurator/stoneIslands';
import { StoneMesh } from './StoneMesh';
import { DEFAULT_RING_VIEW, ringViewUp, type Vec3 } from '@/lib/tryon/placement';
import { instrumentRenderer, markReady, setProbe } from './debugProbe';
import { countNeighbours, createMetalMaterial, ensureOcclusion, setMetalLook } from './metalMaterial';

export type ViewName = 'hero' | 'top' | 'side' | 'front';
export type Quality = 'high' | 'low';

/** Directions de caméra, repère glTF (Y vers le haut, axe du doigt selon Z). */
const VIEWS: Record<ViewName, [number, number, number]> = {
  hero: [0.62, 0.5, 0.6],
  top: [0, 1, 0.02],
  side: [1, 0.12, 0],
  front: [0, 0.12, 1],
};
/** Angle de la vue 3/4 autour de l'axe vertical : le studio du métal est orienté pour elle. */
const HERO_AZIMUTH = Math.atan2(VIEWS.hero[0], VIEWS.hero[2]);
const FOV = 28;
/**
 * La scène est rendue en millimètres (le GLB est en mètres, norme glTF). Le shader de
 * réfraction décale ses rayons de 0,001 à 0,01 unité : en mètres, cela dépasse la taille
 * d'une pierre de 1,3 mm et fausse complètement le rendu. En millimètres, c'est négligeable.
 */
const M_TO_MM = new THREE.Matrix4().makeScale(1000, 1000, 1000);
// Valeurs de CameraControls.ACTION (camera-controls) : rotation, travelling avant, gestes tactiles.
const ACTION = { NONE: 0, ROTATE: 1, TRUCK: 2, DOLLY: 16, TOUCH_ROTATE: 64, TOUCH_DOLLY_TRUCK: 4096 } as const;
/** Zoom le plus proche : 12 % de la distance de départ (une pierre de 1 mm fait alors une soixantaine de pixels sur téléphone). */
const ZOOM_MIN = 0.12;
/** Pas des boutons + et − : un quart de la distance en cours. */
const ZOOM_STEP = 0.25;
/** Pas du clavier : 15° par flèche, 15 % de la distance de départ par appui sur + ou −. */
const KEY_ANGLE = (15 * Math.PI) / 180;
const KEY_DOLLY = 0.15;
/**
 * Essayage sur photo : caméra placée dans la direction `view` (repère du modèle, calculée sur la main par `ringView`), le bout
 * du doigt en haut de l'image (`ringViewUp`) ; la page tourne ensuite le dessin dans l'axe du doigt de la photo.
 */
/**
 * Essayage : champ de la caméra presque nul, comme une photo de main prise à 25 cm environ. Avec le champ du configurateur (28°),
 * la caméra était à 4 rayons de la bague : le chaton, plus près d'elle que le centre de l'anneau, était grossi d'un quart et la
 * bague débordait sur les doigts voisins (capture du propriétaire, 21/12).
 */
export const TRYON_FOV = 6;
const fitDistance = (radius: number, fov: number) => radius / Math.sin(((fov / 2) * Math.PI) / 180);

function tryOnCamera(view: Vec3, distance: number) {
  const d = new THREE.Vector3(...view).normalize();
  return { position: d.clone().multiplyScalar(distance), up: new THREE.Vector3(...ringViewUp(view)), dir: d };
}

/** Essayage sur photo : où la 3D dessine le centre de l'anneau (pixels CSS du canevas) et combien de pixels fait un millimètre à sa profondeur. */
export type RingMetrics = { x: number; y: number; pxPerMm: number };

/** Touche du clavier sur la vue 3D ; renvoie vrai si elle a été traitée (le défilement de la page est alors empêché). */
type KeyHandler = (key: string) => boolean;
/** Tourne la caméra vers un point de la bague (en mm, repère de la scène), pour montrer la pierre choisie. */
type FocusHandler = (point: THREE.Vector3, center: boolean) => void;

export type ViewerProps = {
  /**
   * Pièces à afficher, données par la fonction d'assemblage (`assembleWorkshop`, `assembleLibrary`) : l'afficheur ne connaît
   * aucun modèle, il dessine cette liste (ET-03). Une liste qui demande un fichier pas encore chargé laisse l'ancienne bague à
   * l'écran jusqu'à ce que tous les fichiers de la nouvelle soient là, puis la remplace d'un coup (EF-04, EF-05).
   */
  pieces: ScenePiece[];
  /**
   * Centre de la scène, en mm : calculé une fois par modèle sur sa plus grande combinaison (EF-07). Absent pour une bague
   * d'atelier : le centre de son fichier unique, comme avant.
   */
  centerMm?: number[];
  metal: { color: string; roughness: number; lift?: number; deep?: number; gain?: number };
  /** Pierre centrale montrée en pierre de couleur (aperçu d'une pierre sur demande) ; absente : un diamant. */
  centerGem?: ColorStone;
  /** Aspect de chaque pierre, par pièce (clé de `ScenePiece`) puis par numéro de pierre ; une pierre absente reste un diamant. */
  stoneLooks?: Record<string, readonly StoneLook[]>;
  /** Pierre cerclée d'or (celle que la personne est en train de changer). */
  selectedStone?: { piece: string; stone: number; touched?: boolean } | null;
  /** Une pierre a été touchée ou cliquée sur la bague. */
  onPickStone?: (piece: string, stone: number) => void;
  /** Nombre de pierres de chaque pièce de pierres à l'écran, connu une fois les fichiers lus. */
  onStoneCounts?: (counts: Record<string, number>) => void;
  view: { name: ViewName; nonce: number };
  /** Boutons + et − de la scène : `step` vaut 1 (approcher) ou −1 (reculer), `nonce` change à chaque appui. */
  zoom?: { step: number; nonce: number };
  quality: Quality;
  debug?: boolean;
  label: string;
  /** Identifiants des textes qui décrivent la vue (configuration affichée, touches du clavier). */
  describedBy?: string;
  /** Classe de la zone 3D (indicateur de focus). */
  className?: string;
  onReady?: () => void;
  onQualityDrop?: () => void;
  /** Vrai pendant le téléchargement d'un élément, l'ancienne bague restant affichée (EF-04). */
  onPending?: (pending: boolean) => void;
  /** Liste de pièces désormais à l'écran (tous ses fichiers chargés) : la même référence que celle passée dans `pieces`. */
  onShown?: (pieces: ScenePiece[]) => void;
  /**
   * Échec du chargement d'un élément alors qu'une bague est déjà à l'écran (EF-06) : elle reste en place ; `retry` relance.
   * Au premier chargement, `errorFallback` remplace la scène, comme avant.
   */
  onElementError?: (retry: () => void) => void;
  /** Lumière au sol et ombre de contact (retirées pour les images fixes, `?affiche=1` : leur dégradé y faisait des bandes). */
  floor?: boolean;
  /** Essayage sur photo : reçoit une fonction qui dessine le bijou et rend le canevas (fond transparent), pour l'image composée. */
  captureRef?: MutableRefObject<(() => HTMLCanvasElement | null) | null>;
  /** Exposition du rendu (réglage « Lumière du bijou » de l'essayage sur photo) ; 1 par défaut. */
  exposure?: number;
  /**
   * Essayage sur photo : vue fixe, sans gestes, sous l'angle du doigt (direction de la caméra dans le repère du modèle,
   * `ringView`) ; la page déplace, tourne et met à l'échelle le canevas.
   */
  tryOn?: Vec3 | false;
  /** Essayage sur photo : diamètre intérieur de l'anneau (mm), celui du doigt invisible qui cache l'arrière de la bague. */
  fingerMm?: number;
  /** Essayage sur photo : reçoit une fonction qui donne la position de l'anneau dans le dessin (`RingMetrics`). */
  metricsRef?: MutableRefObject<(() => RingMetrics | null) | null>;
};

/**
 * Essayage sur photo : le doigt, invisible. Un cylindre dans l'axe de l'anneau, un peu plus fin que lui, qui n'écrit que la
 * profondeur : ce qui est derrière le doigt (le dessous de l'anneau sur le dos de la main, la pierre sur la paume, les côtés de
 * l'anneau quand le doigt est vu de biais) n'est pas dessiné, et la photo du vrai doigt se voit à sa place. Dessiné en premier.
 */
function FingerOccluder({ center, innerMm }: { center: THREE.Vector3; innerMm: number }) {
  return (
    <mesh position={center} rotation={[Math.PI / 2, 0, 0]} renderOrder={-1}>
      <cylinderGeometry args={[(innerMm / 2) * 0.97, (innerMm / 2) * 0.97, 80, 48, 1, true]} />
      <meshBasicMaterial colorWrite={false} side={THREE.DoubleSide} />
    </mesh>
  );
}

/** Expose le rendu à la demande (essayage sur photo) et applique l'exposition. */
function Capture({
  captureRef,
  metricsRef,
  ringCenter,
  radius,
  view,
  exposure = 1,
}: {
  captureRef?: ViewerProps['captureRef'];
  metricsRef?: ViewerProps['metricsRef'];
  /** Centre de l'anneau dans la scène : l'origine du modèle (axe du doigt), décalée comme le modèle (`centerMm`). */
  ringCenter: THREE.Vector3;
  radius: number;
  /** Vue de l'essayage ; `null` hors de l'essayage. */
  view: Vec3 | null;
  exposure?: number;
}) {
  const get = useThree((s) => s.get);
  const vx = view?.[0];
  const vy = view?.[1];
  const vz = view?.[2];
  useEffect(() => {
    if (!metricsRef) return;
    // Calculé sur la caméra de l'essayage (vue `view`, distance de départ), pas sur la caméra en cours : celle-ci n'arrive à la
    // vue de l'essayage qu'à l'image suivante, et la pose de la bague doit être juste dès la première image.
    const v3: Vec3 = vx !== undefined && vy !== undefined && vz !== undefined ? [vx, vy, vz] : DEFAULT_RING_VIEW;
    metricsRef.current = () => {
      const { size } = get();
      if (!size.width || !size.height) return null;
      const distance = fitDistance(radius, TRYON_FOV);
      const cam = new THREE.PerspectiveCamera(TRYON_FOV, size.width / size.height, 2, 1000);
      const t = tryOnCamera(v3, distance);
      cam.position.copy(t.position);
      cam.up.copy(t.up);
      cam.lookAt(0, 0, 0);
      cam.updateMatrixWorld();
      const v = ringCenter.clone().project(cam);
      const depth = cam.position.distanceTo(ringCenter);
      const pxPerMm = size.height / (2 * depth * Math.tan((TRYON_FOV * Math.PI) / 360));
      return { x: ((v.x + 1) / 2) * size.width, y: ((1 - v.y) / 2) * size.height, pxPerMm };
    };
    return () => {
      metricsRef.current = null;
    };
  }, [metricsRef, get, ringCenter, radius, vx, vy, vz]);
  useLayoutEffect(() => {
    const { gl, invalidate } = get();
    if (gl.toneMappingExposure === exposure) return;
    gl.toneMappingExposure = exposure;
    invalidate();
  }, [get, exposure]);
  useEffect(() => {
    if (!captureRef) return;
    // Le tampon de dessin n'est pas conservé (`preserveDrawingBuffer`) : l'image est lue dans la même tâche que le rendu.
    captureRef.current = () => {
      const { gl, scene, camera } = get();
      gl.render(scene, camera);
      return gl.domElement;
    };
    return () => {
      captureRef.current = null;
    };
  }, [captureRef, get]);
  return null;
}

function bakeToFloat(src: THREE.BufferGeometry, m: THREE.Matrix4): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  const pos = src.getAttribute('position');
  const nrm = src.getAttribute('normal');
  const p = new Float32Array(pos.count * 3);
  const n = new Float32Array(pos.count * 3);
  const v = new THREE.Vector3();
  const normalMatrix = new THREE.Matrix3().getNormalMatrix(m);
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i)
      .applyMatrix4(m)
      .toArray(p, i * 3);
    if (nrm)
      v.fromBufferAttribute(nrm, i)
        .applyMatrix3(normalMatrix)
        .normalize()
        .toArray(n, i * 3);
  }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  if (nrm) g.setAttribute('normal', new THREE.BufferAttribute(n, 3));
  if (src.index) g.setIndex(src.index.clone());
  g.computeBoundingSphere();
  return g;
}

const NO_LOOKS: readonly StoneLook[] = [];

/** Pierres intégrées en flottants, avec le numéro de chaque pierre (`stone`), leur nombre et le diamètre type d'une pierre. */
function bakeStones(src: THREE.BufferGeometry, m: THREE.Matrix4): THREE.BufferGeometry {
  const g = bakeToFloat(src, m);
  const { ids, count, diameter } = stoneIslands(g.getAttribute('position').array, g.index ? g.index.array : null);
  g.setAttribute('stone', new THREE.BufferAttribute(ids, 1));
  g.userData.stoneCount = count;
  g.userData.stoneDiameter = diameter;
  return g;
}

/**
 * Reflets du métal : un vrai studio photographié, « brown_photostudio_01 » de Poly Haven (Sergej Majboroda, CC0,
 * https://polyhaven.com/a/brown_photostudio_01), à la place du studio dessiné par le code (6/12/2026, demande du propriétaire :
 * des métaux plus réalistes). Le studio dessiné, fait de grands dégradés lisses, donnait un poli « de synthèse » ; une photo
 * apporte les boîtes à lumière, leurs bords et les recoins sombres d'un vrai studio, que l'or et le platine reflètent.
 * Fichier (`METAL_STUDIO_URL`) ramené à 256 × 128 px et rendu neutre (les murs bruns du studio teintaient l'or blanc et le platine) par
 * `scripts/render/studio-hdri.mjs` : 107 Ko. À 512 px, l'image ne change pas à la taille du configurateur (planche du 6/12).
 * Le fond visible reste celui de la page : le canevas est transparent.
 */
/** Orientation du studio : ses boîtes à lumière principales font face à la vue 3/4. */
const METAL_STUDIO_ROTATION: [number, number, number] = [0, Math.PI / 2, 0];
// Téléchargé dès le chargement de ce module, en même temps que le modèle : la première image 3D attend les deux (`Preload`).
if (typeof window !== 'undefined') useEnvironment.preload({ files: METAL_STUDIO_URL });

const useMetalStudio = () => useEnvironment({ files: METAL_STUDIO_URL });

function MetalStudio() {
  return <Environment map={useMetalStudio()} environmentIntensity={1} environmentRotation={METAL_STUDIO_ROTATION} />;
}

function useStudio() {
  return useMemo(
    () => ({
      gem: createStudioEnvironment(512, 'gem'),
      center: createStudioEnvironment(1024, 'gem-center'),
    }),
    [],
  );
}

/**
 * Pierres (essais du 30/11, planches et coût d'image en rendu logiciel) :
 * - pierre centrale : studio resserré et 4 rebonds ; avec 3, une marquise de 16,5 mm montrait de grandes facettes grises ;
 * - pavé : 2 rebonds, sans différence visible avec 3 même en gros plan. Le miroir à facettes a été écarté : de près, les petites
 *   pierres devenaient des clous d'acier. Les deux ensemble coûtent un peu moins qu'avant (854 ms contre 876 ms par image en
 *   rendu logiciel pour ring-003 ; à confirmer sur téléphone) ;
 * - dispersion : 0,005 au lieu de 0,012, qui dessinait des blocs rouges et bleus sur les grandes facettes ;
 * - pierres de couleur (6/12) : le studio photographié du métal, pas le studio dessiné. Vue à travers la table, la grande
 *   boîte à lumière uniforme du studio dessiné donnait une table grise et plate ; le vrai studio, avec ses recoins sombres et
 *   ses sources nettes, donne la mosaïque de facettes sombres et colorées des photos de bagues réelles.
 */
const GEM = {
  bounces: {
    high: { center: 4, colorCenter: 6, pave: 2 },
    // Téléphones lents (6/12) : le même rendu des pierres, avec moins de rebonds, au lieu de l'ancien miroir à facettes, dont
    // les pierres de couleur paraissaient des aplats (« le rendu est encore très mauvais », capture d'un téléphone Android).
    low: { center: 2, colorCenter: 3, pave: 1 },
  },
} as const;

const matrixKey = (m: number[]) => m.map((v) => +v.toFixed(6)).join(',');

/**
 * Perle (rendu du 6/12 : l'ancien blanc satiné paraissait en plastique). Ce qui fait une perle : un « lustre », reflet net et
 * profond du studio sur une surface très lisse (vernis : `clearcoat`) au-dessus d'une nacre plus douce ; un « orient », irisation
 * rosée et verte des couches de nacre (`iridescence`, épaisseur de film de 250 à 650 nm) ; une couleur de corps crème, avec un
 * reflet rosé sur les bords (`sheen`). Éclairée par le studio photographié, comme le métal.
 */
function createPearlMaterial(studio: THREE.Texture, rotation: THREE.Euler) {
  const m = new THREE.MeshPhysicalMaterial({
    // Studio photographié posé sur le matériau : son intensité se règle alors ici (celle de la scène vaut pour le métal).
    envMap: studio,
    envMapIntensity: 1.1,
    color: '#c8baa6',
    roughness: 0.16,
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: 0.03,
    iridescence: 1,
    iridescenceIOR: 1.5,
    iridescenceThicknessRange: [320, 820],
    sheen: 1,
    sheenColor: new THREE.Color('#f0c4cc'),
    sheenRoughness: 0.35,
  });
  // Le studio de la perle tourne avec celui du métal : même objet que `scene.environmentRotation`, réglé à chaque image par `Rig`.
  m.envMapRotation = rotation;
  // Profondeur de la nacre : le centre, vu de face, garde une lueur chaude et rosée ; les bords tournent au gris argenté, plus
  // sombre (une sphère uniformément claire se lit comme de la porcelaine).
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `float pearlFacing = pow(saturate(dot(geometryNormal, geometryViewDir)), 0.7);
      outgoingLight *= mix(vec3(0.5, 0.54, 0.57), vec3(1.06, 0.99, 0.97), pearlFacing);
      #include <opaque_fragment>`,
    );
  };
  m.customProgramCacheKey = () => 'pearl-nacre';
  return m;
}

/** Géométries des pierres, intégrées une fois par fichier, pièce et placement : un second tour des options n'en crée aucune (ET-10). */
type GemCache = Map<string, THREE.BufferGeometry>;

function Model({
  pieces,
  centerMm,
  metal,
  centerGem,
  stoneLooks,
  selectedStone,
  onPickStone,
  onStoneCounts,
  quality,
  debug,
  onReady,
  env,
  envCenter,
  gemCache,
  focusRef,
}: Pick<
  ViewerProps,
  'pieces' | 'centerMm' | 'metal' | 'centerGem' | 'stoneLooks' | 'selectedStone' | 'onPickStone' | 'onStoneCounts' | 'quality' | 'debug' | 'onReady'
> & {
  env: THREE.Texture;
  envCenter: THREE.Texture;
  focusRef?: MutableRefObject<FocusHandler | null>;
  gemCache: GemCache;
}) {
  const urls = useMemo(() => [...new Set(pieces.map((p) => p.url))], [pieces]);
  // Fichiers déjà chargés par `Preload` : aucun chargement ici, donc jamais de bague incomplète (EF-05).
  const gltfs = useGLTF(urls) as unknown as { scene: THREE.Group }[];
  const scenes = useMemo(() => new Map(urls.map((u, i) => [u, gltfs[i].scene])), [urls, gltfs]);
  const invalidate = useThree((s) => s.invalidate);
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);

  // Métal poli : creux assombris et reflets sombres teintés (`metalMaterial.ts`).
  const metalMat = useMemo(() => createMetalMaterial(), []);
  // Perles : nacre éclairée par le studio photographié (pas de réfraction).
  const metalStudio = useMetalStudio();
  const scene = useThree((s) => s.scene);
  const pearl = useMemo(() => createPearlMaterial(metalStudio, scene.environmentRotation), [metalStudio, scene]);
  useEffect(() => () => pearl.dispose(), [pearl]);
  /** Aspect de chaque pierre d'une pièce : teinte du nœud (modèle de référence), choix pierre par pierre, ou pierre centrale. */
  const looksOf = (m: { key: string; gem?: string; tint?: StoneTint }, count: number): readonly StoneLook[] => {
    if (m.tint && m.tint !== 'pearl') return Array<StoneLook>(count).fill(m.tint);
    const chosen = stoneLooks?.[m.key];
    if (chosen) return chosen;
    if (m.gem === 'center' && centerGem) return Array<StoneLook>(count).fill(centerGem);
    return NO_LOOKS;
  };

  // Couleur du métal posée avant la première image (effet de mise en page). Un effet ordinaire passe après cette image quand le
  // montage de la bague occupe le fil principal : la bague s'ouvrait alors en métal blanc, puis prenait sa couleur (vu le 6/12).
  useLayoutEffect(() => {
    metalMat.setValues({ color: new THREE.Color(metal.color), roughness: metal.roughness });
    setMetalLook(metalMat, { lift: metal.lift, deep: metal.deep, gain: metal.gain });
    invalidate();
  }, [metal.color, metal.roughness, metal.lift, metal.deep, metal.gain, metalMat, invalidate]);

  // Centre l'ensemble à l'origine une fois pour toutes : la caméra tourne autour du bijou. Bague d'atelier : le centre de son
  // fichier (toutes ses pièces, visibles ou non) ; bague assemblée : celui de toutes ses combinaisons (EF-07).
  const firstScene = scenes.get(urls[0]);
  const offset = useMemo(() => {
    if (centerMm) return new THREE.Vector3(-centerMm[0], -centerMm[1], -centerMm[2]);
    const box = new THREE.Box3().setFromObject(firstScene!);
    return box.getCenter(new THREE.Vector3()).multiplyScalar(-1000);
  }, [centerMm, firstScene]);

  const meshes = useMemo(() => {
    for (const sc of scenes.values()) sc.updateMatrixWorld(true);
    return pieces.map((p) => {
      const obj = scenes.get(p.url)?.getObjectByName(p.node) as THREE.Mesh | undefined;
      if (!obj?.isMesh) throw new Error(`Nœud absent du modèle 3D : ${p.node} (${p.url})`);
      // Placement (mm) × passage en mm × matrice du nœud, qui porte la déquantification (KHR_mesh_quantization) : à conserver.
      const full = new THREE.Matrix4().fromArray(p.matrix).multiply(M_TO_MM).multiply(obj.matrixWorld);
      if (p.kind === 'metal') {
        ensureOcclusion(obj.geometry);
        return { ...p, geometry: obj.geometry, matrix: full };
      }
      // Pierres : le lancer de rayons de MeshRefractionMaterial exige des positions flottantes
      // dans le repère de l'objet. On convertit et on intègre la transformation (≈ 5 000 triangles).
      const key = `${p.url}|${p.node}|${matrixKey(p.matrix)}`;
      let geometry = gemCache.get(key);
      if (!geometry) gemCache.set(key, (geometry = bakeStones(obj.geometry, full)));
      return { ...p, geometry, matrix: new THREE.Matrix4() };
    });
  }, [scenes, pieces, gemCache]);

  // Creux comptés avec les pièces voisines quand tout le fichier est à l'écran (ensemble), sinon pièce par pièce.
  useLayoutEffect(() => {
    let total = 0;
    for (const sc of scenes.values()) sc.traverse((o) => void ((o as THREE.Mesh).isMesh && total++));
    countNeighbours(metalMat, pieces.length >= total);
    invalidate();
  }, [metalMat, pieces, scenes, invalidate]);

  // Avant la première image aussi : demandée après elle, cette image-là serait dessinée une seconde fois pour rien.
  useLayoutEffect(() => invalidate(), [meshes, invalidate]);

  useEffect(() => {
    if (!onStoneCounts) return;
    const counts: Record<string, number> = {};
    for (const m of meshes) if (m.kind === 'gem' && m.tint !== 'pearl') counts[m.key] = (m.geometry.userData.stoneCount as number) ?? 1;
    onStoneCounts(counts);
  }, [meshes, onStoneCounts]);

  useLayoutEffect(() => {
    if (debug)
      setProbe({
        visibleNodes: () => pieces.map((p) => p.key).sort(),
        pieces: () => pieces.map((p) => ({ key: p.key, url: p.url, matrix: [...p.matrix] })),
        memory: () => ({ geometries: gl.info.memory.geometries, textures: gl.info.memory.textures, gemCache: gemCache.size }),
        metalColor: () => `#${metalMat.color.getHexString()}`,
        // Position à l'écran (pixels CSS du canevas) du centre d'une pierre : pour toucher une pierre dans les tests.
        stonePoint: (key: string, stone: number) => {
          const m = meshes.find((x) => x.key === key);
          if (!m) return null;
          const pos = m.geometry.getAttribute('position');
          const ids = m.geometry.getAttribute('stone');
          const c = new THREE.Vector3();
          let n = 0;
          for (let i = 0; i < pos.count; i++) if (Math.round(ids.getX(i)) === stone) ((c.x += pos.getX(i)), (c.y += pos.getY(i)), (c.z += pos.getZ(i)), n++);
          c.divideScalar(Math.max(n, 1)).add(offset).project(camera);
          const r = gl.domElement.getBoundingClientRect();
          return { x: ((c.x + 1) / 2) * r.width, y: ((1 - c.y) / 2) * r.height };
        },
        // Cosinus de l'angle entre la pierre (vue du centre de la bague) et la caméra : 1 quand la pierre fait face à l'objectif.
        stoneFacing: (key: string, stone: number) => {
          const m = meshes.find((x) => x.key === key);
          if (!m) return NaN;
          const pos = m.geometry.getAttribute('position');
          const ids = m.geometry.getAttribute('stone');
          const c = new THREE.Vector3();
          let n = 0;
          for (let i = 0; i < pos.count; i++) if (Math.round(ids.getX(i)) === stone) ((c.x += pos.getX(i)), (c.y += pos.getY(i)), (c.z += pos.getZ(i)), n++);
          return c.divideScalar(Math.max(n, 1)).add(offset).normalize().dot(camera.position.clone().normalize());
        },
      });
  }, [debug, pieces, metalMat, gl, gemCache, meshes, offset, camera]);

  // Pierre choisie (touchée, ou atteinte par les flèches du choix) : la bague tourne pour la présenter à la caméra, sinon une
  // petite pierre de l'anneau change souvent de l'autre côté, hors de la vue (propriétaire, 6/12 : « il faut que ça tourne vers
  // le côté touché »). Seulement quand la pierre change : pas à chaque rendu, ni en changeant son aspect.
  const focusKey = selectedStone ? `${selectedStone.piece}|${selectedStone.stone}` : '';
  useEffect(() => {
    // Pierre touchée sur la bague : le visiteur a déjà cadré sa vue (zoom, rotation), elle ne bouge pas. Pierre atteinte par les
    // boutons du bandeau : la caméra va la chercher.
    if (!selectedStone || selectedStone.touched || !focusRef?.current) return;
    const m = meshes.find((x) => x.key === selectedStone.piece);
    const ids = m?.geometry.getAttribute('stone');
    if (!m || !ids) return;
    const pos = m.geometry.getAttribute('position');
    const c = new THREE.Vector3();
    let n = 0;
    for (let i = 0; i < pos.count; i++)
      if (Math.round(ids.getX(i)) === selectedStone.stone) ((c.x += pos.getX(i)), (c.y += pos.getY(i)), (c.z += pos.getZ(i)), n++);
    if (!n) return;
    focusRef.current(c.divideScalar(n).add(offset), m.gem === 'center');
    // eslint-disable-next-line react-hooks/exhaustive-deps -- seulement quand la pierre choisie change (focusKey)
  }, [focusKey, meshes, offset, focusRef]);

  // Toucher une pierre la choisit. Sur un téléphone, une petite pierre fait 8 à 10 px et ses voisines sont à la même distance :
  // un toucher exact sur son maillage (l'ancien `onClick`) échouait dès 6 px d'écart (mesuré le 7/12 : 0 sur 5), d'où « je ne vois
  // que la pierre centrale » (propriétaire). Le toucher choisit donc la pierre visible la plus proche du doigt, dans un rayon de
  // doigt (24 px) ou de souris (10 px) autour de son contour ; une pierre cachée par le métal ou tournée de l'autre côté est écartée.
  const group = useRef<THREE.Group>(null);
  const pickable = useMemo(() => {
    const out: { piece: string; stone: number; center: boolean; c: THREE.Vector3; r: number }[] = [];
    for (const m of meshes) {
      if (m.kind !== 'gem' || m.tint) continue;
      const ids = m.geometry.getAttribute('stone');
      const pos = m.geometry.getAttribute('position');
      if (!ids || !pos) continue;
      const sums = new Map<number, { c: THREE.Vector3; n: number }>();
      for (let i = 0; i < pos.count; i++) {
        const id = Math.round(ids.getX(i));
        const e = sums.get(id) ?? { c: new THREE.Vector3(), n: 0 };
        e.c.x += pos.getX(i);
        e.c.y += pos.getY(i);
        e.c.z += pos.getZ(i);
        e.n++;
        sums.set(id, e);
      }
      const byId = new Map<number, (typeof out)[number]>();
      for (const [stone, e] of sums) {
        const o = { piece: m.key, stone, center: m.gem === 'center', c: e.c.divideScalar(e.n).add(offset), r: 0 };
        byId.set(stone, o);
        out.push(o);
      }
      // Rayon de chaque pierre : son sommet le plus éloigné du centre.
      for (let i = 0; i < pos.count; i++) {
        const o = byId.get(Math.round(ids.getX(i)));
        if (o) o.r = Math.max(o.r, Math.hypot(pos.getX(i) + offset.x - o.c.x, pos.getY(i) + offset.y - o.c.y, pos.getZ(i) + offset.z - o.c.z));
      }
    }
    return out;
  }, [meshes, offset]);
  const stoneAt = useCallback(
    (x: number, y: number, reach: number) => {
      const rect = gl.domElement.getBoundingClientRect();
      const ray = new THREE.Raycaster();
      // Première surface sous le doigt : si c'est la pierre centrale, elle est candidate d'office.
      ray.setFromCamera(new THREE.Vector2(((x - rect.left) / rect.width) * 2 - 1, 1 - ((y - rect.top) / rect.height) * 2), camera);
      const under = group.current ? ray.intersectObject(group.current, true)[0] : undefined;
      const onCenter = !!under && pickable.some((o) => o.center && o.piece === under.object.name);
      // Si c'est une petite pierre, elle est visible à cet endroit, même de biais sur le flanc de l'anneau.
      let touched: (typeof pickable)[number] | undefined;
      if (under?.faceIndex != null && !onCenter) {
        const g = (under.object as THREE.Mesh).geometry;
        const ids = g.getAttribute('stone');
        const stone = ids ? Math.round(ids.getX(g.index ? g.index.getX(under.faceIndex * 3) : under.faceIndex * 3)) : -1;
        touched = pickable.find((o) => o.piece === under.object.name && o.stone === stone);
      }
      const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
      const v = new THREE.Vector3();
      const near: { o: (typeof pickable)[number]; gap: number; d: number }[] = [];
      for (const o of pickable) {
        // Petite pierre de l'autre côté de l'anneau : jamais choisie à travers la bague.
        if (!o.center && o !== touched && v.copy(camera.position).sub(o.c).normalize().dot(o.c.clone().normalize()) < 0.05) continue;
        v.copy(o.c).project(camera);
        if (v.z > 1) continue;
        const sx = rect.left + ((v.x + 1) / 2) * rect.width;
        const sy = rect.top + ((1 - v.y) / 2) * rect.height;
        v.copy(o.c).addScaledVector(right, o.r).project(camera);
        const radius = Math.abs(rect.left + ((v.x + 1) / 2) * rect.width - sx);
        const d = Math.hypot(x - sx, y - sy);
        // Écart entre le doigt et le contour de la pierre. La pierre centrale part avec 4 px de retard : une petite pierre collée
        // à elle (épaule, galerie) passe devant quand le doigt la touche ou la frôle, sinon la grande pierre les prendrait toutes.
        // Son rayon est celui du sommet le plus éloigné (cœur, marquise) : hors de son maillage, il est compté à 60 %.
        const gap = o.center ? (onCenter ? 0 : Math.max(0, d - radius * 0.6)) + 4 : Math.max(0, d - radius);
        if (gap <= reach) near.push({ o, gap, d });
      }
      near.sort((a, b) => a.gap - b.gap || a.d - b.d);
      // Cachée par le métal (galerie sous la tête, épaule derrière une griffe) : la pierre suivante est essayée.
      for (const { o } of near.slice(0, 6)) {
        const to = o.c.clone().sub(camera.position);
        const dist = to.length();
        ray.set(camera.position, to.normalize());
        const hit = group.current ? ray.intersectObject(group.current, true)[0] : undefined;
        if (o.center || o === touched || !hit || hit.distance >= dist - o.r * 1.5) return o;
      }
      return null;
    },
    [pickable, camera, gl],
  );
  useEffect(() => {
    if (!onPickStone) return;
    const el = gl.domElement;
    let down: { x: number; y: number; t: number; id: number } | null = null;
    let hover = 0;
    const onDown = (e: PointerEvent) => {
      down = e.isPrimary ? { x: e.clientX, y: e.clientY, t: e.timeStamp, id: e.pointerId } : null;
    };
    const onUp = (e: PointerEvent) => {
      const d = down;
      down = null;
      // Un glisser (rotation de la vue), un appui long ou un second doigt (zoom) ne choisissent rien.
      if (!d || d.id !== e.pointerId || e.timeStamp - d.t > 600 || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 8) return;
      const o = stoneAt(e.clientX, e.clientY, e.pointerType === 'mouse' ? 10 : 24);
      if (o) onPickStone(o.piece, o.stone);
    };
    const onCancel = () => {
      down = null;
    };
    // À la souris, la main montre qu'une pierre se choisit.
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || e.buttons) return;
      cancelAnimationFrame(hover);
      hover = requestAnimationFrame(() => {
        el.style.cursor = stoneAt(e.clientX, e.clientY, 10) ? 'pointer' : '';
      });
    };
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', onCancel);
    el.addEventListener('pointermove', onMove);
    return () => {
      cancelAnimationFrame(hover);
      el.style.cursor = '';
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointerup', onUp);
      el.removeEventListener('pointercancel', onCancel);
      el.removeEventListener('pointermove', onMove);
    };
  }, [gl, onPickStone, stoneAt]);

  // Scène prête : à l'image d'animation qui suit la première où la bague est dessinée (compilation des shaders comprise). Le
  // décompte part du dessin lui-même, pas d'un effet : selon la charge, les effets passent avant ou après cette première image,
  // et la scène se disait prête une image plus tard, après un second dessin inutile.
  const announced = useRef(false);
  const readyFrame = useRef(0);
  useFrame(() => {
    if (announced.current) return;
    announced.current = true;
    readyFrame.current = requestAnimationFrame(() => {
      if (debug) markReady();
      onReady?.();
    });
  });
  useEffect(() => () => cancelAnimationFrame(readyFrame.current), []);

  return (
    <group ref={group} position={offset}>
      {meshes.map((m) =>
        m.kind === 'metal' ? (
          <mesh key={m.key} name={m.key} geometry={m.geometry} matrix={m.matrix} matrixAutoUpdate={false} material={metalMat} />
        ) : m.tint === 'pearl' ? (
          <mesh key={m.key} name={m.key} geometry={m.geometry} matrix={m.matrix} matrixAutoUpdate={false} material={pearl} />
        ) : (
          (() => {
            const looks = looksOf(m, (m.geometry.userData.stoneCount as number) ?? 1);
            const colour = looks.some((l) => l !== 'diamond');
            const bounces = GEM.bounces[quality][m.gem === 'center' ? (colour ? 'colorCenter' : 'center') : 'pave'];
            return (
              <StoneMesh
                key={`${m.key}|${m.geometry.uuid}|${bounces}`}
                name={m.key}
                geometry={m.geometry}
                envMap={colour ? metalStudio : m.gem === 'center' ? envCenter : env}
                bounces={bounces}
                looks={looks}
                selected={selectedStone?.piece === m.key ? selectedStone.stone : -1}
              />
            );
          })()
        ),
      )}
    </group>
  );
}

/** Charge les fichiers d'une liste de pièces (suspend tant qu'ils ne sont pas là), puis la signale prête. */
function Preload({ pieces, onLoaded }: { pieces: ScenePiece[]; onLoaded: (pieces: ScenePiece[]) => void }) {
  const urls = useMemo(() => [...new Set(pieces.map((p) => p.url))], [pieces]);
  useGLTF(urls);
  // Le studio du métal aussi : sans lui, la première image montrerait un métal noir (aucun reflet).
  useMetalStudio();
  useEffect(() => onLoaded(pieces), [pieces, onLoaded]);
  return null;
}

function Rig({
  view,
  zoom,
  debug,
  radius,
  keysRef,
  focusRef,
  tryOn,
}: {
  view: ViewerProps['view'];
  zoom?: ViewerProps['zoom'];
  debug?: boolean;
  tryOn?: Vec3 | false;
  radius: number;
  keysRef: MutableRefObject<KeyHandler | null>;
  focusRef: MutableRefObject<FocusHandler | null>;
}) {
  const ref = useRef<CameraControls>(null);
  const invalidate = useThree((s) => s.invalidate);
  const distance = fitDistance(radius, FOV);
  // Réduction des animations demandée par le système : changements de vue instantanés, sans inertie après un glisser.
  const reduced = useMemo(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches, []);

  const tx = tryOn ? tryOn[0] : undefined;
  const ty = tryOn ? tryOn[1] : undefined;
  const tz = tryOn ? tryOn[2] : undefined;
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    // Essayage : le haut de l'image suit le doigt (`ringViewUp`) ; hors de l'essayage, le haut de la scène.
    const t = tx !== undefined && ty !== undefined && tz !== undefined ? tryOnCamera([tx, ty, tz], fitDistance(radius, TRYON_FOV)) : null;
    const cam = c.camera as THREE.PerspectiveCamera;
    const fov = t ? TRYON_FOV : FOV;
    const far = t ? Math.max(1000, fitDistance(radius, TRYON_FOV) * 2) : 1000;
    if (cam.fov !== fov || cam.far !== far) {
      cam.fov = fov;
      cam.far = far;
      cam.updateProjectionMatrix();
    }
    c.camera.up.copy(t ? t.up : new THREE.Vector3(0, 1, 0));
    c.updateCameraUp();
    const d = t ? t.position : new THREE.Vector3(...VIEWS[view.name]).normalize().multiplyScalar(distance);
    // L'essayage s'ouvre sans animation : la pose sur la main est calculée sur la vue d'arrivée.
    void c.setLookAt(d.x, d.y, d.z, 0, 0, 0, !t && view.nonce > 0 && !reduced);
    invalidate();
  }, [view, distance, radius, reduced, tx, ty, tz, invalidate]);

  // Zoom libre (propriétaire, 7/12 : « je veux qu'on puisse zoomer sur un diamant et le cliquer ») : la caméra s'approche jusqu'à
  // 12 % de la distance de départ, vers l'endroit pincé ou pointé (`dollyToCursor`), et deux doigts déplacent la vue. Le point
  // visé reste dans la bague (`setBoundary`) : elle ne sort jamais du cadre pour de bon ; un bouton de vue ou la touche 0 recentre.
  useEffect(() => {
    ref.current?.setBoundary(new THREE.Box3(new THREE.Vector3(-radius, -radius, -radius), new THREE.Vector3(radius, radius, radius)));
  }, [radius]);
  useEffect(() => {
    const c = ref.current;
    if (!c || !zoom?.nonce) return;
    void c.dolly(c.distance * ZOOM_STEP * zoom.step, !reduced);
    invalidate();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- un appui, un pas
  }, [zoom?.nonce]);

  // Le studio que reflète le métal tourne avec la caméra autour de l'axe vertical : c'est la bague qui tourne sous des lumières
  // fixes, comme sur le plateau tournant d'un photographe. Lu à chaque image, après la mise à jour de la caméra (les contrôles passent avant, en priorité −1).
  useFrame(({ camera, scene }) => {
    const az = ref.current?.azimuthAngle ?? Math.atan2(camera.position.x, camera.position.z);
    scene.environmentRotation.set(0, METAL_STUDIO_ROTATION[1] + az - HERO_AZIMUTH, 0);
  });

  // Clavier (WCAG 2.1.1) : les flèches tournent comme un glisser dans le même sens, + et − zooment, 0 revient à la vue 3/4.
  // Le sens des flèches ne s'inverse pas en hébreu : c'est un mouvement dans l'espace, pas un sens de lecture.
  useEffect(() => {
    keysRef.current = (key) => {
      const c = ref.current;
      if (!c) return false;
      const animate = !reduced;
      if (key === 'ArrowLeft') void c.rotate(KEY_ANGLE, 0, animate);
      else if (key === 'ArrowRight') void c.rotate(-KEY_ANGLE, 0, animate);
      else if (key === 'ArrowUp') void c.rotate(0, KEY_ANGLE, animate);
      else if (key === 'ArrowDown') void c.rotate(0, -KEY_ANGLE, animate);
      else if (key === '+' || key === '=') void c.dolly(distance * KEY_DOLLY, animate);
      else if (key === '-' || key === '−') void c.dolly(-distance * KEY_DOLLY, animate);
      else if (key === '0' || key === 'Home') {
        const d = new THREE.Vector3(...VIEWS.hero).normalize().multiplyScalar(distance);
        void c.setLookAt(d.x, d.y, d.z, 0, 0, 0, animate);
      } else return false;
      invalidate();
      return true;
    };
    return () => {
      keysRef.current = null;
    };
  }, [keysRef, distance, reduced, invalidate]);

  // Vers la pierre choisie : la caméra passe du côté de la pierre, un peu au-dessus, à la même distance. La pierre centrale garde
  // la vue 3/4, qui la montre déjà de face.
  useEffect(() => {
    focusRef.current = (point, center) => {
      const c = ref.current;
      if (!c) return;
      // Entre la direction de la pierre (vue du centre de la bague) et la vue 3/4 : face à la pierre, la bague se présentait de
      // profil, réduite à un trait ; à mi-chemin, la pierre est en vue et la bague garde son volume.
      const hero = new THREE.Vector3(...VIEWS.hero).normalize();
      const dir = center ? hero : point.clone().setLength(1).add(hero.multiplyScalar(0.7)).normalize();
      // Petite pierre : la caméra la vise et s'approche (moitié de la distance de départ), sinon une pierre de 1 mm reste
      // minuscule, surtout au-dessus du bandeau sur téléphone. En fermant le bandeau, la vue 3/4 revient (`Configurator`).
      const target = center ? new THREE.Vector3() : point.clone();
      const eye = target.clone().add(dir.multiplyScalar(center ? distance : distance * 0.5));
      const now = new THREE.Vector3();
      c.getPosition(now);
      if (now.distanceTo(eye) < distance * 0.05) return;
      void c.setLookAt(eye.x, eye.y, eye.z, target.x, target.y, target.z, !reduced);
      invalidate();
    };
    return () => {
      focusRef.current = null;
    };
  }, [focusRef, reduced, invalidate, distance]);

  useEffect(() => {
    if (!debug) return;
    setProbe({
      // Rendu à la demande : sans invalidate(), la caméra tourne sans que la scène soit redessinée.
      orbit: (deg: number) => {
        void ref.current?.rotate((deg * Math.PI) / 180, 0, false);
        invalidate();
      },
      cameraDistance: () => ref.current?.distance ?? NaN,
      cameraAngles: () => ({ azimuth: ref.current?.azimuthAngle ?? NaN, polar: ref.current?.polarAngle ?? NaN }),
    });
  }, [debug, invalidate]);

  return (
    <CameraControls
      ref={ref}
      makeDefault
      minDistance={distance * ZOOM_MIN}
      dollyToCursor
      maxDistance={tryOn ? fitDistance(radius, TRYON_FOV) * 1.01 : distance * 2}
      enabled={!tryOn}
      minPolarAngle={0.05}
      maxPolarAngle={Math.PI - 0.05}
      smoothTime={reduced ? 0 : 0.3}
      draggingSmoothTime={reduced ? 0 : 0.08}
      mouseButtons={{ left: ACTION.ROTATE, middle: ACTION.DOLLY, right: ACTION.TRUCK, wheel: ACTION.DOLLY }}
      touches={{ one: ACTION.TOUCH_ROTATE, two: ACTION.TOUCH_DOLLY_TRUCK, three: ACTION.NONE }}
    />
  );
}

/**
 * Lumière douce au sol, sous la bague : un disque dégradé posé juste sous l'ombre de contact. Sans lui, l'ombre (sombre) se perd
 * dans le fond presque noir de la scène et la bague flotte. Placé dans la scène, il suit la caméra (vu de dessus, une flaque de
 * lumière autour de la bague ; de profil, une ligne) ; vu de dessous, sa face est masquée.
 */
function FloorGlow({ y, radius }: { y: number; radius: number }) {
  const texture = useMemo(() => {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const glow = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
      const a = 0.2;
      glow.addColorStop(0, `rgba(255, 238, 210, ${a})`);
      glow.addColorStop(0.45, `rgba(255, 238, 210, ${a * 0.4})`);
      glow.addColorStop(1, 'rgba(255, 238, 210, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, size, size);
    }
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
  const d = radius * 4;
  return (
    <mesh position={[0, y - 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[d, d]} />
      <meshBasicMaterial map={texture} transparent depthWrite={false} toneMapped={false} dithering />
    </mesh>
  );
}

function DebugInfo({ debug }: { debug?: boolean }) {
  const gl = useThree((s) => s.gl);
  useLayoutEffect(() => (debug ? instrumentRenderer(gl) : undefined), [gl, debug]);
  return null;
}

class LoadBoundary extends Component<{ onError: (error: unknown) => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    console.error('Échec du chargement du modèle 3D', error);
    this.props.onError(error);
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export default function Viewer(props: ViewerProps & { errorFallback: (retry: () => void) => ReactNode; radiusMm: number; shadowYMm: number }) {
  const env = useStudio();
  const keysRef = useRef<KeyHandler | null>(null);
  const focusRef = useRef<FocusHandler | null>(null);
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (keysRef.current?.(e.key)) e.preventDefault();
  };
  /** Pièces à l'écran : celles de la dernière liste dont tous les fichiers sont chargés. */
  const [shown, setShown] = useState<ScenePiece[] | null>(null);
  /** Échec au premier chargement : la scène est remplacée par le message et « Réessayer », comme avant. */
  const [initialError, setInitialError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const wanted = props.pieces;
  const wantedUrls = [...new Set(wanted.map((p) => p.url))].join(' ');
  const gemCache = useMemo<GemCache>(() => new Map(), []);
  const centerKey = props.centerMm?.join(',') ?? '';
  const ringCenter = useMemo(() => {
    const c = centerKey ? centerKey.split(',').map(Number) : [0, 0, 0];
    return new THREE.Vector3(-c[0], -c[1], -c[2]);
  }, [centerKey]);
  useEffect(() => () => gemCache.forEach((g) => g.dispose()), [gemCache]);

  const { onPending, onElementError, onShown } = props;
  const pending = shown !== wanted;
  useEffect(() => onPending?.(shown !== null && pending), [pending, shown, onPending]);
  useEffect(() => {
    if (shown) onShown?.(shown);
  }, [shown, onShown]);
  const onLoaded = useCallback((p: ScenePiece[]) => setShown(p), []);
  const retry = useCallback(() => {
    // Le cache des chargements est indexé par la liste entière des fichiers (`useGLTF(urls)` dans `Preload`) : un échec y reste
    // tant que cette même liste n'est pas effacée. Les fichiers seuls aussi (chargements d'avant les listes).
    const urls = [...new Set(wanted.map((p) => p.url))];
    useGLTF.clear(urls);
    for (const url of urls) useGLTF.clear(url);
    useEnvironment.clear({ files: METAL_STUDIO_URL });
    setInitialError(false);
    setAttempt((n) => n + 1);
  }, [wanted]);
  const onError = useCallback(() => {
    if (shown === null) setInitialError(true);
    else onElementError?.(retry);
  }, [shown, onElementError, retry]);

  if (initialError) return <>{props.errorFallback(retry)}</>;
  const shadowKey = (shown ?? []).map((p) => `${p.key}:${matrixKey(p.matrix)}`).join('|');

  return (
    <Canvas
      frameloop="demand"
      // Taille mesurée sans les transformations CSS : l'essayage sur photo met à l'échelle la couche du canevas ; mesurée avec
      // (getBoundingClientRect), la 3D rapetissait son propre dessin à chaque pose, jusqu'à disparaître.
      resize={{ offsetSize: true }}
      dpr={props.quality === 'high' ? [1, 2] : [1, 1.25]}
      gl={{ antialias: true, alpha: true, powerPreference: 'high-performance', toneMapping: THREE.NeutralToneMapping, preserveDrawingBuffer: !!props.debug }}
      camera={{ fov: FOV, near: 2, far: 1000, position: [50, 40, 50] }}
      // Zone focalisable (Tab) : les flèches, + et − y pilotent la caméra. Nom court ; la description (configuration affichée,
      // touches) est lue à la suite. Tab et Maj + Tab ne sont jamais interceptés : pas de piège au clavier.
      aria-label={props.label}
      aria-describedby={props.describedBy}
      role="img"
      tabIndex={0}
      className={props.className}
      onKeyDown={onKeyDown}
    >
      {/* Ne bascule en rendu simplifié que si l'appareil reste nettement sous 24 images/s. */}
      <PerformanceMonitor bounds={() => [24, 50]} iterations={8} threshold={0.8} onDecline={props.onQualityDrop} />
      {/* Remonté à chaque essai et à chaque nouvelle liste de fichiers : après un échec, revenir à la bague précédente (EF-06)
          relance son chargement, déjà en cache. */}
      <LoadBoundary key={`${attempt}|${wantedUrls}`} onError={onError}>
        <Suspense fallback={null}>
          <Preload pieces={wanted} onLoaded={onLoaded} />
        </Suspense>
      </LoadBoundary>
      {shown && (
        <Suspense fallback={null}>
          <MetalStudio />
          <Model
            pieces={shown}
            centerMm={props.centerMm}
            metal={props.metal}
            centerGem={props.centerGem}
            stoneLooks={props.stoneLooks}
            selectedStone={props.selectedStone}
            onPickStone={props.onPickStone}
            onStoneCounts={props.onStoneCounts}
            quality={props.quality}
            debug={props.debug}
            onReady={props.onReady}
            env={env.gem}
            envCenter={env.center}
            gemCache={gemCache}
            focusRef={focusRef}
          />
          {props.floor !== false && <FloorGlow y={props.shadowYMm} radius={props.radiusMm} />}
          {props.floor !== false && (
            <>
              {/* Ombre noire à 60 % : l'ancienne (#4a3b26 à 32 %) était plus claire que le fond de la scène, donc invisible. */}
              <ContactShadow
                version={shadowKey}
                position={[0, props.shadowYMm, 0]}
                scale={90}
                far={30}
                blur={2.6}
                opacity={0.6}
                resolution={512}
                color="#000000"
              />
            </>
          )}
        </Suspense>
      )}
      <Rig view={props.view} zoom={props.zoom} tryOn={props.tryOn} debug={props.debug} radius={props.radiusMm} keysRef={keysRef} focusRef={focusRef} />
      <DebugInfo debug={props.debug} />
      {props.tryOn && props.fingerMm ? <FingerOccluder center={ringCenter} innerMm={props.fingerMm} /> : null}
      <Capture
        captureRef={props.captureRef}
        metricsRef={props.metricsRef}
        ringCenter={ringCenter}
        radius={props.radiusMm}
        view={props.tryOn || null}
        exposure={props.exposure}
      />
    </Canvas>
  );
}
