import { z } from 'zod';
import { Localized, MetalId, RequestStone } from '../configurator/schema';

/*
 * Bibliothèque d'éléments 3D (cahier du configurateur, sections 6, 8 et 9) : anneaux, têtes et pierres modélisés par Avraham,
 * assemblés en direct par le moteur (`src/lib/configurator/assembly.ts`). Mêmes trois couches que les bagues d'atelier :
 * - fiche de l'élément (`assets/library/recipes/<id>.json`) : écrite par Avraham, contrôlée par `npm run library:build` ;
 * - faits (`src/library/<id>/facts.json`) : générés par la préparation, jamais écrits à la main ;
 * - définition (`src/library/<id>/definition.ts`) : règles écrites à la main (noms, tailles proposées, plage d'échelle).
 */

/** Identifiants des modèles et des éléments : minuscules, chiffres et tirets (C-3). Le tiret bas est réservé aux clés. */
export const ElementId = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'minuscules, chiffres et tirets seulement (C-3)');

export const ElementType = z.enum(['band', 'head', 'stone']);
export type ElementType = z.infer<typeof ElementType>;

/** Formes de pierre d'une tête ou d'une pierre de la bibliothèque. */
export const LibraryShape = z.enum(['round', 'oval', 'pear', 'emerald', 'princess', 'marquise', 'heart', 'cushion', 'radiant', 'asscher']);
export type LibraryShape = z.infer<typeof LibraryShape>;

const Dimensions = z.object({ lengthMm: z.number().positive(), widthMm: z.number().positive() });
export type Dimensions = z.infer<typeof Dimensions>;

/** Licence d'un élément créé par Avraham (FIC-14). */
export const OWN_LICENSE = 'création JR Diamond';

/* ---------- Fiche de l'élément (FIC-13), écrite par Avraham ---------- */

