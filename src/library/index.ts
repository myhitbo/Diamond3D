import type { BandDefinition, HeadDefinition, StoneDefinition } from '@/lib/library/schema';
import { bandClassic18 } from './band-classic-18/definition';
import { bandPave18 } from './band-pave-18/definition';
import { headRound4 } from './head-round-4/definition';
import { headRound6 } from './head-round-6/definition';
import { headOval4 } from './head-oval-4/definition';
import { stoneRound } from './stone-round/definition';
import { stoneOval } from './stone-oval/definition';

/**
 * Registre des éléments de la bibliothèque. Ajouter un élément = son dossier (`facts.json` généré par `npm run library:build`,
 * `definition.ts` écrit à la main) et une ligne ici (docs/LIBRARY_PIPELINE.md). Un élément publié n'est jamais retiré (C-4).
 */
export const ELEMENTS: Record<string, BandDefinition | HeadDefinition | StoneDefinition> = {
  [bandClassic18.id]: bandClassic18,
  [bandPave18.id]: bandPave18,
  [headRound4.id]: headRound4,
  [headRound6.id]: headRound6,
  [headOval4.id]: headOval4,
  [stoneRound.id]: stoneRound,
  [stoneOval.id]: stoneOval,
};

export const getElement = (id: string) => ELEMENTS[id];
