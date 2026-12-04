import { describe, expect, it } from 'vitest';
import { STONE_SIZES } from '@/config/stones';
import { ELEMENTS } from '@/library';
import published from '@/library/published.json';
import { ALL_LIBRARY_MODELS, MODELS } from '@/models';
import { facetPlanes, maxPenetration, validateLibrary, type LibraryData } from '@/lib/library/validate';
import type { HeadDefinition, StoneDefinition } from '@/lib/library/schema';

/*
 * REC-03 : chaque contrôle d'ET-06 a un cas d'essai qui échoue volontairement, avec le message attendu.
 * Chaque cas part des données réelles du dépôt (conformes) et casse une seule chose.
 */
const workshopVisuals = Object.values(MODELS).reduce((s, m) => s + m.compositions.length * m.metals.options.length, 0);
const data = (): LibraryData =>
  structuredClone({ elements: ELEMENTS, models: Object.values(ALL_LIBRARY_MODELS), stoneSizes: STONE_SIZES, published, workshopVisuals, previewBytes: 0 });
const fails = (mutate: (d: LibraryData) => void, expected: RegExp) => {
  const d = data();
  mutate(d);
  const errors = validateLibrary(d);
  expect(errors.some((e) => expected.test(e)), `attendu ${expected}, obtenu :\n${errors.join('\n')}`).toBe(true);
};
const headOf = (d: LibraryData, id: string) => d.elements[id] as HeadDefinition;
const stoneOf = (d: LibraryData, id: string) => d.elements[id] as StoneDefinition;

