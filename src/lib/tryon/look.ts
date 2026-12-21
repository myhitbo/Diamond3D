/**
 * Essayage sur photo : accorder la bague à la photo (22/12/2026, après « très légèrement mieux » : la bague restait une image de
 * studio collée sur la photo). Deux mesures prises dans les pixels de la photo, autour de la bague :
 * - le contour du doigt (`fingerOutline`), sur lequel tombe l'ombre de la bague (pas sur le fond ni sur le doigt voisin) ;
 * - la lumière de la photo (`photoLook`) : dominante de couleur, luminosité, côté éclairé du doigt, finesse de l'image.
 */
import { edgeFinder, type Placement, type Point, type Sampler } from './placement';

/** Contour du doigt autour de la bague : longueur couverte, en largeurs de doigt, de part et d'autre de la bague. */
export const OUTLINE_REACH = 1.1;

/**
 * Contour du doigt (pixels du cadre), polygone fermé : bord gauche de bas en haut, puis bord droit de haut en bas. Les bords
 * sont cherchés comme pour centrer la bague (`edgeFinder`), sur une ligne tous les dixièmes de largeur ; un bord manquant ou
 * aberrant prend la valeur de ses voisins (médiane glissante), et à défaut la demi-largeur de la pose.
 */
export function fingerOutline(sample: Sampler, p: Placement): Point[] {
  const w = p.width;
  const a = (p.angle * Math.PI) / 180;
  const u = { x: Math.cos(a), y: Math.sin(a) };
  const n = { x: -u.y, y: u.x };
  const edge = edgeFinder(sample, p);
  const steps: number[] = [];
  for (let k = -OUTLINE_REACH; k <= OUTLINE_REACH + 1e-9; k += 0.1) steps.push(k * w);
  const clean = (raw: (number | null)[]) => {
    const v = raw.map((t) => (t !== null && t >= 0.3 * w && t <= 0.8 * w ? t : null));
    return v.map((_, i) => {
      const near = v.slice(Math.max(0, i - 2), i + 3).filter((t): t is number => t !== null);
      if (near.length === 0) return w / 2;
      near.sort((x, y) => x - y);
      return near[Math.floor(near.length / 2)];
    });
  };
  const left = clean(steps.map((s) => (edge ? edge(s, -1) : null)));
  const right = clean(steps.map((s) => (edge ? edge(s, 1) : null)));
  const at = (along: number, across: number): Point => ({ x: p.x + u.x * along + n.x * across, y: p.y + u.y * along + n.y * across });
  return [...steps.map((s, i) => at(s, -left[i])), ...steps.map((s, i) => at(s, right[i])).reverse()];
}

export type PhotoLook = {
  /** Gains rouge, vert, bleu (moyenne 1) : la dominante de la photo, appliquée en partie au bijou. */
  gains: [number, number, number];
  /** Exposition proposée pour le rendu du bijou (réglage « Lumière du bijou »). */
  exposure: number;
  /** Côté sombre du doigt, en travers de la pose (`-1` gauche, `1` droite, `0` éclairage de face) : l'ombre y tombe. */
  shade: number;
};

/** Part de la dominante de la photo reportée sur le bijou : toute la dominante grisait l'or (fond bleu de `main-paume`, 22/12). */
export const CAST_SHARE = 0.25;
/** Écart maximal d'un gain à 1 : un fond coloré (mur, drap) fausse la moyenne de l'image ; l'or doit rester de l'or. */
export const CAST_MAX = 0.06;

const lum = (c: [number, number, number]) => (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255;

/**
 * Lumière de la photo. La dominante vient de la moyenne de toute l'image (hypothèse du « monde gris ») ; l'exposition, de la
 * luminosité de la peau autour de la bague (une peau à 0,55 garde l'exposition de base) ; le côté sombre, des deux flancs du doigt.
 * `frame` : taille du cadre, pour parcourir l'image.
 */
export function photoLook(sample: Sampler, p: Placement, frame: { w: number; h: number }): PhotoLook {
  const sum = [0, 0, 0];
  let count = 0;
  for (let i = 0.5; i < 24; i++)
    for (let j = 0.5; j < 24; j++) {
      const c = sample((i / 24) * frame.w, (j / 24) * frame.h);
      if (!c) continue;
      sum[0] += c[0];
      sum[1] += c[1];
      sum[2] += c[2];
      count++;
    }
  let gains: [number, number, number] = [1, 1, 1];
  if (count > 0) {
    const mean = (sum[0] + sum[1] + sum[2]) / 3;
    if (mean > 8) gains = sum.map((s) => 1 + Math.max(-CAST_MAX, Math.min(CAST_MAX, CAST_SHARE * (s / mean - 1)))) as [number, number, number];
  }
  const w = p.width;
  const a = (p.angle * Math.PI) / 180;
  const u = { x: Math.cos(a), y: Math.sin(a) };
  const n = { x: -u.y, y: u.x };
  const around = (across: number) => {
    const v: number[] = [];
    for (const k of [-0.6, -0.4, 0.4, 0.6]) {
      const c = sample(p.x + u.x * k * w + n.x * across * w, p.y + u.y * k * w + n.y * across * w);
      if (c) v.push(lum(c));
    }
    return v.length ? v.reduce((x, y) => x + y, 0) / v.length : null;
  };
  const skin = around(0);
  const exposure = skin === null ? 1 : Math.min(1.25, Math.max(0.7, 1 + 0.8 * (skin - 0.55)));
  const l = around(-0.3);
  const r = around(0.3);
  let shade = 0;
  if (l !== null && r !== null && l + r > 0) {
    const d = (l - r) / ((l + r) / 2);
    shade = Math.max(-1, Math.min(1, d / 0.25));
  }
  return { gains, exposure: Math.round(exposure * 20) / 20, shade };
}

/** Matrice `feColorMatrix` (5 × 4) : gains de la dominante, contraste et saturation adoucis (une photo est moins dure qu'un rendu). */
export function lookMatrix(gains: [number, number, number], contrast = 0.93, saturation = 0.95): string {
  const s = saturation;
  const lr = 0.2126;
  const lg = 0.7152;
  const lb = 0.0722;
  const sat = [
    [lr + (1 - lr) * s, lg - lg * s, lb - lb * s],
    [lr - lr * s, lg + (1 - lg) * s, lb - lb * s],
    [lr - lr * s, lg - lg * s, lb + (1 - lb) * s],
  ];
  const off = (1 - contrast) * 0.5;
  const rows = sat.map((row, i) => [...row.map((v) => v * contrast * gains[i]), 0, off * gains[i]]);
  rows.push([0, 0, 0, 1, 0]);
  return rows.map((r) => r.map((v) => Math.round(v * 1e4) / 1e4).join(' ')).join(' ');
}
