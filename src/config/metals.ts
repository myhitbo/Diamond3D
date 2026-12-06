import type { Metal, MetalId } from '@/lib/configurator/schema';

/**
 * Catalogue des métaux de l'atelier.
 *
 * - `render` : couleur du métal poli à l'écran (sa réflectance). Revue le 6/12 sur des mesures publiées :
 *   - ors jaunes : couleurs normalisées des alliages d'or, ISO 8654 (tableau 1 de l'édition de 1987 : x, y et facteur de
 *     réflexion sous l'illuminant D65) : 3N pour le 18 carats, 1N-14 pour le 14 carats, plus pâle. La mesure est celle d'un
 *     seul reflet ; sur une bague, une partie de la lumière se reflète plusieurs fois sur le métal avant d'atteindre l'œil :
 *     la couleur retenue a la clarté et la saturation de la mesure élevée à la puissance 1,5 à 1,7, et garde sa teinte (82° et
 *     85° en OKLCH), que la puissance ferait glisser vers l'orangé ;
 *   - ors roses : le 5N mesuré (teinte 64°) est trop proche du jaune pour se lire « rose » à l'écran ; la teinte est placée à
 *     mi-chemin du cuivre (42°) pour le 18 carats et un peu plus près pour le 14 carats, plus cuivré : un choix de lisibilité,
 *     proche des anciennes teintes du site (49° et 46°), pas une mesure ;
 *   - or blanc : rhodié, donc la couleur du rhodium (réflectance du métal massif, environ 77 % à 550 nm) ; platine : proche de
 *     la mesure d'un platine à 95,5 % (Gold Bulletin 2005, 38/2, « White gold alloys: colour measurement and grading »).
 *   Ces teintes sont plus claires que celles d'avant le 6/12 (l'or réfléchit environ 95 % du rouge, elles en gardaient 82 à
 *   87 %), de même teinte à 2° près. Les creux sont assombris et teintés par le matériau (`metalMaterial.ts`).
 *   Reste à faire : caler ces teintes sur des photographies des bijoux de l'atelier. Ce n'est pas une donnée de fabrication.
 * - `swatch` : couleur de la pastille du métal dans les choix : les teintes de rendu d'avant le 6/12, un peu plus soutenues,
 *   pour qu'une pastille de 30 px dise « jaune » ou « rose » sans reflet pour l'aider.
 * - `density` : valeur nominale publiée (tableau « Metal Density Reference Table » de la source),
 *   utilisée seulement pour une estimation de poids. La densité exacte dépend de l'alliage
 *   du fondeur et doit être confirmée par l'atelier.
 *   Or jaune 18 ct recoupé : 15,442 g/cm³ (brevet US 10136708), ≈ 15,58 g/cm³ (Tavex).
 */
const DENSITY_SOURCE = 'https://sobling.jewelry/jewelry-metal-weight-conversion/';

export const METALS: Record<MetalId, Metal> = {
  // 14 carats (58,5 % d'or) : teinte plus pâle que le 18 carats pour le jaune (1N-14), plus cuivrée pour le rose.
  // Densités : même tableau ; 14 k jaune recoupé à ≈ 13,0 g/cm³ (alliage de fonte PAT A114-PE).
  'yellow-gold-14k': {
    id: 'yellow-gold-14k',
    family: 'yellow',
    titre: '14k',
    name: { fr: 'Or jaune 14 carats', en: '14k yellow gold', he: 'זהב צהוב 14 קראט' },
    render: { color: '#f8dca4', roughness: 0.08 },
    swatch: '#e9c98e',
    density: { nominalGcm3: 13.05, source: DENSITY_SOURCE, corroborated: true },
  },
  'white-gold-14k': {
    id: 'white-gold-14k',
    family: 'white',
    titre: '14k',
    name: { fr: 'Or blanc 14 carats', en: '14k white gold', he: 'זהב לבן 14 קראט' },
    render: { color: '#e6e5e1', roughness: 0.08 },
    swatch: '#e6e5e1',
    density: { nominalGcm3: 12.75, source: DENSITY_SOURCE, corroborated: false },
  },
  'rose-gold-14k': {
    id: 'rose-gold-14k',
    family: 'rose',
    titre: '14k',
    name: { fr: 'Or rose 14 carats', en: '14k rose gold', he: 'זהב אדום 14 קראט' },
    render: { color: '#fac2a7', roughness: 0.08 },
    swatch: '#eab39a',
    density: { nominalGcm3: 13.1, source: DENSITY_SOURCE, corroborated: false },
  },
  'yellow-gold-18k': {
    id: 'yellow-gold-18k',
    family: 'yellow',
    titre: '18k',
    name: { fr: 'Or jaune 18 carats', en: '18k yellow gold', he: 'זהב צהוב 18 קראט' },
    render: { color: '#f7d494', roughness: 0.08 },
    swatch: '#f0cc86',
    density: { nominalGcm3: 15.45, source: DENSITY_SOURCE, corroborated: true },
  },
  'white-gold-18k': {
    id: 'white-gold-18k',
    family: 'white',
    titre: '18k',
    name: { fr: 'Or blanc 18 carats', en: '18k white gold', he: 'זהב לבן 18 קראט' },
    render: { color: '#e6e5e1', roughness: 0.08 },
    swatch: '#e6e5e1',
    density: { nominalGcm3: 14.8, source: DENSITY_SOURCE, corroborated: false },
  },
  'rose-gold-18k': {
    id: 'rose-gold-18k',
    family: 'rose',
    titre: '18k',
    name: { fr: 'Or rose 18 carats', en: '18k rose gold', he: 'זהב אדום 18 קראט' },
    render: { color: '#fac6a8', roughness: 0.08 },
    swatch: '#eebba0',
    density: { nominalGcm3: 15.15, source: DENSITY_SOURCE, corroborated: false },
  },
  'platinum-950': {
    id: 'platinum-950',
    family: 'platinum',
    titre: 'platinum',
    name: { fr: 'Platine 950', en: 'Platinum 950', he: 'פלטינה 950' },
    render: { color: '#d9d4cc', roughness: 0.08 },
    swatch: '#d9d4cc',
    density: { nominalGcm3: 20.15, source: DENSITY_SOURCE, corroborated: false },
  },
};
