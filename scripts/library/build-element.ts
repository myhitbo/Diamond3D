// Préparation d'un élément de la bibliothèque (cahier du configurateur, ET-05 et section 9).
//
// Usage : npm run library:build -- <identifiant> [<identifiant>…]
//
// Lit le fichier d'Avraham (`assets/library/originals/<id>.glb`) et sa fiche (`assets/library/recipes/<id>.json`), contrôle le
// contrat FIC-01 à FIC-14, convertit en mètres, optimise comme `scripts/models/optimize-glb.mjs` (métal simplifié à 0,05 %
// d'erreur, pierres jamais simplifiées, quantification, meshopt), mesure, puis écrit l'élément publié
// (`public/models/library/<id>/<id>.glb`) et ses faits (`src/library/<id>/facts.json`).
// S'arrête sur toute non-conformité, avec un message qui dit quoi corriger, sans rien écrire.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { NodeIO, Logger, type Document, type Node, type Primitive } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { dedup, prune, weld, simplifyPrimitive, reorder, quantize, meshopt, transformPrimitive } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { ElementRecipe, ElementFacts, ElementId, OWN_LICENSE, type PieceName } from '../../src/lib/library/schema';
import { BUDGETS, FINGER_54_INNER_DIAMETER_MM, PIECES_BY_TYPE, TOL } from '../../src/lib/library/contract';

const ERROR = 0.0005; // erreur relative de simplification du métal, comme optimize-glb.mjs
/**
 * Pièces de métal gardées telles que livrées. L'anneau est la plus grande surface lisse de la bague : la simplification, qui ne
 * regarde que les positions, y laisse de grands triangles dont les normales interpolées font des facettes dans les reflets
 * (band-pave-18, 3/12 : 9 504 → 3 386 triangles, taches triangulaires sur le dessus ; lisse sans simplification, comme le rendu
 * Cycles d'Avraham). Exception à ET-05 pour respecter REN-08 ; le budget FIC-11 reste contrôlé.
 */
const UNSIMPLIFIED = new Set(['metal_shank']);
const MAX_SOURCE_BYTES = 10 * 1024 * 1024; // FIC-01

export class ContractError extends Error {}

type Mesh3 = { name: PieceName; kind: 'metal' | 'gem'; positions: number[][]; normals: number[][] | null; triangles: number[][] };

const fmt = (n: number, d = 3) => n.toFixed(d);
const fail = (id: string, errors: string[]) => {
  throw new ContractError(`${id} refusé, ${errors.length} point(s) à corriger dans Blender ou dans la fiche :\n${errors.map((e) => `  - ${e}`).join('\n')}`);
};

function readPrimitive(prim: Primitive) {
  const pos = prim.getAttribute('POSITION');
  const nrm = prim.getAttribute('NORMAL');
  const idx = prim.getIndices();
  const positions: number[][] = [];
  const normals: number[][] = [];
  for (let i = 0; i < (pos?.getCount() ?? 0); i++) positions.push(pos!.getElement(i, [0, 0, 0]));
  if (nrm) for (let i = 0; i < nrm.getCount(); i++) normals.push(nrm.getElement(i, [0, 0, 0]));
  const triangles: number[][] = [];
  const count = idx ? idx.getCount() : positions.length;
  for (let i = 0; i < count; i += 3) triangles.push([0, 1, 2].map((k) => (idx ? idx.getScalar(i + k) : i + k)));
  return { positions, normals: nrm ? normals : null, triangles };
}

const bounds = (pts: number[][]) => {
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (const p of pts) for (let i = 0; i < 3; i++) (lo[i] = Math.min(lo[i], p[i])), (hi[i] = Math.max(hi[i], p[i]));
  return [lo, hi];
};

/** Maillage fermé : après fusion des sommets de même position, chaque arête est partagée par exactement deux triangles. */
function openEdges(m: Mesh3): number {
  const key = (p: number[]) => p.map((v) => Math.round(v * 1e4)).join(',');
  const ids = m.positions.map(key);
  const edges = new Map<string, number>();
  for (const t of m.triangles)
    for (let k = 0; k < 3; k++) {
      const a = ids[t[k]];
      const b = ids[t[(k + 1) % 3]];
      const e = a < b ? `${a}|${b}` : `${b}|${a}`;
      edges.set(e, (edges.get(e) ?? 0) + 1);
    }
  return [...edges.values()].filter((n) => n !== 2).length;
}

