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
export const ALONG_PHALANX = 0.52;
/**
 * Paume vers l'objectif : le doigt ne commence qu'au pli de sa base, plus haut que la palmure vue de dos ; à 0,47 l'anneau
 * touchait le pli de la paume (capture du propriétaire, 21/12).
 */
export const ALONG_PHALANX_PALM = 0.58;
/**
 * Largeur du doigt rapportée à l'écart entre sa base et celle d'un doigt voisin. Les points de MediaPipe sont au milieu des
 * articulations : l'écart entre deux bases vaut à peu près la largeur d'une articulation, plus large que la phalange (environ
 * 0,8 d'après les mesures anatomiques courantes ; l'auriculaire, plus fin, 0,7).
 */
const WIDTH_RATIO: Record<Finger, number> = { index: 0.78, middle: 0.78, ring: 0.76, pinky: 0.68 };

/** Pose de la bague sur un doigt, dans le repère des points donnés (pixels de l'image ou du cadre). */
export function ringOnFinger(landmarks: Point[], finger: Finger, side: 'back' | 'palm' = 'back'): Placement | null {
  const j = JOINTS[finger];
  const base = landmarks[j.base];
  const next = landmarks[j.next];
  if (!base || !next) return null;
  const dx = next.x - base.x;
  const dy = next.y - base.y;
  if (Math.hypot(dx, dy) < 1e-6) return null;
  const gaps = j.neighbours
    .map((n) => landmarks[n])
    .filter(Boolean)
    .map((p) => Math.hypot(p.x - base.x, p.y - base.y));
  if (gaps.length === 0) return null;
  const gap = gaps.reduce((a, b) => a + b, 0) / gaps.length;
  const along = side === 'palm' ? ALONG_PHALANX_PALM : ALONG_PHALANX;
  return {
    x: base.x + dx * along,
    y: base.y + dy * along,
    width: gap * WIDTH_RATIO[finger],
    angle: (Math.atan2(dy, dx) * 180) / Math.PI,
  };
}

/** Couleur d'un point du cadre (pixels CSS), `null` hors de l'image. */
export type Sampler = (x: number, y: number) => [number, number, number] | null;

/** Bords du doigt en travers de la pose : distance au centre (pixels) du bord gauche (`-1`) ou droit (`1`) à `along` pixels le long du doigt (voir `fitToFingerEdges`). */
export function edgeFinder(sample: Sampler, p: Placement): ((along: number, side: 1 | -1) => number | null) | null {
  const w = p.width;
  if (!(w > 4)) return null;
  const a = (p.angle * Math.PI) / 180;
  const u = { x: Math.cos(a), y: Math.sin(a) };
  const n = { x: -u.y, y: u.x };
  const at = (along: number, across: number) => sample(p.x + u.x * along + n.x * across, p.y + u.y * along + n.y * across);
  const refs = [at(0, 0), at(0.15 * w, 0), at(-0.15 * w, 0)].filter((c) => c !== null);
  if (refs.length === 0) return null;
  const ref = [0, 1, 2].map((k) => refs.reduce((sum, c) => sum + c[k], 0) / refs.length);
  const away = (c: [number, number, number]) => Math.hypot(c[0] - ref[0], c[1] - ref[1], c[2] - ref[2]);
  const step = Math.max(0.5, w / 80);
  // Peau comme celle du centre : même teinte (couleur ramenée à sa luminosité) et luminosité voisine. Distingue un doigt voisin
  // d'un fond.
  const refLum = ref[0] + ref[1] + ref[2];
  const skinLike = (c: [number, number, number]) => {
    const lum = c[0] + c[1] + c[2];
    if (lum < refLum * 0.6 || lum > refLum * 1.6 || refLum <= 0) return false;
    return Math.hypot(c[0] / lum - ref[0] / refLum, c[1] / lum - ref[1] / refLum) < 0.1;
  };
  const edge = (along: number, side: 1 | -1) => {
    const ts: number[] = [];
    const cs: [number, number, number][] = [];
    for (let t = 0.15 * w; t <= 1.05 * w; t += step) {
      const c = at(along, side * t);
      if (!c) break;
      ts.push(t);
      cs.push(c);
    }
    const h = Math.max(1, Math.round(1 / step));
    let best = -1;
    let bestScore = 0;
    for (let i = h; i < cs.length - h; i++) {
      const t = ts[i];
      if (t < 0.3 * w || t > 0.95 * w) continue;
      const [p0, p1] = [cs[i - h], cs[i + h]];
      // Seul compte un saut qui s'éloigne de la peau du centre : le bord intérieur d'un trait d'ombre, pas son bord extérieur.
      if (away(p1) <= away(p0)) continue;
      const g = Math.hypot(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]);
      // Le bord attendu est à une demi-largeur : un pli de la peau plus loin ou plus près pèse moins.
      const prior = 1 - 0.6 * ((t - 0.5 * w) / (0.45 * w)) ** 2;
      const score = g * prior;
      if (g >= 18 && score > bestScore) {
        bestScore = score;
        best = t;
      }
    }
    if (best < 0) return null;
    // Entre deux doigts, le bord est le creux sombre de leur jointure : le plus fort saut est souvent de l'autre côté du creux (vers
    // la peau claire du doigt voisin), une dizaine de pixels trop loin (relevé au pixel le 21/12, bague décalée vers l'auriculaire).
    // Quand de la peau suit le saut (doigt voisin), le bord est donc ramené au point le plus sombre, un peu en deçà ; contre un fond,
    // le saut est le bord du doigt même (l'ombre du flanc, plus en dedans, n'est pas un bord).
    const beyond = at(along, side * (best + 0.1 * w));
    if (!beyond || !skinLike(beyond)) return best;
    let edgeT = best;
    let dark = Infinity;
    for (let i = 0; i < cs.length; i++) {
      const t = ts[i];
      if (t < Math.max(0.25 * w, best - 0.2 * w) || t > best + 0.05 * w) continue;
      const lum = cs[i][0] + cs[i][1] + cs[i][2];
      if (lum < dark) {
        dark = lum;
        edgeT = t;
      }
    }
    return edgeT;
  };
  return edge;
}

