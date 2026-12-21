'use client';

import type { HandLandmarker } from '@mediapipe/tasks-vision';
import type { Point, Point3 } from '@/lib/tryon/placement';

/**
 * Détection de la main pour l'essayage sur photo : MediaPipe Hand Landmarker (Google, licence Apache 2.0), exécuté dans le
 * navigateur. Le modèle (`public/essayage/hand_landmarker.task`, 7,8 Mo) et le moteur WebAssembly (`public/essayage/wasm/`,
 * copié de node_modules par `scripts/tryon/copy-wasm.mjs`) sont servis par le site : la photo et l'image de la caméra ne
 * quittent pas l'appareil, et aucune requête ne part vers un autre domaine.
 *
 * Chargé seulement à la première détection (import dynamique) : le configurateur ne télécharge rien de plus tant que
 * l'essayage n'a pas reçu de photo ou de caméra.
 */

export const HAND_MODEL_URL = '/essayage/hand_landmarker.task';
export const HAND_WASM_URL = '/essayage/wasm';

type Mode = 'IMAGE' | 'VIDEO';
let loading: Promise<HandLandmarker> | null = null;
let mode: Mode = 'IMAGE';

async function load(): Promise<HandLandmarker> {
  const { FilesetResolver, HandLandmarker } = await import('@mediapipe/tasks-vision');
  const fileset = await FilesetResolver.forVisionTasks(HAND_WASM_URL);
  const options = (delegate: 'GPU' | 'CPU') => ({
    baseOptions: { modelAssetPath: HAND_MODEL_URL, delegate },
    runningMode: 'IMAGE' as const,
    numHands: 2,
    minHandDetectionConfidence: 0.4,
    minHandPresenceConfidence: 0.4,
    minTrackingConfidence: 0.4,
  });
  // Le calcul sur le processeur graphique est le plus rapide sur téléphone ; certains navigateurs le refusent : processeur.
  try {
    return await HandLandmarker.createFromOptions(fileset, options('GPU'));
  } catch {
    return HandLandmarker.createFromOptions(fileset, options('CPU'));
  }
}

function detector() {
  if (!loading) {
    loading = load();
    // Un échec (réseau coupé…) ne reste pas en mémoire : un nouvel essai recharge.
    loading.catch(() => {
      loading = null;
    });
  }
  return loading;
}

/** Commence le téléchargement sans attendre (à l'ouverture de l'essayage, pendant que le visiteur choisit sa photo). */
export function preloadHandDetector() {
  void detector().catch(() => {});
}

async function withMode(m: Mode) {
  const d = await detector();
  if (mode !== m) {
    await d.setOptions({ runningMode: m });
    mode = m;
  }
  return d;
}

/** Main trouvée : points de l'image (0 à 1), points en 3D (`world`, en mètres, voir `Point3`), main droite ou gauche. */
export type Hand = { points: Point[]; world: Point3[]; handedness: 'Left' | 'Right' | null; score: number };

function hands(result: {
  landmarks: { x: number; y: number }[][];
  worldLandmarks?: { x: number; y: number; z: number }[][];
  handedness?: { categoryName: string; score: number }[][];
}): Hand[] {
  return result.landmarks.map((pts, i) => {
    const h = result.handedness?.[i]?.[0];
    return {
      points: pts.map((p) => ({ x: p.x, y: p.y })),
      world: (result.worldLandmarks?.[i] ?? []).map((p) => ({ x: p.x, y: p.y, z: p.z })),
      handedness: h?.categoryName === 'Left' || h?.categoryName === 'Right' ? h.categoryName : null,
      score: h?.score ?? 0,
    };
  });
}

/** Mains d'une photo, points en coordonnées normalisées de l'image (0 à 1). */
export async function detectHandsInImage(image: HTMLImageElement): Promise<Hand[]> {
  const d = await withMode('IMAGE');
  return hands(d.detect(image));
}

/** Mains de l'image en cours d'une vidéo (caméra). `time` : horodatage croissant en millisecondes. */
export async function detectHandsInVideo(video: HTMLVideoElement, time: number): Promise<Hand[]> {
  const d = await withMode('VIDEO');
  return hands(d.detectForVideo(video, time));
}
