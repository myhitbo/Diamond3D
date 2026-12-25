'use client';

import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type MutableRefObject, type PointerEvent, type WheelEvent } from 'react';
import type { Dict } from '@/i18n/dictionaries';
import {
  adjusted,
  fitScale,
  imageToFrame,
  defaultPlacement,
  dragBy,
  FINGERS,
  handSide,
  ringView,
  roundView,
  sideOfView,
  DEFAULT_RING_VIEW,
  PALM_RING_VIEW,
  type Vec3,
  type Point3,
  settleOnFinger,
  poseProblem,
  type PoseProblem,
  frameSampler,
  jewelTransform,
  INNER_OF_VISIBLE,
  NO_ADJUST,
  pinchBy,
  ringOnFinger,
  smooth,
  type Adjust,
  type Finger,
  type Fit,
  type HandSide,
  type Placement,
  type Point,
} from '@/lib/tryon/placement';
import { fingerOutline, lookMatrix, photoLook, type PhotoLook } from '@/lib/tryon/look';
import { detectHandsInImage, detectHandsInVideo, preloadHandDetector, type Hand } from './handDetector';
import type { RingMetrics } from './Viewer';
import styles from './PhotoTryOn.module.css';

/**
 * Essayage sur photo (21/12/2026, demande du propriétaire : « créer des rendus 3D sur personne réelle […] ou sur image de main
 * […] fournie par le client »). Deuxième version, le même jour, après « la bague n'est pas au bon endroit, rien ne marche » :
 * la première laissait le visiteur poser lui-même une bague vue de trois quarts, à sa taille d'écran.
 *
 * La main est détectée sur l'appareil (`handDetector.ts`, MediaPipe) ; la bague, vue du dessus comme sur une main à plat
 * (`tryOn` de `Viewer`), est posée sur la première phalange du doigt choisi, à la largeur du doigt et dans son axe
 * (`src/lib/tryon/placement.ts`). Le canevas 3D garde la taille du cadre : la page le déplace, le tourne et le met à l'échelle
 * (transformation CSS), et l'image enregistrée reproduit la même transformation (`compose`). Le visiteur corrige la pose
 * (glisser, pincer, tourner à deux doigts, clavier) ; sa correction est gardée à part et suit la main à la caméra.
 *
 * Rien n'est envoyé : la photo et l'image de la caméra restent dans le navigateur (politique de confidentialité, « essayage »).
 */

export type TryOnTexts = Dict['tryOn'];
type Source = { kind: 'photo'; url: string } | { kind: 'camera'; facing: 'user' | 'environment' } | null;
export type DetectStatus = 'idle' | 'searching' | 'found' | 'none' | 'error';
/** Main détectée, points en coordonnées normalisées de l'image, avec la taille de l'image et le miroir de l'affichage. */
type FoundHand = {
  points: Point[];
  world: Point3[];
  image: { w: number; h: number };
  mirror: boolean;
  fit: Fit;
  handedness: 'Left' | 'Right' | null;
  /** Couleurs de l'image, réduite, pour trouver les bords du doigt (`fitToFingerEdges`). */
  pixels?: ImageData | null;
};

/** Image réduite (640 px au plus) lue dans un canevas réutilisé ; `null` si le navigateur refuse. */
function readPixels(source: CanvasImageSource, w: number, h: number, canvas: { current: HTMLCanvasElement | null }): ImageData | null {
  if (!w || !h) return null;
  const k = Math.min(1, 640 / Math.max(w, h));
  const cw = Math.max(1, Math.round(w * k));
  const ch = Math.max(1, Math.round(h * k));
  const c = (canvas.current ??= document.createElement('canvas'));
  if (c.width !== cw) c.width = cw;
  if (c.height !== ch) c.height = ch;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  try {
    ctx.drawImage(source, 0, 0, cw, ch);
    return ctx.getImageData(0, 0, cw, ch);
  } catch {
    return null;
  }
}

/** Rendu du bijou à la demande, sur le canevas WebGL (fond transparent) : fourni par l'afficheur (`captureRef` de `Viewer`). */
export type CaptureFn = () => HTMLCanvasElement | null;
export type MetricsFn = () => RingMetrics | null;

/** Vue de la 3D pour une main : d'après ses points en 3D ; sans eux, du dessus (dos) ou du dessous (paume). */
function viewOf(hand: FoundHand, finger: Finger): Vec3 {
  const side = handSide(hand.points, hand.handedness);
  if (hand.world.length >= 21) return roundView(ringView(hand.world, finger, side, hand.mirror));
  return side === 'back' ? DEFAULT_RING_VIEW : PALM_RING_VIEW;
}

/** Diamètre intérieur d'une bague de taille 54 (France), si le modèle n'en donne pas : 54 ÷ π. */
const DEFAULT_INNER_MM = 17.19;

