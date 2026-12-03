import type { StoneDefinition } from '@/lib/library/schema';
import facts from './facts.json';

/** Élément `stone-oval` du kit d'Avraham (bordereau du 02/12/2026). Noms hébreux : propositions à relire (LNG-03). */
export const stoneOval = {
  id: 'stone-oval',
  type: 'stone',
  shape: 'oval',
  referenceSize: { lengthMm: 8.0, widthMm: 6.0 },
  material: 'diamond',
  facts: facts as StoneDefinition['facts'],
} satisfies StoneDefinition;
