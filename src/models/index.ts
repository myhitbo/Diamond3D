import type { ModelDefinition } from '@/lib/configurator/schema';
import type { LibraryModelDefinition } from '@/lib/library/schema';
import { LIBRARY_ENABLED } from '@/config/library';
import { ring001 } from './ring-001/definition';
import { ring002 } from './ring-002/definition';
import { ring003 } from './ring-003/definition';
import { libSolitaire } from './lib-solitaire/definition';
import { REFERENCE_MODELS } from './reference';

export { REFERENCE_MODELS, REFERENCE_CATEGORIES, REFERENCE_COLLECTIONS, referenceCollection, isGeneratedReference, referenceVariants, isReferenceVariant } from './reference';

/** Registre des bagues d'atelier, dans l'ordre d'affichage. Ajouter un modèle = ajouter son dossier et une ligne ici. */
export const MODELS: Record<string, ModelDefinition> = {
  [ring001.id]: ring001,
  [ring002.id]: ring002,
  [ring003.id]: ring003,
};

/**
 * Registre des bagues assemblées (bibliothèque d'éléments), dans l'ordre d'affichage, après les bagues d'atelier.
 * Vide tant que l'interrupteur `NEXT_PUBLIC_LIBRARY_MODELS` est fermé (SEC-07) : le site public reste inchangé.
 */
export const ALL_LIBRARY_MODELS: Record<string, LibraryModelDefinition> = {
  [libSolitaire.id]: libSolitaire,
};
export const LIBRARY_MODELS: Record<string, LibraryModelDefinition> = LIBRARY_ENABLED ? ALL_LIBRARY_MODELS : {};

export type AnyModel = ModelDefinition | LibraryModelDefinition;

export const getModel = (id: string): ModelDefinition | undefined => MODELS[id];
/** Modèle du configurateur « à composition » : bague d'atelier ou modèle de référence d'un tiers (`src/models/reference`). */
export const getConfiguratorModel = (id: string): ModelDefinition | undefined => MODELS[id] ?? REFERENCE_MODELS[id];
export const listReferenceModels = (): ModelDefinition[] => Object.values(REFERENCE_MODELS);
export const getLibraryModel = (id: string): LibraryModelDefinition | undefined => LIBRARY_MODELS[id];
/** Tout modèle affiché par le site : bagues d'atelier, puis bagues assemblées si l'interrupteur est ouvert. */
export const getAnyModel = (id: string): AnyModel | undefined => MODELS[id] ?? LIBRARY_MODELS[id];
/** Modèles qui acceptent un devis : ceux du site, plus les modèles de référence (pas de fiche d'aperçu pour eux). */
export const getQuotableModel = (id: string): AnyModel | undefined => getAnyModel(id) ?? REFERENCE_MODELS[id];
export const listModels = (): AnyModel[] => [...Object.values(MODELS), ...Object.values(LIBRARY_MODELS)];
