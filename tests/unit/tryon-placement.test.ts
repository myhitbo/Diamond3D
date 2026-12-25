import { describe, expect, it } from 'vitest';
import {
  ALONG_PHALANX,
  ALONG_PHALANX_PALM,
  fingerTowardCamera,
  adjusted,
  defaultPlacement,
  dragBy,
  fitToFingerEdges,
  poseProblem,
  settleOnFinger,
  frameSampler,
  handSide,
  imageToFrame,
  jewelTransform,
  NO_ADJUST,
  pinchBy,
  ringOnFinger,
  ringView,
  ringViewUp,
  sideOfView,
  type Point3,
  smooth,
  type Point,
} from '@/lib/tryon/placement';

/** Main à plat, doigts vers le haut, 21 points (repère de l'image, y vers le bas) : bases des doigts espacées de 20 px. */
function flatHand(): Point[] {
  const pts: Point[] = Array.from({ length: 21 }, () => ({ x: 0, y: 0 }));
  pts[0] = { x: 130, y: 300 };
  const bases = [5, 9, 13, 17];
  bases.forEach((b, i) => {
    for (let k = 0; k < 4; k++) pts[b + k] = { x: 100 + i * 20, y: 200 - k * 30 };
  });
  for (let k = 1; k <= 4; k++) pts[k] = { x: 80 - k * 10, y: 260 - k * 15 };
  return pts;
}

