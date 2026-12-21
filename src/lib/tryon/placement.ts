/**
 * Essayage sur photo : où poser la bague sur une main détectée (points de la main de MediaPipe Hand Landmarker, 21 points :
 * poignet 0 ; pouce 1-4 ; index 5-8 ; majeur 9-12 ; annulaire 13-16 ; auriculaire 17-20 ; dans chaque doigt, l'articulation
 * de la base (métacarpo-phalangienne) d'abord, puis la suivante).
 *
 * Fonctions pures, sans navigateur : testées dans `tests/unit/tryon-placement.test.ts`.
 */

export type Point = { x: number; y: number };
export type Finger = 'index' | 'middle' | 'ring' | 'pinky';
export const FINGERS: Finger[] = ['index', 'middle', 'ring', 'pinky'];

/**
 * Pose de la bague dans le cadre de la scène, en pixels CSS : centre de l'anneau, largeur du doigt (le diamètre intérieur de
 * l'anneau doit lui être égal) et direction du doigt, de sa base vers son bout, en degrés (0 = vers la droite, 90 = vers le bas).
 */
export type Placement = { x: number; y: number; width: number; angle: number };

/** Base et deuxième articulation de chaque doigt ; doigts voisins pour estimer la largeur. */
const JOINTS: Record<Finger, { base: number; next: number; neighbours: number[] }> = {
  index: { base: 5, next: 6, neighbours: [9] },
  middle: { base: 9, next: 10, neighbours: [5, 13] },
  ring: { base: 13, next: 14, neighbours: [9, 17] },
  pinky: { base: 17, next: 18, neighbours: [13] },
};

/**
 * Une bague se porte au milieu de la première phalange, juste au-dessus de la palmure. Le point de la base (MediaPipe) est au
 * centre de l'articulation, sous la palmure : réglé sur les photos d'essai, à 0,4 l'anneau mordait sur le dos de la main.
 */
export const ALONG_PHALANX = 0.47;
/**
 * Largeur du doigt rapportée à l'écart entre sa base et celle d'un doigt voisin. Les points de MediaPipe sont au milieu des
 * articulations : l'écart entre deux bases vaut à peu près la largeur d'une articulation, plus large que la phalange (environ
 * 0,8 d'après les mesures anatomiques courantes ; l'auriculaire, plus fin, 0,7).
 */
const WIDTH_RATIO: Record<Finger, number> = { index: 0.78, middle: 0.78, ring: 0.76, pinky: 0.68 };

/** Pose de la bague sur un doigt, dans le repère des points donnés (pixels de l'image ou du cadre). */
export function ringOnFinger(landmarks: Point[], finger: Finger): Placement | null {
  const j = JOINTS[finger];
  const base = landmarks[j.base];
  const next = landmarks[j.next];
  if (!base || !next) return null;
  const dx = next.x - base.x;
  const dy = next.y - base.y;
  if (Math.hypot(dx, dy) < 1e-6) return null;
  const gaps = j.neighbours.map((n) => landmarks[n]).filter(Boolean).map((p) => Math.hypot(p.x - base.x, p.y - base.y));
  if (gaps.length === 0) return null;
  const gap = gaps.reduce((a, b) => a + b, 0) / gaps.length;
  return {
    x: base.x + dx * ALONG_PHALANX,
    y: base.y + dy * ALONG_PHALANX,
    width: gap * WIDTH_RATIO[finger],
    angle: (Math.atan2(dy, dx) * 180) / Math.PI,
  };
}

/** Côté de la main tourné vers l'objectif : le dos (la pierre se voit) ou la paume (on voit le dessous de l'anneau). */
export type HandSide = 'back' | 'palm';

/**
 * Côté de la main vu, d'après le sens de rotation poignet → base de l'index → base de l'auriculaire (dans l'image telle que la
 * caméra la donne, sans miroir) et la main (droite ou gauche) donnée par MediaPipe. Relevé sur les photos d'essai : dos d'une
 * main droite et paume d'une main gauche tournent dans le même sens.
 */
export function handSide(points: Point[], handedness: 'Left' | 'Right' | null): HandSide {
  const [a, b, c] = [points[0], points[5], points[17]];
  if (!a || !b || !c || !handedness) return 'back';
  const cross = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  return (handedness === 'Right') === cross > 0 ? 'back' : 'palm';
}

/**
 * Comment l'image remplit le cadre : la photo du visiteur est montrée entière (`contain`, bandes sombres autour) ; l'image de la
 * caméra remplit le cadre (`cover`, rognée), comme dans l'appareil photo du téléphone.
 */
export type Fit = 'cover' | 'contain';
export const fitScale = (image: { w: number; h: number }, frame: { w: number; h: number }, fit: Fit) =>
  (fit === 'cover' ? Math.max : Math.min)(frame.w / image.w, frame.h / image.h);