/** Copie du dessin du bijou passée par la matrice de couleur de `lookMatrix` (comme `feColorMatrix` à l'écran). */
function gradeCanvas(src: HTMLCanvasElement, matrix: string): HTMLCanvasElement {
  const m = matrix.split(' ').map(Number);
  const c = document.createElement('canvas');
  c.width = src.width;
  c.height = src.height;
  const ctx = c.getContext('2d');
  if (!ctx) return src;
  ctx.drawImage(src, 0, 0);
  const img = ctx.getImageData(0, 0, c.width, c.height);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3];
    if (a === 0) continue;
    // Couleurs prémultipliées par l'opacité, comme `feColorMatrix` (espace sRGB, `color-interpolation-filters`).
    const r = d[i] / 255;
    const g = d[i + 1] / 255;
    const b = d[i + 2] / 255;
    const al = a / 255;
    for (let k = 0; k < 3; k++) {
      const row = k * 5;
      const v = m[row] * r + m[row + 1] * g + m[row + 2] * b + m[row + 4] * al;
      d[i + k] = Math.max(0, Math.min(255, Math.round(v * 255)));
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

/** Silhouette noire du dessin du bijou (fond transparent), source de son ombre sur le doigt. */
function silhouetteOf(src: HTMLCanvasElement, out: { current: HTMLCanvasElement | null }): HTMLCanvasElement | null {
  const c = (out.current ??= document.createElement('canvas'));
  c.width = src.width;
  c.height = src.height;
  const ctx = c.getContext('2d');
  if (!ctx || !src.width) return null;
  ctx.clearRect(0, 0, c.width, c.height);
  ctx.drawImage(src, 0, 0);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.globalCompositeOperation = 'source-over';
  return c;
}

/**
 * Ombre de la bague sur le doigt, dans le canevas `shade` (sous la bague, à la taille du cadre). Deux ombres de la silhouette :
 * une courte et dense au ras de l'anneau (le métal touche la peau), une plus douce, poussée vers le flanc sombre du doigt (côté
 * opposé à la lumière de la photo). Elles ne tombent que sur le doigt (`outline`) : à côté, l'anneau est loin du fond.
 * `shadowBlur` plutôt que `filter` : il est connu de tous les navigateurs et ne suit pas la mise à l'échelle.
 */
function drawShade(
  canvas: HTMLCanvasElement,
  frame: { w: number; h: number },
  sil: HTMLCanvasElement | null,
  layer: { origin: Point; dx: number; dy: number; rotate: number; scale: number } | null,
  placement: Placement | null,
  outline: Point[] | null,
  shadeSide: number,
) {
  const dpr = typeof window !== 'undefined' ? Math.min(3, window.devicePixelRatio || 1) : 1;
  const W = Math.round(frame.w * dpr);
  const H = Math.round(frame.h * dpr);
  if (canvas.width !== W) canvas.width = W;
  if (canvas.height !== H) canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, W, H);
  if (!sil || !layer || !placement || !outline || outline.length < 3 || !sil.width) return;
  ctx.save();
  ctx.scale(dpr, dpr);
  ctx.beginPath();
  outline.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
  ctx.closePath();
  ctx.clip();
  const w = placement.width;
  const a = (placement.angle * Math.PI) / 180;
  // En travers du doigt (vers le flanc sombre) et un peu vers le poignet, en pixels du cadre.
  const across = { x: -Math.sin(a), y: Math.cos(a) };
  const along = { x: Math.cos(a), y: Math.sin(a) };
  // Hors du cadre visible : seule l'ombre (décalée d'autant) est dessinée dans le cadre.
  const far = frame.w + frame.h + 100;
  const layerMatrix = new DOMMatrix()
    .translate(layer.origin.x + layer.dx, layer.origin.y + layer.dy)
    .rotate(layer.rotate)
    .scale(layer.scale)
    .translate(-layer.origin.x, -layer.origin.y);
  const pass = (blur: number, alpha: number, off: number) => {
    ctx.save();
    ctx.setTransform(new DOMMatrix().scale(dpr).translate(-far, 0).multiply(layerMatrix));
    ctx.shadowColor = `rgba(45, 22, 12, ${alpha})`;
    ctx.shadowBlur = blur * dpr;
    ctx.shadowOffsetX = (far + (across.x * shadeSide + along.x * 0.3) * off) * dpr;
    ctx.shadowOffsetY = (across.y * shadeSide + along.y * 0.3) * off * dpr;
    ctx.drawImage(sil, 0, 0, frame.w, frame.h);
    ctx.restore();
  };
  pass(Math.max(1, 0.03 * w), 0.55, 0.01 * w);
  pass(Math.max(2, 0.09 * w), 0.3, 0.06 * w);
  ctx.restore();
}

/**
 * Dessine la photo (entière, `contain`) ou l'image de la caméra (rognée, `cover`) puis, par-dessus, le dessin du bijou avec la transformation
 * de sa couche (`jewelTransform`). `frame` : taille du cadre en pixels CSS ; l'image produite a la définition du canevas 3D.
 */
