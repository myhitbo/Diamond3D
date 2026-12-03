import { describe, expect, it } from 'vitest';
import { STONE_SIZES } from '@/config/stones';
import { ELEMENTS } from '@/library';
import { ALL_LIBRARY_MODELS, MODELS } from '@/models';
import { libSolitaire } from '@/models/lib-solitaire/definition';
import { apply, assembleLibrary, assembleWorkshop, libraryFraming, piecesBounds } from '@/lib/configurator/assembly';
import {
  changeBand,
  changeHead,
  changeMetal,
  changeOrigin,
  changeShape,
  changeSize,
  head,
  libraryCombinations,
  libraryDefault,
  libraryFromParams,
  libraryToParams,
  shapeOptions,
  sizeFitsHead,
  stone,
} from '@/lib/configurator/library';
import {
  caratText,
  configKey,
  configuratorUrl,
  parseKey,
  previewImagePath,
  previewPagePath,
  stoneSizeLabel,
  stoneSizeText,
  summarize,
  summaryText,
  visualKey,
} from '@/lib/configurator/share';
import { defaultState } from '@/lib/configurator/logic';
import { LibraryModelDefinition, type HeadDefinition, type LibraryConfig } from '@/lib/library/schema';
import { TOL } from '@/lib/library/contract';
import { LOCALES } from '@/lib/configurator/schema';

const m = libSolitaire as LibraryModelDefinition;
const d = libraryDefault(m);

describe('modèle assemblé lib-solitaire', () => {
  it('suit le schéma, en brouillon tant que l’atelier n’a pas validé (C-5)', () => {
    expect(LibraryModelDefinition.parse(m)).toBeTruthy();
    expect(m.status).toBe('draft');
    expect(m.workshopValidated).toBe(false);
  });
  it('s’ouvre sur l’anneau classique, quatre griffes, ronde de 6,5 mm, or jaune 14 carats (bordereau)', () => {
    expect(d).toEqual({ band: 'band-classic-18', head: 'head-round-4', stoneSize: '650', metal: 'yellow-gold-14k', origin: 'natural' });
  });
  it('propose 126 combinaisons visibles : 2 anneaux × 3 têtes × 3 tailles × 7 métaux (section 9)', () => {
    expect(libraryCombinations(m)).toHaveLength(126);
  });
  it('règle C-2 : chaque taille proposée tient dans la plage de sa tête', () => {
    for (const id of m.assembly.heads.options) {
      const h = head(id)!;
      for (const s of h.sizes.options) expect(sizeFitsHead(h, STONE_SIZES[s]), `${id} ${s}`).toBeNull();
    }
  });
  it('règle C-2 : une taille hors plage ou trop allongée est refusée', () => {
    const h = head('head-oval-4') as HeadDefinition;
    expect(sizeFitsHead(h, { id: '1200x900', shape: 'oval', lengthMm: 12, widthMm: 9 })).toMatch(/hors de la plage/);
    expect(sizeFitsHead(h, { id: '800x500', shape: 'oval', lengthMm: 8, widthMm: 5 })).toMatch(/15 %/);
    expect(sizeFitsHead(h, STONE_SIZES['650'])).toMatch(/forme/);
  });
});