describe('models:validate, bibliothèque (ET-06)', () => {
  it('les données du dépôt sont conformes', () => {
    expect(validateLibrary(data())).toEqual([]);
  });

  it('161 combinaisons visuelles au total : 35 bagues d’atelier et 126 assemblées', () => {
    expect(workshopVisuals).toBe(35);
  });

  describe('faits et définitions cohérents', () => {
    it('facts.json d’un autre élément', () => fails((d) => (d.elements['head-round-4'].facts.id = 'head-round-6'), /facts\.json décrit « head-round-6 »/));
    it('type différent', () => fails((d) => (d.elements['stone-oval'].facts.type = 'head'), /facts\.json de type head, définition de type stone/));
    it('clé du registre différente de l’identifiant', () =>
      fails((d) => {
        d.elements['band-x'] = d.elements['band-classic-18'];
        d.published.elements['band-x'] = 'band';
      }, /différent de sa clé/));
    it('chemin du GLB inattendu', () => fails((d) => (d.elements['stone-round'].facts.glb = '/models/x.glb'), /chemin du GLB inattendu/));
    it('élément absent du registre', () => fails((d) => delete d.elements['head-oval-4'], /« head-oval-4 » absent de src\/library\/index\.ts/));
    it('élément du mauvais type dans le modèle', () => fails((d) => (d.models[0].assembly.bands.options[1] = 'head-round-6'), /« head-round-6 » est un élément de type head, band attendu/));
    it('valeur par défaut absente des options', () => fails((d) => (d.models[0].assembly.bands.default = 'band-autre'), /anneau par défaut « band-autre » absent/));
    it('taille par défaut absente', () => fails((d) => (headOf(d, 'head-round-4').sizes.default = '600'), /taille par défaut « 600 » absente/));
    it('tête sans pierre de sa forme', () => fails((d) => (d.models[0].assembly.stones = ['stone-round']), /head-oval-4 de forme oval sans pierre/));
    it('taille absente de stones.ts', () => fails((d) => headOf(d, 'head-round-4').sizes.options.push('700'), /taille « 700 » de head-round-4 absente/));
    it('identifiant de taille qui ne dit pas ses dimensions', () =>
      fails((d) => {
        d.stoneSizes['650'].lengthMm = 6.4;
        d.stoneSizes['650'].widthMm = 6.4;
      }, /« 640 »/));
  });

  describe('ancres présentes', () => {
    it('anneau sans anchor_head', () => fails((d) => delete d.elements['band-pave-18'].facts.anchors.anchor_head, /band-pave-18 sans ancre anchor_head \(FIC-06\)/));
    it('tête sans anchor_stone', () => fails((d) => delete d.elements['head-round-6'].facts.anchors.anchor_stone, /ancre anchor_stone absente \(FIC-08\)/));
  });

  describe('règle C-2 pour chaque taille', () => {
    it('échelle hors de la plage de la tête', () =>
      fails((d) => {
        d.stoneSizes['900'] = { id: '900', shape: 'round', lengthMm: 9, widthMm: 9 };
        d.published.stoneSizes.push('900');
        headOf(d, 'head-round-4').sizes.options.push('900');
      }, /taille 900 refusée pour head-round-4, échelle en largeur 1\.385 hors de la plage 0\.7–1\.3 \(C-2\)/));
    it('rapport longueur ÷ largeur trop éloigné de la référence', () =>
      fails((d) => {
        d.stoneSizes['800x500'] = { id: '800x500', shape: 'oval', lengthMm: 8, widthMm: 5 };
        d.published.stoneSizes.push('800x500');
        headOf(d, 'head-oval-4').sizes.options.push('800x500');
      }, /taille 800x500 refusée pour head-oval-4, rapport longueur ÷ largeur 1\.600 à plus de 15 %/));
    it('forme différente', () => fails((d) => headOf(d, 'head-oval-4').sizes.options.push('650'), /taille 650 refusée pour head-oval-4, forme round différente/));
  });

  describe('budgets de la section 9 (FIC-11)', () => {
    it('élément trop lourd', () => fails((d) => (d.elements['head-round-4'].facts.glbBytes = 130 * 1024), /head-round-4 : 130 Ko, 120 Ko au plus \(FIC-11\)/));
    it('élément trop dense', () => fails((d) => (d.elements['stone-round'].facts.trianglesWeb = 1200), /stone-round : 1200 triangles, 1000 au plus/));
    it('combinaison trop lourde', () => fails((d) => (d.elements['band-pave-18'].facts.glbBytes = 240 * 1024 + 140 * 1024), /band-pave-18 \+ head-round-\d \+ stone-round pèse \d+ Ko, 400 Ko au plus/));
    it('combinaison trop dense', () =>
      fails((d) => {
        // Chaque élément sous son propre plafond sauf la pierre ; la somme dépasse 60 000.
        d.elements['head-round-6'].facts.trianglesWeb = 19_999;
        d.elements['band-pave-18'].facts.pieces.push({ ...d.elements['band-pave-18'].facts.pieces[0], name: 'gem_side' });
        d.elements['band-pave-18'].facts.trianglesWeb = 34_999;
        d.elements['stone-round'].facts.trianglesWeb = 6_000;
      }, /band-pave-18 \+ head-round-6 \+ stone-round compte 60998 triangles, 60000 au plus/));
    it('trop d’appels de dessin', () => fails((d) => (d.elements['band-classic-18'].facts.drawCalls = 11), /band-classic-18 \+ head-round-4 \+ stone-round demande 13 appels de dessin, 12 au plus/));
  });

  describe('culasse et griffes (FIC-08, FIC-10)', () => {
    it('culasse trop basse', () => fails((d) => (stoneOf(d, 'stone-round').facts.measured.depthBelowGirdleMm = 3.4), /la pointe de la culasse de stone-round est à 0\.350 mm .* 0\.5 mm au moins \(FIC-08\)/));
    it('pénétration mesurée sur une pierre convexe', () => {
      // Cube de 2 mm centré à l'origine : un point à 0,1 mm sous une face est dedans de 0,1 mm ; un point dehors ne compte pas.
      const P = [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]];
      const T = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [2, 3, 7], [2, 7, 6], [1, 2, 6], [1, 6, 5], [0, 4, 7], [0, 7, 3]];
      const planes = facetPlanes(P, T);
      expect(maxPenetration([[0, 0.9, 0]], planes)).toBeCloseTo(0.1, 6);
      expect(maxPenetration([[0, 1.2, 0], [3, 0, 0]], planes)).toBe(0);
    });
  });

  describe('provenance et statut', () => {
    it('modèle publié sans validation de l’atelier (C-5)', () => fails((d) => ((d.models[0].status = 'published'), (d.models[0].workshopValidated = false)), /publié sans workshopValidated.*\(C-5\)/));
  });

  describe('identifiants conformes (C-3) et jamais réutilisés (C-4)', () => {
    it('tiret bas interdit', () =>
      fails((d) => {
        d.elements['band_x'] = { ...d.elements['band-classic-18'], id: 'band_x' };
        d.published.elements['band_x'] = 'band';
      }, /« band_x » non conforme.*\(C-3\)/));
    it('majuscule interdite dans un modèle', () => fails((d) => (d.models[0].id = 'Lib-Solitaire'), /modèle Lib-Solitaire : identifiant non conforme.*\(C-3\)/));
    it('élément publié supprimé', () =>
      fails((d) => {
        delete d.elements['head-round-6'];
        d.models[0].assembly.heads.options = ['head-round-4', 'head-oval-4'];
      }, /élément publié « head-round-6 » introuvable.*retired \(C-4\)/));
    it('identifiant réutilisé pour un autre type', () => fails((d) => (d.published.elements['stone-oval'] = 'head'), /publié comme head, réutilisé comme stone \(C-4\)/));
    it('nouvel élément non inscrit au registre', () =>
      fails((d) => (d.elements['band-new-20'] = { ...d.elements['band-classic-18'], id: 'band-new-20' }), /« band-new-20 » absent de src\/library\/published\.json/));
    it('modèle publié supprimé', () => fails((d) => (d.models = []), /modèle publié « lib-solitaire » introuvable/));
    it('taille publiée supprimée', () => fails((d) => delete d.stoneSizes['900x700'], /taille publiée « 900x700 » introuvable/));
    it('option retirée qui n’est plus listée', () => fails((d) => (d.models[0].assembly.heads.retired = ['head-x']), /« head-x » marqué retiré sans être dans les options/));
    it('valeur par défaut retirée', () => fails((d) => (d.models[0].assembly.heads.retired = ['head-round-4']), /tête par défaut « head-round-4 » retirée \(C-4\)/));
  });

  describe('plafonds de la section 11 (IMG-10)', () => {
    it('plus de 1 500 combinaisons visuelles', () => fails((d) => (d.workshopVisuals = 1400), /1526 combinaisons visuelles, 1500 au plus.*\(IMG-10\)/));
    it('plus de 120 Mo d’images', () => fails((d) => (d.previewBytes = 121 * 1024 * 1024), /121 Mo d'images d'aperçu, 120 Mo au plus.*\(IMG-10\)/));
  });
});