export function compose(
  out: HTMLCanvasElement,
  media: CanvasImageSource,
  mediaSize: { w: number; h: number },
  frame: { width: number; height: number },
  mirror: boolean,
  fit: Fit,
  jewel: HTMLCanvasElement | null,
  layer: { origin: Point; dx: number; dy: number; rotate: number; scale: number } | null,
  shade: HTMLCanvasElement | null = null,
  finish: { matrix: string; blurPx: number } | null = null,
) {
  const ratio = jewel && jewel.width > 0 ? jewel.width / frame.width : 2;
  out.width = Math.round(frame.width * ratio);
  out.height = Math.round(frame.height * ratio);
  const ctx = out.getContext('2d');
  if (!ctx) return;
  ctx.fillStyle = '#14120e';
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.save();
  ctx.scale(ratio, ratio);
  const k = fitScale(mediaSize, { w: frame.width, h: frame.height }, fit);
  const dw = mediaSize.w * k;
  const dh = mediaSize.h * k;
  ctx.save();
  ctx.translate(frame.width / 2, frame.height / 2);
  if (mirror) ctx.scale(-1, 1);
  ctx.drawImage(media, -dw / 2, -dh / 2, dw, dh);
  ctx.restore();
  // Ombre de la bague sur le doigt, dessinée comme à l'écran (`drawShade`), dans le cadre.
  if (shade && shade.width > 0) ctx.drawImage(shade, 0, 0, frame.width, frame.height);
  if (jewel) {
    ctx.imageSmoothingQuality = 'high';
    const graded = finish ? gradeCanvas(jewel, finish.matrix) : jewel;
    if (layer) {
      // Même ordre que la transformation CSS : origine, translation, rotation, échelle, retour de l'origine.
      ctx.translate(layer.origin.x + layer.dx, layer.origin.y + layer.dy);
      ctx.rotate((layer.rotate * Math.PI) / 180);
      ctx.scale(layer.scale, layer.scale);
      ctx.translate(-layer.origin.x, -layer.origin.y);
    }
    // Finesse de la photo, comme à l'écran (filtre `#tryon-look`) ; navigateurs sans `filter` de canevas : sans flou.
    if (finish && finish.blurPx > 0 && 'filter' in ctx) ctx.filter = `blur(${finish.blurPx / (layer?.scale || 1)}px)`;
    ctx.drawImage(graded, 0, 0, frame.width, frame.height);
  }
  ctx.restore();
}