describe('assemblage (ET-03, ET-04)', () => {
  const combos = libraryCombinations(m).filter((c) => c.metal === 'yellow-gold-14k');
  it.each(combos.map((c) => [`${c.band} ${c.head} ${c.stoneSize}`, c] as const))('%s : pierre à la taille choisie, rondiste sur l’ancre', (_, c) => {
    const pieces = assembleLibrary(m, c);
    const gem = pieces.find((p) => p.node === 'gem_center')!;
    const st = stone(gem.key.split('__')[0])!;
    const [lo, hi] = piecesBounds([gem]);
    const size = STONE_SIZES[c.stoneSize!];
    expect(Math.abs(hi[0] - lo[0] - size.widthMm)).toBeLessThanOrEqual(TOL.placementMm);
    expect(Math.abs(hi[2] - lo[2] - size.lengthMm)).toBeLessThanOrEqual(TOL.placementMm);
    expect(st.facts.measured.widthMm).toBeCloseTo(st.referenceSize.widthMm, 2);
    // Centre du rondiste (origine de la pierre) = ancre de la tête mise à l'échelle, posée sur l'ancre de l'anneau.
    const h = head(c.head!)!;
    const headPiece = pieces.find((p) => p.node === 'metal_head')!;
    const expected = apply(headPiece.matrix, h.facts.anchors.anchor_stone!);
    const girdle = apply(gem.matrix, [0, 0, 0]);
    for (let i = 0; i < 3; i++) expect(Math.abs(girdle[i] - expected[i])).toBeLessThanOrEqual(TOL.placementMm);
  });
  it('pose la tête sur l’ancre de l’anneau, sans rotation', () => {
    const pieces = assembleLibrary(m, d);
    const headPiece = pieces.find((p) => p.node === 'metal_head')!;
    expect(apply(headPiece.matrix, [0, 0, 0])).toEqual(ELEMENTS['band-classic-18'].facts.anchors.anchor_head);
    expect([headPiece.matrix[1], headPiece.matrix[2], headPiece.matrix[4], headPiece.matrix[6], headPiece.matrix[8], headPiece.matrix[9]]).toEqual([0, 0, 0, 0, 0, 0]);
  });
  it('affiche toutes les pièces de l’anneau pavé, avec le rendu du pavé pour ses pierres (REN-02)', () => {
    const pieces = assembleLibrary(m, { ...d, band: 'band-pave-18' });
    expect(pieces.map((p) => p.key)).toEqual([
      'band-pave-18__gem_side',
      'band-pave-18__metal_settings_side',
      'band-pave-18__metal_shank',
      'head-round-4__metal_head',
      'stone-round__gem_center',
    ]);
    expect(pieces.find((p) => p.node === 'gem_side')!.gem).toBe('side');
    expect(pieces.find((p) => p.node === 'gem_center')!.gem).toBe('center');
  });
  it('donne pour une bague d’atelier ses nœuds visibles, tels quels', () => {
    const ring = MODELS['ring-001'];
    const pieces = assembleWorkshop(ring, defaultState(ring));
    expect(pieces.every((p) => p.url === ring.asset.glb && p.matrix.join() === '1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1')).toBe(true);
    expect(pieces.find((p) => p.key === 'A__gem_center')?.gem).toBe('center');
  });
  it('cadre le modèle une fois, sur la boîte de toutes ses combinaisons (EF-07)', () => {
    const f = libraryFraming(m);
    expect(f.radiusMm).toBeGreaterThan(12);
    for (const c of libraryCombinations(m)) {
      const [lo, hi] = piecesBounds(assembleLibrary(m, c));
      for (let i = 0; i < 3; i++) expect(Math.max(Math.abs(lo[i] - f.centerMm[i]), Math.abs(hi[i] - f.centerMm[i]))).toBeLessThanOrEqual(f.radiusMm);
    }
  });
});