/** Facettes planes, une normale par facette : la normale de chaque sommet d'un triangle est celle du triangle. */
function smoothFaces(m: Mesh3): number {
  if (!m.normals) return m.triangles.length;
  let bad = 0;
  for (const [a, b, c] of m.triangles) {
    const [p, q, r] = [m.positions[a], m.positions[b], m.positions[c]];
    const u = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
    const v = [r[0] - p[0], r[1] - p[1], r[2] - p[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const len = Math.hypot(...n) || 1;
    if ([a, b, c].some((i) => (m.normals![i][0] * n[0] + m.normals![i][1] * n[1] + m.normals![i][2] * n[2]) / len < 0.999)) bad++;
  }
  return bad;
}

const isIdentityRotation = (q: number[]) => Math.abs(q[0]) < 1e-6 && Math.abs(q[1]) < 1e-6 && Math.abs(q[2]) < 1e-6;
const isUnitScale = (s: number[]) => s.every((v) => Math.abs(v - 1) < 1e-6);

export async function buildElement(id: string, opts: { root?: string; write?: boolean } = {}) {
  const root = opts.root ?? '.';
  const write = opts.write ?? true;
  const errors: string[] = [];
  if (!ElementId.safeParse(id).success) fail(id, [`identifiant « ${id} » : minuscules, chiffres et tirets seulement, sans tiret bas (C-3)`]);

  const srcPath = `${root}/assets/library/originals/${id}.glb`;
  const recipePath = `${root}/assets/library/recipes/${id}.json`;
  let recipeRaw: string;
  let srcBytes: Buffer;
  try {
    recipeRaw = readFileSync(recipePath, 'utf8');
  } catch {
    return fail(id, [`fiche introuvable : ${recipePath} (FIC-13)`]);
  }
  try {
    srcBytes = readFileSync(srcPath);
  } catch {
    return fail(id, [`fichier introuvable : ${srcPath} (FIC-01)`]);
  }
  let recipeJson: unknown;
  try {
    recipeJson = JSON.parse(recipeRaw);
  } catch (e) {
    return fail(id, [`fiche illisible (JSON) : ${(e as Error).message}`]);
  }
  const parsed = ElementRecipe.safeParse(recipeJson);
  if (!parsed.success) return fail(id, parsed.error.issues.map((i) => `fiche, champ « ${i.path.join('.') || '(racine)'} » : ${i.message} (FIC-13)`));
  const recipe = parsed.data;
  if (recipe.id !== id) errors.push(`fiche : l'identifiant « ${recipe.id} » diffère du nom du fichier « ${id} »`);
  // FIC-14 : provenance.
  if (recipe.license !== OWN_LICENSE && !recipe.sourceUrl)
    errors.push(`fiche : licence « ${recipe.license} » sans adresse de la licence écrite (sourceUrl) ; un élément d'Avraham porte « ${OWN_LICENSE} » (FIC-14)`);
  if (recipe.sourceUrl && !recipe.sourceReadOn) errors.push('fiche : fichier tiers sans la date de lecture de sa licence (sourceReadOn, FIC-14)');

  // FIC-01 : format.
  if (srcBytes.length > MAX_SOURCE_BYTES) errors.push(`fichier de ${fmt(srcBytes.length / 1048576, 1)} Mo : 10 Mo au plus (FIC-01)`);
  if (srcBytes.subarray(0, 4).toString('latin1') !== 'glTF') return fail(id, [...errors, 'ce n\'est pas un fichier GLB (glTF 2.0 binaire) : exporter en « glTF Binary (.glb) » (FIC-01)']);

  await MeshoptEncoder.ready;
  await MeshoptSimplifier.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
  let doc: Document;
  try {
    doc = await io.readBinary(new Uint8Array(srcBytes));
  } catch (e) {
    return fail(id, [...errors, `GLB illisible : ${(e as Error).message} (FIC-01)`]);
  }
  doc.setLogger(new Logger(Logger.Verbosity.ERROR));
  const r = doc.getRoot();
  if (r.listAnimations().length) errors.push(`${r.listAnimations().length} animation(s) : à retirer à l'export (FIC-01)`);
  if (r.listCameras().length) errors.push(`${r.listCameras().length} caméra(s) : décocher « Cameras » à l'export (FIC-01)`);
  if (r.listTextures().length) errors.push(`${r.listTextures().length} texture(s) : aucune texture admise (FIC-01)`);
  if (r.listExtensionsUsed().some((e) => e.extensionName === 'KHR_lights_punctual')) errors.push('lumière(s) : décocher « Punctual Lights » à l\'export (FIC-01)');
  if (r.listScenes().length !== 1) errors.push(`${r.listScenes().length} scènes : une seule attendue (FIC-01)`);

  // Noms des pièces et des ancres (FIC-05, FIC-07, FIC-09).
  const rule = PIECES_BY_TYPE[recipe.type];
  const allowed = new Set<string>([...rule.required, ...rule.optional, ...rule.anchors]);
  const meshNodes: Node[] = [];
  const anchors: Record<string, number[]> = {};
  for (const n of r.listNodes()) {
    const name = n.getName();
    if (!allowed.has(name)) {
      errors.push(`objet « ${name} » inattendu pour un élément « ${recipe.type} » : noms admis ${[...allowed].join(', ')} (section 9)`);
      continue;
    }
    if (rule.anchors.includes(name)) {
      if (n.getMesh()) errors.push(`${name} doit être un objet vide, sans maillage (FIC-06, FIC-08)`);
      if (!isIdentityRotation(n.getRotation())) errors.push(`${name} porte une rotation : seule sa position compte, la remettre à zéro (FIC-06, FIC-08)`);
      if (!isUnitScale(n.getScale())) errors.push(`${name} porte une échelle : la remettre à 1 (FIC-06, FIC-08)`);
      const w = n.getWorldMatrix();
      anchors[name] = [w[12], w[13], w[14]];
    } else if (!n.getMesh()) errors.push(`${name} n'a pas de maillage`);
    else meshNodes.push(n);
  }
  for (const req of rule.required) if (!r.listNodes().some((n) => n.getName() === req)) errors.push(`pièce obligatoire absente : ${req} (section 9)`);
  for (const [a, b] of rule.pairs)
    if (r.listNodes().some((n) => n.getName() === a) !== r.listNodes().some((n) => n.getName() === b)) errors.push(`${a} et ${b} vont ensemble : l'un est présent sans l'autre (section 9)`);
  if (recipe.type !== 'band' && rule.anchors.some((a) => !(a in anchors))) errors.push(`ancre absente : ${rule.anchors.join(', ')} (FIC-08)`);
  const names = r.listNodes().map((n) => n.getName());
  if (new Set(names).size !== names.length) errors.push('deux objets portent le même nom');
  if (errors.length) fail(id, errors);

  // Conversion en millimètres pour les mesures : transformation de chaque nœud intégrée aux sommets.
  const unit = recipe.units === 'mm' ? 1 : 1000;
  const toMm = (p: number[]) => p.map((v) => v * unit);
  for (const k of Object.keys(anchors)) anchors[k] = toMm(anchors[k]).map((v) => Math.round(v * 1e4) / 1e4);
  const meshes: Mesh3[] = [];
  for (const n of meshNodes) {
    const w = n.getWorldMatrix();
    const prims = n.getMesh()!.listPrimitives();
    const positions: number[][] = [];
    const normals: number[][] = [];
    const triangles: number[][] = [];
    let hasNormals = true;
    for (const prim of prims) {
      const d = readPrimitive(prim);
      const off = positions.length;
      for (const p of d.positions) {
        const x = w[0] * p[0] + w[4] * p[1] + w[8] * p[2] + w[12];
        const y = w[1] * p[0] + w[5] * p[1] + w[9] * p[2] + w[13];
        const z = w[2] * p[0] + w[6] * p[1] + w[10] * p[2] + w[14];
        positions.push(toMm([x, y, z]));
      }
      if (d.normals) for (const q of d.normals) normals.push([w[0] * q[0] + w[4] * q[1] + w[8] * q[2], w[1] * q[0] + w[5] * q[1] + w[9] * q[2], w[2] * q[0] + w[6] * q[1] + w[10] * q[2]]);
      else hasNormals = false;
      for (const t of d.triangles) triangles.push(t.map((i) => i + off));
    }
    const name = n.getName() as PieceName;
    meshes.push({ name, kind: name.startsWith('gem_') ? 'gem' : 'metal', positions, normals: hasNormals ? normals : null, triangles });
  }
  const piece = (name: PieceName) => meshes.find((m) => m.name === name);
  const all = meshes.flatMap((m) => m.positions);
  const [lo, hi] = bounds(all);
  const measured: ElementFacts['measured'] = {};

  if (recipe.type === 'band') {
    const shank = piece('metal_shank')!;
    // FIC-03 : axe du doigt selon Z, origine au centre du trou, à mi-largeur.
    const [slo, shi] = bounds(shank.positions);
    if (Math.abs(slo[0] + shi[0]) / 2 > TOL.frameMm) errors.push(`anneau décentré selon X de ${fmt((slo[0] + shi[0]) / 2)} mm : origine au centre du trou du doigt (FIC-03)`);
    if (Math.abs(slo[2] + shi[2]) / 2 > TOL.frameMm) errors.push(`anneau décentré selon Z de ${fmt((slo[2] + shi[2]) / 2)} mm : origine à mi-largeur, axe du doigt selon Z (FIC-03)`);
    if (shi[1] < -slo[1]) errors.push('le haut de l\'anneau est vers −Y : la tête doit être vers +Y (FIC-03)');
    // FIC-04 : taille européenne 54.
    const inner = 2 * Math.min(...shank.positions.map((p) => Math.hypot(p[0], p[1])));
    measured.innerDiameterMm = +inner.toFixed(3);
    if (Math.abs(inner - FINGER_54_INNER_DIAMETER_MM) > TOL.fingerMm)
      errors.push(`diamètre intérieur ${fmt(inner)} mm : taille 54 attendue, ${FINGER_54_INNER_DIAMETER_MM} mm à ${TOL.fingerMm} mm près (FIC-04)`);
    // FIC-13 : largeur nominale mesurée à la base, à l'opposé de la tête (FIC-02 : à 0,02 mm près).
    // Section du bas de l'anneau (à l'opposé de la tête) : sa plus grande étendue selon Z.
    const base = shank.positions.filter((p) => p[1] < 0 && Math.abs(p[0]) < 1);
    const [blo, bhi] = bounds(base);
    measured.baseWidthMm = +(bhi[2] - blo[2]).toFixed(3);
    if (Math.abs(measured.baseWidthMm - recipe.nominalWidthMm) > TOL.dimensionMm)
      errors.push(`largeur mesurée à la base ${fmt(measured.baseWidthMm)} mm, fiche ${recipe.nominalWidthMm} mm : écart de plus de ${TOL.dimensionMm} mm (FIC-02, FIC-13)`);
    // FIC-05 et FIC-06 : place de la tête.
    for (const m of meshes.filter((x) => x.name !== 'metal_shank')) {
      const near = Math.min(...m.positions.map((p) => Math.hypot(p[0], p[2])));
      if (near < TOL.headClearanceMm) errors.push(`${m.name} à ${fmt(near, 2)} mm de l'axe Y : rien à moins de ${TOL.headClearanceMm} mm, c'est la place de la tête (FIC-05)`);
    }
    const a = anchors.anchor_head;
    if (a) {
      if (Math.hypot(a[0], a[2]) > TOL.frameMm) errors.push(`anchor_head hors de l'axe Y (x = ${fmt(a[0])}, z = ${fmt(a[2])} mm) (FIC-06)`);
      const top = Math.max(...shank.positions.filter((p) => Math.hypot(p[0], p[2]) < 0.3).map((p) => p[1]));
      if (Math.abs(top - a[1] - TOL.anchorDepthMm) > TOL.dimensionMm)
        errors.push(`anchor_head enfoncé de ${fmt(top - a[1])} mm dans le métal : ${TOL.anchorDepthMm} mm attendus (FIC-06)`);
    }
    if (meshes.some((m) => m.kind === 'gem') && piece('gem_side')!.positions.length === 0) errors.push('gem_side vide');
  }

  if (recipe.type === 'head') {
    const head = piece('metal_head')!;
    const [hlo] = bounds(head.positions);
    if (hlo[1] > -TOL.headSinkMm + 1e-6) errors.push(`le métal ne descend qu'à ${fmt(hlo[1])} mm sous l'origine : ${TOL.headSinkMm} mm au moins, pour s'enfoncer dans l'anneau (FIC-07)`);
    const foot = head.positions.filter((p) => p[1] <= 0.5);
    const [flo, fhi] = bounds(foot);
    const fx = Math.max(Math.abs(flo[0]), Math.abs(fhi[0])) * 2;
    const fz = Math.max(Math.abs(flo[2]), Math.abs(fhi[2])) * 2;
    if (fx > TOL.footXMm + TOL.dimensionMm || fz > TOL.footZMm + TOL.dimensionMm)
      errors.push(`pied de ${fmt(fx, 2)} × ${fmt(fz, 2)} mm (X × Z) jusqu'à 0,5 mm au-dessus de l'origine : ${TOL.footXMm} × ${TOL.footZMm} mm au plus (FIC-07)`);
    const a = anchors.anchor_stone!;
    if (Math.hypot(a[0], a[2]) > TOL.frameMm) errors.push(`anchor_stone hors de l'axe Y (x = ${fmt(a[0])}, z = ${fmt(a[2])} mm) (FIC-08)`);
    if (a[1] <= 0) errors.push('anchor_stone sous l\'origine de la tête : l\'axe Y de la tête pointe vers la pierre (FIC-07)');
    const ratio = recipe.referenceStone.lengthMm / recipe.referenceStone.widthMm;
    if (recipe.shape === 'round' && Math.abs(ratio - 1) > 1e-9) errors.push('tête ronde : la pierre de référence doit avoir la même longueur et la même largeur (FIC-10)');
  }

  if (recipe.type === 'stone') {
    const gem = piece('gem_center')!;
    const [glo, ghi] = bounds(gem.positions);
    measured.lengthMm = +(ghi[2] - glo[2]).toFixed(3);
    measured.widthMm = +(ghi[0] - glo[0]).toFixed(3);
    measured.depthBelowGirdleMm = +(-glo[1]).toFixed(3);
    if (Math.abs(glo[0] + ghi[0]) / 2 > TOL.frameMm || Math.abs(glo[2] + ghi[2]) / 2 > TOL.frameMm)
      errors.push('pierre décentrée : origine au centre du rondiste (FIC-09)');
    if (ghi[1] <= 0 || glo[1] >= 0) errors.push('l\'origine doit être dans le plan du rondiste : couronne au-dessus, culasse au-dessous (FIC-09)');
    else if (ghi[1] > -glo[1]) errors.push('la table est vers −Y : la tourner vers +Y (FIC-09)');
    if (Math.abs(measured.lengthMm - recipe.referenceSize.lengthMm) > TOL.dimensionMm)
      errors.push(`longueur (Z) ${fmt(measured.lengthMm)} mm, fiche ${recipe.referenceSize.lengthMm} mm (FIC-02, FIC-09)`);
    if (Math.abs(measured.widthMm - recipe.referenceSize.widthMm) > TOL.dimensionMm)
      errors.push(`largeur (X) ${fmt(measured.widthMm)} mm, fiche ${recipe.referenceSize.widthMm} mm (FIC-02, FIC-09)`);
    const open = openEdges(gem);
    if (open) errors.push(`maillage ouvert : ${open} arête(s) non partagée(s) par deux facettes (FIC-09)`);
    const smooth = smoothFaces(gem);
    if (smooth) errors.push(`${smooth} facette(s) sans normale propre : « Shade Flat » avant l'export (FIC-09)`);
  }
  if (errors.length) fail(id, errors);

  // Conversion en mètres (norme glTF, comme les bagues d'atelier) : transformations intégrées aux sommets, nœuds à plat.
  const scale = recipe.units === 'mm' ? 0.001 : 1;
  const scene = r.listScenes()[0];
  for (const n of meshNodes) {
    const w = n.getWorldMatrix().slice() as number[];
    for (let i = 0; i < 12; i++) if (i % 4 !== 3) w[i] *= scale;
    w[12] *= scale;
    w[13] *= scale;
    w[14] *= scale;
    for (const prim of n.getMesh()!.listPrimitives()) transformPrimitive(prim, w as unknown as Parameters<typeof transformPrimitive>[1]);
    n.setTranslation([0, 0, 0]).setRotation([0, 0, 0, 1]).setScale([1, 1, 1]);
    for (const p of n.listParents()) if (p.propertyType === 'Node') (p as Node).removeChild(n);
    scene.addChild(n);
  }
  for (const n of r.listNodes()) if (!meshNodes.includes(n)) n.dispose();
  // FIC-12 : les matériaux du fichier sont ignorés ; le type d'une pièce vient de son nom.
  for (const m of r.listMaterials()) m.dispose();
  const mats = { metal: doc.createMaterial('metal'), gem: doc.createMaterial('gem') };
  for (const n of meshNodes) for (const prim of n.getMesh()!.listPrimitives()) prim.setMaterial(mats[n.getName().startsWith('gem_') ? 'gem' : 'metal']);
  for (const e of r.listExtensionsUsed()) e.dispose();

  // Optimisation, comme optimize-glb.mjs.
  await doc.transform(dedup(), weld());
  const stats: Record<string, { raw: number; web: number }> = {};
  for (const n of meshNodes) {
    let raw = 0;
    let web = 0;
    for (const prim of n.getMesh()!.listPrimitives()) {
      raw += prim.getIndices()!.getCount() / 3;
      if (!n.getName().startsWith('gem_') && !UNSIMPLIFIED.has(n.getName())) simplifyPrimitive(prim, { simplifier: MeshoptSimplifier, ratio: 0, error: ERROR, lockBorder: true });
      web += prim.getIndices()!.getCount() / 3;
    }
    stats[n.getName()] = { raw, web };
  }
  await doc.transform(prune(), reorder({ encoder: MeshoptEncoder }));
  doc.createExtension(KHRMeshQuantization).setRequired(true);
  doc.createExtension(EXTMeshoptCompression).setRequired(true);
  await doc.transform(quantize({ quantizePosition: 16, quantizeNormal: 12 }), meshopt({ encoder: MeshoptEncoder, level: 'high' }));
  doc.getRoot().getAsset().generator = 'JR Diamond library:build';
  const glb = await io.writeBinary(doc);

  const trianglesWeb = Object.values(stats).reduce((s, x) => s + x.web, 0);
  const hasSideStones = meshes.some((m) => m.name === 'gem_side' || m.name === 'gem_halo');
  const budget = recipe.type === 'band' && hasSideStones ? BUDGETS.bandWithStones : BUDGETS[recipe.type];
  if (trianglesWeb > budget.triangles) errors.push(`${trianglesWeb} triangles après préparation : ${budget.triangles} au plus (FIC-11)`);
  if (glb.byteLength > budget.bytes) errors.push(`${Math.round(glb.byteLength / 1024)} Ko après préparation : ${Math.round(budget.bytes / 1024)} Ko au plus (FIC-11)`);
  if (errors.length) fail(id, errors);

  const sha = (b: Uint8Array | string) => createHash('sha256').update(b).digest('hex');
  const facts: ElementFacts = {
    $comment: 'Fichier généré par npm run library:build. Ne pas modifier à la main.',
    id,
    type: recipe.type,
    glb: `/models/library/${id}/${id}.glb`,
    glbBytes: glb.byteLength,
    source: { file: `assets/library/originals/${id}.glb`, sha256: sha(srcBytes), bytes: srcBytes.length, units: recipe.units },
    recipe: { sha256: sha(recipeRaw) },
    pieces: meshes.map((m) => {
      const [blo, bhi] = bounds(m.positions);
      const round = (v: number[]) => v.map((x) => +x.toFixed(4));
      return { name: m.name, kind: m.kind, trianglesRaw: stats[m.name].raw, trianglesWeb: stats[m.name].web, boundsMm: [round(blo), round(bhi)] };
    }),
    trianglesWeb,
    drawCalls: meshNodes.reduce((s, n) => s + n.getMesh()!.listPrimitives().length, 0),
    boundsMm: [lo.map((x) => +x.toFixed(4)), hi.map((x) => +x.toFixed(4))],
    anchors: { ...(anchors.anchor_head && { anchor_head: anchors.anchor_head }), ...(anchors.anchor_stone && { anchor_stone: anchors.anchor_stone }) },
    measured,
  };
  ElementFacts.parse(facts);
  if (write) {
    mkdirSync(`${root}/public/models/library/${id}`, { recursive: true });
    mkdirSync(`${root}/src/library/${id}`, { recursive: true });
    writeFileSync(`${root}/public/models/library/${id}/${id}.glb`, glb);
    writeFileSync(`${root}/src/library/${id}/facts.json`, `${JSON.stringify(facts, null, 2)}\n`);
  }
  return { facts, glbBytes: glb.byteLength };
}

const isMain = process.argv[1]?.endsWith('build-element.ts');
if (isMain) {
  const ids = process.argv.slice(2);
  if (!ids.length) {
    console.error('Usage : npm run library:build -- <identifiant> [<identifiant>…]');
    process.exit(2);
  }
  let failed = false;
  for (const id of ids) {
    try {
      const { facts } = await buildElement(id);
      const size = statSync(`public${facts.glb}`).size;
      console.log(`OK  ${id} (${facts.type}) — ${facts.trianglesWeb} triangles, ${Math.round(size / 1024)} Ko → public${facts.glb}, src/library/${id}/facts.json`);
      console.log(`    Étape suivante : src/library/${id}/definition.ts et une ligne dans src/library/index.ts (docs/LIBRARY_PIPELINE.md), puis npm run models:validate.`);
    } catch (e) {
      failed = true;
      console.error(e instanceof ContractError ? e.message : `${id} : erreur inattendue — ${(e as Error).stack}`);
    }
  }
  process.exit(failed ? 1 : 0);
}
