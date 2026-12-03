import type { BandDefinition, ElementDefinition, HeadDefinition, LibraryModelDefinition, StoneDefinition, StoneSize } from './schema';
import { ElementId, StoneSizeId } from './schema';
import { BUDGETS, COMBINATION_BUDGET, TOL } from './contract';

/*
 * Contrôles de la bibliothèque (cahier du configurateur, ET-06), sans lecture de fichier : `scripts/models/validate-models.ts`
 * leur passe les données du dépôt, les tests leur passent des cas qui échouent volontairement (REC-03).
 * Chaque message dit quoi corriger et cite la règle.
 */

/** Registre des identifiants publiés (C-4) : `src/library/published.json`. On y ajoute ; on n'y retire ni ne renomme rien. */
export type PublishedRegister = {
  elements: Record<string, string>;
  models: string[];
  stoneSizes: string[];
};

export type LibraryData = {
  elements: Record<string, ElementDefinition>;
  models: LibraryModelDefinition[];
  stoneSizes: Record<string, StoneSize>;
  published: PublishedRegister;
  /** Nombre de combinaisons visuelles des bagues d'atelier (35), compté avec celles de la bibliothèque (IMG-10). */
  workshopVisuals: number;
  /** Poids total des images d'aperçu, en octets, s'il est connu (IMG-10). */
  previewBytes?: number;
};

/** Plafonds de la V1 (IMG-10). */
export const PREVIEW_CAPS = { combinations: 1500, bytes: 120 * 1024 * 1024 };

const ko = (b: number) => `${Math.round(b / 1024)} Ko`;

/** Tailles admises pour une tête (C-2). Même calcul que `sizeFitsHead` (`src/lib/configurator/library.ts`). */
export function checkSize(h: HeadDefinition, size: StoneSize): string | null {
  if (size.shape !== h.shape) return `forme ${size.shape} différente de celle de la tête (${h.shape})`;
  const kx = size.widthMm / h.referenceStone.widthMm;
  const kz = size.lengthMm / h.referenceStone.lengthMm;
  for (const [axis, k] of [['largeur', kx], ['longueur', kz]] as const)
    if (k < h.scale.min - 1e-9 || k > h.scale.max + 1e-9) return `échelle en ${axis} ${k.toFixed(3)} hors de la plage ${h.scale.min}–${h.scale.max}`;
  const ref = h.referenceStone.lengthMm / h.referenceStone.widthMm;
  const ratio = size.lengthMm / size.widthMm;
  if (Math.abs(ratio / ref - 1) > TOL.aspectRatio + 1e-9)
    return `rapport longueur ÷ largeur ${ratio.toFixed(3)} à plus de 15 % de celui de la référence (${ref.toFixed(3)})`;
  return null;
}

/** Profondeur de la pointe de la culasse sous l'origine de la tête, pour la pierre de référence de la tête (FIC-08). */
export function culetClearance(h: HeadDefinition, st: StoneDefinition): number | null {
  const a = h.facts.anchors.anchor_stone;
  const depth = st.facts.measured.depthBelowGirdleMm;
  if (!a || depth === undefined) return null;
  const sy = h.referenceStone.widthMm / st.referenceSize.widthMm;
  return a[1] - depth * sy;
}

