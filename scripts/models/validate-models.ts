// Contrôle de tous les modèles avant publication : définition, métadonnées et contenu réel du GLB ; puis la bibliothèque
// d'éléments des bagues assemblées (cahier du configurateur, ET-06).
// Usage : npm run models:validate   (code de sortie 1 en cas d'erreur)
import { NodeIO, type Document } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { MODELS, ALL_LIBRARY_MODELS } from '../../src/models';
import { ELEMENTS } from '../../src/library';
import published from '../../src/library/published.json';
import { STONE_SIZES } from '../../src/config/stones';
import { validateModel } from '../../src/lib/configurator/logic';
import { facetPlanes, maxPenetration, validateLibrary } from '../../src/lib/library/validate';
import { TOL } from '../../src/lib/library/contract';
import type { HeadDefinition, StoneDefinition } from '../../src/lib/library/schema';

await MeshoptDecoder.ready;
const io = new NodeIO()
  .registerExtensions([EXTMeshoptCompression, KHRMeshQuantization])
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder });

let failed = false;
const report = (label: string, errors: string[]) => {
  console.log(`${errors.length ? 'ÉCHEC' : 'OK'}  ${label}`);
  for (const e of errors) console.log(`   - ${e}`);
  failed ||= errors.length > 0;
};

for (const model of Object.values(MODELS)) {
  const path = join('public', model.asset.glb);
  const errors: string[] = [];
  let glbNodes: string[] | undefined;
  try {
    if (statSync(path).size !== model.asset.glbBytes) errors.push('taille du GLB différente du rapport : relancer models:extract');
    const doc = await io.read(path);
    glbNodes = doc.getRoot().listNodes().filter((n) => n.getMesh()).map((n) => n.getName());
  } catch (e) {
    errors.push(`GLB illisible (${path}) : ${(e as Error).message}`);
  }
  errors.push(...validateModel(model, glbNodes));
  report(`${model.id} (${model.status}) — ${glbNodes?.length ?? 0} nœuds, ${model.asset.trianglesWeb} triangles`, errors);
}

/* ---------- Bibliothèque (ET-06) ---------- */

/** Sommets d'une pièce publiée, en mm, dans le repère de l'élément. */
function piecePositions(doc: Document, name: string): { positions: number[][]; triangles: number[][] } {
  const node = doc.getRoot().listNodes().find((n) => n.getName() === name && n.getMesh());
  if (!node) return { positions: [], triangles: [] };
  const m = node.getWorldMatrix();
  const positions: number[][] = [];
  const triangles: number[][] = [];
  for (const prim of node.getMesh()!.listPrimitives()) {
    const base = positions.length;
    const pos = prim.getAttribute('POSITION')!;
    for (let i = 0; i < pos.getCount(); i++) {
      const [x, y, z] = pos.getElement(i, [0, 0, 0]);
      positions.push([0, 1, 2].map((r) => 1000 * (m[r] * x + m[4 + r] * y + m[8 + r] * z + m[12 + r])));
    }
    const idx = prim.getIndices()!;
    for (let i = 0; i < idx.getCount(); i += 3) triangles.push([0, 1, 2].map((k) => base + idx.getScalar(i + k)));
  }
  return { positions, triangles };
}

