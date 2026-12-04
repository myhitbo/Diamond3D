import { STONE_SIZES } from '../../config/stones';
import { ELEMENTS } from '../../library';
import { METALS } from '../../config/metals';
import type { MetalId } from './schema';
import type { BandDefinition, HeadDefinition, LibraryConfig, LibraryModelDefinition, LibraryShape, StoneDefinition, StoneSize } from '../library/schema';
import { TOL } from '../library/contract';

/*
 * Règles d'une bague assemblée (cahier du configurateur, section 6) : options proposées, valeurs par défaut, règles de transition
 * T-1 à T-5, lecture de l'adresse. Fonctions pures : ni navigateur, ni three.js.
 */

export const band = (id: string) => ELEMENTS[id] as BandDefinition | undefined;
export const head = (id: string) => ELEMENTS[id] as HeadDefinition | undefined;
export const stone = (id: string) => ELEMENTS[id] as StoneDefinition | undefined;

const isRetired = (list: string[] | undefined, id: string) => !!list?.includes(id);

/** Anneaux proposés (C-4 : une option retirée sort des choix). */
export const bandOptions = (m: LibraryModelDefinition) => m.assembly.bands.options.filter((id) => !isRetired(m.assembly.bands.retired, id));
/** Têtes proposées, dans l'ordre d'affichage. */
export const headOptions = (m: LibraryModelDefinition) => m.assembly.heads.options.filter((id) => !isRetired(m.assembly.heads.retired, id));
/** Tailles proposées avec une tête, dans son ordre. */
export const sizeOptions = (h: HeadDefinition) => h.sizes.options.filter((id) => !isRetired(h.sizes.retired, id));

/** Formes proposées, dans l'ordre de la première tête de chaque forme (EF-02). */
export function shapeOptions(m: LibraryModelDefinition): LibraryShape[] {
  return [...new Set(headOptions(m).map((id) => head(id)!.shape))];
}

/** Pierre centrale de la forme d'une tête. */
export const stoneForShape = (m: LibraryModelDefinition, shape: LibraryShape) => m.assembly.stones.map(stone).find((s) => s?.shape === shape);

/** Configuration par défaut du modèle (T-5). */
export function libraryDefault(m: LibraryModelDefinition): LibraryConfig {
  const h = m.assembly.heads.default ? head(m.assembly.heads.default)! : null;
  return {
    band: m.assembly.bands.default,
    head: h?.id ?? null,
    stoneSize: h ? h.sizes.default : null,
    metal: m.metals.default,
    origin: m.diamondOrigins?.default ?? null,
  };
}

const carat = (id: string) => STONE_SIZES[id]?.nominalCarat?.value;

/** T-1 : changement de forme. */
export function changeShape(m: LibraryModelDefinition, c: LibraryConfig, shape: LibraryShape): LibraryConfig {
  const next = headOptions(m).map((id) => head(id)!).find((h) => h.shape === shape);
  if (!next) return c;
  if (c.head && head(c.head)?.shape === shape) return c;
  const sizes = sizeOptions(next);
  const old = c.stoneSize ? carat(c.stoneSize) : undefined;
  let size = next.sizes.default;
  if (old !== undefined && sizes.every((id) => carat(id) !== undefined)) {
    // Taille au poids le plus proche ; à égalité, la plus petite.
    size = [...sizes].sort((a, b) => Math.abs(carat(a)! - old) - Math.abs(carat(b)! - old) || carat(a)! - carat(b)!)[0];
  }
  return { ...c, head: next.id, stoneSize: size };
}

/** T-2 : changement de tête sans changer de forme. Une tête d'une autre forme passe par T-1. */
export function changeHead(m: LibraryModelDefinition, c: LibraryConfig, headId: string): LibraryConfig {
  const next = head(headId);
  if (!next || !headOptions(m).includes(headId)) return c;
  const current = c.head ? head(c.head) : undefined;
  if (current && current.shape !== next.shape) return changeHead(m, changeShape(m, c, next.shape), headId);
  const sizes = sizeOptions(next);
  if (c.stoneSize && sizes.includes(c.stoneSize)) return { ...c, head: headId };
  const width = c.stoneSize ? STONE_SIZES[c.stoneSize]?.widthMm : undefined;
  if (width === undefined) return { ...c, head: headId, stoneSize: next.sizes.default };
  // Taille de largeur la plus proche ; à égalité, la plus petite.
  const w = (id: string) => STONE_SIZES[id].widthMm;
  const size = [...sizes].sort((a, b) => Math.abs(w(a) - width) - Math.abs(w(b) - width) || w(a) - w(b))[0];
  return { ...c, head: headId, stoneSize: size };
}

/** Changement de taille : seulement une taille proposée par la tête choisie. */
export function changeSize(m: LibraryModelDefinition, c: LibraryConfig, size: string): LibraryConfig {
  const h = c.head ? head(c.head) : undefined;
  return h && sizeOptions(h).includes(size) ? { ...c, stoneSize: size } : c;
}

/** T-3 : l'anneau, le métal ou l'origine ne changent rien d'autre. */
export function changeBand(m: LibraryModelDefinition, c: LibraryConfig, bandId: string): LibraryConfig {
  return bandOptions(m).includes(bandId) ? { ...c, band: bandId } : c;
}
export function changeMetal(m: LibraryModelDefinition, c: LibraryConfig, metal: MetalId): LibraryConfig {
  return m.metals.options.includes(metal) ? { ...c, metal } : c;
}
export function changeOrigin(m: LibraryModelDefinition, c: LibraryConfig, origin: 'natural' | 'lab-grown'): LibraryConfig {
  return m.diamondOrigins?.options.includes(origin) ? { ...c, origin } : c;
}

