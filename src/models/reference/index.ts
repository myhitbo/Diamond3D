import type { Localized, MetalId, ModelDefinition } from '@/lib/configurator/schema';
import catalog from './catalog.json';
import facts from './facts.json';

/*
 * Modèles de référence : bijoux de tiers (musées, banques de modèles libres), sous licence CC0 ou CC-BY 4.0, ajoutés au
 * configurateur à la demande du propriétaire (6/12/2026). L'atelier les réalise sur devis, dans le métal choisi ; ils ne
 * viennent pas d'un fichier de fabrication de l'atelier et le disent sous la 3D, avec l'auteur et la licence (attribution CC-BY).
 *
 * `catalog.json` : liste tenue à la main (source dans le dossier « ajouts-pc » du Drive, catégorie, taille réelle approximative,
 * noms, crédit). `facts.json` et `public/models/reference/*.glb` : générés par `scripts/reference/build-reference.mjs`.
 * Écartés, avec la raison : `docs/REFERENCE_MODELS.md`.
 */

type Category = 'ring' | 'brooch' | 'bracelet' | 'necklace' | 'earrings' | 'pendant' | 'cufflinks' | 'set';
type Collection = 'signature' | 'alliances' | 'earrings' | 'pendants' | 'tennis' | 'maguen' | 'hai' | 'breslev' | 'pearls' | 'gold';
type Entry = (typeof catalog.models)[number] & {
  worn?: boolean;
  generated?: boolean;
  collection?: Collection;
  category: Category;
  credit: { license: 'CC0-1.0' | 'CC-BY-4.0' };
  /** Métal montré à l'arrivée (collection moderne : celui de son rendu). Sinon or jaune 14 carats, le métal par défaut de l'atelier. */
  defaultMetal?: MetalId;
  /** Nombre de diamants au choix : la famille (identifiant du modèle de base) et le nombre de diamants de ce modèle. */
  family?: string;
  diamonds?: number;
};
type Facts = { glb: string; bytes: number; nodes: Record<string, { triangles: number; boundsMm: number[][] }> };

export const REFERENCE_CATEGORIES: Record<Category, Localized> = {
  ring: { fr: 'Bagues', en: 'Rings', he: 'טבעות' },
  brooch: { fr: 'Broches et fibules', en: 'Brooches and fibulae', he: 'סיכות' },
  bracelet: { fr: 'Bracelets', en: 'Bracelets', he: 'צמידים' },
  necklace: { fr: 'Colliers', en: 'Necklaces', he: 'שרשראות' },
  earrings: { fr: 'Boucles d’oreilles', en: 'Earrings', he: 'עגילים' },
  pendant: { fr: 'Pendentifs', en: 'Pendants', he: 'תליונים' },
  cufflinks: { fr: 'Boutons de manchette', en: 'Cufflinks', he: 'חפתים' },
  set: { fr: 'Parures', en: 'Sets', he: 'מערכות תכשיטים' },
};

/**
 * Collections de la bibliothèque (décision du propriétaire du 6/12, sur l'avis de Yonathan : « une ligne marketing », le diamant
 * au centre, des formes classiques et quelques modèles qui sortent de l'ordinaire). `workshop` : bagues de l'atelier rangées en tête
 * de la collection. Un modèle du catalogue sans `collection` n'est pas servi (retirés le 6/12 : doublons, hors de la ligne ; collections « Audace », puis « Héritage » et « Pierres de couleur » et tout modèle d'allure ancienne ou de musée retirés le même soir, à la demande du propriétaire).
 */
export const REFERENCE_COLLECTIONS: Record<Collection, { name: Localized; workshop?: string[] }> = {
  signature: { name: { fr: 'Signature diamant', en: 'Diamond signature', he: 'חתימת יהלום' }, workshop: ['ring-001', 'ring-002', 'ring-003'] },
  alliances: { name: { fr: 'Alliances', en: 'Wedding bands', he: 'טבעות נישואין' } },
  earrings: { name: { fr: 'Boucles d’oreilles', en: 'Earrings', he: 'עגילים' } },
  pendants: { name: { fr: 'Pendentifs', en: 'Pendants', he: 'תליונים' } },
  tennis: { name: { fr: 'Bracelet tennis', en: 'Tennis bracelet', he: 'צמיד טניס' } },
  maguen: { name: { fr: 'Maguen David', en: 'Star of David', he: 'מגן דוד' } },
  hai: { name: { fr: 'Haï', en: 'Chai', he: 'חי' } },
  breslev: { name: { fr: 'Ha’esh sheli (Breslev)', en: 'Ha’esh sheli (Breslov)', he: 'האש שלי (ברסלב)' } },
  pearls: { name: { fr: 'Perles', en: 'Pearls', he: 'פנינים' } },
  gold: { name: { fr: 'Or classique', en: 'Classic gold', he: 'זהב קלאסי' } },
};

/**
 * Modèle de la « CAO générée » (6/12) : dessiné en CAO par le code du dépôt (`scripts/cao-generee/`, CadQuery), pas un fichier
 * de tiers ni un fichier de fabrication de l'atelier.
 */
export const isGeneratedReference = (id: string): boolean => (catalog.models as Entry[]).some((e) => e.id === id && e.generated);

/** Autres nombres de diamants du même modèle (lui compris), du plus petit au plus grand ; vide si le nombre n'est pas réglable. */
export function referenceVariants(id: string): { id: string; diamonds: number }[] {
  const family = (catalog.models as Entry[]).find((e) => e.id === id)?.family;
  if (!family) return [];
  return (catalog.models as Entry[])
    .filter((e) => e.family === family && e.diamonds)
    .map((e) => ({ id: e.id, diamonds: e.diamonds! }))
    .toSorted((a, b) => a.diamonds - b.diamonds);
}