export function useTryOn({
  innerDiameterMm,
  frameRef,
  jewelRef,
  metricsRef,
  captureRef,
}: {
  innerDiameterMm?: number;
  /** Rendu du bijou à la demande : sa silhouette donne l'ombre sur le doigt. */
  captureRef?: MutableRefObject<CaptureFn | null>;
  /** Cadre de la scène, couche du bijou (enveloppe du canevas 3D) et position de l'anneau dans le dessin 3D (`Viewer`). */
  frameRef: MutableRefObject<HTMLDivElement | null>;
  jewelRef: MutableRefObject<HTMLDivElement | null>;
  metricsRef: MutableRefObject<MetricsFn | null>;
}) {
  const [active, setActiveState] = useState(false);
  const [source, setSource] = useState<Source>(null);
  const [exposure, setExposure] = useState(1);
  const [cameraError, setCameraError] = useState(false);
  const [finger, setFingerState] = useState<Finger>('ring');
  /**
   * Pose que l'essayage ne sait pas montrer juste (`poseProblem` : doigt plié, de profil, vers l'objectif, paume, bords cachés) :
   * la bague n'est pas montrée, le message dit comment reprendre la photo ; « Afficher quand même » (`forced`) la montre.
   */
  const [problem, setProblem] = useState<PoseProblem | null>(null);
  const [forced, setForcedState] = useState(false);
  const [status, setStatus] = useState<DetectStatus>('idle');
  const [adjust, setAdjustState] = useState<Adjust>(NO_ADJUST);
  /**
   * D'où l'objectif voit la bague (repère du modèle, `ringView`) : la 3D est dessinée sous le même angle que le doigt (du dessus,
   * de biais, du dessous sur la paume). Arrondie (`roundView`) : un tremblement de la détection ne redessine pas la 3D.
   */
  const [view, setViewState] = useState<Vec3>(DEFAULT_RING_VIEW);
  const setView = useCallback((v: Vec3) => setViewState((prev) => (prev[0] === v[0] && prev[1] === v[1] && prev[2] === v[2] ? prev : v)), []);
  const side: HandSide = sideOfView(view);
  const mediaRef = useRef<HTMLImageElement | HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const pixelCanvas = useRef<HTMLCanvasElement | null>(null);
  /** Valeurs lues à chaque image (caméra) : gardées hors de l'état React, pour ne pas redessiner la page 30 fois par seconde. */
  const live = useRef({
    hand: null as FoundHand | null,
    base: null as Placement | null,
    adjust: NO_ADJUST,
    finger: 'ring' as Finger,
    /** Les deux bords du doigt ont été trouvés (`settleOnFinger`). */
    edges: false,
    /** Bijou caché : pose que l'essayage ne sait pas montrer (`problem`), sans « Afficher quand même ». */
    hidden: false,
    layer: null as ReturnType<typeof layerOf>,
    /** Contour du doigt autour de la bague (pixels du cadre) et lumière de la photo (`look.ts`). */
    outline: null as Point[] | null,
    look: null as PhotoLook | null,
    /** Finesse de la photo : flou du bijou, en pixels du cadre. */
    blurPx: 0,
  });
  /** Lumière de la photo, pour la matrice de couleur du bijou (`TryOnBackdrop`). */
  const [look, setLook] = useState<PhotoLook | null>(null);
  const shadeRef = useRef<HTMLCanvasElement | null>(null);
  const blurRef = useRef<SVGFEGaussianBlurElement | null>(null);
  const silhouette = useRef<HTMLCanvasElement | null>(null);
  const innerMm = innerDiameterMm ?? DEFAULT_INNER_MM;

  /** Pose de base : la main trouvée, sinon le centre du cadre. */
  const baseOf = useCallback(
    (hand: FoundHand | null, f: Finger): Placement | null => {
      const el = frameRef.current;
      const frame = el ? { w: el.clientWidth, h: el.clientHeight } : null;
      if (!frame || !frame.w || !frame.h) return null;
      if (hand) {
        const pts = hand.points.map((p) => imageToFrame(p, hand.image, frame, hand.mirror, hand.fit));
        const p = ringOnFinger(pts, f, handSide(hand.points, hand.handedness));
        if (!p) return defaultPlacement(frame);
        if (!hand.pixels) {
          live.current.edges = true;
          return p;
        }
        const settled = settleOnFinger(frameSampler(hand.pixels, hand.image, frame, hand.mirror, hand.fit), p);
        live.current.edges = settled.edges;
        return settled.placement;
      }
      return defaultPlacement(frame);
    },
    [frameRef],
  );

  /**
   * La main à garder : celle dont le doigt choisi est dans le cadre (la photo est rognée pour le remplir), puis la plus grande
   * (en général la plus proche, celle qu'on montre).
   */
  const pickHand = useCallback(
    (list: Hand[], image: { w: number; h: number }, mirror: boolean, fit: Fit): FoundHand | null => {
      const el = frameRef.current;
      if (!el || list.length === 0) return null;
      const frame = { w: el.clientWidth, h: el.clientHeight };
      let best: FoundHand | null = null;
      let bestScore = -Infinity;
      for (const h of list) {
        const found = { points: h.points, world: h.world, image, mirror, fit, handedness: h.handedness };
        const pts = h.points.map((p) => imageToFrame(p, image, frame, mirror, fit));
        const p = ringOnFinger(pts, live.current.finger);
        if (!p) continue;
        const inside = p.x >= 0 && p.y >= 0 && p.x <= frame.w && p.y <= frame.h;
        const score = (inside ? 1e6 : 0) + Math.hypot(pts[0].x - pts[9].x, pts[0].y - pts[9].y);
        if (score > bestScore) {
          bestScore = score;
          best = found;
        }
      }
      return best;
    },
    [frameRef],
  );

  function layerOf(p: Placement | null) {
    const m = metricsRef.current?.();
    if (!p || !m) return null;
    const t = jewelTransform(p, m, (innerMm * m.pxPerMm) / INNER_OF_VISIBLE);
    return { ...t, origin: { x: m.x, y: m.y }, dx: p.x - m.x, dy: p.y - m.y, placement: p };
  }

  /** Écrit la transformation de la couche du bijou (sans passer par React). */
  const apply = useCallback(() => {
    const el = jewelRef.current;
    const st = live.current;
    if (!el) return;
    const shown = st.base ? adjusted(st.base, st.adjust) : null;
    const layer = layerOf(shown);
    st.layer = layer;
    el.style.transformOrigin = layer ? layer.transformOrigin : '';
    el.style.transform = layer ? layer.transform : '';
    if (layer) el.style.setProperty('--tryon-scale', String(layer.scale));
    else el.style.removeProperty('--tryon-scale');
    if (layer)
      el.dataset.placement = `${Math.round(layer.placement.x)},${Math.round(layer.placement.y)},${Math.round(layer.placement.width * 10) / 10},${Math.round(layer.placement.angle)}`;
    else delete el.dataset.placement;
    // Le flou s'applique au dessin avant sa mise à l'échelle : divisé par l'échelle de la couche.
    blurRef.current?.setAttribute('stdDeviation', String(layer && st.blurPx > 0 ? st.blurPx / layer.scale : 0));
    const f = frameRef.current;
    if (shadeRef.current && f)
      drawShade(
        shadeRef.current,
        { w: f.clientWidth, h: f.clientHeight },
        silhouette.current,
        st.hidden ? null : layer,
        shown,
        st.outline,
        st.look?.shade ?? 0,
      );
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `layerOf` ne lit que des références et `innerMm`
  }, [innerMm]);

  const setBase = useCallback(
    (hand: FoundHand | null, smoothK = 1) => {
      const st = live.current;
      st.hand = hand;
      if (hand) setView(viewOf(hand, st.finger));
      const next = baseOf(hand, st.finger);
      // Points en pixels de l'image (MediaPipe les donne de 0 à 1 sur chaque axe : les longueurs seraient faussées sur une image large).
      const px = hand ? hand.points.map((q) => ({ x: q.x * hand.image.w, y: q.y * hand.image.h })) : null;
      setProblem(hand && px ? poseProblem(px, st.finger, handSide(hand.points, hand.handedness), st.edges, hand.world) : null);
      st.base = next && smoothK < 1 ? smooth(st.base, next, smoothK) : next;
      const f = frameRef.current;
      if (hand && hand.pixels && st.base && f) {
        const frame = { w: f.clientWidth, h: f.clientHeight };
        const sample = frameSampler(hand.pixels, hand.image, frame, hand.mirror, hand.fit);
        st.outline = fingerOutline(sample, st.base);
        st.look = photoLook(sample, st.base, frame);
        // Un pixel de la photo vaut `k` pixels du cadre : le bijou est adouci d'autant (de 0,25 à 0,6 px : au-delà, la bague devenait une tache).
        st.blurPx = Math.min(0.6, Math.max(0.25, 0.3 * fitScale(hand.image, frame, hand.fit)));
        if (smoothK === 1) setLook(st.look);
      } else {
        st.outline = null;
        st.look = null;
        st.blurPx = 0;
        if (smoothK === 1) setLook(null);
      }
      apply();
    },
    [baseOf, apply, setView, frameRef, setLook],
  );

  /** Relit le dessin du bijou (après un changement de vue ou de modèle) pour la silhouette de son ombre, puis redessine. */
  const snapJewel = useCallback(() => {
    const c = captureRef?.current?.();
    if (c) silhouetteOf(c, silhouette);
    apply();
  }, [captureRef, apply]);

  const setAdjust = useCallback(
    (f: (a: Adjust) => Adjust) => {
      const a = f(live.current.adjust);
      live.current.adjust = a;
      setAdjustState(a);
      apply();
    },
    [apply],
  );
  const setFinger = useCallback(
    (f: Finger) => {
      live.current.finger = f;
      live.current.adjust = NO_ADJUST;
      setAdjustState(NO_ADJUST);
      setForcedState(false);
      setFingerState(f);
      setBase(live.current.hand);
    },
    [setBase],
  );
  const replace = useCallback(() => setAdjust(() => NO_ADJUST), [setAdjust]);
  const setForced = useCallback((on: boolean) => setForcedState(on), []);
  const hidden = status === 'found' && problem !== null && !forced;
  useEffect(() => {
    live.current.hidden = hidden;
    apply();
  }, [hidden, apply]);

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((tr) => tr.stop());
    streamRef.current = null;
  }, []);
  useEffect(
    () => () => {
      if (source?.kind === 'photo') URL.revokeObjectURL(source.url);
    },
    [source],
  );
  useEffect(() => stopCamera, [stopCamera]);

  const resetPose = useCallback(() => {
    live.current.adjust = NO_ADJUST;
    live.current.hand = null;
    live.current.base = null;
    setAdjustState(NO_ADJUST);
    setForcedState(false);
    setProblem(null);
    setView(DEFAULT_RING_VIEW);
  }, [setView]);
  const choosePhoto = useCallback(
    (file: File) => {
      stopCamera();
      setCameraError(false);
      resetPose();
      setStatus('searching');
      setSource({ kind: 'photo', url: URL.createObjectURL(file) });
    },
    [stopCamera, resetPose],
  );
  const startCamera = useCallback(
    async (facing: 'user' | 'environment') => {
      stopCamera();
      setCameraError(false);
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        streamRef.current = stream;
        resetPose();
        setStatus('searching');
        setSource({ kind: 'camera', facing });
      } catch {
        setCameraError(true);
      }
    },
    [stopCamera, resetPose],
  );
  const setActive = useCallback((on: boolean) => {
    setActiveState(on);
    // Téléchargement du modèle de la main pendant que le visiteur choisit sa photo.
    if (on) preloadHandDetector();
  }, []);
  const close = useCallback(() => {
    stopCamera();
    setSource(null);
    setActiveState(false);
    setExposure(1);
    setLook(null);
    live.current.look = null;
    live.current.outline = null;
    setStatus('idle');
    resetPose();
    const el = jewelRef.current;
    if (el) {
      el.style.transform = '';
      el.style.transformOrigin = '';
      delete el.dataset.placement;
    }
  }, [stopCamera, jewelRef, resetPose, setLook]);

  // Avant toute photo, et sur une nouvelle source : la bague au centre, à la taille d'un doigt.
  useEffect(() => {
    if (active) setBase(live.current.hand);
  }, [active, source, setBase]);

  // Photo : une détection quand l'image est chargée.
  const detectPhoto = useCallback(
    async (img: HTMLImageElement) => {
      setStatus('searching');
      try {
        const found = pickHand(await detectHandsInImage(img), { w: img.naturalWidth, h: img.naturalHeight }, false, 'contain');
        if (mediaRef.current !== img) return;
        const hand = found && { ...found, pixels: readPixels(img, img.naturalWidth, img.naturalHeight, pixelCanvas) };
        setBase(hand);
        // Exposition du bijou accordée à la photo ; le visiteur la corrige avec « Lumière du bijou ».
        setExposure(live.current.look?.exposure ?? 1);
        setStatus(hand ? 'found' : 'none');
      } catch {
        if (mediaRef.current === img) setStatus('error');
      }
    },
    [setBase, pickHand],
  );

  // Caméra : une détection par image de la vidéo, lissée ; arrêtée avec la caméra.
  useEffect(() => {
    if (!active || source?.kind !== 'camera') return;
    let stop = false;
    let raf = 0;
    let lastTime = -1;
    let misses = 0;
    let current: DetectStatus = 'searching';
    const report = (s: DetectStatus) => {
      if (s !== current) {
        current = s;
        setStatus(s);
      }
    };
    const tick = async () => {
      if (stop) return;
      const v = mediaRef.current;
      if (v instanceof HTMLVideoElement && v.readyState >= 2 && v.currentTime !== lastTime && v.videoWidth) {
        lastTime = v.currentTime;
        try {
          const found = pickHand(await detectHandsInVideo(v, performance.now()), { w: v.videoWidth, h: v.videoHeight }, source.facing === 'user', 'cover');
          if (stop) return;
          const hand = found && { ...found, pixels: readPixels(v, v.videoWidth, v.videoHeight, pixelCanvas) };
          if (hand) {
            misses = 0;
            setBase(hand, 0.5);
            report('found');
          } else if (++misses > 15) {
            // Une demi-seconde sans main : la bague revient au centre, plutôt que de rester en l'air sur l'image.
            setBase(null);
            report('none');
          }
        } catch {
          report('error');
          return;
        }
      }
      raf = requestAnimationFrame(() => void tick());
    };
    raf = requestAnimationFrame(() => void tick());
    return () => {
      stop = true;
      cancelAnimationFrame(raf);
    };
  }, [active, source, setBase, pickHand]);

  // Dos ou paume : la 3D change de vue, et le centre de l'anneau de place dans son dessin ; la pose est réécrite une fois la
  // scène 3D mise à jour (elle a son propre rendu React, une image plus tard).
  // La silhouette du bijou (ombre) est relue plusieurs fois : la caméra de la 3D rejoint la nouvelle vue en quelques images.
  useEffect(() => {
    if (!active) return;
    const id = requestAnimationFrame(() => snapJewel());
    const timers = [250, 700, 1500].map((ms) => setTimeout(snapJewel, ms));
    return () => {
      cancelAnimationFrame(id);
      timers.forEach(clearTimeout);
    };
  }, [view, active, status, exposure, snapJewel]);

  // Le cadre change de taille (rotation du téléphone, barre de l'essayage) : la pose est recalculée.
  useEffect(() => {
    const f = frameRef.current;
    if (!active || !f) return;
    // À l'image suivante : la hauteur de la barre (`--tryon-bar-h`) change le cadre pendant la même passe d'observation, et
    // WebKit signale alors une boucle d'observation (« ResizeObserver loop completed with undelivered notifications »).
    let id = 0;
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(id);
      id = requestAnimationFrame(() => setBase(live.current.hand));
    });
    ro.observe(f);
    return () => {
      ro.disconnect();
      cancelAnimationFrame(id);
    };
  }, [active, setBase, frameRef]);

  return {
    active,
    setActive,
    source,
    exposure,
    setExposure,
    cameraError,
    choosePhoto,
    startCamera,
    close,
    mediaRef,
    streamRef,
    frameRef,
    finger,
    setFinger,
    status,
    problem,
    forced,
    setForced,
    hidden,
    side,
    view,
    adjust,
    setAdjust,
    replace,
    detectPhoto,
    apply,
    live,
    look,
    shadeRef,
    blurRef,
  };
}
export type TryOn = ReturnType<typeof useTryOn>;