/** Paramètres d'adresse d'une bague assemblée (EF-09). */
export const LIBRARY_PARAMS = ['band', 'head', 'stone-size', 'metal', 'origin'] as const;

/**
 * T-4 : lecture de l'adresse, dans l'ordre anneau, tête, taille, métal, origine. Une valeur absente, inconnue ou retirée est
 * remplacée par la valeur par défaut, une à une.
 */
export function libraryFromParams(m: LibraryModelDefinition, params: URLSearchParams): LibraryConfig {
  let c = libraryDefault(m);
  const b = params.get('band');
  if (b) c = changeBand(m, c, b);
  const h = params.get('head');
  if (h && c.head && head(h) && headOptions(m).includes(h)) {
    const next = head(h)!;
    c = { ...c, head: h, stoneSize: next.sizes.default };
  }
  const s = params.get('stone-size');
  if (s) c = changeSize(m, c, s);
  const metal = params.get('metal');
  if (metal) c = changeMetal(m, c, metal as MetalId);
  const origin = params.get('origin');
  if (origin && (origin === 'natural' || origin === 'lab-grown')) c = changeOrigin(m, c, origin);
  return c;
}

export const hasLibraryParams = (params: URLSearchParams) => LIBRARY_PARAMS.some((k) => params.has(k));

/** Paramètres d'adresse d'une configuration (tous les choix, même par défaut, pour qu'un lien reste stable). */
export function libraryToParams(c: LibraryConfig): URLSearchParams {
  const p = new URLSearchParams({ band: c.band });
  if (c.head) p.set('head', c.head);
  if (c.stoneSize) p.set('stone-size', c.stoneSize);
  p.set('metal', c.metal);
  if (c.origin) p.set('origin', c.origin);
  return p;
}

export const sameConfig = (a: LibraryConfig, b: LibraryConfig) =>
  a.band === b.band && a.head === b.head && a.stoneSize === b.stoneSize && a.metal === b.metal && a.origin === b.origin;

/** Toutes les combinaisons visibles proposées (sans l'origine, qui ne change pas l'image), dans l'ordre des options. */
export function libraryCombinations(m: LibraryModelDefinition, { includeRetired = false } = {}): LibraryConfig[] {
  const bands = includeRetired ? m.assembly.bands.options : bandOptions(m);
  const heads = includeRetired ? m.assembly.heads.options : headOptions(m);
  const out: LibraryConfig[] = [];
  for (const b of bands)
    for (const metal of m.metals.options) {
      if (!heads.length) out.push({ band: b, head: null, stoneSize: null, metal, origin: null });
      for (const h of heads) {
        const def = head(h)!;
        for (const s of includeRetired ? def.sizes.options : sizeOptions(def)) out.push({ band: b, head: h, stoneSize: s, metal, origin: null });
      }
    }
  return out;
}

/* ---------- Placement (ET-04) ---------- */

/** Échelles de la tête et de la pierre pour une taille (formules ET-04). */
export function scales(h: HeadDefinition, st: StoneDefinition, size: StoneSize) {
  const kx = size.widthMm / h.referenceStone.widthMm;
  const kz = size.lengthMm / h.referenceStone.lengthMm;
  const sx = size.widthMm / st.referenceSize.widthMm;
  const sz = size.lengthMm / st.referenceSize.lengthMm;
  return { kx, ky: kx, kz, sx, sy: sx, sz };
}

/** C-2 : une taille est admise pour une tête si ses deux échelles restent dans la plage et si son rapport L ÷ l reste à 15 % de celui de la référence. */
export function sizeFitsHead(h: HeadDefinition, size: StoneSize): string | null {
  const kx = size.widthMm / h.referenceStone.widthMm;
  const kz = size.lengthMm / h.referenceStone.lengthMm;
  if (size.shape !== h.shape) return `forme ${size.shape} différente de celle de la tête (${h.shape})`;
  for (const [axis, k] of [['largeur', kx], ['longueur', kz]] as const)
    if (k < h.scale.min - 1e-9 || k > h.scale.max + 1e-9) return `échelle en ${axis} ${k.toFixed(3)} hors de la plage ${h.scale.min}–${h.scale.max}`;
  const ref = h.referenceStone.lengthMm / h.referenceStone.widthMm;
  const ratio = size.lengthMm / size.widthMm;
  if (Math.abs(ratio / ref - 1) > TOL.aspectRatio + 1e-9) return `rapport longueur ÷ largeur ${ratio.toFixed(3)} à plus de 15 % de celui de la référence (${ref.toFixed(3)})`;
  return null;
}

export const metalName = (id: MetalId) => METALS[id].name;

/**
 * Message pré-rempli d'un bouton « sur demande » (EF-12), comme sur les bagues d'atelier (`buildRequestMessage`) : forme et pierre
 * se cumulent. En « synthétique », si l'anneau porte des pierres, elles restent des diamants synthétiques. Rien pour une alliance.
 */
export function libraryRequestMessage(
  t: { shapes: Record<string, string>; requestMessage: { shape: (s: string) => string; stone: (stone: string, shape?: string) => string; stones: Record<string, string>; labGrownOthers: string } },
  c: LibraryConfig,
  r: { shape?: string; stone?: string },
): string | undefined {
  if (!c.head) return undefined;
  const shape = r.shape && t.shapes[r.shape];
  if (!r.stone) return shape ? t.requestMessage.shape(shape) : undefined;
  const text = t.requestMessage.stone(t.requestMessage.stones[r.stone], shape || undefined);
  const sideStones = band(c.band)?.facts.pieces.some((p) => p.name === 'gem_side');
  return r.stone !== 'colored-diamond' && c.origin === 'lab-grown' && sideStones ? `${text} ${t.requestMessage.labGrownOthers}` : text;
}
