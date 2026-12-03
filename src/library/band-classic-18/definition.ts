import type { BandDefinition } from '@/lib/library/schema';
import facts from './facts.json';

/** Élément `band-classic-18` du kit d'Avraham (bordereau du 02/12/2026). Noms hébreux : propositions à relire (LNG-03). */
export const bandClassic18 = {
  id: 'band-classic-18',
  type: 'band',
  name: { fr: 'Classique 1,8 mm', en: 'Classic 1.8 mm', he: 'קלאסית 1.8 מ"מ' },
  nominalWidthMm: 1.8,
  facts: facts as BandDefinition['facts'],
} satisfies BandDefinition;
