import { STONE_SIZES } from '../../config/stones';
import { METALS } from '../../config/metals';
import { DICTIONARIES, formatNumber } from '../../i18n/dictionaries';
import { TRANSLATED_SEGMENTS, configuratorPath } from '../routes';
import { LIBRARY_ENABLED } from '../../config/library';
import type { ConfigState, Locale, MetalId, ModelDefinition } from './schema';
import type { LibraryConfig, LibraryModelDefinition, StoneSize } from '../library/schema';
import { configToParams, defaultState, nominalCaratText, shareUrl } from './logic';
import { band, head, headOptions, libraryDefault, libraryToParams, sizeOptions, bandOptions } from './library';

/*
 * Clés, chemins d'image, adresses de fiche et résumé d'une configuration (cahier du configurateur, ET-07 et section 11).
 * Seul module qui fabrique ces chaînes : le site, le script d'images, la fiche et l'adresse du bot l'utilisent.
 *
 * Clé de configuration : toute la configuration, valeurs séparées par un tiret bas.
 *   bague assemblée     <anneau>_<tête>_<taille>_<métal>_<origine>
 *   alliance sans tête  <anneau>_<métal>, puis _<origine> si le modèle déclare des origines
 *   bague d'atelier     <composition>_<métal>_<origine>, puis la variante de chaque pierre, dans l'ordre du modèle
 * Clé visuelle : la même, sans l'origine, qui ne change pas l'image.
 * Une dimension nouvelle ne s'ajoute qu'à la fin d'une clé ; une clé plus courte que prévu se complète par les valeurs par défaut.
 */

export type AnyModel = ModelDefinition | LibraryModelDefinition;
export type AnyConfig = ConfigState | LibraryConfig;
export const isLibrary = (m: AnyModel): m is LibraryModelDefinition => m.source === 'library';

/**
 * Version du rendu des images (IMG-09) : tout changement d'éclairage, de caméra ou de gabarit passe à la version suivante. v2 le
 * 6/12/2026 : studio « bijou » et matériau du métal du configurateur, teintes des métaux revues.
 */
export const PREVIEW_VERSION = 'v2';
export const PREVIEW_DIR = `/images/apercus/${PREVIEW_VERSION}`;

/** Segment public de la fiche d'aperçu, par langue (une ligne dans `TRANSLATED_SEGMENTS`). */
export const PREVIEW_SEGMENT: Record<Locale, string> = TRANSLATED_SEGMENTS.apercu.segments;

const SEP = '_';

/* ---------- Clés ---------- */

function libraryParts(m: LibraryModelDefinition, c: LibraryConfig, withOrigin: boolean): string[] {
  const parts = c.head ? [c.band, c.head, c.stoneSize!, c.metal] : [c.band, c.metal];
  if (withOrigin && m.diamondOrigins && c.origin) parts.push(c.origin);
  return parts;
}

function workshopParts(m: ModelDefinition, s: ConfigState, withOrigin: boolean): string[] {
  return [s.composition, s.metal, ...(withOrigin ? [s.diamondOrigin] : []), ...m.stoneSlots.map((slot) => s.stones[slot.id])];
}

/** Clé de configuration. */
export function configKey(m: AnyModel, c: AnyConfig): string {
  return (isLibrary(m) ? libraryParts(m, c as LibraryConfig, true) : workshopParts(m, c as ConfigState, true)).join(SEP);
}

/** Clé visuelle : la clé sans l'origine. */
export function visualKey(m: AnyModel, c: AnyConfig): string {
  return (isLibrary(m) ? libraryParts(m, c as LibraryConfig, false) : workshopParts(m, c as ConfigState, false)).join(SEP);
}

export type ParsedKey<C> = {
  config: C;
  /** Faux si la clé était plus courte que prévu : la fiche redirige alors vers la clé complète (IMG-19). */
  complete: boolean;
  /** Options retirées (C-4) présentes dans la clé : la fiche s'affiche avec l'avis TXT-07. */
  retired: string[];
};

