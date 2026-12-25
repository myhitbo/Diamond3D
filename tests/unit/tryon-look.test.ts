import { describe, expect, it } from 'vitest';
import { CAST_MAX, fingerOutline, lookMatrix, photoLook } from '@/lib/tryon/look';

/** Doigt vertical de x = 50 à 80 sur fond gris, plus clair à gauche (lumière de gauche). */
const finger = (x: number, y: number): [number, number, number] | null => {
  if (x < 0 || y < 0 || x > 200 || y > 200) return null;
  if (x < 50 || x > 80) return [120, 120, 125];
  const k = (x - 50) / 30;
  return [235 - 50 * k, 185 - 50 * k, 155 - 40 * k];
};

describe('accord du bijou à la photo', () => {
  it('détoure le doigt autour de la bague', () => {
    const outline = fingerOutline(finger, { x: 65, y: 100, width: 28, angle: -90 });
    // Bord gauche puis bord droit : chaque point sur un bord du doigt, à 1,5 px près.
    expect(outline.length).toBeGreaterThan(20);
    for (const q of outline) expect(Math.min(Math.abs(q.x - 50), Math.abs(q.x - 80))).toBeLessThan(1.5);
    const ys = outline.map((q) => q.y);
    expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(55);
  });

  it('lit la lumière de la photo : exposition, côté sombre, dominante bornée', () => {
    const look = photoLook(finger, { x: 65, y: 100, width: 28, angle: -90 }, { w: 200, h: 200 });
    expect(look.exposure).toBeGreaterThanOrEqual(0.7);
    expect(look.exposure).toBeLessThanOrEqual(1.25);
    // Doigt tourné vers le haut de l'image (angle −90°) : sa gauche, en travers, est à droite de l'image, côté sombre.
    expect(Math.abs(look.shade)).toBeGreaterThan(0.3);
    // Fond très bleu : la dominante reste bornée, l'or reste de l'or.
    const blue = photoLook(() => [40, 60, 220], { x: 65, y: 100, width: 28, angle: -90 }, { w: 200, h: 200 });
    for (const g of blue.gains) expect(Math.abs(g - 1)).toBeLessThanOrEqual(CAST_MAX + 1e-9);
  });

  it('matrice de couleur neutre sans dominante, contraste ni saturation', () => {
    expect(lookMatrix([1, 1, 1], 1, 1)).toBe('1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 1 0');
  });
});