/**
 * Point d'une image centrée dans le cadre (`object-fit: cover` ou `contain`), éventuellement en miroir (caméra de face). `p` en
 * coordonnées normalisées de l'image (0 à 1), comme les points de MediaPipe.
 */
export function imageToFrame(p: Point, image: { w: number; h: number }, frame: { w: number; h: number }, mirror = false, fit: Fit = 'cover'): Point {
  const s = fitScale(image, frame, fit);
  const x = mirror ? 1 - p.x : p.x;
  return { x: frame.w / 2 + (x - 0.5) * image.w * s, y: frame.h / 2 + (p.y - 0.5) * image.h * s };
}

/** Rotation ramenée entre −180° et 180°. */
export const wrapDeg = (d: number) => ((((d + 180) % 360) + 360) % 360) - 180;

/**
 * Lissage d'une pose suivie à la caméra : sans lui, la bague tremble de quelques pixels à chaque image. `k` est la part de la
 * nouvelle mesure (1 : aucun lissage). L'angle est lissé par le plus court chemin (de 179° à −179°, deux degrés, pas 358).
 */
export function smooth(prev: Placement | null, next: Placement, k: number): Placement {
  if (!prev) return next;
  // Un saut net (main qui change, autre doigt) n'est pas lissé : la bague irait d'un point à l'autre en glissant sur la photo.
  if (Math.hypot(next.x - prev.x, next.y - prev.y) > prev.width * 2) return next;
  return {
    x: prev.x + (next.x - prev.x) * k,
    y: prev.y + (next.y - prev.y) * k,
    width: prev.width + (next.width - prev.width) * k,
    angle: wrapDeg(prev.angle + wrapDeg(next.angle - prev.angle) * k),
  };
}

/**
 * Transformation CSS de la couche du bijou : le centre de l'anneau tel que la 3D le dessine (`ring`, pixels du cadre) va au
 * point de la pose, l'anneau est tourné dans l'axe du doigt et mis à sa largeur. `innerPx` : diamètre intérieur de l'anneau dans
 * le dessin de la 3D. Dans la vue de l'essayage, l'axe du doigt de la bague est vertical à l'écran (angle −90°).
 */
export function jewelTransform(p: Placement, ring: Point, innerPx: number) {
  const scale = innerPx > 0 ? p.width / innerPx : 1;
  const rotate = wrapDeg(p.angle + 90);
  return {
    transformOrigin: `${ring.x}px ${ring.y}px`,
    transform: `translate(${p.x - ring.x}px, ${p.y - ring.y}px) rotate(${rotate}deg) scale(${scale})`,
    scale,
    rotate,
  };
}

/**
 * Réglage du visiteur, gardé à part de la pose détectée pour suivre la main (caméra) : décalage le long du doigt (`u`) et en
 * travers (`v`), en largeurs de doigt ; facteur de taille ; rotation en degrés. Réglage nul : la pose détectée telle quelle.
 */
export type Adjust = { u: number; v: number; scale: number; rotate: number };
export const NO_ADJUST: Adjust = { u: 0, v: 0, scale: 1, rotate: 0 };
export const ADJUST_SCALE_MIN = 0.3;
export const ADJUST_SCALE_MAX = 4;
const clampScale = (s: number) => Math.min(ADJUST_SCALE_MAX, Math.max(ADJUST_SCALE_MIN, s));

/** Pose affichée : la pose de base (détectée, ou par défaut) corrigée par le réglage du visiteur. */
export function adjusted(base: Placement, a: Adjust): Placement {
  const r = (base.angle * Math.PI) / 180;
  const c = Math.cos(r);
  const s = Math.sin(r);
  return {
    x: base.x + (a.u * c - a.v * s) * base.width,
    y: base.y + (a.u * s + a.v * c) * base.width,
    width: base.width * a.scale,
    angle: wrapDeg(base.angle + a.rotate),
  };
}

/** Glisser de `dx`, `dy` pixels : réglage tel que la bague affichée suive le doigt du visiteur. */
export function dragBy(a: Adjust, base: Placement, dx: number, dy: number): Adjust {
  if (base.width <= 0) return a;
  const r = (base.angle * Math.PI) / 180;
  const c = Math.cos(r);
  const s = Math.sin(r);
  return { ...a, u: a.u + (dx * c + dy * s) / base.width, v: a.v + (-dx * s + dy * c) / base.width };
}

/** Pincer (rapport des écarts entre les deux doigts) et tourner (degrés). */
export function pinchBy(a: Adjust, ratio: number, deg: number): Adjust {
  return { ...a, scale: clampScale(a.scale * ratio), rotate: wrapDeg(a.rotate + deg) };
}

/** Pose par défaut, sans main trouvée : au centre du cadre, doigt vertical, largeur d'un doigt sur une photo de main ordinaire. */
export function defaultPlacement(frame: { w: number; h: number }): Placement {
  return { x: frame.w / 2, y: frame.h / 2, width: Math.min(frame.w, frame.h) * 0.16, angle: -90 };
}