/** Photo ou image de la caméra, sous la 3D (dans le cadre de la scène, avant le canevas). */
export function TryOnBackdrop({ tryOn, alt }: { tryOn: TryOn; alt: string }) {
  const { source, mediaRef, streamRef, detectPhoto } = tryOn;
  const videoRef = useCallback(
    (v: HTMLVideoElement | null) => {
      mediaRef.current = v;
      if (v && streamRef.current && v.srcObject !== streamRef.current) {
        v.srcObject = streamRef.current;
        void v.play().catch(() => {});
      }
    },
    [mediaRef, streamRef],
  );
  if (!source) return null;
  const mirror = source.kind === 'camera' && source.facing === 'user';
  const { look, shadeRef, blurRef } = tryOn;
  return (
    <div className={styles.backdrop} data-testid="tryon-backdrop">
      {/* Accord du bijou à la photo (`look.ts`) : dominante, contraste et saturation de la photo, puis sa finesse (flou). Appliqué
          au canevas 3D par `.jewel[data-side] canvas`. */}
      <svg width="0" height="0" className={styles.defs} aria-hidden="true" focusable="false">
        <filter id="tryon-look" colorInterpolationFilters="sRGB" x="-5%" y="-5%" width="110%" height="110%">
          <feColorMatrix type="matrix" values={lookMatrix(look?.gains ?? [1, 1, 1])} />
          <feGaussianBlur ref={blurRef} stdDeviation="0" />
        </filter>
      </svg>
      {source.kind === 'photo' ? (
        // eslint-disable-next-line @next/next/no-img-element -- photo locale du visiteur (adresse blob:), jamais envoyée
        <img
          ref={(img) => {
            mediaRef.current = img;
          }}
          src={source.url}
          alt={alt}
          className={`${styles.media} ${styles.contain}`}
          draggable={false}
          onLoad={(e) => void detectPhoto(e.currentTarget)}
        />
      ) : (
        <video
          key={source.facing}
          ref={videoRef}
          className={styles.media}
          style={mirror ? { transform: 'scaleX(-1)' } : undefined}
          autoPlay
          muted
          playsInline
          aria-label={alt}
        />
      )}
      <canvas ref={shadeRef} className={styles.shade} data-testid="tryon-shade" aria-hidden="true" />
    </div>
  );
}

