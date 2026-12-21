import { describe, expect, it } from 'vitest';
import {
  ALONG_PHALANX,
  adjusted,
  defaultPlacement,
  dragBy,
  handSide,
  imageToFrame,
  jewelTransform,
  NO_ADJUST,
  pinchBy,
  ringOnFinger,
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
});