describe('règles de transition (EF-08)', () => {
  it('T-1 : une autre forme prend la première tête de cette forme et la taille au poids le plus proche, sinon la taille par défaut', () => {
    const oval = changeShape(m, { ...d, stoneSize: '520' }, 'oval');
    // Les ovales n'ont pas de poids sourcé : taille par défaut de la tête.
    expect(oval).toMatchObject({ head: 'head-oval-4', stoneSize: '800x600' });
    const back = changeShape(m, oval, 'round');
    expect(back).toMatchObject({ head: 'head-round-4', stoneSize: '650' });
  });
  it('T-1 : avec des poids des deux côtés, prend le poids le plus proche (à égalité, le plus petit)', () => {
    const sizes = { ...STONE_SIZES };
    try {
      STONE_SIZES['700x500'] = { ...sizes['700x500'], nominalCarat: { value: 0.75, source: 'essai', confirmedByWorkshop: false, provisional: true } };
      STONE_SIZES['800x600'] = { ...sizes['800x600'], nominalCarat: { value: 1.25, source: 'essai', confirmedByWorkshop: false, provisional: true } };
      STONE_SIZES['900x700'] = { ...sizes['900x700'], nominalCarat: { value: 2, source: 'essai', confirmedByWorkshop: false, provisional: true } };
      expect(changeShape(m, { ...d, stoneSize: '580' }, 'oval').stoneSize).toBe('700x500');
      expect(changeShape(m, { ...d, stoneSize: '650' }, 'oval').stoneSize).toBe('700x500'); // 1,00 : 0,25 de chaque côté → la plus petite
    } finally {
      Object.assign(STONE_SIZES, sizes);
    }
  });
  it('T-2 : une autre tête de même forme garde la taille si elle la propose', () => {
    expect(changeHead(m, { ...d, stoneSize: '580' }, 'head-round-6')).toMatchObject({ head: 'head-round-6', stoneSize: '580' });
  });
  it('T-2 : sinon, la taille de largeur la plus proche (à égalité, la plus petite)', () => {
    const fake: HeadDefinition = { ...(head('head-round-6') as HeadDefinition), id: 'head-round-6', sizes: { options: ['520', '650'], default: '650' } };
    const saved = ELEMENTS['head-round-6'];
    try {
      ELEMENTS['head-round-6'] = fake;
      // 5,8 mm : 0,6 de 5,2 et 0,7 de 6,5 → 5,2.
      expect(changeHead(m, { ...d, stoneSize: '580' }, 'head-round-6').stoneSize).toBe('520');
    } finally {
      ELEMENTS['head-round-6'] = saved;
    }
  });
  it('T-3 : l’anneau, le métal ou l’origine ne changent rien d’autre', () => {
    const c: LibraryConfig = { ...d, head: 'head-oval-4', stoneSize: '900x700' };
    expect(changeBand(m, c, 'band-pave-18')).toEqual({ ...c, band: 'band-pave-18' });
    expect(changeMetal(m, c, 'platinum-950')).toEqual({ ...c, metal: 'platinum-950' });
    expect(changeOrigin(m, c, 'lab-grown')).toEqual({ ...c, origin: 'lab-grown' });
  });
  it('T-4 : l’adresse est lue dans l’ordre ; chaque valeur absente, inconnue ou retirée prend la valeur par défaut, une à une', () => {
    const p = new URLSearchParams('band=band-pave-18&head=head-oval-4&stone-size=900x700&metal=rose-gold-18k&origin=lab-grown');
    expect(libraryFromParams(m, p)).toEqual({ band: 'band-pave-18', head: 'head-oval-4', stoneSize: '900x700', metal: 'rose-gold-18k', origin: 'lab-grown' });
    const bad = new URLSearchParams('band=inconnu&head=head-oval-4&stone-size=650&metal=silver&origin=lab-grown');
    expect(libraryFromParams(m, bad)).toEqual({ band: 'band-classic-18', head: 'head-oval-4', stoneSize: '800x600', metal: 'yellow-gold-14k', origin: 'lab-grown' });
    const retired = { ...m, assembly: { ...m.assembly, bands: { ...m.assembly.bands, retired: ['band-pave-18'] } } };
    expect(libraryFromParams(retired, new URLSearchParams('band=band-pave-18')).band).toBe('band-classic-18');
    expect(libraryFromParams(m, libraryToParams({ ...d, metal: 'platinum-950' }))).toEqual({ ...d, metal: 'platinum-950' });
  });
  it('T-5 : « Réinitialiser » revient à la configuration par défaut', () => {
    expect(libraryDefault(m)).toEqual(d);
  });
  it('refuse une taille que la tête ne propose pas', () => {
    expect(changeSize(m, d, '800x600')).toBe(d);
  });
  it('donne les formes dans l’ordre de la première tête de chaque forme', () => {
    expect(shapeOptions(m)).toEqual(['round', 'oval']);
  });
});

