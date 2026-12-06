/*
 * Noms écrits dans les adresses, partagés par la logique du configurateur (`logic.ts`) et par les règles d'en-tête que lit
 * `next.config.ts` (`earlyPoster.ts`). Ce fichier n'importe rien : la configuration de Next ne résout pas les alias d'import
 * (`@/…`) des fichiers qu'elle charge, et `logic.ts` en utilise.
 */

/** Préfixe du paramètre d'adresse d'un emplacement de pierre (`stone-center`). */
export const SLOT_PARAM = 'stone-';

/** Dossier des images fixes de la scène (`scripts/render/posters.ts`), servi depuis `public/`. */
export const POSTER_DIR = '/images/affiches';