/** Calque des gestes sur la bague, au-dessus de la 3D : glisser, pincer, tourner à deux doigts, molette, clavier. */
export function TryOnGestures({ tryOn, label }: { tryOn: TryOn; label: string }) {
  const { setAdjust, live, replace } = tryOn;
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const base = () => live.current.base;
  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const map = pointers.current;
    const prev = map.get(e.pointerId);
    const b = base();
    if (!prev || !b) return;
    const next = { x: e.clientX, y: e.clientY };
    if (map.size === 1) {
      setAdjust((a) => dragBy(a, b, next.x - prev.x, next.y - prev.y));
    } else if (map.size === 2) {
      const other = [...map.entries()].find(([id]) => id !== e.pointerId)![1];
      const d0 = Math.hypot(prev.x - other.x, prev.y - other.y);
      const d1 = Math.hypot(next.x - other.x, next.y - other.y);
      const a0 = Math.atan2(prev.y - other.y, prev.x - other.x);
      const a1 = Math.atan2(next.y - other.y, next.x - other.x);
      // Le milieu des deux doigts suit la moitié du déplacement du doigt qui bouge.
      setAdjust((a) => pinchBy(dragBy(a, b, (next.x - prev.x) / 2, (next.y - prev.y) / 2), d0 > 0 ? d1 / d0 : 1, ((a1 - a0) * 180) / Math.PI));
    }
    map.set(e.pointerId, next);
  };
  const onUp = (e: PointerEvent<HTMLDivElement>) => {
    pointers.current.delete(e.pointerId);
  };
  const onWheel = (e: WheelEvent<HTMLDivElement>) => setAdjust((a) => pinchBy(a, Math.exp(-e.deltaY * 0.0015), 0));
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const b = base();
    if (!b) return;
    const step = e.shiftKey ? 20 : 4;
    const moves: Partial<Record<string, (a: Adjust) => Adjust>> = {
      ArrowLeft: (a) => dragBy(a, b, -step, 0),
      ArrowRight: (a) => dragBy(a, b, step, 0),
      ArrowUp: (a) => dragBy(a, b, 0, -step),
      ArrowDown: (a) => dragBy(a, b, 0, step),
      '+': (a) => pinchBy(a, 1.05, 0),
      '=': (a) => pinchBy(a, 1.05, 0),
      '-': (a) => pinchBy(a, 1 / 1.05, 0),
      '[': (a) => pinchBy(a, 1, -5),
      ']': (a) => pinchBy(a, 1, 5),
    };
    if (e.key === '0') {
      e.preventDefault();
      replace();
      return;
    }
    const f = moves[e.key];
    if (!f) return;
    e.preventDefault();
    setAdjust(f);
  };
  return (
    <div
      className={styles.gestures}
      role="application"
      aria-label={label}
      tabIndex={0}
      data-testid="tryon-gestures"
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onWheel={onWheel}
      onKeyDown={onKeyDown}
    />
  );
}