const RecipeBase = z.object({
  id: ElementId,
  units: z.enum(['mm', 'm']),
  author: z.string().min(1),
  createdOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'date au format AAAA-MM-JJ'),
  tool: z.string().min(1),
  license: z.string().min(1),
  /** Adresse de la licence écrite d'un fichier tiers (FIC-14) ; `null` pour une création JR Diamond. */
  sourceUrl: z.string().url().nullable(),
  /** Date à laquelle la licence du fichier tiers a été lue (FIC-14). */
  sourceReadOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

export const ElementRecipe = z.discriminatedUnion('type', [
  RecipeBase.extend({
    type: z.literal('band'),
    /** Largeur nominale, mesurée à la base de l'anneau, à l'opposé de la tête. */
    nominalWidthMm: z.number().positive(),
  }),
  RecipeBase.extend({ type: z.literal('head'), shape: LibraryShape, referenceStone: Dimensions }),
  RecipeBase.extend({ type: z.literal('stone'), shape: LibraryShape, referenceSize: Dimensions }),
]);
export type ElementRecipe = z.infer<typeof ElementRecipe>;

/* ---------- Faits mesurés par la préparation (`npm run library:build`) ---------- */

const Vec3 = z.array(z.number()).length(3);
const Box = z.array(Vec3).length(2);

export const PieceName = z.enum(['metal_shank', 'metal_settings_side', 'gem_side', 'metal_head', 'metal_settings_halo', 'gem_halo', 'gem_center']);
export type PieceName = z.infer<typeof PieceName>;

export const ElementFacts = z.object({
  $comment: z.string().optional(),
  id: ElementId,
  type: ElementType,
  /** Fichier publié, servi depuis `public/`. */
  glb: z.string().startsWith('/models/library/'),
  glbBytes: z.number().int().positive(),
  source: z.object({ file: z.string(), sha256: z.string().length(64), bytes: z.number().int().positive(), units: z.enum(['mm', 'm']) }),
  recipe: z.object({ sha256: z.string().length(64) }),
  /** Pièces du fichier publié, dans le repère de l'élément, en millimètres. */
  pieces: z.array(
    z.object({ name: PieceName, kind: z.enum(['metal', 'gem']), trianglesRaw: z.number().int().positive(), trianglesWeb: z.number().int().positive(), boundsMm: Box }),
  ),
  trianglesWeb: z.number().int().positive(),
  drawCalls: z.number().int().positive(),
  boundsMm: Box,
  /** Ancres (objets vides) : seule leur position compte (FIC-06, FIC-08), en millimètres. */
  anchors: z.object({ anchor_head: Vec3.optional(), anchor_stone: Vec3.optional() }),
  /** Cotes mesurées sur le maillage. */
  measured: z.object({
    innerDiameterMm: z.number().positive().optional(),
    baseWidthMm: z.number().positive().optional(),
    lengthMm: z.number().positive().optional(),
    widthMm: z.number().positive().optional(),
    depthBelowGirdleMm: z.number().positive().optional(),
  }),
});
export type ElementFacts = z.infer<typeof ElementFacts>;

/* ---------- Définitions des éléments, écrites à la main ---------- */

const ElementBase = z.object({ id: ElementId, facts: ElementFacts });

export const BandDefinition = ElementBase.extend({
  type: z.literal('band'),
  name: Localized,
  /** Largeur nominale affichée au client (EF-11), reprise de la fiche. */
  nominalWidthMm: z.number().positive().optional(),
});
export type BandDefinition = z.infer<typeof BandDefinition>;

export const HeadDefinition = ElementBase.extend({
  type: z.literal('head'),
  shape: LibraryShape,
  name: Localized,
  /** Pierre de référence pour laquelle la tête est dessinée (FIC-10). */
  referenceStone: Dimensions,
  /** Plage d'échelle admise (C-2), par exemple 0,70 à 1,30. */
  scale: z.object({ min: z.number().positive(), max: z.number().positive() }),
  /** Tailles de pierre proposées avec cette tête (`src/config/stones.ts`), dans l'ordre d'affichage, et la taille par défaut. */
  sizes: z.object({ options: z.array(z.string()).min(1), default: z.string(), retired: z.array(z.string()).optional() }),
});
export type HeadDefinition = z.infer<typeof HeadDefinition>;

/** Matériau d'une pierre : une donnée (REN-06). La V1 n'en a qu'un. */
export const StoneMaterial = z.enum(['diamond']);

export const StoneDefinition = ElementBase.extend({
  type: z.literal('stone'),
  shape: LibraryShape,
  referenceSize: Dimensions,
  material: StoneMaterial,
});
export type StoneDefinition = z.infer<typeof StoneDefinition>;

export const ElementDefinition = z.discriminatedUnion('type', [BandDefinition, HeadDefinition, StoneDefinition]);
export type ElementDefinition = z.infer<typeof ElementDefinition>;

/* ---------- Tailles de pierre (`src/config/stones.ts`) ---------- */

export const StoneSizeId = z.string().regex(/^\d{3,4}(x\d{3,4})?$/, 'dimensions en centièmes de mm : « 650 » ou « 800x600 »');

export const StoneSize = z.object({
  id: StoneSizeId,
  shape: LibraryShape,
  lengthMm: z.number().positive(),
  widthMm: z.number().positive(),
  /**
   * Poids indicatif (R-07) : jamais sans source. `source` : adresse d'un tableau publié, ou référence datée de la réponse de
   * l'atelier (`confirmedByWorkshop`). `provisional` : valeur gardée en attendant la réponse de l'atelier.
   */
  nominalCarat: z
    .object({ value: z.number().positive(), source: z.string().min(1), readOn: z.string().optional(), confirmedByWorkshop: z.boolean(), provisional: z.boolean() })
    .optional(),
});
export type StoneSize = z.infer<typeof StoneSize>;

/* ---------- Modèle assemblé (`src/models/<id>/definition.ts`) ---------- */

export const LibraryModelDefinition = z.object({
  id: ElementId,
  source: z.literal('library'),
  status: z.enum(['draft', 'review', 'published']),
  /** C-5 : un modèle publié exige que l'atelier ait confirmé, par Avraham, chaque combinaison proposée. */
  workshopValidated: z.boolean(),
  category: z.enum(['ring', 'engagement-ring', 'wedding-band', 'ring-set']),
  name: Localized,
  description: Localized,
  assembly: z.object({
    bands: z.object({ options: z.array(ElementId).min(1), default: ElementId, retired: z.array(ElementId).optional() }),
    /** Têtes dans l'ordre d'affichage ; aucune pour une alliance sans pierre. */
    heads: z.object({ options: z.array(ElementId), default: ElementId.nullable(), retired: z.array(ElementId).optional() }),
    /** Pierre centrale de chaque forme proposée. */
    stones: z.array(ElementId),
  }),
  metals: z.object({ options: z.array(MetalId).min(1), default: MetalId, availabilityConfirmed: z.boolean() }),
  diamondOrigins: z
    .object({
      options: z.array(z.enum(['natural', 'lab-grown'])).min(1),
      default: z.enum(['natural', 'lab-grown']),
      affectsRendering: z.literal(false),
    })
    .nullable(),
  /** Formes non proposées, et pierres non modélisées : boutons « sur demande », comme sur les bagues d'atelier (EF-12). */
  shapesOnRequest: z.array(z.enum(['round', 'oval', 'pear', 'emerald', 'princess', 'marquise'])),
  stonesOnRequest: z.array(RequestStone),
  pricing: z.object({ mode: z.literal('quote') }),
});
export type LibraryModelDefinition = z.infer<typeof LibraryModelDefinition>;

/** Configuration d'une bague assemblée. `head` et `stoneSize` valent `null` pour une alliance sans tête. */
export type LibraryConfig = {
  band: string;
  head: string | null;
  stoneSize: string | null;
  metal: MetalId;
  origin: 'natural' | 'lab-grown' | null;
};
