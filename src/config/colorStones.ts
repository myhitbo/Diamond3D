import type { RequestStone } from '@/lib/configurator/schema';

/**
 * Aperçu 3D des pierres de couleur proposées sur demande (retour du 6/12 : « débrouille-toi pour en trouver »). Aucune pierre
 * n'est modélisée à part : la pierre centrale du modèle garde sa taille et sa géométrie, seul son matériau change (teinte et
 * indice de réfraction). Couleurs indicatives, choisies pour une pierre de belle couleur ; la pierre réelle est choisie avec
 * l'atelier. Indices : émeraude (béryl) ≈ 1,57–1,58, rubis et saphir (corindon) ≈ 1,76–1,77 (GIA, fiches des gemmes).
 * Le diamant de couleur n'a pas d'aperçu : sa couleur (jaune, rose, bleu…) se décide dans le devis.
 */
export type ColorStone = Exclude<RequestStone, 'colored-diamond'>;

export const COLOR_STONES: Record<ColorStone, { color: string; ior: number }> = {
  emerald: { color: '#14804a', ior: 1.58 },
  ruby: { color: '#d0153a', ior: 1.77 },
  sapphire: { color: '#2347c4', ior: 1.77 },
};

export const isColorStone = (stone: RequestStone): stone is ColorStone => stone in COLOR_STONES;