/**
 * Lit une clé de configuration. `null` si une valeur est inconnue, si la clé est trop longue ou malformée.
 * Une option retirée est acceptée (ses liens restent valides) et signalée.
 */
export function parseKey(m: AnyModel, key: string): ParsedKey<AnyConfig> | null {
  if (!/^[a-z0-9.x-]+(_[a-z0-9.x-]+)*$/i.test(key) || key.length > 200) return null;
  const parts = key.split(SEP);
  return isLibrary(m) ? parseLibraryKey(m, parts) : parseWorkshopKey(m, parts);
}

function parseLibraryKey(m: LibraryModelDefinition, parts: string[]): ParsedKey<LibraryConfig> | null {
  const d = libraryDefault(m);
  const hasHead = m.assembly.heads.options.length > 0;
  const expected = (hasHead ? 4 : 2) + (m.diamondOrigins ? 1 : 0);
  if (parts.length > expected || parts.length === 0) return null;
  const retired: string[] = [];
  const at = (i: number) => (i < parts.length ? parts[i] : undefined);
  const b = at(0) ?? d.band;
  if (!m.assembly.bands.options.includes(b) || !band(b)) return null;
  if (!bandOptions(m).includes(b)) retired.push(b);
  let h: string | null = null;
  let size: string | null = null;
  let i = 1;
  if (hasHead) {
    h = at(1) ?? d.head!;
    const def = head(h);
    if (!m.assembly.heads.options.includes(h) || !def) return null;
    if (!headOptions(m).includes(h)) retired.push(h);
    size = at(2) ?? def.sizes.default;
    if (!def.sizes.options.includes(size) || !STONE_SIZES[size]) return null;
    if (!sizeOptions(def).includes(size)) retired.push(size);
    i = 3;
  }
  const metal = (at(i) ?? d.metal) as MetalId;
  if (!m.metals.options.includes(metal)) return null;
  let origin: LibraryConfig['origin'] = null;
  if (m.diamondOrigins) {
    const o = at(i + 1) ?? d.origin!;
    if (!m.diamondOrigins.options.includes(o as 'natural')) return null;
    origin = o as 'natural' | 'lab-grown';
  }
  return { config: { band: b, head: h, stoneSize: size, metal, origin }, complete: parts.length === expected, retired };
}

function parseWorkshopKey(m: ModelDefinition, parts: string[]): ParsedKey<ConfigState> | null {
  const d = defaultState(m);
  const expected = 3 + m.stoneSlots.length;
  if (parts.length > expected || parts.length === 0) return null;
  const at = (i: number) => (i < parts.length ? parts[i] : undefined);
  const composition = at(0) ?? d.composition;
  if (!m.compositions.some((c) => c.id === composition)) return null;
  const metal = (at(1) ?? d.metal) as MetalId;
  if (!m.metals.options.includes(metal)) return null;
  const origin = (at(2) ?? d.diamondOrigin) as ConfigState['diamondOrigin'];
  if (!m.diamondOrigins.options.includes(origin)) return null;
  const stones: Record<string, string> = {};
  for (const [k, slot] of m.stoneSlots.entries()) {
    const v = at(3 + k) ?? d.stones[slot.id];
    if (!slot.variants.some((x) => x.id === v)) return null;
    stones[slot.id] = v;
  }
  return { config: { composition, metal, diamondOrigin: origin, stones }, complete: parts.length === expected, retired: [] };
}

/* ---------- Chemins et adresses ---------- */

/** Image d'aperçu (IMG-02) : `/images/apercus/v2/{modèle}/{clé visuelle}.jpg`. */
export const previewImagePath = (m: AnyModel, c: AnyConfig) => `${PREVIEW_DIR}/${m.id}/${visualKey(m, c)}.jpg`;

