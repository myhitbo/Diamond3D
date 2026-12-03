import type { StoneDefinition } from '@/lib/library/schema';
import facts from './facts.json';

/** Élément `stone-round` du kit d'Avraham (bordereau du 02/12/2026). Noms hébreux : propositions à relire (LNG-03). */
export const stoneRound = {
  id: 'stone-round',
  type: 'stone',
  shape: 'round',
  referenceSize: { lengthMm: 6.5, widthMm: 6.5 },
  material: 'diamond',
  facts: facts as StoneDefinition['facts'],
} satisfies StoneDefinition;
