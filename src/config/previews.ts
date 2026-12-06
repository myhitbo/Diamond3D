/**
 * Gabarit des images d'aperçu (cahier du configurateur, IMG-04) : un seul fichier de réglages.
 *
 * Proposition d'Avraham (L-08, 03/12/2026), à valider sur les six images d'essai : fond sombre de la scène du configurateur,
 * bague sur environ 70 % de la largeur, aucun monogramme. Tout changement ici (ou de l'éclairage, ou de la caméra) fait passer
 * les images à la version suivante (`PREVIEW_VERSION`, src/lib/configurator/share.ts, IMG-09).
 */
export const PREVIEW_TEMPLATE = {
  /** IMG-02 : JPEG carré de 1080 px, 200 Ko au plus. */
  sizePx: 1080,
  maxBytes: 200 * 1024,
  jpegQuality: 84,
  /**
   * Fond : le dégradé de la scène du configurateur (`.stage`, Configurator.module.css), ellipse 70 % × 65 % centrée à 50 % / 44 %.
   * Couleurs de départ, du milieu et du bord.
   */
  background: { inner: '#29231a', middle: '#14120e', outer: '#0b0a08', ellipse: [0.7, 0.65], center: [0.5, 0.44], middleStop: 0.55 },
  /**
   * Largeur de la bague la plus large d'un modèle, en fraction de l'image, et hauteur de la plus haute au plus : un seul cadrage
   * par modèle, pour que la bague ne bouge pas d'une image à l'autre.
   */
  ringWidth: 0.7,
  ringHeight: 0.84,
  /** Aucun monogramme dans l'image ; aucun texte non plus (IMG-03). */
  monogram: false,
} as const;