const sha = (b: Uint8Array | string) => createHash('sha256').update(b).digest('hex');
const docs: Record<string, Document> = {};
for (const e of Object.values(ELEMENTS)) {
  const errors: string[] = [];
  const glb = join('public', e.facts.glb);
  try {
    if (statSync(glb).size !== e.facts.glbBytes) errors.push(`GLB publié différent de facts.json : relancer npm run library:build -- ${e.id}`);
    docs[e.id] = await io.read(glb);
    const names = docs[e.id].getRoot().listNodes().filter((n) => n.getMesh()).map((n) => n.getName()).sort();
    const expected = e.facts.pieces.map((p) => p.name).sort();
    if (names.join() !== expected.join()) errors.push(`pièces du GLB (${names.join(', ')}) différentes de facts.json (${expected.join(', ')})`);
  } catch (err) {
    errors.push(`GLB illisible (${glb}) : ${(err as Error).message}`);
  }
  // Fraîcheur : le fichier d'Avraham et sa fiche sont ceux qui ont produit l'élément publié.
  const src = e.facts.source.file;
  if (!existsSync(src)) errors.push(`fichier source absent : ${src}`);
  else if (sha(readFileSync(src)) !== e.facts.source.sha256) errors.push(`${src} a changé depuis la préparation : relancer npm run library:build -- ${e.id}`);
  const recipe = `assets/library/recipes/${e.id}.json`;
  if (!existsSync(recipe)) errors.push(`fiche absente : ${recipe} (FIC-13)`);
  else {
    const raw = readFileSync(recipe, 'utf8');
    if (sha(raw) !== e.facts.recipe.sha256) errors.push(`${recipe} a changé depuis la préparation : relancer npm run library:build -- ${e.id}`);
    const r = JSON.parse(raw) as { license?: string; sourceUrl?: string | null };
    if (!r.license) errors.push(`${recipe} : licence absente (FIC-14)`);
  }
  report(`${e.id} (${e.type}) — ${e.facts.trianglesWeb} triangles, ${Math.round(e.facts.glbBytes / 1024)} Ko`, errors);
}

// FIC-10 : les griffes de chaque tête touchent sa pierre de référence sans la traverser de plus de 0,05 mm.
for (const m of Object.values(ALL_LIBRARY_MODELS))
  for (const hid of m.assembly.heads.options) {
    const h = ELEMENTS[hid] as HeadDefinition | undefined;
    const st = m.assembly.stones.map((id) => ELEMENTS[id] as StoneDefinition | undefined).find((s) => s?.shape === h?.shape);
    if (!h || !st || !docs[h.id] || !docs[st.id] || !h.facts.anchors.anchor_stone) continue;
    const a = h.facts.anchors.anchor_stone;
    const sx = h.referenceStone.widthMm / st.referenceSize.widthMm;
    const sz = h.referenceStone.lengthMm / st.referenceSize.lengthMm;
    const stone = piecePositions(docs[st.id], 'gem_center');
    const placed = stone.positions.map((p) => [a[0] + sx * p[0], a[1] + sx * p[1], a[2] + sz * p[2]]);
    const planes = facetPlanes(placed, stone.triangles);
    const metal = ['metal_head', 'metal_settings_halo'].flatMap((n) => piecePositions(docs[h.id], n).positions);
    const depth = maxPenetration(metal, planes);
    const errors =
      depth > TOL.clawPenetrationMm + 1e-6
        ? [`le métal de ${h.id} traverse ${st.id} (pierre de référence) de ${depth.toFixed(3)} mm, ${TOL.clawPenetrationMm} mm au plus (FIC-10)`]
        : [];
    report(`${m.id} : ${h.id} sur ${st.id} — pénétration ${depth.toFixed(3)} mm`, errors);
  }

const dirBytes = (dir: string): number =>
  existsSync(dir) ? readdirSync(dir, { withFileTypes: true }).reduce((s, f) => s + (f.isDirectory() ? dirBytes(join(dir, f.name)) : statSync(join(dir, f.name)).size), 0) : 0;
const workshopVisuals = Object.values(MODELS).reduce((s, m) => s + m.compositions.length * m.metals.options.length, 0);
const libErrors = validateLibrary({
  elements: ELEMENTS,
  models: Object.values(ALL_LIBRARY_MODELS),
  stoneSizes: STONE_SIZES,
  published,
  workshopVisuals,
  previewBytes: dirBytes('public/images/apercus'),
});
report(`bibliothèque — ${Object.keys(ELEMENTS).length} éléments, ${Object.keys(ALL_LIBRARY_MODELS).length} modèle(s) assemblé(s)`, libErrors);
process.exit(failed ? 1 : 0);
