// Ombrage des creux du métal, calculé une fois et écrit dans le fichier du modèle (attribut COLOR_0 des pièces de métal).
//
// Pour chaque sommet : la part du studio qu'il voit, son « ouverture » (1 : rien ne le masque ; 0 : fond d'un creux), mesurée
// par des rayons lancés dans le demi-espace de sa normale, à courte portée (les creux entre griffes, sous les chatons, entre
// deux anneaux).
//   rouge : ouverture comptée avec la pièce seule (une composition qui ne montre qu'une pièce) ;
//   vert  : ce que les autres pièces du fichier masquent en plus (ensemble : ouverture = rouge − vert). Nul presque partout,
//           et partout dans un fichier à une seule pièce : il ne pèse alors rien dans le fichier compressé.
// Les pierres comptent pour moitié : elles masquent le studio mais renvoient elles-mêmes de la lumière.
// Le shader du métal (src/components/configurator/metalMaterial.ts) en tire la teinte et la luminosité des creux.
// Valeurs sur 64 niveaux, écrites telles quelles (0 à 63, et non étalées de 0 à 255) : deux sommets voisins diffèrent alors de
// quelques unités, ce que la compression meshopt code sur 2 à 4 bits. Le shader remet l'échelle (OCCLUSION_LEVELS).
//
// Usage : node scripts/models/bake-occlusion.mjs <entrée.glb> <sortie.glb> [--rays 192] [--reach 3.5] [--levels 64]
// Journal sur la sortie d'erreur ; sur la sortie standard, une ligne JSON : ce qui est écrit et les réglages (bloc `occlusion` de
// asset.json).
// Appelé par build-model.mjs (models:extract), en dernière étape, et par occlusion-published.mjs (models:occlusion).
import { Logger, NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { prune, reorder, quantize, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';

const [input, output, ...rest] = process.argv.slice(2);
const opt = (name, fallback) => (rest.includes(`--${name}`) ? Number(rest[rest.indexOf(`--${name}`) + 1]) : fallback);
const RAYS = opt('rays', 192);
const LEVELS = opt('levels', 64);
/** Portée des rayons, en millimètres : au-delà, un obstacle ne compte plus (l'autre côté de l'anneau n'est pas un creux). */
const REACH = opt('reach', 3.5);
const EPS = 0.004;

await MeshoptDecoder.ready;
await MeshoptEncoder.ready;
const io = new NodeIO()
  .registerExtensions([EXTMeshoptCompression, KHRMeshQuantization])
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(input);
// Messages des transformations (prune…) tus : la sortie standard ne porte que la ligne JSON finale.
doc.setLogger(new Logger(Logger.Verbosity.WARN));

/** Pièce d'un nœud : préfixe avant « __ » (A, B) ; un fichier d'élément n'a qu'une pièce. */
const pieceOf = (name) => (name.includes('__') ? name.split('__')[0] : '');
// Pierres et perles (`gems…`, `pearls` des modèles de référence) : elles masquent le studio pour moitié et ne reçoivent pas de creux.
const kindOf = (name) => (/gem|pearl/.test(name) ? 'gem' : 'metal');

// Maillages en millimètres, repère du fichier.
const parts = [];
for (const node of doc.getRoot().listNodes()) {
  const mesh = node.getMesh();
  if (!mesh) continue;
  const m = new THREE.Matrix4().fromArray(node.getWorldMatrix()).premultiply(new THREE.Matrix4().makeScale(1000, 1000, 1000));
  for (const prim of mesh.listPrimitives()) {
    const pos = prim.getAttribute('POSITION');
    const nrm = prim.getAttribute('NORMAL');
    const idx = prim.getIndices();
    const n = pos.getCount();
    const P = new Float32Array(n * 3);
    const N = new Float32Array(n * 3);
    const v = new THREE.Vector3();
    const nm = new THREE.Matrix3().getNormalMatrix(m);
    const el = [];
    for (let i = 0; i < n; i++) {
      v.fromArray(pos.getElement(i, el)).applyMatrix4(m).toArray(P, i * 3);
      v.fromArray(nrm.getElement(i, el)).applyMatrix3(nm).normalize().toArray(N, i * 3);
    }
    parts.push({ name: node.getName(), piece: pieceOf(node.getName()), kind: kindOf(node.getName()), prim, P, N, index: Uint32Array.from(idx.getArray()) });
  }
}

/** Structure de lancer de rayons d'un groupe de maillages ; `gem[t]` : le triangle t appartient à une pierre. */
function occluder(list) {
  const total = list.reduce((s, p) => s + p.index.length, 0);
  const pos = new Float32Array(total * 3);
  const gem = new Uint8Array(total / 3);
  let o = 0;
  for (const p of list) {
    for (let i = 0; i < p.index.length; i++, o++) {
      pos.set(p.P.subarray(p.index[i] * 3, p.index[i] * 3 + 3), o * 3);
      if (p.kind === 'gem') gem[Math.floor(o / 3)] = 1;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  // Triangles non indexés et jamais réordonnés : le numéro de face d'un impact reste celui de `gem`.
  const bvh = new MeshBVH(g, { indirect: true });
  return { bvh, gem };
}

// Directions réparties sur l'hémisphère, pondérées par le cosinus (suite de Fibonacci), dans le repère local z = normale.
const DIRS = Array.from({ length: RAYS }, (_, i) => {
  const u = (i + 0.5) / RAYS;
  const phi = i * Math.PI * (3 - Math.sqrt(5));
  const r = Math.sqrt(u);
  return [r * Math.cos(phi), r * Math.sin(phi), Math.sqrt(1 - u)];
});

const ray = new THREE.Ray();
const t1 = new THREE.Vector3();
const t2 = new THREE.Vector3();
const nv = new THREE.Vector3();

/** Part du ciel vue du point p (normale n), obstacles de `occ` à moins de REACH ; -1 si le point est enfoui dans un solide. */
function openness(occ, p, n) {
  nv.copy(n);
  // Base orthonormée autour de la normale.
  t1.set(Math.abs(nv.x) < 0.9 ? 1 : 0, Math.abs(nv.x) < 0.9 ? 0 : 1, 0).cross(nv).normalize();
  t2.crossVectors(nv, t1);
  ray.origin.copy(p).addScaledVector(nv, EPS);
  let blocked = 0;
  let inside = 0;
  for (const [x, y, z] of DIRS) {
    ray.direction.set(0, 0, 0).addScaledVector(t1, x).addScaledVector(t2, y).addScaledVector(nv, z);
    const hit = occ.bvh.raycastFirst(ray, THREE.DoubleSide, 0, REACH);
    if (!hit) continue;
    // Face vue de l'intérieur (normale dans le sens du rayon) tout près : le point est sous la surface d'un autre solide.
    if (hit.face.normal.dot(ray.direction) > 0 && hit.distance < 0.6) inside++;
    // Un obstacle proche masque tout ; à la limite de portée, il ne compte presque plus. Une pierre compte pour moitié.
    const w = 1 - (hit.distance / REACH) ** 2;
    blocked += w * (occ.gem[hit.faceIndex] ? 0.5 : 1);
  }
  if (inside > RAYS * 0.5) return -1;
  return 1 - blocked / RAYS;
}

const pieces = [...new Set(parts.map((p) => p.piece))];
const all = occluder(parts);
const own = new Map(pieces.map((id) => [id, pieces.length > 1 ? occluder(parts.filter((p) => p.piece === id)) : all]));

const started = Date.now();
for (const part of parts.filter((p) => p.kind === 'metal')) {
  const n = part.P.length / 3;
  const sum = [new Float32Array(n), new Float32Array(n)];
  const count = [new Float32Array(n), new Float32Array(n)];
  const occs = [own.get(part.piece), all];
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const p = new THREE.Vector3();
  const nrm = new THREE.Vector3();
  const centroid = new THREE.Vector3();
  // Mesure faite dans chaque triangle, près de chacun de ses sommets (au quart du chemin vers le centre), et non au sommet :
  // un sommet enfoui sous une griffe ne noircit pas tout le triangle qui en part.
  for (let t = 0; t < part.index.length; t += 3) {
    const ids = [part.index[t], part.index[t + 1], part.index[t + 2]];
    a.fromArray(part.P, ids[0] * 3);
    b.fromArray(part.P, ids[1] * 3);
    c.fromArray(part.P, ids[2] * 3);
    centroid.copy(a).add(b).add(c).multiplyScalar(1 / 3);
    for (const id of ids) {
      p.fromArray(part.P, id * 3).lerp(centroid, 0.25);
      nrm.fromArray(part.N, id * 3);
      for (let k = 0; k < 2; k++) {
        if (k === 1 && occs[1] === occs[0]) {
          sum[1][id] = sum[0][id];
          count[1][id] = count[0][id];
          continue;
        }
        const o = openness(occs[k], p, nrm);
        if (o < 0) continue;
        sum[k][id] += o;
        count[k][id] += 1;
      }
    }
  }
  const colors = new Uint8Array(n * 4);
  let buried = 0;
  const level = (o) => Math.round(Math.min(Math.max(o, 0), 1) * (LEVELS - 1));
  for (let i = 0; i < n; i++) {
    // Sommet enfoui dans tous ses triangles : jamais visible ; il reçoit la valeur d'un creux profond.
    const alone = count[0][i] ? sum[0][i] / count[0][i] : 0.15;
    const together = count[1][i] ? sum[1][i] / count[1][i] : 0.15;
    colors[i * 4] = level(alone);
    colors[i * 4 + 1] = level(Math.max(alone - together, 0));
    if (!count[1][i]) buried++;
    colors[i * 4 + 2] = 255;
    colors[i * 4 + 3] = 255;
  }
  const accessor = doc.createAccessor(`${part.name}_occlusion`).setType('VEC4').setNormalized(true).setArray(colors);
  part.prim.getAttribute('COLOR_0')?.dispose();
  part.prim.setAttribute('COLOR_0', accessor);
  const mean = (k) => colors.reduce((s, v, i) => (i % 4 === k ? s + v : s), 0) / n / (LEVELS - 1);
  console.error(`${part.name} : ${n} sommets, ouverture moyenne ${mean(0).toFixed(3)} (pièce seule) / ${(mean(0) - mean(1)).toFixed(3)} (ensemble), ${buried} sommets enfouis`);
}
console.error(`calcul : ${((Date.now() - started) / 1000).toFixed(1)} s`);

await doc.transform(prune({ keepAttributes: true }), reorder({ encoder: MeshoptEncoder }), quantize({ quantizePosition: 16, quantizeNormal: 12, quantizeColor: 8 }), meshopt({ encoder: MeshoptEncoder, level: 'high' }));
await io.write(output, doc);
console.log(
  JSON.stringify({
    attribute: 'COLOR_0 des pièces de métal : rouge = ouverture de la pièce seule, vert = part masquée en plus par les autres pièces',
    rays: RAYS,
    reachMm: REACH,
    levels: LEVELS,
    readBy: 'src/components/configurator/metalMaterial.ts (creux plus sombres, plus teintés et moins nets)',
  }),
);