/**
 * Les points de MediaPipe sont au milieu de l'articulation, pas forcément au milieu du doigt vu, et la largeur des points ne
 * vaut qu'à 20 ou 30 % près : la bague tombait de côté et ne touchait pas les bords du doigt. On cherche donc les deux bords du
 * doigt dans la photo, en travers du doigt, sur cinq lignes autour du point de la bague : chaque bord est le plus fort saut de
 * couleur entre 0,3 et 0,95 largeur du centre (contour, ombre entre deux doigts, fond), un saut proche d'une demi-largeur
 * comptant plus (les plis de la peau sont plus faibles et ailleurs). Centre et largeur viennent des médianes. Une différence
 * à la peau du centre ne suffit pas : un doigt éclairé de côté change de teinte d'un bord à l'autre. Mesure écartée si elle s'éloigne trop de l'estimation (doigts collés de même teinte, flou) : la pose
 * des points reste alors telle quelle.
 */
export function fitToFingerEdges(sample: Sampler, p: Placement): Placement {
  const w = p.width;
  const edge = edgeFinder(sample, p);
  if (!edge) return p;
  const a = (p.angle * Math.PI) / 180;
  const n = { x: -Math.sin(a), y: Math.cos(a) };
  const median = (v: number[]) => {
    const s = [...v].sort((x, y) => x - y);
    return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
  };
  const left: number[] = [];
  const right: number[] = [];
  for (const k of [-0.24, -0.12, 0, 0.12, 0.24]) {
    const l = edge(k * w, -1);
    const r = edge(k * w, 1);
    if (l !== null) left.push(l);
    if (r !== null) right.push(r);
  }
  if (left.length < 3 || right.length < 3) return p;
  const l = median(left);
  const r = median(right);
  const width = l + r;
  const shift = (r - l) / 2;
  if (width < 0.6 * w || width > 1.7 * w || Math.abs(shift) > 0.35 * w) return p;
  return { x: p.x + n.x * shift, y: p.y + n.y * shift, width, angle: p.angle };
}

/**
 * Pose posée sur le doigt même, au-dessus de la palmure. Au point des articulations (`ALONG_PHALANX`), le doigt est souvent encore
 * soudé à son voisin d'un côté : de ce côté, les lignes en travers trouvent tantôt le creux de la palmure, tantôt un pli de la peau
 * à mi-chemin, la largeur sort trop étroite d'un quart ou d'un tiers et la bague semble flotter sur la palmure (« mains-dos »,
 * capture annotée du propriétaire, 22/12). On avance donc le long du doigt, par dixièmes de largeur, jusqu'au premier endroit où
 * les deux bords sont nets : de chaque côté, au moins quatre des cinq lignes de `fitToFingerEdges` trouvent un bord, à moins de
 * 0,2 largeur les uns des autres. La bague s'y pose, avec un dixième de largeur de marge si elle a dû avancer, pour que l'anneau
 * ne touche pas la palmure. Sans bords nets nulle part (doigt caché par un autre, pris dans une autre main), `edges` est faux et la
 * pose reste celle de `fitToFingerEdges` au point de départ.
 */
