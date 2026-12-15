import type { RequestStone } from '@/lib/configurator/schema';

/**
 * Aperçu 3D des pierres de couleur proposées sur demande (retour du 6/12 : « débrouille-toi pour en trouver »). Aucune pierre
 * n'est modélisée à part : la pierre centrale du modèle garde sa taille et sa géométrie, seul son matériau change (teinte et
 * indice de réfraction). Couleurs indicatives, choisies pour une pierre de belle couleur ; la pierre réelle est choisie avec
 * l'atelier. Indices : émeraude (béryl) ≈ 1,57–1,58, rubis et saphir (corindon) ≈ 1,76–1,77 (GIA, fiches des gemmes).
 * Le diamant de couleur n'a pas d'aperçu : sa couleur (jaune, rose, bleu…) se décide dans le devis.
 */
export type ColorStone = Exclude<RequestStone, 'colored-diamond'>;

/**
 * Optique d'une pierre de couleur en rendu complet (`StoneMesh.tsx`), réglée sur des photos de bagues réelles et sur les
 * réglages des logiciels de rendu de joaillerie (couleur et « distance de transparence » de KeyShot, couleur de départ et
 * d'arrivée de ShapeDiver) :
 * - `thin`, `deep` : couleur de la pierre là où la lumière la traverse peu (bord, table vue de face) et là où elle la traverse
 *   longuement (cœur de la pierre) ; une vraie pierre est sombre presque partout, sa couleur vive n'apparaît que par éclats ;
 * - `density` : vitesse du passage de `thin` à `deep`, par diamètre de pierre traversé ;
 * - `contrast` : contraste du studio vu à travers la pierre (zones sombres plus sombres, lumières gardées : « extinction ») ;
 * - `dispersion` : écart des directions rouge et bleue (corindon 0,018, émeraude 0,014 : bien moins que le diamant, 0,044) ;
 * - `haze` : flou de l'image réfractée (une pierre réelle n'est jamais d'une netteté de verre ; inclusions de l'émeraude).
 */
export type GemOptics = {
  ior: number;
  thin: string;
  deep: string;
  density: number;
  contrast: number;
  dispersion: number;
  haze: number;
};

/** `color` : teinte des pastilles ; `optics` : rendu 3D. */
export const COLOR_STONES: Record<ColorStone, { color: string; ior: number; optics: GemOptics }> = {
  emerald: {
    color: '#14804a',
    ior: 1.58,
    optics: { ior: 1.58, thin: '#1ea862', deep: '#053a26', density: 3, contrast: 1.4, dispersion: 0.003, haze: 0.3 },
  },
  ruby: {
    color: '#d0153a',
    ior: 1.77,
    optics: { ior: 1.77, thin: '#e01a30', deep: '#6a000e', density: 3, contrast: 1.4, dispersion: 0.004, haze: 0.08 },
  },
  sapphire: {
    color: '#2347c4',
    ior: 1.77,
    optics: { ior: 1.77, thin: '#2c4cd8', deep: '#141070', density: 3, contrast: 1.4, dispersion: 0.004, haze: 0.08 },
  },
};

export const isColorStone = (stone: RequestStone): stone is ColorStone => stone in COLOR_STONES;

/** Aspect d'une pierre dans la 3D : diamant, ou pierre de couleur. L'ordre est celui du rendu (`StoneMesh`) : diamant en tête. */
export type StoneLook = 'diamond' | ColorStone;
export const STONE_LOOKS: readonly StoneLook[] = ['diamond', 'emerald', 'ruby', 'sapphire'];
