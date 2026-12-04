import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ALL_LIBRARY_MODELS, MODELS } from '@/models';
import { defaultState, posterPath } from '@/lib/configurator/logic';

// Images fixes de la scène (scripts/render/posters.ts) : une par modèle et par métal proposé, sinon un modèle ajouté au
// catalogue chargerait sans image (et resterait vide sans WebGL). Les refaire : npm run build, puis npm run render:posters.
describe('images fixes de la scène 3D', () => {
  for (const m of Object.values(MODELS)) {
    it(`${m.id} : une image par métal, pour la configuration par défaut`, () => {
      for (const metal of m.metals.options) {
        const path = posterPath(m, { ...defaultState(m), metal });
        expect(path).toBe(`/images/affiches/${m.id}-${metal}.webp`);
        expect(existsSync(join('public', path!)), path!).toBe(true);
      }
    });
  }

  // Bagues assemblées (cahier du configurateur, IMG-11) : les leurs, même règle (configuration par défaut, un fichier par métal).
  for (const m of Object.values(ALL_LIBRARY_MODELS)) {
    it(`${m.id} : une image par métal, pour la configuration par défaut`, () => {
      for (const metal of m.metals.options) {
        const path = `/images/affiches/${m.id}-${metal}.webp`;
        expect(existsSync(join('public', path)), path).toBe(true);
      }
    });
  }

  it("aucune image pour une autre composition : elle montrerait d'autres pièces", () => {
    const m = MODELS['ring-001'];
    const other = m.compositions.find((c) => c.id !== m.defaultComposition)!;
    expect(posterPath(m, { ...defaultState(m), composition: other.id })).toBeNull();
  });

  it("l'origine des pierres ne change pas l'image (même rendu)", () => {
    const m = MODELS['ring-001'];
    const d = defaultState(m);
    const origin = d.diamondOrigin === 'natural' ? 'lab-grown' : 'natural';
    expect(posterPath(m, { ...d, diamondOrigin: origin })).toBe(posterPath(m, d));
  });
});
