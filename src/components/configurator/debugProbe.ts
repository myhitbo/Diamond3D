import type * as THREE from 'three';

/**
 * Sonde de test et de mesure, active seulement avec `?debug=1`.
 * Elle expose l'état réel de la scène (pièces affichées, couleur du métal, rendus effectués)
 * pour que les tests vérifient ce qui est rendu, et pas seulement l'interface.
 */
export type DebugProbe = {
  ready: boolean;
  /** Niveau de rendu en cours (« high » ou « low ») ; le PerformanceMonitor peut le faire baisser. */
  quality?: string;
  startAt: number;
  firstFrameMs?: number;
  renders: number;
  info: () => { calls: number; triangles: number; dpr: number; programs: number };
  visibleNodes: () => string[];
  /** Pièces affichées avec leur fichier et leur matrice de placement (ET-09). */
  pieces: () => { key: string; url: string; matrix: number[] }[];
  /** Compteurs de mémoire du moteur (ET-09, ET-10) : géométries et textures du moteur de rendu, géométries de pierres gardées. */
  memory: () => { geometries: number; textures: number; gemCache: number };
  metalColor: () => string;
  /** Position à l'écran (pixels CSS du canevas) du centre d'une pierre. */
  stonePoint: (key: string, stone: number) => { x: number; y: number } | null;
  stoneFacing: (key: string, stone: number) => number;
  orbit: (azimuthDeg: number) => void;
  cameraDistance: () => number;
  /** Angles de la caméra, en radians : azimut (autour du bijou) et angle polaire (0 : vue de dessus). */
  cameraAngles: () => { azimuth: number; polar: number };
  /**
   * Applique une configuration écrite comme les paramètres de l'adresse (`metal=…&band=…`), sans recharger la page : sert au
   * script des images d'aperçu (`scripts/render/previews.ts`), qui photographie toutes les combinaisons dans la même scène.
   */
  apply: (query: string) => void;
  /** Un élément est en cours de chargement (bague assemblée) : l'ancienne bague est encore à l'écran. */
  pending: boolean;
};

declare global {
  interface Window {
    __jr?: DebugProbe;
  }
}

export function initProbe() {
  window.__jr = {
    ready: false,
    startAt: performance.now(),
    renders: 0,
    info: () => ({ calls: 0, triangles: 0, dpr: 0, programs: 0 }),
    visibleNodes: () => [],
    pieces: () => [],
    memory: () => ({ geometries: 0, textures: 0, gemCache: 0 }),
    metalColor: () => '',
    stonePoint: () => null,
    stoneFacing: () => NaN,
    orbit: () => undefined,
    cameraDistance: () => NaN,
    cameraAngles: () => ({ azimuth: NaN, polar: NaN }),
    apply: () => undefined,
    pending: false,
  };
}

export function setProbe(values: Partial<DebugProbe>) {
  if (window.__jr) Object.assign(window.__jr, values);
}

export function markReady() {
  if (window.__jr) setProbe({ ready: true, firstFrameMs: Math.round(performance.now() - window.__jr.startAt) });
}

/** Compte les rendus effectifs (la scène ne se redessine qu'à la demande). */
export function instrumentRenderer(gl: THREE.WebGLRenderer) {
  const original = gl.render.bind(gl);
  gl.render = (scene, camera) => {
    original(scene, camera);
    if (window.__jr) window.__jr.renders += 1;
  };
  setProbe({
    info: () => ({
      calls: gl.info.render.calls,
      triangles: gl.info.render.triangles,
      dpr: gl.getPixelRatio(),
      programs: gl.info.programs?.length ?? 0,
    }),
  });
  return () => {
    gl.render = original;
  };
}
