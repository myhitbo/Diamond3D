import manifest from '../../../public/images/apercus/v2/manifest.json';
import type { AnyConfig, AnyModel } from '../configurator/share';
import { visualKey } from '../configurator/share';

/**
 * Images d'aperçu présentes dans le dépôt, lues dans le manifeste (IMG-06) au moment de la construction. Sert à la fiche d'une
 * option retirée (IMG-19) : son image n'est plus refaite et peut manquer ; la fiche s'affiche alors sans image.
 */
const IMAGES = new Set(Object.keys((manifest as { images: Record<string, unknown> }).images));

export const hasPreviewImage = (m: AnyModel, c: AnyConfig) => IMAGES.has(`${m.id}/${visualKey(m, c)}.jpg`);
