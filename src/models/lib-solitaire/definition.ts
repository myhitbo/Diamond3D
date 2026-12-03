import type { LibraryModelDefinition } from '@/lib/library/schema';

/**
 * Premier modèle assemblé, `lib-solitaire` (cahier du configurateur, section 9 ; bordereaux d'Avraham du 02/12/2026) :
 * deux anneaux, trois têtes, deux pierres, sept métaux, soit 126 combinaisons visibles.
 *
 * Bague assemblée (R-02) : une illustration composée d'éléments de la bibliothèque, jamais un fichier de fabrication (R-01) ;
 * sa mention est TXT-02. Tailles et poids provisoires (`src/config/stones.ts`). L'atelier n'a pas encore confirmé qu'il sait
 * fabriquer chaque combinaison (question 1 du message d'Avraham) : `workshopValidated: false`, modèle en `draft` (C-5).
 * Noms hébreux : propositions du bordereau, à relire (LNG-03).
 */
export const libSolitaire = {
  id: 'lib-solitaire',
  source: 'library',
  status: 'draft',
  workshopValidated: false,
  category: 'engagement-ring',
  name: { fr: 'Solitaire à composer', en: 'Build-your-own solitaire', he: 'סוליטר בעיצוב אישי' },
  description: {
    fr: 'Composez votre solitaire : la pierre, le serti, l’anneau et le métal.',
    en: 'Compose your solitaire: the stone, the setting, the band and the metal.',
    he: 'הרכיבו את הסוליטר שלכם: האבן, השיבוץ, הטבעת והמתכת.',
  },
  assembly: {
    bands: { options: ['band-classic-18', 'band-pave-18'], default: 'band-classic-18' },
    heads: { options: ['head-round-4', 'head-round-6', 'head-oval-4'], default: 'head-round-4' },
    stones: ['stone-round', 'stone-oval'],
  },
  metals: {
    // Atelier, 3/11 : or 14 k et 18 k (jaune, blanc, rose) et platine ; or jaune 14 k par défaut (16/11). Catalogue inchangé (R-06).
    options: ['yellow-gold-14k', 'white-gold-14k', 'rose-gold-14k', 'yellow-gold-18k', 'white-gold-18k', 'rose-gold-18k', 'platinum-950'],
    default: 'yellow-gold-14k',
    availabilityConfirmed: true,
  },
  diamondOrigins: { options: ['natural', 'lab-grown'], default: 'natural', affectsRendering: false },
  // Formes non proposées par ce modèle et pierres de couleur : « sur demande », la 3D ne change pas (EF-12).
  shapesOnRequest: ['pear', 'emerald', 'princess', 'marquise'],
  stonesOnRequest: ['colored-diamond', 'emerald', 'sapphire', 'ruby'],
  pricing: { mode: 'quote' },
} satisfies LibraryModelDefinition;
