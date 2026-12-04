import type { BandDefinition } from '@/lib/library/schema';
import facts from './facts.json';

/** Élément `band-pave-18` du kit d'Avraham (bordereau du 02/12/2026). Noms hébreux : propositions à relire (LNG-03). */
export const bandPave18 = {
  id: 'band-pave-18',
  type: 'band',
  name: { fr: 'Pavé 1,8 mm', en: 'Pavé 1.8 mm', he: 'פאווה 1.8 מ"מ' },
  nominalWidthMm: 1.8,
  facts: facts as BandDefinition['facts'],
} satisfies BandDefinition;