/** Fiche d'aperçu : `/fr/apercu/{modèle}/{clé}`, `/en/preview/…`, `/he/preview/…`. */
export const previewPagePath = (locale: Locale, m: AnyModel, c: AnyConfig) => `/${locale}/${PREVIEW_SEGMENT[locale]}/${m.id}/${configKey(m, c)}`;

/** Paramètres d'adresse du configurateur pour une configuration (EF-09). */
export const configParams = (m: AnyModel, c: AnyConfig) => (isLibrary(m) ? libraryToParams(c as LibraryConfig) : configToParams(m, c as ConfigState));

/** Configurateur ouvert sur cette configuration. `quote` : formulaire de devis ouvert (IMG-15). */
export function configuratorUrl(locale: Locale, m: AnyModel, c: AnyConfig, { quote = false } = {}) {
  const p = configParams(m, c);
  if (quote) p.set('devis', '1');
  return `${configuratorPath(locale, m.id)}?${p}`;
}

/** Adresse absolue, sans barre finale en double. */
export const absolute = (base: string, path: string) => `${base.replace(/\/$/, '')}${path}`;

/**
 * Lien donné par « Partager » et joint au devis (EF-14, DVS-04) : la fiche d'aperçu de la configuration. Interrupteur fermé
 * (SEC-07), une bague d'atelier garde l'ancien lien du configurateur : le site public ne change pas.
 * `pageUrl` : adresse de la page en cours (son origine sert de base).
 */
export function shareLink(locale: Locale, m: AnyModel, c: AnyConfig, pageUrl: string): string {
  if (isLibrary(m) || LIBRARY_ENABLED) return absolute(new URL(pageUrl).origin, previewPagePath(locale, m, c));
  return shareUrl(m, c as ConfigState, pageUrl);
}

/* ---------- Résumé (DVS-02, DVS-07) ---------- */

const lowerFirst = (s: string, locale: Locale) => (locale === 'he' ? s : s.charAt(0).toLocaleLowerCase(locale) + s.slice(1));
/** Isole une suite de chiffres de gauche à droite dans un texte hébreu (« 8.0 × 6.0 » ne doit pas s'inverser). */
const ltr = (s: string, locale: Locale) => (locale === 'he' ? `⁦${s}⁩` : s);

/** Taille d'une pierre (EF-03) : « 6,5 mm » pour une ronde, « 8,0 × 6,0 mm » pour les autres formes. Sans le poids. */
export function stoneSizeText(size: StoneSize, locale: Locale): string {
  const t = DICTIONARIES[locale];
  const n = (v: number) => formatNumber(locale, v, 1);
  const dims = size.shape === 'round' ? n(size.widthMm) : ltr(`${n(size.lengthMm)} × ${n(size.widthMm)}`, locale);
  return `${dims} ${t.mm}`;
}

/** Poids indicatif d'une taille (TXT-05) : « ≈ 1,00 ct », ou rien sans source (R-07). */
export function caratText(size: StoneSize, locale: Locale): string | null {
  if (!size.nominalCarat) return null;
  return `≈ ${formatNumber(locale, size.nominalCarat.value, 2)} ${locale === 'he' ? 'קראט' : 'ct'}`;
}

/** Libellé d'une taille dans le groupe de choix : dimensions, puis poids s'il est sourcé. */
export const stoneSizeLabel = (size: StoneSize, locale: Locale) => [stoneSizeText(size, locale), caratText(size, locale)].filter(Boolean).join(' ');

export type Summary = { title: string; lines: string[]; mention: string };

/**
 * Résumé d'une configuration : titre (nom du modèle), lignes dans l'ordre de DVS-02, mention de la famille (section 16).
 * Mêmes lignes pour la fiche, le devis et le bot (DVS-07).
 */
