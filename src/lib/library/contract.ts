import type { ElementType } from './schema';

/*
 * Contrat des fichiers 3D (cahier du configurateur, section 9) : valeurs partagées par la préparation (`npm run library:build`)
 * et par la validation (`npm run models:validate`). Le contrat est celui du cahier ; ne pas le changer sans avenant.
 */

/** Taille européenne 54 : diamètre intérieur 17,19 mm (FIC-04). */
export const FINGER_54_INNER_DIAMETER_MM = 17.19;

export const TOL = {
  /** Dimensions déclarées dans la fiche (FIC-02). */
  dimensionMm: 0.02,
  /** Taille de doigt (FIC-04). */
  fingerMm: 0.05,
  /** Centrage de l'origine et des ancres sur les axes (FIC-03, FIC-06, FIC-08). */
  frameMm: 0.02,
  /** Aucune pierre ni aucun serti de l'anneau à moins de 2,5 mm de l'axe Y (FIC-05). */
  headClearanceMm: 2.5,
  /** anchor_head enfoncé de 0,2 mm dans le métal (FIC-06). */
  anchorDepthMm: 0.2,
  /** Le métal de la tête descend de 0,3 mm au moins sous son origine (FIC-07). */
  headSinkMm: 0.3,
  /** Jusqu'à 0,5 mm au-dessus de l'origine, la tête tient dans 3,0 × 2,0 mm (X × Z) (FIC-07). */
  footXMm: 3.0,
  footZMm: 2.0,
  /** Pointe de la culasse de la pierre de référence à 0,5 mm au moins au-dessus de l'origine de la tête (FIC-08). */
  culetClearanceMm: 0.5,
  /** Les griffes touchent la pierre de référence sans la traverser de plus de 0,05 mm (FIC-10). */
  clawPenetrationMm: 0.05,
  /** Placement contrôlé par test unitaire (ET-04). */
  placementMm: 0.01,
  /** C-2 : rapport longueur ÷ largeur à 15 % au plus de celui de la pierre de référence. */
  aspectRatio: 0.15,
} as const;

/** Budgets après préparation (FIC-11). */
export const BUDGETS: Record<ElementType | 'bandWithStones', { triangles: number; bytes: number }> = {
  band: { triangles: 15_000, bytes: 120 * 1024 },
  bandWithStones: { triangles: 35_000, bytes: 250 * 1024 },
  head: { triangles: 20_000, bytes: 120 * 1024 },
  stone: { triangles: 1_000, bytes: 30 * 1024 },
};
/** Toute combinaison d'un modèle (FIC-11). */
export const COMBINATION_BUDGET = { bytes: 400 * 1024, triangles: 60_000, drawCalls: 12 } as const;

/** Pièces admises par type d'élément (FIC-05, FIC-07, FIC-09). `pairs` : pièces qui vont ensemble. */
export const PIECES_BY_TYPE: Record<ElementType, { required: string[]; optional: string[]; anchors: string[]; pairs: [string, string][] }> = {
  band: { required: ['metal_shank'], optional: ['metal_settings_side', 'gem_side'], anchors: ['anchor_head'], pairs: [['metal_settings_side', 'gem_side']] },
  head: { required: ['metal_head'], optional: ['metal_settings_halo', 'gem_halo'], anchors: ['anchor_stone'], pairs: [['metal_settings_halo', 'gem_halo']] },
  stone: { required: ['gem_center'], optional: [], anchors: [], pairs: [] },
};