/** Variante d'un autre modèle (autre nombre de diamants) : servie, mais pas listée dans la bibliothèque. */
export const isReferenceVariant = (id: string): boolean => (catalog.models as Entry[]).some((e) => e.id === id && e.family && e.family !== id);

/** Collection d'un modèle de référence servi. */
export const referenceCollection = (id: string): Collection | undefined => (catalog.models as Entry[]).find((e) => e.id === id)?.collection;

const DESCRIPTION: Localized = {
  fr: 'Modèle de référence, réalisé par l’atelier sur devis dans le métal de votre choix. Les dimensions, les détails et les pierres se précisent avec l’atelier.',
  en: 'Reference model, made by the workshop on quotation in the metal of your choice. Dimensions, details and stones are settled with the workshop.',
  he: 'דגם ייחוס, מיוצר בסדנה לפי הצעת מחיר במתכת לבחירתכם. המידות, הפרטים והאבנים נקבעים יחד עם הסדנה.',
};

/** Modèles de la CAO générée : seul le passage des solides CAO au maillage de l'écran les change. */
const GENERATED_CHANGES: Localized = {
  fr: 'Maillage tiré des solides CAO pour l’affichage.',
  en: 'Mesh derived from the CAD solids for display.',
  he: 'רשת שהופקה ממוצקי ה־CAD לצורך התצוגה.',
};

/** Ce qui a changé par rapport à la source (exigé par la licence CC-BY 4.0, section 3(a)(1)(B)). */
const CHANGES: Localized = {
  fr: 'Modifié : textures retirées, métal recoloré, mise à l’échelle, maillage simplifié et compressé.',
  en: 'Modified: textures removed, metal recoloured, rescaled, mesh simplified and compressed.',
  he: 'שונה: הוסרו טקסטורות, צבע המתכת שונה, קנה המידה שונה, הרשת פושטה ודוחסה.',
};

/** Repère glTF (Y vers le haut) → repère des bornes du configurateur, où la hauteur est le troisième axe (`sceneFraming`). */
const toConfiguratorFrame = (b: number[][]) => b.map(([x, y, z]) => [x, -z, y]);

function definition(e: Entry): ModelDefinition {
  const f = (facts as Record<string, Facts>)[e.id];
  const parts = Object.entries(f.nodes).map(([node, n]) => ({
    id: node,
    node,
    kind: node === 'metal' ? ('metal' as const) : ('gem' as const),
    role: node,
    sourceObjects: 1,
    triangles: n.triangles,
    boundsMm: toConfiguratorFrame(n.boundsMm),
  }));
  const trianglesWeb = parts.reduce((s, p) => s + p.triangles, 0);
  return {
    id: e.id,
    source: 'reference',
    credit: { ...e.credit, changes: e.generated ? GENERATED_CHANGES : CHANGES },
    status: 'review',
    workshopValidated: false,
    category: e.category,
    name: e.name,
    description: DESCRIPTION,
    geometry: {
      modelId: e.id,
      source: { file: e.source.split('/').pop()!, sha256: e.sha256, application: e.credit.author, units: 'mm' },
      fingerSize: null,
      // Volume de métal non mesurable sur un scan ou un modèle non fermé : aucun poids n'est affiché pour ces modèles.
      pieces: { main: { label: e.name.fr, parts, metalVolumeMm3: 1 } },
    },
    asset: {
      modelId: e.id,
      glb: f.glb,
      glbBytes: f.bytes,
      nodes: Object.fromEntries(parts.map((p) => [p.node, { trianglesWeb: p.triangles, maxDeviationMm: 0 }])),
      trianglesWeb,
      maxDeviationMm: 0,
    },
    compositions: [{ id: 'piece', name: e.name, description: DESCRIPTION, pieces: ['main'] }],
    defaultComposition: 'piece',
    metals: {
      options: ['yellow-gold-14k', 'white-gold-14k', 'rose-gold-14k', 'yellow-gold-18k', 'white-gold-18k', 'rose-gold-18k', 'platinum-950'],
      default: e.defaultMetal ?? 'yellow-gold-14k',
      availabilityConfirmed: false,
    },
    stoneSlots: [],
    diamondOrigins: { options: ['natural', 'lab-grown'], default: 'natural', affectsRendering: false },
    pricing: { mode: 'quote' },
  };
}

/**
 * Scans de pièces archéologiques usées (`worn` dans le catalogue : broches romaines, fibules, bagues archéologiques…) : hors du
 * site public (décision du propriétaire du 6/12 : « laisse-les hors »). Servis seulement par un build fait avec
 * `NEXT_PUBLIC_REFERENCE_SCANS=1`, la prévisualisation montrée à l'atelier pour avoir son avis.
 */
export const REFERENCE_SCANS_ENABLED = process.env.NEXT_PUBLIC_REFERENCE_SCANS === '1';

/** Registre, dans l'ordre des collections puis du catalogue. */
const ORDER = Object.keys(REFERENCE_COLLECTIONS);
export const REFERENCE_MODELS: Record<string, ModelDefinition> = Object.fromEntries(
  (catalog.models as Entry[])
    .filter((e) => e.collection || (REFERENCE_SCANS_ENABLED && e.worn))
    .toSorted((a, b) => ORDER.indexOf(a.collection ?? '') - ORDER.indexOf(b.collection ?? ''))
    .map((e) => [e.id, definition(e)]),
);