export function summarize(m: AnyModel, c: AnyConfig, locale: Locale): Summary {
  const t = DICTIONARIES[locale];
  const L = t.library;
  const line = (label: string, value: string) => `${label}${t.colon}${value}`;
  if (isLibrary(m)) {
    const cfg = c as LibraryConfig;
    const lines = [line(L.band, lowerFirst(band(cfg.band)!.name[locale], locale))];
    if (cfg.head && cfg.stoneSize) {
      const h = head(cfg.head)!;
      const size = STONE_SIZES[cfg.stoneSize];
      lines.push(line(L.head, lowerFirst(h.name[locale], locale)));
      const carat = caratText(size, locale);
      lines.push(line(L.centerStone, `${lowerFirst(t.shapes[h.shape as keyof typeof t.shapes] ?? h.shape, locale)} ${stoneSizeText(size, locale)}${carat ? ` (${carat})` : ''}`));
    }
    lines.push(line(L.metal, METALS[cfg.metal].name[locale]));
    if (cfg.origin) lines.push(line(L.origin, lowerFirst(t.origins[cfg.origin], locale)));
    return { title: m.name[locale], lines, mention: L.libraryMention };
  }
  const s = c as ConfigState;
  const comp = m.compositions.find((x) => x.id === s.composition)!;
  const lines = [line(t.composition, comp.name[locale])];
  for (const slot of m.stoneSlots) {
    if (!comp.pieces.includes(slot.piece)) continue;
    const v = slot.variants.find((x) => x.id === s.stones[slot.id]);
    if (!v) continue;
    const carat = v.nominalCarat ? ` (≈ ${nominalCaratText(v.nominalCarat, (x) => formatNumber(locale, x, 2))} ${locale === 'he' ? 'קראט' : 'ct'})` : '';
    lines.push(line(slot.name[locale], `${v.name[locale]}${carat}`));
  }
  lines.push(line(L.metal, METALS[s.metal].name[locale]));
  lines.push(line(L.origin, lowerFirst(t.origins[s.diamondOrigin], locale)));
  return { title: m.name[locale], lines, mention: L.workshopMention };
}

/** Bloc de texte prêt à envoyer (BOT-04) : titre, lignes, mention ; 900 caractères au plus. */
export function summaryText(s: Summary): string {
  const text = [s.title, ...s.lines, s.mention].join('\n');
  return text.length <= 900 ? text : `${text.slice(0, 899)}…`;
}

/* ---------- Aperçu de lien (IMG-17) ---------- */

const clip = (s: string, max: number) => (s.length <= max ? s : `${s.slice(0, max - 1).trimEnd()}…`);
const valueOf = (line: string, locale: Locale) => line.slice(line.indexOf(DICTIONARIES[locale].colon) + DICTIONARIES[locale].colon.length);

/**
 * Textes de l'aperçu d'un lien de fiche : `og:title` (modèle et choix principaux, sans la marque, 70 caractères au plus) et
 * `og:description` (80 caractères au plus). Tirés des lignes du résumé : aucun texte nouveau.
 * Choix principaux : pierre centrale et métal d'une bague assemblée (l'anneau et le métal pour une alliance) ; composition et
 * métal d'une bague d'atelier. Description : les autres lignes.
 */
export function shareTexts(m: AnyModel, c: AnyConfig, locale: Locale): { title: string; description: string; alt: string } {
  const s = summarize(m, c, locale);
  const values = s.lines.map((l) => valueOf(l, locale));
  const metalIndex = s.lines.findIndex((l) => l.startsWith(`${DICTIONARIES[locale].library.metal}${DICTIONARIES[locale].colon}`));
  const main = isLibrary(m) ? [values[(c as LibraryConfig).head ? 2 : 0], values[metalIndex]] : [values[0], values[metalIndex]];
  const rest = values.filter((v) => !main.includes(v));
  return {
    title: clip([s.title, ...main].join(' · '), 70),
    description: clip(rest.join(' · '), 80),
    alt: DICTIONARIES[locale].library.previewImageAlt(s.title, s.lines.join(' ; ')),
  };
}
