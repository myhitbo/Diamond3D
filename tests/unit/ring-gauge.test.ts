import { describe, expect, it } from 'vitest';
import { SIZE_RANGE } from '@/content/guides/types';
import { CARD, cellOf, COPY, discsSvg, GAUGE_LOCALES, GAUGE_SIZES, gaugeHtml, GRID, innerDiameterMm, scaleSvg, SCALE_LINE_MM } from '../../scripts/guides/ring-gauge';

// Gabarit de taille de bague à imprimer (scripts/guides/ring-gauge.ts) : une cote fausse donne une bague à la mauvaise
// taille. Ces tests contrôlent les cotes écrites dans la page ; `scripts/guides/verify_ring_gauge.py` mesure le PDF produit.

const discs = (svg: string) => [...svg.matchAll(/<circle class="disc" data-size="(\d+)" cx="([\d.]+)" cy="([\d.]+)" r="([\d.]+)"\/>/g)].map((m) => ({ size: +m[1], cx: +m[2], cy: +m[3], r: +m[4] }));

describe('gabarit de taille de bague', () => {
  it('une taille européenne est un tour intérieur en millimètres : diamètre = taille ÷ π', () => {
    expect(innerDiameterMm(52)).toBeCloseTo(16.552, 3);
    expect(innerDiameterMm(44)).toBeCloseTo(14.006, 3);
    expect(innerDiameterMm(70)).toBeCloseTo(22.282, 3);
  });

  it('tailles 44 à 70, sans trou ; elles couvrent celles du guide', () => {
    expect(GAUGE_SIZES).toEqual(Array.from({ length: 27 }, (_, i) => 44 + i));
    for (const size of SIZE_RANGE) expect(GAUGE_SIZES).toContain(size);
  });

  for (const locale of GAUGE_LOCALES) {
    it(`${locale} : un disque par taille, à son diamètre, au micron près, sans chevauchement`, () => {
      const list = discs(discsSvg(locale));
      expect(list.map((d) => d.size)).toEqual(GAUGE_SIZES);
      for (const d of list) expect(d.r * 2).toBeCloseTo(innerDiameterMm(d.size), 3);
      // Chaque disque tient dans sa case, avec de la marge : deux voisins ne se touchent jamais.
      for (const d of list) {
        expect(d.r).toBeLessThan(GRID.cell / 2 - 1);
        expect(d.r).toBeLessThan(GRID.discY - 0.5);
      }
      // L'unité du dessin est le millimètre : la largeur annoncée en mm est celle du `viewBox`.
      expect(discsSvg(locale)).toContain(`width="${GRID.columns * GRID.cell}mm" height="${4 * GRID.row}mm" viewBox="0 0 ${GRID.columns * GRID.cell} ${4 * GRID.row}"`);
    });

    it(`${locale} : trait de 50 mm et cadre d'une carte bancaire (85,60 × 53,98 mm)`, () => {
      const svg = scaleSvg(locale);
      const line = svg.match(/<line class="scale" x1="([\d.]+)" y1="([\d.]+)" x2="([\d.]+)" y2="([\d.]+)"\/>/)!;
      expect(+line[3] - +line[1]).toBeCloseTo(SCALE_LINE_MM, 6);
      expect(line[2]).toBe(line[4]);
      expect(svg).toContain(`width="${CARD.width}" height="${CARD.height}" rx="${CARD.radius}"`);
      expect([CARD.width, CARD.height]).toEqual([85.6, 53.98]);
      // Même unité : la taille annoncée en mm est celle du `viewBox`.
      const size = svg.match(/width="([\d.]+)mm" height="([\d.]+)mm" viewBox="0 0 ([\d.]+) ([\d.]+)"/)!;
      expect([size[1], size[2]]).toEqual([size[3], size[4]]);
    });

    it(`${locale} : page complète, dans sa langue et son sens d'écriture, avec ou sans la mention d'épreuve`, () => {
      const t = COPY[locale];
      const draft = gaugeHtml(locale, { draft: true });
      expect(draft).toContain(`<html lang="${locale}" dir="${t.dir}">`);
      expect(draft).toContain('@page { size: A4; margin: 0; }');
      for (const text of [t.title, ...t.steps, ...t.notes, t.draft]) expect(draft).toContain(text);
      expect(gaugeHtml(locale, { draft: false })).not.toContain(t.draft);
      // Rien qui sorte de la page : ni image, ni script, ni adresse à charger.
      expect(draft).not.toMatch(/<script|<img|<link|https?:\/\/(?!www\.w3\.org\/2000\/svg)/);
    });
  }

  it('mêmes consignes dans les trois langues ; en hébreu, les tailles se lisent de droite à gauche', () => {
    for (const locale of GAUGE_LOCALES) {
      expect(COPY[locale].steps).toHaveLength(COPY.fr.steps.length);
      expect(COPY[locale].notes).toHaveLength(COPY.fr.notes.length);
      expect(COPY[locale].other).toHaveLength(COPY.fr.other.length);
    }
    expect(cellOf(0, 'fr')).toEqual({ column: 0, row: 0 });
    expect(cellOf(0, 'he')).toEqual({ column: GRID.columns - 1, row: 0 });
    expect(cellOf(7, 'he')).toEqual({ column: GRID.columns - 1, row: 1 });
    const fr = discs(discsSvg('fr'));
    const he = discs(discsSvg('he'));
    expect(he[0].cx).toBeCloseTo(GRID.columns * GRID.cell - fr[0].cx, 6);
    expect(he[0].cy).toBe(fr[0].cy);
  });
});