function checkElement(e: ElementDefinition, key: string): string[] {
  const errors: string[] = [];
  const where = `élément ${key}`;
  if (!ElementId.safeParse(e.id).success) errors.push(`${where} : identifiant « ${e.id} » non conforme, minuscules, chiffres et tirets seulement (C-3)`);
  if (e.id !== key) errors.push(`${where} : identifiant « ${e.id} » différent de sa clé dans src/library/index.ts`);
  if (e.facts.id !== e.id) errors.push(`${where} : facts.json décrit « ${e.facts.id} » (relancer npm run library:build -- ${e.id})`);
  if (e.facts.type !== e.type) errors.push(`${where} : facts.json de type ${e.facts.type}, définition de type ${e.type}`);
  if (e.facts.glb !== `/models/library/${e.id}/${e.id}.glb`) errors.push(`${where} : chemin du GLB inattendu (${e.facts.glb})`);
  // FIC-11 : budgets de l'élément.
  const hasSideStones = e.facts.pieces.some((p) => p.name === 'gem_side' || p.name === 'gem_halo');
  const budget = e.type === 'band' && hasSideStones ? BUDGETS.bandWithStones : BUDGETS[e.type];
  if (e.facts.trianglesWeb > budget.triangles) errors.push(`${where} : ${e.facts.trianglesWeb} triangles, ${budget.triangles} au plus (FIC-11)`);
  if (e.facts.glbBytes > budget.bytes) errors.push(`${where} : ${ko(e.facts.glbBytes)}, ${ko(budget.bytes)} au plus (FIC-11)`);
  // Ancres (FIC-06, FIC-08).
  if (e.type === 'head' && !e.facts.anchors.anchor_stone) errors.push(`${where} : ancre anchor_stone absente (FIC-08)`);
  if (e.type === 'head') {
    if (e.scale.min > 1 || e.scale.max < 1) errors.push(`${where} : la plage d'échelle ${e.scale.min}–${e.scale.max} doit contenir 1 (pierre de référence)`);
    if (!e.sizes.options.includes(e.sizes.default)) errors.push(`${where} : taille par défaut « ${e.sizes.default} » absente des tailles proposées`);
    if ((e.sizes.retired ?? []).includes(e.sizes.default)) errors.push(`${where} : taille par défaut « ${e.sizes.default} » retirée (C-4)`);
  }
  return errors;
}

