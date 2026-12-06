import type { ColorStone } from '@/config/colorStones';
import { STONE_SIZES } from '../../config/stones';
import type { ConfigState, ModelDefinition } from './schema';
import type { LibraryConfig, LibraryModelDefinition } from '../library/schema';
import { visibleNodes } from './logic';
import { band, head, libraryCombinations, scales, stone, stoneForShape } from './library';

/*
 * Fonction d'assemblage (cahier du configurateur, ET-03) : pour un modèle et une configuration, la liste des pièces à afficher.
 * Elle ne dépend ni du navigateur ni de three.js ; l'afficheur 3D ne dessine que cette liste, pour les deux familles.
 *
 * Repère du site : Y vers le haut, axe du doigt selon Z ; scène en millimètres (REN-04). Les fichiers sont en mètres :
 * l'afficheur passe chaque nœud en millimètres, puis applique `matrix` (placement, en millimètres).
 */

/** Une pièce de la scène. `matrix` : placement 4 × 4 en millimètres, par colonnes (ordre de three.js). */
export type ScenePiece = {
  /** Identifiant unique dans la scène : `<élément>__<pièce>` pour une bague assemblée, le nom du nœud pour une bague d'atelier. */
  key: string;
  url: string;
  node: string;
  kind: 'metal' | 'gem';
  /** Rendu de pierre (REN-02) : `center` pour la pierre centrale, `side` pour le pavé et le halo. */
  gem?: 'center' | 'side';
  /** Pierre qui n'est pas un diamant (modèles de référence) : pierre de couleur ou perle, d'après le nom du nœud. */
  tint?: StoneTint;
  matrix: number[];
};

export type StoneTint = ColorStone | 'pearl';
const TINTS: Record<string, StoneTint> = { gems_ruby: 'ruby', gems_emerald: 'emerald', gems_sapphire: 'sapphire', pearls: 'pearl' };
/** Teinte d'un nœud de pierre : `gems_ruby` → rubis, `pearls` → perle ; un nœud `gems` reste un diamant. */
export const stoneTint = (node: string): StoneTint | undefined => TINTS[node];

export const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
/** Échelle (sx, sy, sz) puis translation (tx, ty, tz) : aucune rotation (FIC-06, FIC-08). */
export const scaleTranslate = (s: number[], t: number[]) => [s[0], 0, 0, 0, 0, s[1], 0, 0, 0, 0, s[2], 0, t[0], t[1], t[2], 1];

/** Bague d'atelier : les nœuds visibles de son fichier unique, tels quels. */
export function assembleWorkshop(m: ModelDefinition, s: ConfigState): ScenePiece[] {
  const kinds = new Map(Object.values(m.geometry.pieces).flatMap((p) => p.parts.map((x) => [x.node, x.kind] as const)));
  return visibleNodes(m, s).map((node) => {
    const kind = kinds.get(node)!;
    const tint = stoneTint(node);
    return {
      key: node,
      url: m.asset.glb,
      node,
      kind,
      ...(kind === 'gem' && { gem: node.endsWith('__gem_center') ? ('center' as const) : ('side' as const) }),
      ...(tint && { tint }),
      matrix: IDENTITY,
    };
  });
}

/**
 * Bague assemblée (formules ET-04) :
 * - anneau : placé tel quel ;
 * - tête : échelle (kx, ky, kz), puis translation a (ancre `anchor_head` de l'anneau) ;
 * - pierre : échelle (sx, sy, sz), puis translation a + (kx × p.x, ky × p.y, kz × p.z) (p : ancre `anchor_stone` de la tête).
 */
export function assembleLibrary(m: LibraryModelDefinition, c: LibraryConfig): ScenePiece[] {
  const b = band(c.band);
  if (!b) throw new Error(`anneau inconnu : ${c.band}`);
  const out: ScenePiece[] = b.facts.pieces.map((p) => piece(b.id, b.facts.glb, p.name, p.kind, IDENTITY));
  if (!c.head) return out;
  const h = head(c.head);
  const size = c.stoneSize ? STONE_SIZES[c.stoneSize] : undefined;
  if (!h || !size) throw new Error(`tête ou taille inconnue : ${c.head}, ${c.stoneSize}`);
  const st = stoneForShape(m, h.shape);
  if (!st) throw new Error(`aucune pierre de forme ${h.shape} dans le modèle ${m.id}`);
  const a = b.facts.anchors.anchor_head;
  const p = h.facts.anchors.anchor_stone;
  if (!a || !p) throw new Error(`ancre absente : ${b.id} ou ${h.id}`);
  const k = scales(h, st, size);
  const headMatrix = scaleTranslate([k.kx, k.ky, k.kz], a);
  const stoneMatrix = scaleTranslate([k.sx, k.sy, k.sz], [a[0] + k.kx * p[0], a[1] + k.ky * p[1], a[2] + k.kz * p[2]]);
  for (const x of h.facts.pieces) out.push(piece(h.id, h.facts.glb, x.name, x.kind, headMatrix));
  for (const x of st.facts.pieces) out.push(piece(st.id, st.facts.glb, x.name, x.kind, stoneMatrix));
  return out;
}

function piece(element: string, url: string, node: string, kind: 'metal' | 'gem', matrix: number[]): ScenePiece {
  return { key: `${element}__${node}`, url, node, kind, ...(kind === 'gem' && { gem: node === 'gem_center' ? 'center' : 'side' }), matrix };
}

/** Applique une matrice (par colonnes) à un point. */
export const apply = (m: number[], v: number[]) => [0, 1, 2].map((i) => m[i] * v[0] + m[4 + i] * v[1] + m[8 + i] * v[2] + m[12 + i]);

/** Boîte englobante, en millimètres, d'une liste de pièces (bornes des faits, placées). */
export function piecesBounds(pieces: ScenePiece[]): [number[], number[]] {
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (const p of pieces) {
    const el = band(p.key.split('__')[0]) ?? head(p.key.split('__')[0]) ?? stone(p.key.split('__')[0]);
    const b = el?.facts.pieces.find((x) => x.name === p.node)?.boundsMm;
    if (!b) continue;
    // Échelle et translation seulement : les coins de la boîte restent des coins.
    for (const corner of [b[0], b[1]].map((v) => apply(p.matrix, v)))
      for (let i = 0; i < 3; i++) (lo[i] = Math.min(lo[i], corner[i])), (hi[i] = Math.max(hi[i], corner[i]));
  }
  return [lo, hi];
}

/**
 * Cadrage d'une bague assemblée (EF-07) : calculé une fois par modèle, sur la boîte qui contient toutes ses combinaisons. Il ne bouge
 * donc pas quand une option change. `centerMm` : centre de cette boîte, ramené à l'origine de la scène.
 */
export function libraryFraming(m: LibraryModelDefinition) {
  const all = libraryCombinations(m).filter((c, i, xs) => xs.findIndex((x) => x.band === c.band && x.head === c.head && x.stoneSize === c.stoneSize) === i);
  const [lo, hi] = piecesBounds(all.flatMap((c) => assembleLibrary(m, c)));
  const size = hi.map((h, i) => h - lo[i]);
  return {
    centerMm: lo.map((l, i) => (l + hi[i]) / 2),
    radiusMm: Math.hypot(size[0], size[1], size[2]) / 2,
    // Repère glTF : Y vers le haut, la hauteur à l'écran est l'étendue en Y.
    shadowYMm: -(size[1] / 2 + 0.3),
  };
}

/** Fichiers à charger pour une liste de pièces, sans doublon. */
export const piecesUrls = (pieces: ScenePiece[]) => [...new Set(pieces.map((p) => p.url))];
