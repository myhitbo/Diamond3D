import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ALL_LIBRARY_MODELS, MODELS } from '@/models';
import { PREVIEW_TEMPLATE } from '@/config/previews';
import { PREVIEW_DIR, PREVIEW_VERSION, previewImagePath } from '@/lib/configurator/share';
import { imageEntry, readManifest, staleImages, visualCombinations } from '@/lib/previews/manifest';

/*
 * Images d'aperçu (cahier du configurateur, IMG-01, IMG-02, IMG-07, REC-06) : une image par combinaison visuelle proposée, à jour
 * d'après le manifeste. Le test compare des empreintes ; il ne rend rien. Les refaire :
 *   NEXT_PUBLIC_LIBRARY_MODELS=1 npm run build && CHROMIUM_PATH=… NEXT_PUBLIC_LIBRARY_MODELS=1 npm run render:previews
 */
const models = [...Object.values(MODELS), ...Object.values(ALL_LIBRARY_MODELS)];

/** Dimensions d'un JPEG lues dans son en-tête (marqueur SOF), et nombre de composantes. */
function jpegInfo(b: Buffer) {
  expect(b[0] === 0xff && b[1] === 0xd8, 'signature JPEG').toBe(true);
  let i = 2;
  while (i < b.length) {
    const marker = b[i + 1];
    const len = b.readUInt16BE(i + 2);
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker))
      return { height: b.readUInt16BE(i + 5), width: b.readUInt16BE(i + 7), components: b[i + 9], bits: b[i + 4] };
    if (marker === 0xe1) throw new Error('métadonnées EXIF présentes');
    i += 2 + len;
  }
  throw new Error('en-tête JPEG illisible');
}

describe('images d’aperçu', () => {
  it('161 combinaisons visuelles : 35 bagues d’atelier et 126 assemblées', () => {
    expect(models.reduce((s, m) => s + visualCombinations(m).length, 0)).toBe(161);
  });

  it('manifeste de la version en cours (IMG-09)', () => {
    expect(readManifest().version).toBe(PREVIEW_VERSION);
  });

  it('aucune image absente ni périmée (IMG-01, IMG-07)', () => {
    expect(staleImages(models).map((x) => `${x.entry} : ${x.reason}`)).toEqual([]);
  });

  it('chaque image au format IMG-02 : JPEG 1080 × 1080, 8 bits, trois composantes, 200 Ko au plus, sans métadonnées', () => {
    for (const m of models)
      for (const c of visualCombinations(m)) {
        const file = join('public', previewImagePath(m, c));
        expect(file).toBe(join('public', PREVIEW_DIR, imageEntry(m, c)));
        expect(existsSync(file), file).toBe(true);
        expect(statSync(file).size, file).toBeLessThanOrEqual(PREVIEW_TEMPLATE.maxBytes);
        expect(jpegInfo(readFileSync(file)), file).toEqual({ width: 1080, height: 1080, components: 3, bits: 8 });
      }
  });
});
