// Prépare les modèles de référence (bijoux de tiers, licences CC0 et CC-BY) pour le configurateur.
//
// Pour chaque entrée de `src/models/reference/catalog.json` : lit le GLB source (Draco accepté), réunit tous ses maillages en
// nœuds (`metal`, et `gems` si un matériau porte un nom de pierre ; `stones` de l'entrée range un matériau nommé dans une autre
// famille : `gems_ruby`, `gems_emerald`, `gems_sapphire` pour une pierre de couleur, `pearls` pour des perles), retire textures et couleurs (le métal est choisi dans
// le configurateur), met le bijou à sa taille réelle approximative (`sizeMm` : plus grande dimension), le centre, simplifie
// au plus `MAX_TRIANGLES`, puis compresse comme les bagues d'atelier (quantification + meshopt).
// Dernière étape : l'ouverture des creux du métal (`scripts/models/bake-occlusion.mjs`, attribut COLOR_0), comme pour les bagues
// de l'atelier.
// Écrit `public/models/reference/<id>.glb` et `src/models/reference/facts.json` (bornes, triangles, poids des fichiers, réglages
// du calcul des creux).
//
// Usage : node scripts/reference/build-reference.mjs <dossier ajouts-pc> [id…]
import { execFileSync } from 'node:child_process';
import { readFile, writeFile, mkdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { Document, NodeIO, Logger } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { weld, simplifyPrimitive, reorder, quantize, meshopt, prune, dedup } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import draco3d from 'draco3dgltf';
import * as THREE from 'three';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';

const MAX_TRIANGLES = 60000;
const MAX_BYTES = 400 * 1024;
const MAX_PEARL_TRIANGLES = 6000;
const GEM_MATERIAL = /diamond|gem|crystal|ruby|emerald|sapphire|zircon|brilliant|jewel|stone|glass/i;

const [srcDir, ...only] = process.argv.slice(2);
if (!srcDir) throw new Error('usage : build-reference.mjs <dossier ajouts-pc> [id…]');
const root = path.resolve(import.meta.dirname, '../..');
const catalog = JSON.parse(await readFile(path.join(root, 'src/models/reference/catalog.json'), 'utf8'));
const factsPath = path.join(root, 'src/models/reference/facts.json');
const facts = JSON.parse(await readFile(factsPath, 'utf8').catch(() => '{}'));
const outDir = path.join(root, 'public/models/reference');
await mkdir(outDir, { recursive: true });

await MeshoptEncoder.ready;
await MeshoptSimplifier.ready;
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'draco3d.decoder': await draco3d.createDecoderModule(), 'meshopt.encoder': MeshoptEncoder });

/** Triangles d'un document, positions et normales dans le repère de la scène, rangés par famille (métal ou pierre). */
function collect(doc, stones = {}) {
  const out = { metal: { p: [], n: [] }, gems: { p: [], n: [] } };
  const scene = doc.getRoot().getDefaultScene() ?? doc.getRoot().listScenes()[0];
  scene.traverse((node) => {
    const mesh = node.getMesh();
    if (!mesh) return;
    const m = node.getWorldMatrix();
    const nm = normalMatrix(m);
    for (const prim of mesh.listPrimitives()) {
      if (prim.getMode() !== 4) continue; // triangles seulement
      const pos = prim.getAttribute('POSITION');
      const nrm = prim.getAttribute('NORMAL');
      const idx = prim.getIndices();
      const count = idx ? idx.getCount() : pos.getCount();
      const name = prim.getMaterial()?.getName() ?? '';
      const famName = stones[name] ?? stones['*'] ?? (GEM_MATERIAL.test(name) ? 'gems' : 'metal');
      const fam = (out[famName] ??= { p: [], n: [] });
      const v = [0, 0, 0];
      for (let i = 0; i < count; i++) {
        const k = idx ? idx.getScalar(i) : i;
        pos.getElement(k, v);
        fam.p.push(m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12], m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13], m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14]);
        if (nrm) {
          nrm.getElement(k, v);
          const x = nm[0] * v[0] + nm[3] * v[1] + nm[6] * v[2];
          const y = nm[1] * v[0] + nm[4] * v[1] + nm[7] * v[2];
          const z = nm[2] * v[0] + nm[5] * v[1] + nm[8] * v[2];
          const l = Math.hypot(x, y, z) || 1;
          fam.n.push(x / l, y / l, z / l);
        }
      }
      if (!nrm) fam.n = null;
    }
  });
  return out;
}