/** Barre de l'essayage (bas de la scène) : source, doigt, réglages, enregistrement, fermeture. */
export function TryOnBar({
  tryOn,
  t,
  captureRef,
  fileName,
  onClose,
}: {
  onClose?: () => void;
  tryOn: TryOn;
  t: TryOnTexts;
  captureRef: MutableRefObject<CaptureFn | null>;
  fileName: string;
}) {
  const {
    source,
    exposure,
    setExposure,
    cameraError,
    choosePhoto,
    startCamera,
    close,
    mediaRef,
    frameRef,
    finger,
    setFinger,
    status,
    problem,
    forced,
    setForced,
    hidden,
    adjust,
    setAdjust,
    replace,
    live,
  } = tryOn;
  const fileRef = useRef<HTMLInputElement | null>(null);
  const barRef = useRef<HTMLDivElement | null>(null);
  const [saved, setSaved] = useState('');
  // Le cadre de la photo s'arrête au-dessus de la barre (`--tryon-bar-h` sur la scène) : la bague n'est jamais cachée par elle,
  // et l'image enregistrée est exactement ce qui est visible.
  useEffect(() => {
    const zone = barRef.current?.parentElement;
    const stage = barRef.current?.closest('section');
    if (!zone || !stage) return;
    let id = 0;
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(id);
      id = requestAnimationFrame(() => stage.style.setProperty('--tryon-bar-h', `${zone.offsetHeight}px`));
    });
    ro.observe(zone);
    return () => {
      ro.disconnect();
      cancelAnimationFrame(id);
      stage.style.removeProperty('--tryon-bar-h');
    };
  }, []);
  const canCamera = typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;

  const save = () => {
    const media = mediaRef.current;
    const frame = frameRef.current;
    if (!media || !frame || !source) return;
    const size = media instanceof HTMLVideoElement ? { w: media.videoWidth, h: media.videoHeight } : { w: media.naturalWidth, h: media.naturalHeight };
    if (!size.w || !size.h) return;
    const out = document.createElement('canvas');
    const mirror = source.kind === 'camera' && source.facing === 'user';
    compose(
      out,
      media,
      size,
      { width: frame.clientWidth, height: frame.clientHeight },
      mirror,
      source.kind === 'photo' ? 'contain' : 'cover',
      captureRef.current?.() ?? null,
      live.current.layer,
      tryOn.shadeRef.current,
      { matrix: lookMatrix(live.current.look?.gains ?? [1, 1, 1]), blurPx: live.current.blurPx },
    );
    out.toBlob(
      (blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 10_000);
        setSaved(t.saved);
      },
      'image/jpeg',
      0.92,
    );
  };

  const message = cameraError
    ? t.cameraError
    : !source
      ? t.intro
      : status === 'searching'
        ? t.searching
        : status === 'found'
          ? problem
            ? forced
              ? t.foundApprox
              : t.pose[problem]
            : t.found
          : status === 'error'
            ? t.detectError
            : t.notFound;
  const moved = adjust.u !== 0 || adjust.v !== 0 || adjust.scale !== 1 || adjust.rotate !== 0;

  return (
    <div className={styles.bar} data-testid="tryon-bar" ref={barRef}>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="visually-hidden"
        tabIndex={-1}
        aria-hidden="true"
        data-testid="tryon-file"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) choosePhoto(f);
          e.target.value = '';
        }}
      />
      <div className={styles.row}>
        <button type="button" className={`${styles.button} ${source ? '' : styles.primary}`} onClick={() => fileRef.current?.click()}>
          {source?.kind === 'photo' ? t.otherPhoto : t.choosePhoto}
        </button>
        {canCamera && (
          <button
            type="button"
            className={styles.button}
            onClick={() => void startCamera(source?.kind === 'camera' && source.facing === 'environment' ? 'user' : 'environment')}
          >
            {source?.kind === 'camera' ? t.switchCamera : t.camera}
          </button>
        )}
      </div>
      {/* L'état de la détection est annoncé (lecteurs d'écran) : il dit où est la bague et quoi faire. */}
      <p
        className={styles.help}
        role="status"
        data-testid="tryon-status"
        data-status={source ? status : 'idle'}
        data-problem={source && status === 'found' && problem ? problem : undefined}
      >
        {message}
      </p>
      {source && status === 'found' && problem && (
        <div className={styles.row}>
          <button type="button" className={styles.button} onClick={() => setForced(!forced)} aria-pressed={forced} data-testid="tryon-force">
            {t.showAnyway}
          </button>
        </div>
      )}
      {source && (
        <>
          <div className={styles.segmented} role="group" aria-label={t.fingerLabel}>
            {FINGERS.map((f) => (
              <button key={f} type="button" className={styles.segment} aria-pressed={finger === f} onClick={() => setFinger(f)}>
                {t.fingers[f]}
              </button>
            ))}
          </div>
          <div className={styles.row}>
            <label className={styles.slider}>
              <span>{t.size}</span>
              <input
                type="range"
                min={0.5}
                max={2}
                step={0.02}
                value={Math.min(2, Math.max(0.5, adjust.scale))}
                onChange={(e) => setAdjust((a) => ({ ...a, scale: Number(e.target.value) }))}
              />
            </label>
            <label className={styles.slider}>
              <span>{t.light}</span>
              <input type="range" min={0.5} max={1.6} step={0.05} value={exposure} onChange={(e) => setExposure(Number(e.target.value))} />
            </label>
          </div>
        </>
      )}
      <div className={styles.row}>
        {source && moved && (
          <button type="button" className={styles.button} onClick={replace} data-testid="tryon-replace">
            {t.replace}
          </button>
        )}
        {source && (
          <button type="button" className={`${styles.button} ${styles.primary}`} onClick={save} disabled={hidden} data-testid="tryon-save">
            {t.save}
          </button>
        )}
        <button
          type="button"
          className={styles.button}
          onClick={() => {
            close();
            onClose?.();
          }}
        >
          {t.close}
        </button>
      </div>
      <p className="visually-hidden" role="status">
        {saved}
      </p>
      <p className={styles.privacy}>{t.privacy}</p>
    </div>
  );
}
