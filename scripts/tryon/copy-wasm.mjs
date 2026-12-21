// Essayage sur photo : copie les fichiers WebAssembly de la détection de la main (MediaPipe Tasks Vision, licence Apache 2.0)
// de node_modules vers public/essayage/wasm/, servis par le site lui-même : aucune requête ne part vers un autre domaine
// (politique de confidentialité, tests/e2e/legal.spec.ts). Lancé avant `next build` et `next dev` (prebuild, predev).
// Les fichiers copiés ne sont pas versionnés (.gitignore) : ils suivent la version exacte du paquet dans package.json.
import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const from = join(root, 'node_modules', '@mediapipe', 'tasks-vision', 'wasm');
const to = join(root, 'public', 'essayage', 'wasm');
mkdirSync(to, { recursive: true });
for (const f of ['vision_wasm_internal.js', 'vision_wasm_internal.wasm']) copyFileSync(join(from, f), join(to, f));
const { version } = JSON.parse(readFileSync(join(root, 'node_modules', '@mediapipe', 'tasks-vision', 'package.json'), 'utf8'));
console.log(`essayage : fichiers WebAssembly de MediaPipe ${version} copiés dans public/essayage/wasm/`);
