import type { HeadDefinition } from '@/lib/library/schema';
import facts from './facts.json';

/** Élément `head-oval-4` du kit d'Avraham (bordereau du 02/12/2026). Noms hébreux : propositions à relire (LNG-03). */
export const headOval4 = {
  id: 'head-oval-4',
  type: 'head',
  name: { fr: 'Quatre griffes', en: 'Four claws', he: 'ארבע שיניים' },
  shape: 'oval',
  referenceStone: { lengthMm: 8.0, widthMm: 6.0 },
  scale: { min: 0.7, max: 1.3 },
  sizes: { options: ['700x500', '800x600', '900x700'], default: '800x600' },
  facts: facts as HeadDefinition['facts'],
} satisfies HeadDefinition;