function checkModel(m: LibraryModelDefinition, d: LibraryData): string[] {
  const errors: string[] = [];
  const where = `modèle ${m.id}`;
  const get = <T extends ElementDefinition['type']>(id: string, type: T) => {
    const e = d.elements[id];
    if (!e) errors.push(`${where} : élément « ${id} » absent de src/library/index.ts`);
    else if (e.type !== type) errors.push(`${where} : « ${id} » est un élément de type ${e.type}, ${type} attendu`);
    return e?.type === type ? (e as Extract<ElementDefinition, { type: T }>) : undefined;
  };
  if (!ElementId.safeParse(m.id).success) errors.push(`${where} : identifiant non conforme, minuscules, chiffres et tirets seulement (C-3)`);
  // C-5.
  if (m.status === 'published' && !m.workshopValidated) errors.push(`${where} : publié sans workshopValidated, l'atelier doit avoir confirmé chaque combinaison (C-5)`);
  // Listes et valeurs par défaut.
  const { bands, heads, stones } = m.assembly;
  if (!bands.options.includes(bands.default)) errors.push(`${where} : anneau par défaut « ${bands.default} » absent des options`);
  if ((bands.retired ?? []).includes(bands.default)) errors.push(`${where} : anneau par défaut « ${bands.default} » retiré (C-4)`);
  if (heads.default !== null && !heads.options.includes(heads.default)) errors.push(`${where} : tête par défaut « ${heads.default} » absente des options`);
  if (heads.default === null && heads.options.length) errors.push(`${where} : tête par défaut manquante`);
  if (heads.default && (heads.retired ?? []).includes(heads.default)) errors.push(`${where} : tête par défaut « ${heads.default} » retirée (C-4)`);
  for (const [list, retired] of [[bands.options, bands.retired], [heads.options, heads.retired]] as const)
    for (const r of retired ?? []) if (!list.includes(r)) errors.push(`${where} : « ${r} » marqué retiré sans être dans les options (C-4 : il reste listé)`);
  if (!m.metals.options.includes(m.metals.default)) errors.push(`${where} : métal par défaut « ${m.metals.default} » absent des options`);
  if (m.diamondOrigins && !m.diamondOrigins.options.includes(m.diamondOrigins.default)) errors.push(`${where} : origine par défaut absente des options`);

  const bandDefs = bands.options.map((id) => get(id, 'band')).filter((b): b is BandDefinition => !!b);
  const headDefs = heads.options.map((id) => get(id, 'head')).filter((h): h is HeadDefinition => !!h);
  const stoneDefs = stones.map((id) => get(id, 'stone')).filter((s): s is StoneDefinition => !!s);
  // FIC-06 : un anneau porte une tête par anchor_head, sauf dans une alliance sans tête.
  if (heads.options.length) for (const b of bandDefs) if (!b.facts.anchors.anchor_head) errors.push(`${where} : anneau ${b.id} sans ancre anchor_head (FIC-06)`);
  const shapes = new Set<string>();
  for (const s of stoneDefs) {
    if (shapes.has(s.shape)) errors.push(`${where} : deux pierres de forme ${s.shape}`);
    shapes.add(s.shape);
  }
  for (const h of headDefs) {
    const st = stoneDefs.find((s) => s.shape === h.shape);
    if (!st) {
      errors.push(`${where} : tête ${h.id} de forme ${h.shape} sans pierre de cette forme dans assembly.stones`);
      continue;
    }
    // FIC-08 : la pointe de la culasse reste à 0,5 mm au moins au-dessus de l'origine de la tête.
    const clearance = culetClearance(h, st);
    if (clearance === null) errors.push(`${where} : tête ${h.id} ou pierre ${st.id} sans mesure de culasse (relancer library:build)`);
    else if (clearance < TOL.culetClearanceMm - 1e-6)
      errors.push(`${where} : avec ${h.id}, la pointe de la culasse de ${st.id} est à ${clearance.toFixed(3)} mm au-dessus de l'origine de la tête, ${TOL.culetClearanceMm} mm au moins (FIC-08)`);
    // C-2 : chaque taille proposée.
    for (const sid of h.sizes.options) {
      if (!StoneSizeId.safeParse(sid).success) errors.push(`${where} : taille « ${sid} » de ${h.id} non conforme (dimensions en centièmes de mm)`);
      const size = d.stoneSizes[sid];
      if (!size) {
        errors.push(`${where} : taille « ${sid} » de ${h.id} absente de src/config/stones.ts`);
        continue;
      }
      const why = checkSize(h, size);
      if (why) errors.push(`${where} : taille ${sid} refusée pour ${h.id}, ${why} (C-2)`);
    }
  }
  // FIC-11 : budgets de chaque combinaison (anneau + tête + pierre).
  const heads_ = headDefs.length ? headDefs : [null];
  for (const b of bandDefs)
    for (const h of heads_) {
      const st = h ? stoneDefs.find((s) => s.shape === h.shape) : undefined;
      const parts = [b, h, st].filter((x): x is ElementDefinition => !!x);
      const bytes = parts.reduce((s, x) => s + x.facts.glbBytes, 0);
      const tris = parts.reduce((s, x) => s + x.facts.trianglesWeb, 0);
      const calls = parts.reduce((s, x) => s + x.facts.drawCalls, 0);
      const name = parts.map((x) => x.id).join(' + ');
      if (bytes > COMBINATION_BUDGET.bytes) errors.push(`${where} : ${name} pèse ${ko(bytes)}, ${ko(COMBINATION_BUDGET.bytes)} au plus (FIC-11)`);
      if (tris > COMBINATION_BUDGET.triangles) errors.push(`${where} : ${name} compte ${tris} triangles, ${COMBINATION_BUDGET.triangles} au plus (FIC-11)`);
      if (calls > COMBINATION_BUDGET.drawCalls) errors.push(`${where} : ${name} demande ${calls} appels de dessin, ${COMBINATION_BUDGET.drawCalls} au plus (FIC-11)`);
    }
  return errors;
}

/** Nombre de combinaisons visuelles d'un modèle assemblé (clé sans l'origine), retirées comprises : elles gardent leur image (C-4). */
export function visualCount(m: LibraryModelDefinition, elements: Record<string, ElementDefinition>): number {
  const sizes = m.assembly.heads.options.reduce((s, id) => s + ((elements[id] as HeadDefinition | undefined)?.sizes.options.length ?? 0), 0);
  return m.assembly.bands.options.length * Math.max(sizes, 1) * m.metals.options.length;
}