describe('clés, chemins et adresses (section 11)', () => {
  it('écrit la clé de l’exemple du cahier', () => {
    const c: LibraryConfig = { band: 'band-classic-18', head: 'head-round-4', stoneSize: '650', metal: 'white-gold-18k', origin: 'lab-grown' };
    expect(configKey(m, c)).toBe('band-classic-18_head-round-4_650_white-gold-18k_lab-grown');
    expect(visualKey(m, c)).toBe('band-classic-18_head-round-4_650_white-gold-18k');
    expect(previewImagePath(m, c)).toBe('/images/apercus/v1/lib-solitaire/band-classic-18_head-round-4_650_white-gold-18k.jpg');
    expect(previewPagePath('fr', m, c)).toBe('/fr/apercu/lib-solitaire/band-classic-18_head-round-4_650_white-gold-18k_lab-grown');
    expect(previewPagePath('he', m, c)).toBe('/he/preview/lib-solitaire/band-classic-18_head-round-4_650_white-gold-18k_lab-grown');
    expect(configuratorUrl('fr', m, c)).toBe(
      '/fr/configurateur/lib-solitaire?band=band-classic-18&head=head-round-4&stone-size=650&metal=white-gold-18k&origin=lab-grown',
    );
    expect(configuratorUrl('en', m, c, { quote: true })).toMatch(/^\/en\/configurator\/lib-solitaire\?.*&devis=1$/);
  });
  it('écrit la clé d’une bague d’atelier (exemple du cahier)', () => {
    const ring = MODELS['ring-001'];
    expect(configKey(ring, defaultState(ring))).toBe('set_yellow-gold-14k_natural_marquise-6x3');
    expect(visualKey(ring, defaultState(ring))).toBe('set_yellow-gold-14k_marquise-6x3');
  });
  it('fait l’aller et retour de chaque clé de chaque combinaison, avec chaque origine', () => {
    for (const c of libraryCombinations(m))
      for (const origin of ['natural', 'lab-grown'] as const) {
        const cfg = { ...c, origin };
        expect(parseKey(m, configKey(m, cfg))).toEqual({ config: cfg, complete: true, retired: [] });
      }
    for (const ring of Object.values(MODELS))
      for (const composition of ring.compositions)
        for (const metal of ring.metals.options) {
          const s = { ...defaultState(ring), composition: composition.id, metal };
          expect(parseKey(ring, configKey(ring, s))?.config).toEqual(s);
        }
  });
  it('complète une clé courte par les valeurs par défaut, et la signale incomplète', () => {
    expect(parseKey(m, 'band-pave-18_head-oval-4')).toEqual({ config: { ...d, band: 'band-pave-18', head: 'head-oval-4', stoneSize: '800x600' }, complete: false, retired: [] });
  });
  it('refuse une clé inconnue, trop longue ou malformée', () => {
    expect(parseKey(m, 'band-classic-18_head-round-4_800x600_white-gold-18k_natural')).toBeNull();
    expect(parseKey(m, 'band-classic-18_head-round-4_650_white-gold-18k_natural_x')).toBeNull();
    expect(parseKey(m, 'band-classic-18_head-round-4_650_silver_natural')).toBeNull();
    expect(parseKey(m, '../etc')).toBeNull();
  });
  it('accepte une option retirée et la signale (C-4)', () => {
    const retired = { ...m, assembly: { ...m.assembly, heads: { ...m.assembly.heads, retired: ['head-round-6'] } } };
    expect(parseKey(retired, 'band-classic-18_head-round-6_650_platinum-950_natural')?.retired).toEqual(['head-round-6']);
  });
  it('donne 161 images d’aperçu : 126 bagues assemblées et 35 bagues d’atelier', () => {
    const library = new Set(libraryCombinations(m).map((c) => visualKey(m, c)));
    const workshop = new Set(
      Object.values(MODELS).flatMap((r) => r.compositions.flatMap((c) => r.metals.options.map((metal) => `${r.id}/${visualKey(r, { ...defaultState(r), composition: c.id, metal })}`))),
    );
    expect(library.size + workshop.size).toBe(161);
  });
});

