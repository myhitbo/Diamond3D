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
 * Optique d'une pierre de couleur en rendu complet (`ColorGem.tsx`) :
 * - `absorption` : absorption rouge, verte, bleue par diamètre de pierre traversé (loi de Beer-Lambert). Un rubis laisse passer
 *   le rouge et absorbe le vert et le bleu ; plus le trajet est long, plus la couleur est saturée et sombre ;
 * - `dispersion` : écart des directions rouge et bleue (corindon 0,018, émeraude 0,014 : bien moins que le diamant, 0,044) ;
 * - `glow` : lumière diffusée dans la masse, ajoutée à l'image réfractée ; `haze` : flou de l'image réfractée (inclusions de
 *   l'émeraude) ; `exposure` : gain de l'image réfractée.
 */
export type GemOptics = {
  ior: number;
  absorption: [number, number, number];
  dispersion: number;
  glow: [number, number, number];
  haze: number;
  exposure: number;
};

/** `color` : teinte du rendu simplifié (appareils lents) et des pastilles ; `optics` : rendu complet. */
export const COLOR_STONES: Record<ColorStone, { color: string; ior: number; optics: GemOptics }> = {
  emerald: {
    color: '#14804a',
    ior: 1.58,
    optics: { ior: 1.58, absorption: [12, 1.5, 4.6], dispersion: 0.003, glow: [0.0, 0.06, 0.025], haze: 0.35, exposure: 1.0 },
  },
  ruby: {
    color: '#d0153a',
    ior: 1.77,
    optics: { ior: 1.77, absorption: [0.15, 9, 4.6], dispersion: 0.004, glow: [0.06, 0.0, 0.006], haze: 0, exposure: 1.4 },
  },
  sapphire: {
    color: '#2347c4',
    ior: 1.77,
    optics: { ior: 1.77, absorption: [8, 4, 0.4], dispersion: 0.004, glow: [0.0, 0.006, 0.05], haze: 0, exposure: 1.4 },
  },
};

export const isColorStone = (stone: RequestStone): stone is ColorStone => stone in COLOR_STONES;

/** Aspect d'une pierre dans la 3D : diamant, ou pierre de couleur. L'ordre est celui du rendu (`StoneMesh`) : diamant en tête. */
export type StoneLook = 'diamond' | ColorStone;
export const STONE_LOOKS: readonly StoneLook[] = ['diamond', 'emerald', 'ruby', 'sapphire'];