/** Tous les contrôles d'ET-06 sur la bibliothèque. Liste vide : tout est conforme. */
export function validateLibrary(d: LibraryData): string[] {
  const errors: string[] = [];
  for (const [key, e] of Object.entries(d.elements)) errors.push(...checkElement(e, key));
  for (const m of d.models) errors.push(...checkModel(m, d));
  // Tailles de pierre.
  for (const [key, s] of Object.entries(d.stoneSizes)) {
    if (s.id !== key) errors.push(`taille ${key} : identifiant « ${s.id} » différent de sa clé`);
    const expected = s.lengthMm === s.widthMm ? `${Math.round(s.lengthMm * 100)}` : `${Math.round(s.lengthMm * 100)}x${Math.round(s.widthMm * 100)}`;
    if (s.id !== expected) errors.push(`taille ${s.id} : l'identifiant doit écrire les dimensions en centièmes de mm, « ${expected} »`);
  }
  // C-4 : un identifiant publié n'est jamais renommé, réutilisé ni supprimé.
  for (const [id, type] of Object.entries(d.published.elements)) {
    const e = d.elements[id];
    if (!e) errors.push(`élément publié « ${id} » introuvable : un identifiant publié n'est jamais renommé ni supprimé, le marquer retired (C-4)`);
    else if (e.type !== type) errors.push(`élément « ${id} » publié comme ${type}, réutilisé comme ${e.type} (C-4)`);
  }
  for (const id of d.published.models)
    if (!d.models.some((m) => m.id === id)) errors.push(`modèle publié « ${id} » introuvable : jamais renommé ni supprimé (C-4)`);
  for (const id of d.published.stoneSizes) if (!d.stoneSizes[id]) errors.push(`taille publiée « ${id} » introuvable : jamais renommée ni supprimée (C-4)`);
  for (const id of Object.keys(d.elements))
    if (!(id in d.published.elements)) errors.push(`élément « ${id} » absent de src/library/published.json : l'y ajouter (C-4)`);
  for (const m of d.models) if (!d.published.models.includes(m.id)) errors.push(`modèle « ${m.id} » absent de src/library/published.json : l'y ajouter (C-4)`);
  for (const id of Object.keys(d.stoneSizes)) if (!d.published.stoneSizes.includes(id)) errors.push(`taille « ${id} » absente de src/library/published.json : l'y ajouter (C-4)`);
  // IMG-10 : plafonds de la V1.
  const visuals = d.workshopVisuals + d.models.reduce((s, m) => s + visualCount(m, d.elements), 0);
  if (visuals > PREVIEW_CAPS.combinations)
    errors.push(`${visuals} combinaisons visuelles, ${PREVIEW_CAPS.combinations} au plus : la décision revient aux associés (IMG-10)`);
  if (d.previewBytes !== undefined && d.previewBytes > PREVIEW_CAPS.bytes)
    errors.push(`${Math.round(d.previewBytes / 1024 / 1024)} Mo d'images d'aperçu, 120 Mo au plus : la décision revient aux associés (IMG-10)`);
  return errors;
}

/**
 * Pénétration des griffes dans la pierre de référence (FIC-10), en mm : profondeur maximale d'un sommet du métal de la tête à
 * l'intérieur de la pierre, pierre supposée convexe (c'est le cas d'un diamant taillé). `planes` : plans des facettes de la
 * pierre, normale sortante unitaire `n` et décalage `d` (n·p = d sur la facette).
 */
export function maxPenetration(points: number[][], planes: { n: number[]; d: number }[]): number {
  let worst = 0;
  for (const p of points) {
    let inside = Infinity;
    for (const { n, d } of planes) {
      const dist = d - (n[0] * p[0] + n[1] * p[1] + n[2] * p[2]);
      if (dist < inside) inside = dist;
      if (inside <= 0) break;
    }
    if (inside > worst) worst = inside;
  }
  return worst;
}

/** Plans des facettes d'un maillage fermé et convexe, normales sortantes (vers l'extérieur du centre). */
export function facetPlanes(positions: number[][], triangles: number[][]): { n: number[]; d: number }[] {
  const c = [0, 1, 2].map((i) => positions.reduce((s, p) => s + p[i], 0) / positions.length);
  const planes: { n: number[]; d: number }[] = [];
  for (const [a, b, cc] of triangles) {
    const [p, q, r] = [positions[a], positions[b], positions[cc]];
    const u = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
    const v = [r[0] - p[0], r[1] - p[1], r[2] - p[2]];
    let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const len = Math.hypot(n[0], n[1], n[2]);
    if (len < 1e-12) continue;
    n = n.map((x) => x / len);
    let d = n[0] * p[0] + n[1] * p[1] + n[2] * p[2];
    if (n[0] * c[0] + n[1] * c[1] + n[2] * c[2] > d) (n = n.map((x) => -x)), (d = -d);
    planes.push({ n, d });
  }
  return planes;
}