export const SETTLE_STEPS = 6;
const CLEAR_SPREAD = 0.2;
export function settleOnFinger(sample: Sampler, p: Placement): { placement: Placement; edges: boolean } {
  const a = (p.angle * Math.PI) / 180;
  const u = { x: Math.cos(a), y: Math.sin(a) };
  const clear = (q: Placement) => {
    const edge = edgeFinder(sample, q);
    if (!edge) return false;
    return ([-1, 1] as const).every((side) => {
      const found = [-0.24, -0.12, 0, 0.12, 0.24].map((k) => edge(k * q.width, side)).filter((v) => v !== null);
      return found.length >= 4 && Math.max(...found) - Math.min(...found) <= CLEAR_SPREAD * q.width;
    });
  };
  for (let k = 0; k < SETTLE_STEPS; k++) {
    const shift = 0.1 * k * p.width;
    const moved = { ...p, x: p.x + u.x * shift, y: p.y + u.y * shift };
    if (!clear(moved)) continue;
    const fit = fitToFingerEdges(sample, moved);
    if (fit === moved) continue;
    if (k === 0) return { placement: fit, edges: true };
    const margin = 0.1 * fit.width;
    return { placement: { ...fit, x: fit.x + u.x * margin, y: fit.y + u.y * margin }, edges: true };
  }
  return { placement: fitToFingerEdges(sample, p), edges: false };
}

/**
 * Ce que l'essayage ne sait pas montrer juste (captures annotées du propriétaire, 22/12 : main à plat « moyennement bon », doigt
 * plié vu de côté « complètement faux ») : la bague y est dessinée comme sur un doigt vu de dessus, et elle flotte.
 * - `palm` : paume vers l'objectif ;
 * - `toward` : première phalange raccourcie (moins de 0,33 fois la longueur de la paume) : le doigt pointe vers l'objectif ;
 * - `bent` : deuxième phalange à plus de 35° de la première, dans l'image ;
 * - `side` : main de profil : bases de l'index et de l'auriculaire à moins de 0,5 fois la longueur de la paume l'une de l'autre,
 *   ou paume presque perpendiculaire à la photo d'après les points 3D (normale à moins de 0,35 de l'axe de l'objectif) avec un doigt
 *   qui se courbe dans l'image (plus de 15° entre ses deux premières phalanges). La profondeur seule ne suffit pas : elle lit aussi
 *   de profil le dos à plat de « mains-dos », dont les doigts sont droits (1 à 3°) ; les mains jointes de « femme-mains », vues de
 *   côté, courbent les leurs de 20 à 25° ;
 * - `edges` : les deux bords du doigt ne se voient pas (doigt caché par un autre, pris dans une autre main).
 * Seuils relevés sur les six photos d'essai : les mains à plat restent au-dessus (0,40 ; 6° ; 0,71) avec de la marge.
 * Mesures dans l'image (points 2D) : la profondeur estimée par MediaPipe se trompe trop (dos à plat lu de profil sur « mains-dos »).
 */
export type PoseProblem = 'palm' | 'toward' | 'bent' | 'side' | 'edges';
export const TOWARD_RATIO = 0.33;
export const BENT_DEGREES = 35;
export const SIDE_RATIO = 0.5;
export const SIDE_NORMAL = 0.35;
export const SIDE_CURL_DEGREES = 15;
export function poseProblem(points: Point[], finger: Finger, side: HandSide, edges: boolean, world: Point3[] = []): PoseProblem | null {
  const j = JOINTS[finger];
  const [w, m, i, l, a, b, c] = [points[0], points[9], points[5], points[17], points[j.base], points[j.next], points[j.next + 1]];
  if (!w || !m || !i || !l || !a || !b || !c) return null;
  const d = (p: Point, q: Point) => Math.hypot(p.x - q.x, p.y - q.y);
  const palm = d(w, m);
  if (!(palm > 0)) return null;
  if (d(a, b) < TOWARD_RATIO * palm) return 'toward';
  const v1 = { x: b.x - a.x, y: b.y - a.y };
  const v2 = { x: c.x - b.x, y: c.y - b.y };
  const bend = Math.abs((Math.atan2(v1.x * v2.y - v1.y * v2.x, v1.x * v2.x + v1.y * v2.y) * 180) / Math.PI);
  if (bend > BENT_DEGREES) return 'bent';
  if (d(i, l) < SIDE_RATIO * palm) return 'side';
  const [ww, wi, wl] = [world[0], world[5], world[17]];
  if (ww && wi && wl && bend > SIDE_CURL_DEGREES) {
    const n = cross3(sub3(wi, ww), sub3(wl, ww));
    const len = Math.hypot(n[0], n[1], n[2]);
    if (len > 0 && Math.abs(n[2]) / len < SIDE_NORMAL) return 'side';
  }
  if (side === 'palm') return 'palm';
  if (!edges) return 'edges';
  return null;
}