describe('textes (EF-03, DVS-02, section 16)', () => {
  it('écrit une taille selon la langue, avec le poids s’il est sourcé (EF-03)', () => {
    expect(stoneSizeLabel(STONE_SIZES['650'], 'fr')).toBe('6,5 mm ≈ 1,00 ct');
    expect(stoneSizeLabel(STONE_SIZES['650'], 'en')).toBe('6.5 mm ≈ 1.00 ct');
    expect(stoneSizeLabel(STONE_SIZES['800x600'], 'fr')).toBe('8,0 × 6,0 mm');
    expect(stoneSizeLabel(STONE_SIZES['800x600'], 'en')).toBe('8.0 × 6.0 mm');
    expect(stoneSizeText(STONE_SIZES['800x600'], 'he')).toBe('⁦8.0 × 6.0⁩ מ״מ');
    expect(caratText(STONE_SIZES['520'], 'he')).toBe('≈ 0.50 קראט');
  });
  it('n’affiche jamais un poids sans source ni sans « ≈ » (R-07, TXT-05)', () => {
    for (const s of Object.values(STONE_SIZES)) {
      if (!s.nominalCarat) expect(caratText(s, 'fr')).toBeNull();
      else expect(caratText(s, 'fr')).toMatch(/^≈ /);
    }
  });
  it('donne les lignes de l’annexe C, dans l’ordre de DVS-02', () => {
    const c: LibraryConfig = { band: 'band-classic-18', head: 'head-round-4', stoneSize: '650', metal: 'white-gold-18k', origin: 'lab-grown' };
    const s = summarize(m, c, 'fr');
    expect(s.title).toBe('Solitaire à composer');
    expect(s.lines).toEqual([
      'Anneau : classique 1,8 mm',
      'Serti : quatre griffes',
      'Pierre centrale : ronde 6,5 mm (≈ 1,00 ct)',
      'Métal : Or blanc 18 carats',
      'Origine : synthétique',
    ]);
    expect(s.mention).toBe('Aperçu 3D d’illustration, non contractuel. L’atelier modélise votre bague après votre commande ; vous la validez sur une maquette 3D et une vidéo avant la fonte.');
    expect(summaryText(s).length).toBeLessThanOrEqual(900);
  });
  it('donne un résumé dans chaque langue, pour chaque modèle, avec la mention de sa famille', () => {
    for (const locale of LOCALES) {
      expect(summarize(m, d, locale).lines).toHaveLength(5);
      for (const ring of Object.values(MODELS)) {
        const s = summarize(ring, defaultState(ring), locale);
        expect(s.lines.length).toBeGreaterThanOrEqual(3);
        expect(s.mention).toBeTruthy();
        expect(s.mention).not.toBe(summarize(m, d, locale).mention);
      }
    }
  });
  it('n’écrit ni prix ni « de laboratoire » (R-03, R-08)', () => {
    for (const locale of LOCALES)
      for (const c of libraryCombinations(m).slice(0, 20)) {
        const text = summaryText(summarize(m, { ...c, origin: 'lab-grown' }, locale));
        expect(text).not.toMatch(/₪|€|\$|de laboratoire|à partir de/i);
      }
  });
});

describe('registre', () => {
  it('ne déclare que des éléments connus, avec leurs faits', () => {
    for (const model of Object.values(ALL_LIBRARY_MODELS))
      for (const id of [...model.assembly.bands.options, ...model.assembly.heads.options, ...model.assembly.stones]) expect(ELEMENTS[id]?.facts.id).toBe(id);
  });
});