/** Normales lisses d'un maillage soudé : somme des normales des faces voisines (pondérées par leur aire), normalisée. */
function smoothNormals(doc, prim, buffer) {
  const pos = prim.getAttribute('POSITION').getArray();
  const idx = prim.getIndices().getArray();
  const n = new Float32Array(pos.length);
  for (let t = 0; t < idx.length; t += 3) {
    const [a, b, c] = [idx[t] * 3, idx[t + 1] * 3, idx[t + 2] * 3];
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
    const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx;
    for (const k of [a, b, c]) (n[k] += fx), (n[k + 1] += fy), (n[k + 2] += fz);
  }
  for (let i = 0; i < n.length; i += 3) {
    const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1;
    (n[i] /= l), (n[i + 1] /= l), (n[i + 2] /= l);
  }
  return doc.createAccessor().setType('VEC3').setArray(n).setBuffer(buffer);
}

/** Matrice des normales (inverse transposée), par colonnes. */
const normalMatrix = (m) => new THREE.Matrix3().getNormalMatrix(new THREE.Matrix4().fromArray(m)).elements;

for (const item of catalog.models) {
  if (only.length && !only.includes(item.id)) continue;
  const src = path.join(srcDir, item.source);
  let fams;
  if (src.toLowerCase().endsWith('.stl')) {
    // STL : un seul maillage, sans matériau (tout est du métal).
    const buf = await readFile(src);
    const g = new STLLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
    fams = { metal: { p: [...g.getAttribute('position').array], n: g.getAttribute('normal') ? [...g.getAttribute('normal').array] : null }, gems: { p: [], n: [] } };
  } else {
    const doc = await io.read(src);
    doc.setLogger(new Logger(Logger.Verbosity.ERROR));
    fams = collect(doc, item.stones);
  }

  // Bornes de tout le bijou, puis échelle : la plus grande dimension devient `sizeMm`, en mètres (glTF).
  const all = Object.values(fams).flatMap((f) => f.p);
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < all.length; i += 3) for (let a = 0; a < 3; a++) (lo[a] = Math.min(lo[a], all[i + a])), (hi[a] = Math.max(hi[a], all[i + a]));
  const center = lo.map((l, a) => (l + hi[a]) / 2);
  const scale = item.sizeMm / 1000 / Math.max(...hi.map((h, a) => h - lo[a]));

  const out = new Document();
  out.setLogger(new Logger(Logger.Verbosity.ERROR));
  const buffer = out.createBuffer();
  const scene = out.createScene();
  const report = { nodes: {} };
  for (const [name, fam] of Object.entries(fams)) {
    if (!fam.p.length) continue;
    const p = new Float32Array(fam.p.length);
    for (let i = 0; i < p.length; i++) p[i] = (fam.p[i] - center[i % 3]) * scale;
    const prim = out.createPrimitive().setAttribute('POSITION', out.createAccessor().setType('VEC3').setArray(p).setBuffer(buffer));
    prim.setIndices(out.createAccessor().setType('SCALAR').setArray(Uint32Array.from({ length: p.length / 3 }, (_, i) => i)).setBuffer(buffer));
    // Métal : normales de la source ignorées (souvent une par face, elles empêchent la soudure et la simplification) ; recalculées lisses.
    // Sauf pour la CAO générée (`generated`) : ses normales viennent des surfaces exactes, lissées à l'intérieur de chaque face, et
    // gardent les arêtes vives (un lissage global les noircissait en dents de scie). Elle reste sous le plafond de triangles.
    // Perles : normales recalculées lisses (sphère), pour que la soudure permette la simplification.
    if (fam.n && name !== 'pearls' && (name !== 'metal' || item.generated)) prim.setAttribute('NORMAL', out.createAccessor().setType('VEC3').setArray(new Float32Array(fam.n)).setBuffer(buffer));
    prim.setMaterial(out.createMaterial(name));
    scene.addChild(out.createNode(name).setMesh(out.createMesh(name).addPrimitive(prim)));
  }
  // Soudure (les sommets sont dédoublés par triangle) ; normales recalculées si la source n'en avait pas.
  await out.transform(dedup(), weld());
  for (const mesh of out.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const before = prim.getIndices().getCount() / 3;
      // Les pierres gardent leurs facettes ; le métal est simplifié au besoin.
      // Erreur relative croissante tant que le plafond n'est pas atteint (scans très denses, maillages fendus).
      // Plafond propre à l'entrée (`maxTriangles`) pour un bijou très serti ; perles (sphères lisses) ramenées à `MAX_PEARL_TRIANGLES`.
      const cap = mesh.getName() === 'metal' ? (item.maxTriangles ?? MAX_TRIANGLES) : mesh.getName() === 'pearls' ? MAX_PEARL_TRIANGLES : Infinity;
      for (const error of [0.01, 0.03, 0.1])
        if (prim.getIndices().getCount() / 3 > cap * 1.05)
          simplifyPrimitive(prim, { simplifier: MeshoptSimplifier, ratio: cap / (prim.getIndices().getCount() / 3), error, lockBorder: false });
      const tris = prim.getIndices().getCount() / 3;
      if (!prim.getAttribute('NORMAL')) prim.setAttribute('NORMAL', smoothNormals(out, prim, buffer));
      const b = prim.getAttribute('POSITION');
      report.nodes[mesh.getName()] = { trianglesBefore: before, triangles: tris, boundsMm: [b.getMin([]).map((x) => +(x * 1000).toFixed(3)), b.getMax([]).map((x) => +(x * 1000).toFixed(3))] };
    }
  }
  await out.transform(prune(), reorder({ encoder: MeshoptEncoder }), quantize({ quantizePosition: 14, quantizeNormal: 10 }), meshopt({ encoder: MeshoptEncoder, level: 'high' }));
  const file = path.join(outDir, `${item.id}.glb`);
  const plain = await io.writeBinary(out);
  await writeFile(file, plain);
  const bake = execFileSync('node', [path.join(root, 'scripts/models/bake-occlusion.mjs'), file, file], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
  let occlusion = JSON.parse(bake.trim().split('\n').at(-1));
  // Plafond de 400 Ko par fichier (tests/unit/reference-models.test.ts) : au-delà, le fichier reste sans creux (« aucun creux »).
  if ((await stat(file)).size >= MAX_BYTES) {
    await writeFile(file, plain);
    occlusion = { skipped: `plus de ${MAX_BYTES / 1024} Ko avec les creux : le métal reçoit « aucun creux »` };
  }
  const bytes = (await stat(file)).size;
  const nodes = Object.values(report.nodes);
  const blo = [0, 1, 2].map((a) => Math.min(...nodes.map((n) => n.boundsMm[0][a])));
  const bhi = [0, 1, 2].map((a) => Math.max(...nodes.map((n) => n.boundsMm[1][a])));
  facts[item.id] = { glb: `/models/reference/${item.id}.glb`, bytes, sourceBytes: (await stat(src)).size, nodes: report.nodes, boundsMm: [blo, bhi], occlusion };
  console.log(`${item.id} : ${(bytes / 1024).toFixed(0)} Ko, ${nodes.map((n) => n.triangles).join(' + ')} triangles`);
}
await writeFile(factsPath, JSON.stringify(facts, null, 1) + '\n');
