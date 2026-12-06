// Écrit l'ouverture des creux du métal (bake-occlusion.mjs) dans le modèle déjà publié, sans repasser par le fichier CAO, et
// met à jour son rapport (taille du GLB, réglages du calcul). Avec le .3dm, `npm run models:extract` fait la même étape en dernier.
// Usage : npm run models:occlusion -- ring-001
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const id = process.argv[2];
if (!id) throw new Error('Identifiant de modèle manquant (ex. ring-001)');
const assetPath = `src/models/${id}/asset.json`;
const asset = JSON.parse(readFileSync(assetPath, 'utf8'));
if (asset.occlusion) throw new Error(`${id} : ouverture des creux déjà écrite (${asset.occlusion.appliedTo}). Régénérer depuis le .3dm.`);

const published = join('public/models', id, `${id}.glb`);
const run = (cmd, args) => execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
const occlusion = JSON.parse(run('node', ['scripts/models/bake-occlusion.mjs', published, published]).trim().split('\n').at(-1));
asset.glbBytes = statSync(published).size;
asset.occlusion = { appliedTo: 'modèle publié (fichier CAO non relu)', ...occlusion };
writeFileSync(assetPath, JSON.stringify(asset, null, 2) + '\n');
console.log(`${published} : ${asset.glbBytes} octets, ouverture des creux écrite`);
