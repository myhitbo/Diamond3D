// Assemble les maillages écrits par `modeles_site.py` (fichiers .bin : nombre de triangles, positions, normales) en un GLB à un
// nœud par famille (`metal`, `diamond`), pour `scripts/reference/build-reference.mjs`. CAO : Z en haut, axe de l'anneau selon Y ;
// glTF : Y en haut.
// Usage : node scripts/cao-generee/stl-vers-glb.mjs <sortie.glb> <fichier.bin>:<matériau> […]
import { readFileSync } from 'node:fs';
import { Document, NodeIO } from '@gltf-transform/core';

const [out, ...parts] = process.argv.slice(2);
const doc = new Document();
const buf = doc.createBuffer();
const scene = doc.createScene();
for (const part of parts) {
  const [file, matName] = part.split(':');
  const b = readFileSync(file);
  const n = b.readUInt32LE(0);
  const src = new Float32Array(b.buffer.slice(b.byteOffset + 4, b.byteOffset + 4 + n * 9 * 4 * 2));
  const pos = new Float32Array(n * 9);
  const nrm = new Float32Array(n * 9);
  for (let i = 0; i < n * 9; i += 3) {
    for (const [dst, off] of [[pos, 0], [nrm, n * 9]]) {
      dst[i] = src[off + i];
      dst[i + 1] = src[off + i + 2];
      dst[i + 2] = -src[off + i + 1];
    }
  }
  const prim = doc
    .createPrimitive()
    .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(pos).setBuffer(buf))
    .setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(nrm).setBuffer(buf))
    .setMaterial(doc.createMaterial(matName));
  scene.addChild(doc.createNode(matName).setMesh(doc.createMesh(matName).addPrimitive(prim)));
}
await new NodeIO().write(out, doc);
console.log(`${out} : ${parts.length} famille(s)`);
