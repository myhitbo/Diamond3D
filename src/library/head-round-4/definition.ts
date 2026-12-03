import type { HeadDefinition } from '@/lib/library/schema';
import facts from './facts.json';

/** Élément `head-round-4` du kit d'Avraham (bordereau du 02/12/2026). Noms hébreux : propositions à relire (LNG-03). */
export const headRound4 = {
  id: 'head-round-4',
  type: 'head',
  name: { fr: 'Quatre griffes', en: 'Four claws', he: 'ארבע שיניים' },
  shape: 'round',
  referenceStone: { lengthMm: 6.5, widthMm: 6.5 },
  scale: { min: 0.7, max: 1.3 },
  sizes: { options: ['520', '580', '650'], default: '650' },
  facts: facts as HeadDefinition['facts'],
} satisfies HeadDefinition;
