import { libraryCombinations } from '../configurator/library';
import { defaultState } from '../configurator/logic';
import { isLibrary, type AnyConfig, type AnyModel } from '../configurator/share';
import type { ConfigState } from '../configurator/schema';

/**
 * Combinaisons visuelles proposées d'un modèle (IMG-01), une par clé visuelle (sans l'origine) : toutes celles d'une bague
 * assemblée, options retirées comprises (leurs liens et leurs images restent valides, C-4) ; pour une bague d'atelier, chaque
 * composition dans chaque métal, pierres par défaut. Sans lecture de fichier : utilisable par les pages.
 */
export function visualCombinationsOf(m: AnyModel): AnyConfig[] {
  if (isLibrary(m)) return libraryCombinations(m, { includeRetired: true });
  const d = defaultState(m);
  return m.compositions.flatMap((c) => m.metals.options.map((metal): ConfigState => ({ ...d, composition: c.id, metal })));
}
