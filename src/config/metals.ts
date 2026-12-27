import type { Metal, MetalId } from '@/lib/configurator/schema';

/**
 * Catalogue des métaux de l'atelier.
 *
 * - `render` : approximation visuelle (réflectance des métaux), à calibrer sur des
 *   photographies réelles des bijoux JR Diamond. Ce n'est pas une donnée de fabrication.
 *   Or jaune et or rose réglés le 16/12 sur des photos de bagues du commerce envoyées par le propriétaire (« trop fake ») :
 *   mesurées en OKLCH, l'or y est plus pâle (chroma ≈ 0,05 contre 0,09) et plus clair (luminance médiane 0,79 contre 0,60)
 *   que notre rendu, à teinte égale (82° le jaune, 45 à 50° le rose) ; d'où des couleurs plus claires et moins vives, des
 *   reflets plus forts (`gain` : les plus clairs passent au blanc, comme sur les photos), des reflets sombres éclaircis
 *   (`lift`) et moins teintés (`deep`). Or jaune comparé sur fond blanc et choisi par le propriétaire un peu plus jaune que la
 *   mesure (chroma 0,068 contre 0,045) : sur la mesure seule, il tirait vers le beige.
 * - `density` : valeur nominale publiée (tableau « Metal Density Reference Table » de la source),
 *   utilisée seulement pour une estimation de poids. La densité exacte dépend de l'alliage
 *   du fondeur et doit être confirmée par l'atelier.
 *   Or jaune 18 ct recoupé : 15,442 g/cm³ (brevet US 10136708), ≈ 15,58 g/cm³ (Tavex).
 */
const DENSITY_SOURCE = 'https://sobling.jewelry/jewelry-metal-weight-conversion/';

export const METALS: Record<MetalId, Metal> = {
  // 14 carats (58,5 % d'or) : teintes plus pâles que le 18 carats pour le jaune, plus cuivrées pour le rose.
  // Densités : même tableau ; 14 k jaune recoupé à ≈ 13,0 g/cm³ (alliage de fonte PAT A114-PE).
  'yellow-gold-14k': {
    id: 'yellow-gold-14k',
    family: 'yellow',
    titre: '14k',
    name: { fr: 'Or jaune 14 carats', en: '14k yellow gold', he: 'זהב צהוב 14 קראט' },
    render: { color: '#f6daa8', roughness: 0.08, lift: 0.1, deep: 0.3, gain: 1.5 },
    density: { nominalGcm3: 13.05, source: DENSITY_SOURCE, corroborated: true },
  },
  'white-gold-14k': {
    id: 'white-gold-14k',
    family: 'white',
    titre: '14k',
    name: { fr: 'Or blanc 14 carats', en: '14k white gold', he: 'זהב לבן 14 קראט' },
    render: { color: '#efeeeb', roughness: 0.08, lift: 0.1, gain: 1.25 },
    density: { nominalGcm3: 12.75, source: DENSITY_SOURCE, corroborated: false },
  },
  'rose-gold-14k': {
    id: 'rose-gold-14k',
    family: 'rose',
    titre: '14k',
    name: { fr: 'Or rose 14 carats', en: '14k rose gold', he: 'זהב אדום 14 קראט' },
    render: { color: '#fed4c0', roughness: 0.08, lift: 0.1, deep: 0.3, gain: 1.6 },
    density: { nominalGcm3: 13.1, source: DENSITY_SOURCE, corroborated: false },
  },
  'yellow-gold-18k': {
    id: 'yellow-gold-18k',
    family: 'yellow',
    titre: '18k',
    name: { fr: 'Or jaune 18 carats', en: '18k yellow gold', he: 'זהב צהוב 18 קראט' },
    render: { color: '#f8d69a', roughness: 0.08, lift: 0.1, deep: 0.3, gain: 1.5 },
    density: { nominalGcm3: 15.45, source: DENSITY_SOURCE, corroborated: true },
  },
  'white-gold-18k': {
    id: 'white-gold-18k',
    family: 'white',
    titre: '18k',
    name: { fr: 'Or blanc 18 carats', en: '18k white gold', he: 'זהב לבן 18 קראט' },
    render: { color: '#efeeeb', roughness: 0.08, lift: 0.1, gain: 1.25 },
    density: { nominalGcm3: 14.8, source: DENSITY_SOURCE, corroborated: false },
  },
  'rose-gold-18k': {
    id: 'rose-gold-18k',
    family: 'rose',
    titre: '18k',
    name: { fr: 'Or rose 18 carats', en: '18k rose gold', he: 'זהב אדום 18 קראט' },
    render: { color: '#fbd5bf', roughness: 0.08, lift: 0.1, deep: 0.3, gain: 1.6 },
    density: { nominalGcm3: 15.15, source: DENSITY_SOURCE, corroborated: false },
  },
  'platinum-950': {
    id: 'platinum-950',
    family: 'platinum',
    titre: 'platinum',
    name: { fr: 'Platine 950', en: 'Platinum 950', he: 'פלטינה 950' },
    render: { color: '#ddd9d2', roughness: 0.08, lift: 0.1, gain: 1.2 },
    density: { nominalGcm3: 20.15, source: DENSITY_SOURCE, corroborated: false },
  },
};