describe('essayage : pose de la bague sur la main', () => {
  it('pose la bague sur la première phalange du doigt choisi, dans son axe, à la largeur du doigt', () => {
    const p = ringOnFinger(flatHand(), 'ring')!;
    expect(p.x).toBeCloseTo(140);
    expect(p.y).toBeCloseTo(200 - 30 * ALONG_PHALANX);
    expect(p.angle).toBeCloseTo(-90);
    expect(p.width).toBeGreaterThan(12);
    expect(p.width).toBeLessThan(20);
    expect(ringOnFinger(flatHand(), 'pinky')!.width).toBeLessThan(p.width);
    // Paume vers l'objectif : plus haut sur la phalange, au-dessus du pli de la paume.
    expect(ringOnFinger(flatHand(), 'ring', 'palm')!.y).toBeCloseTo(200 - 30 * ALONG_PHALANX_PALM);
    expect(ALONG_PHALANX_PALM).toBeGreaterThan(ALONG_PHALANX);
  });

  it('signale un doigt pointé vers l’objectif', () => {
    const world = (dz: number): Point3[] =>
      Array.from({ length: 21 }, (_, i) => ({ x: 0, y: i === 14 ? -0.02 * Math.cos(dz) : 0, z: i === 14 ? -0.02 * Math.sin(dz) : 0 }));
    expect(fingerTowardCamera(world(0), 'ring')).toBe(false);
    expect(fingerTowardCamera(world((30 * Math.PI) / 180), 'ring')).toBe(false);
    expect(fingerTowardCamera(world((70 * Math.PI) / 180), 'ring')).toBe(true);
    expect(fingerTowardCamera([], 'ring')).toBe(false);
  });

  it('place les points d’une image montrée entière ou rognée, en miroir pour la caméra de face', () => {
    const img = { w: 400, h: 200 };
    const frame = { w: 200, h: 200 };
    expect(imageToFrame({ x: 0, y: 0.5 }, img, frame, false, 'contain')).toEqual({ x: 0, y: 100 });
    expect(imageToFrame({ x: 0.25, y: 0.5 }, img, frame, false, 'cover')).toEqual({ x: 0, y: 100 });
    expect(imageToFrame({ x: 0.25, y: 0.5 }, img, frame, true, 'cover')).toEqual({ x: 200, y: 100 });
  });

  it('reconnaît le dos et la paume d’après le sens des doigts et la main', () => {
    const h = flatHand();
    const mirrored = h.map((p) => ({ x: 300 - p.x, y: p.y }));
    expect(handSide(h, 'Right')).not.toBe(handSide(mirrored, 'Right'));
    expect(handSide(h, 'Right')).not.toBe(handSide(h, 'Left'));
    expect(handSide(h, null)).toBe('back');
  });

  it('le réglage du visiteur suit le doigt et se retire entièrement', () => {
    const base = { x: 100, y: 100, width: 20, angle: -90 };
    const a = dragBy(NO_ADJUST, base, 10, 0);
    expect(adjusted(base, a).x).toBeCloseTo(110);
    expect(adjusted(base, a).y).toBeCloseTo(100);
    // Le doigt tourne de 90° : le décalage tourne avec lui.
    const turned = adjusted({ ...base, angle: 0 }, a);
    expect(turned.x).toBeCloseTo(100);
    expect(turned.y).toBeCloseTo(110);
    const b = pinchBy(a, 2, 10);
    expect(adjusted(base, b).width).toBeCloseTo(40);
    expect(adjusted(base, b).angle).toBeCloseTo(-80);
    expect(adjusted(base, NO_ADJUST)).toEqual(base);
    expect(pinchBy(NO_ADJUST, 100, 0).scale).toBe(4);
  });

  it('lisse le suivi à la caméra par le plus court chemin, sans lisser un saut', () => {
    const prev = { x: 0, y: 0, width: 20, angle: 179 };
    const s = smooth(prev, { x: 10, y: 0, width: 20, angle: -179 }, 0.5);
    expect(s.x).toBeCloseTo(5);
    expect(Math.abs(s.angle)).toBeCloseTo(180);
    expect(smooth(prev, { x: 100, y: 0, width: 20, angle: 0 }, 0.5).x).toBe(100);
  });

  it('transforme la couche du bijou : centre de l’anneau sur le doigt, échelle du diamètre intérieur', () => {
    const t = jewelTransform({ x: 150, y: 80, width: 20, angle: -90 }, { x: 100, y: 100 }, 80);
    expect(t.transformOrigin).toBe('100px 100px');
    expect(t.transform).toBe('translate(50px, -20px) rotate(0deg) scale(0.25)');
    expect(defaultPlacement({ w: 400, h: 300 })).toEqual({ x: 200, y: 150, width: 48, angle: -90 });
  });

  it('voit la bague sous l’angle du doigt en 3D : du dessus, du dessous, de biais', () => {
    const flat: Point3[] = flatHand().map((p) => ({ x: p.x / 1000, y: p.y / 1000, z: 0 }));
    const close = (a: number[], b: number[]) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i], 5));
    // Main à plat, dos vers l'objectif : vue du dessus (pierre vers l'objectif).
    close(ringView(flat, 'ring', 'back'), [0, 1, 0]);
    expect(sideOfView(ringView(flat, 'ring', 'back'))).toBe('back');
    // Paume vers l'objectif : vue du dessous.
    close(ringView(flat, 'ring', 'palm'), [0, -1, 0]);
    // Image en miroir (caméra de face) : toujours le dos.
    close(ringView(flat, 'ring', 'back', true), [0, 1, 0]);
    // Doigt qui se lève vers l'objectif (deuxième articulation plus proche) : la vue passe vers le bout du doigt (−z du modèle).
    const raised = flat.map((p, i) => (i === 14 ? { ...p, z: -0.03 } : p));
    const v = ringView(raised, 'ring', 'back');
    expect(v[1]).toBeGreaterThan(0.5);
    // Inclinaison bornée à 12° (`MAX_TILT`) : sin 12° ≈ 0,21.
    expect(v[2]).toBeLessThan(-0.2);
    // Main tournée sur le côté : pas de rotation du doigt sur lui-même (la pierre reste au milieu du doigt), inclinaison bornée à 45°.
    const turned = flat.map((p) => ({ x: 0.13 + (p.x - 0.13) * 0.5, y: p.y, z: -(p.x - 0.13) * 0.87 }));
    const s3 = ringView(turned, 'ring', 'back');
    expect(s3[0]).toBeCloseTo(0, 9);
    expect(Math.acos(s3[1])).toBeLessThanOrEqual(Math.PI / 4 + 1e-9);
    // Le haut du dessin suit le bout du doigt, perpendiculaire à la vue.
    const up = ringViewUp(v);
    expect(up[0] * v[0] + up[1] * v[1] + up[2] * v[2]).toBeCloseTo(0, 6);
    expect(up[2]).toBeLessThan(0);
  });

  it('trouve les bords du doigt dans la photo : centre et largeur', () => {
    // Doigt vertical de 30 px (x de 52 à 82), éclairé de côté (teinte qui change d'un bord à l'autre), pli de la peau à x = 60,
    // fond gris ; les points le donnent 6 px trop à gauche et trop étroit.
    const sample = (x: number, y: number): [number, number, number] | null => {
      if (y < 0 || y > 200) return null;
      if (x < 52 || x > 82) return [120, 120, 125];
      if (Math.abs(x - 60) < 0.5) return [190, 150, 130];
      const k = (x - 52) / 30;
      return [230 - 40 * k, 180 - 40 * k, 150 - 30 * k];
    };
    const p = fitToFingerEdges(sample, { x: 61, y: 100, width: 22, angle: -90 });
    expect(Math.abs(p.x - 67)).toBeLessThan(1);
    expect(p.y).toBeCloseTo(100, 5);
    expect(p.width).toBeGreaterThan(28);
    expect(p.width).toBeLessThan(32);
    expect(p.angle).toBe(-90);
    // Doigt entre deux doigts (dos de la main) : le bord est le creux sombre de la jointure, pas le saut vers la peau claire du
    // voisin, plus loin (relevé au pixel le 21/12). Doigt de x = 50 à 80, creux de 3 px à chaque bord, voisins plus clairs.
    const between = (x: number, y: number): [number, number, number] | null => {
      if (y < 0 || y > 200) return null;
      if (Math.abs(x - 50) < 1.5 || Math.abs(x - 80) < 1.5) return [130, 45, 20];
      const d = x < 50 ? 50 - x : x > 80 ? x - 80 : Math.min(x - 50, 80 - x);
      // Flanc ombré qui s'assombrit vers le creux, voisin clair au-delà.
      return x < 50 || x > 80 ? [245, 180, 115] : [220 - 60 / (1 + d), 140 - 60 / (1 + d), 70 - 30 / (1 + d)];
    };
    const q = fitToFingerEdges(between, { x: 62, y: 100, width: 26, angle: -90 });
    expect(Math.abs(q.x - 65)).toBeLessThan(1.5);
    // Chaque bord dans son creux (à 2,5 px au plus du milieu du creux), jamais sur le doigt voisin.
    expect(q.width).toBeGreaterThan(25);
    expect(q.width).toBeLessThan(33);
    // Rien de net (doigts collés de même teinte) : la pose des points reste.
    const flat = { x: 61, y: 100, width: 22, angle: -90 };
    expect(fitToFingerEdges(() => [200, 160, 140], flat)).toEqual(flat);
    // Lecture d'une image placée dans le cadre (contain), en miroir.
    const px = { width: 2, height: 1, data: [10, 20, 30, 255, 40, 50, 60, 255] };
    const read = frameSampler(px, { w: 200, h: 100 }, { w: 200, h: 200 }, true, 'contain');
    expect(read(10, 100)).toEqual([40, 50, 60]);
    expect(read(190, 100)).toEqual([10, 20, 30]);
    expect(read(100, 10)).toBeNull();
  });

  it('avance la bague au-dessus de la palmure, là où les deux bords du doigt se voient', () => {
    // Doigt vertical de 30 px (x de 50 à 80), vers le haut (angle −90°) ; sous y = 100, il est soudé à ses voisins (peau partout) ;
    // au-dessus, fond gris de chaque côté. La pose des points (y = 105, largeur 22) est sur la palmure.
    const sample = (x: number, y: number): [number, number, number] | null => {
      if (y < 0 || y > 200) return null;
      if (y > 100 || (x >= 50 && x <= 80)) return [220, 170, 140];
      return [120, 120, 125];
    };
    const { placement, edges } = settleOnFinger(sample, { x: 65, y: 105, width: 22, angle: -90 });
    expect(edges).toBe(true);
    // Au-dessus de la palmure, avec un dixième de largeur de marge, à la largeur du doigt.
    expect(placement.y).toBeLessThan(97);
    expect(placement.y).toBeGreaterThan(80);
    expect(placement.width).toBeGreaterThan(28);
    expect(placement.width).toBeLessThan(32);
    // Peau partout : aucun bord, pose inchangée.
    const none = settleOnFinger(() => [220, 170, 140], { x: 65, y: 105, width: 22, angle: -90 });
    expect(none.edges).toBe(false);
    expect(none.placement).toEqual({ x: 65, y: 105, width: 22, angle: -90 });
  });

  it('dit quand la pose dépasse ce que l’essayage sait montrer', () => {
    // Main à plat aux proportions d'une vraie main : première phalange à 0,5 fois la paume (photos d'essai : 0,40 à 0,57).
    const straight = (): Point[] => {
      const pts: Point[] = Array.from({ length: 21 }, () => ({ x: 0, y: 0 }));
      pts[0] = { x: 130, y: 300 };
      [5, 9, 13, 17].forEach((b, i) => {
        for (let k = 0; k < 4; k++) pts[b + k] = { x: 100 + i * 20, y: 200 - k * 50 };
      });
      return pts;
    };
    const flat = straight();
    expect(poseProblem(flat, 'ring', 'back', true)).toBeNull();
    expect(poseProblem(flat, 'ring', 'palm', true)).toBe('palm');
    expect(poseProblem(flat, 'ring', 'back', false)).toBe('edges');
    // Première phalange raccourcie : doigt vers l'objectif.
    const toward = straight();
    toward[14] = { x: 140, y: 175 };
    toward[15] = { x: 140, y: 125 };
    expect(poseProblem(toward, 'ring', 'back', true)).toBe('toward');
    // Deuxième phalange à 60° de la première : doigt plié.
    const bent = straight();
    bent[15] = { x: 140 + 50 * Math.sin(Math.PI / 3), y: 150 - 50 * Math.cos(Math.PI / 3) };
    expect(poseProblem(bent, 'ring', 'back', true)).toBe('bent');
    // Bases de l'index et de l'auriculaire rapprochées : main de profil.
    const side = straight();
    side[5] = { x: 130, y: 200 };
    side[17] = { x: 150, y: 200 };
    expect(poseProblem(side, 'ring', 'back', true)).toBe('side');
    // Paume perpendiculaire à la photo (points 3D) et doigt courbé de 20° dans l'image : main de profil. Doigt droit : non.
    const edgeOn: Point3[] = Array.from({ length: 21 }, () => ({ x: 0, y: 0, z: 0 }));
    edgeOn[5] = { x: 0, y: -0.08, z: -0.01 };
    edgeOn[17] = { x: 0, y: -0.07, z: 0.05 };
    const curled = straight();
    curled[15] = { x: 140 + 50 * Math.sin(Math.PI / 9), y: 150 - 50 * Math.cos(Math.PI / 9) };
    expect(poseProblem(curled, 'ring', 'back', true, edgeOn)).toBe('side');
    expect(poseProblem(straight(), 'ring', 'back', true, edgeOn)).toBeNull();
  });
});
