// Écrit l'ouverture des creux du métal (scripts/models/bake-occlusion.mjs) dans les modèles de référence déjà publiés, sans
// relire leurs sources, et met à jour `src/models/reference/facts.json` (poids du fichier, réglages du calcul). Un modèle qui
// l'a déjà est sauté. `build-reference.mjs` fait la même étape en dernier.
// Usage : node scripts/reference/occlusion-reference.mjs [id…]
import { execFile } from 'node:child_process';
import { readFile, writeFile, stat } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const root = path.resolve(import.meta.dirname, '../..');
const factsPath = path.join(root, 'src/models/reference/facts.json');
const facts = JSON.parse(await readFile(factsPath, 'utf8'));
const only = process.argv.slice(2);
const todo = Object.keys(facts).filter((id) => (only.length ? only.includes(id) : true) && !facts[id].occlusion);
const run = promisify(execFile);

// Écritures de facts.json l'une après l'autre (plusieurs calculs en parallèle).
let saving = Promise.resolve();
const save = () => (saving = saving.then(() => writeFile(factsPath, JSON.stringify(facts, null, 1) + '\n')));

let next = 0;
async function worker() {
  while (next < todo.length) {
    const id = todo[next++];
    const file = path.join(root, 'public', facts[id].glb);
    const before = facts[id].bytes;
    const plain = await readFile(file);
    const { stdout } = await run('node', [path.join(root, 'scripts/models/bake-occlusion.mjs'), file, file], { maxBuffer: 1 << 24 });
    facts[id].occlusion = JSON.parse(stdout.trim().split('\n').at(-1));
    // Plafond de 400 Ko par fichier (tests/unit/reference-models.test.ts) : au-delà, le fichier reste sans creux.
    if ((await stat(file)).size >= 400 * 1024) {
      await writeFile(file, plain);
      facts[id].occlusion = { skipped: 'plus de 400 Ko avec les creux : le métal reçoit « aucun creux »' };
    }
    facts[id].bytes = (await stat(file)).size;
    await save();
    console.log(`${id} : ${before} -> ${facts[id].bytes} octets`);
  }
}
await Promise.all(Array.from({ length: Math.max(1, Math.min(3, os.cpus().length - 1)) }, worker));