/** Lecture des couleurs d'une image (`ImageData` d'un canevas) pour `fitToFingerEdges`, depuis les pixels du cadre. */
export function frameSampler(
  pixels: { width: number; height: number; data: ArrayLike<number> },
  image: { w: number; h: number },
  frame: { w: number; h: number },
  mirror = false,
  fit: Fit = 'cover',
): Sampler {
  const s = fitScale(image, frame, fit);
  return (x, y) => {
    let nx = (x - frame.w / 2) / (image.w * s) + 0.5;
    const ny = (y - frame.h / 2) / (image.h * s) + 0.5;
    if (mirror) nx = 1 - nx;
    if (nx < 0 || ny < 0 || nx >= 1 || ny >= 1) return null;
    const i = (Math.floor(ny * pixels.height) * pixels.width + Math.floor(nx * pixels.width)) * 4;
    return [pixels.data[i], pixels.data[i + 1], pixels.data[i + 2]];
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

/** Point 3D de MediaPipe (`worldLandmarks`) : en mètres, x vers la droite de l'image, y vers le bas, z en s'éloignant de l'objectif. */
export type Point3 = { x: number; y: number; z: number };
export type Vec3 = [number, number, number];

const sub3 = (a: Point3, b: Point3): Vec3 => [a.x - b.x, a.y - b.y, a.z - b.z];
const dot3 = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross3 = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm3 = (a: Vec3): Vec3 | null => {
  const l = Math.hypot(a[0], a[1], a[2]);
  return l > 1e-9 ? [a[0] / l, a[1] / l, a[2] / l] : null;
};
const scale3 = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
const minus3 = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

/** Vue par défaut de l'essayage (aucune main trouvée) : du dessus, la pierre vers l'objectif, un peu inclinée vers le bout du doigt. */
export const DEFAULT_RING_VIEW: Vec3 = [0, 0.993, 0.119];
/** Même vue, du dessous (paume vers l'objectif). */
export const PALM_RING_VIEW: Vec3 = [0, -0.993, 0.119];

/**
 * D'où l'objectif voit la bague, dans le repère du modèle 3D (axe de l'anneau = z, le bout du doigt vers −z ; pierre vers +y),
 * d'après la main en 3D : l'axe de la première phalange et le dos de la main (normale au plan poignet, base de l'index, base de
 * l'auriculaire). La 3D est alors dessinée sous le même angle que la main : vue du dessus sur une main à plat, de biais sur un
 * doigt incliné, du dessous sur la paume. Le sens de la normale (dos ou paume vers l'objectif) vient de `handSide`, réglé sur
 * des photos : la profondeur estimée par MediaPipe donne l'inclinaison, pas ce sens (essayé : le dos de « mains-dos » sortait en
 * paume). Image en miroir (caméra frontale) : la main est retournée de gauche à droite.
 */
export function ringView(world: Point3[], finger: Finger, side: HandSide, mirror = false): Vec3 {
  const j = JOINTS[finger];
  const pts = mirror ? world.map((p) => ({ x: -p.x, y: p.y, z: p.z })) : world;
  const [w, i, l, a, b] = [pts[0], pts[5], pts[17], pts[j.base], pts[j.next]];
  if (!w || !i || !l || !a || !b) return side === 'back' ? DEFAULT_RING_VIEW : PALM_RING_VIEW;
  const tip = norm3(sub3(b, a));
  const n = cross3(sub3(i, w), sub3(l, w));
  if (!tip) return side === 'back' ? DEFAULT_RING_VIEW : PALM_RING_VIEW;
  // Dos de la main : vers l'objectif (z < 0 dans le repère de MediaPipe) si `side` est le dos, à l'opposé sinon.
  const back: Vec3 = n[2] < 0 === (side === 'back') ? n : scale3(n, -1);
  const z = scale3(tip, -1);
  const y = norm3(minus3(back, scale3(z, dot3(back, z))));
  if (!y) return side === 'back' ? DEFAULT_RING_VIEW : PALM_RING_VIEW;
  const x = cross3(y, z);
  // Vers l'objectif, dans le repère de MediaPipe : −z.
  const c: Vec3 = [0, 0, -1];
  return tame([dot3(c, x), dot3(c, y), dot3(c, z)]);
}

/**
 * Doigt pointé vers l'objectif (ou à l'opposé) : sa première phalange fait plus de 50° avec le plan de la photo. La bague se voit
 * alors presque de face et sa pose, faite pour un doigt vu de dessus, n'est qu'approchée (doigt replié, main qui en tient une
 * autre : captures du propriétaire, 21/12). Le visiteur en est averti.
 */
export const FORESHORTENED = Math.sin((50 * Math.PI) / 180);
export function fingerTowardCamera(world: Point3[], finger: Finger): boolean {
  const j = JOINTS[finger];
  const [a, b] = [world[j.base], world[j.next]];
  const tip = a && b ? norm3(sub3(b, a)) : null;
  return !!tip && Math.abs(tip[2]) > FORESHORTENED;
}

/**
 * Part gardée de la rotation du doigt sur lui-même (axe x du modèle). Aucune : la profondeur estimée la donne mal, et la moindre
 * rotation fait passer la pierre à côté du milieu du doigt (relevé au pixel le 21/12 : pierre décalée vers un bord sur les mains à
 * plat). La pierre reste sur l'axe du doigt ; seule l'inclinaison le long du doigt est gardée.
 */
const ROLL_KEPT = 0;
/**
 * Inclinaison la plus forte depuis la vue du dessus (ou du dessous) : au-delà, la profondeur estimée se trompe plus souvent qu'elle
 * n'aide. 45° jusqu'au 21/12 : sur un doigt tendu dans le plan de la photo, une profondeur mal estimée montrait l'anneau en « U »,
 * bien trop grand (capture du propriétaire). 25° jusqu'au 25/12 : sur un dos de main à plat dont MediaPipe lit mal la profondeur
 * (« mains-dos »), l'anneau se voyait encore en arc sous la pierre et semblait flotter devant le doigt.
 */
const MAX_TILT = (12 * Math.PI) / 180;

/** Atténue la rotation du doigt sur lui-même et borne l'inclinaison (voir `ROLL_KEPT`, `MAX_TILT`). */
function tame(v: Vec3): Vec3 {
  const x = v[0] * ROLL_KEPT;
  const z = v[2];
  const y = v[1];
  const h = Math.hypot(x, z);
  const k = h > Math.abs(y) * Math.tan(MAX_TILT) && h > 1e-9 ? (Math.abs(y) * Math.tan(MAX_TILT)) / h : 1;
  // Doigt vu exactement de profil (y ≈ 0) : le côté n'est pas sûr ; vue du dessus inclinée au maximum.
  const yy = Math.abs(y) < 1e-6 ? 1e-6 : y;
  const kk = Math.abs(y) < 1e-6 ? 0 : k;
  return norm3([x * kk, yy, z * kk]) ?? DEFAULT_RING_VIEW;
}

/** Haut de l'image de la 3D pour une vue `ringView` : le bout du doigt (−z du modèle), ramené perpendiculaire à la direction de vue. */
export function ringViewUp(dir: Vec3): Vec3 {
  const d = norm3(dir) ?? DEFAULT_RING_VIEW;
  const tip: Vec3 = [0, 0, -1];
  const up = norm3(minus3(tip, scale3(d, dot3(tip, d))));
  // Doigt pointé droit sur l'objectif : le haut de l'image ne se déduit pas du doigt ; la pierre en haut.
  return up ?? (norm3(minus3([0, 1, 0], scale3(d, dot3([0, 1, 0], d)))) as Vec3);
}

/** Côté vu d'après la vue : la pierre (+y) tournée vers l'objectif ou non. */
export const sideOfView = (dir: Vec3): HandSide => (dir[1] >= 0 ? 'back' : 'palm');

/** Vue arrondie (environ 2°) : la 3D ne se redessine pas pour un tremblement de la détection (caméra). */
export const roundView = (dir: Vec3): Vec3 => dir.map((v) => Math.round(v * 30) / 30) as Vec3;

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
 * Diamètre intérieur de la bague rapporté à la largeur du doigt vue sur la photo. Un doigt n'est pas rond : vu de dessus, il est
 * plus large qu'épais, et une bague qui lui va a le tour du doigt, pas sa largeur ; la chair se resserre aussi sous l'anneau.
 * Bague à la largeur vue (1 jusqu'au 21/12) : l'anneau dépassait du doigt de 12 % de chaque côté (« aucune idée des
 * proportions », propriétaire). 0,9 : doigt 1,2 fois plus large qu'épais (mesures anatomiques courantes de la première phalange),
 * diamètre du cercle de même tour ≈ 0,9 fois la largeur.
 */
export const INNER_OF_VISIBLE = 0.9;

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
