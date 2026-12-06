import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { METALS } from '../../config/metals';
import { PREVIEW_TEMPLATE } from '../../config/previews';
import { assembleLibrary, assembleWorkshop, type ScenePiece } from '../configurator/assembly';
import { PREVIEW_DIR, PREVIEW_VERSION, isLibrary, visualKey, type AnyConfig, type AnyModel } from '../configurator/share';
import type { ConfigState, ModelDefinition } from '../configurator/schema';
import { METAL_STUDIO_URL } from '../configurator/studio';

/*
 * Manifeste des images d'aperçu (IMG-06, IMG-07) : pour chaque image, l'empreinte de ce qui la produit. Lu par le script
 * (`npm run render:previews`, qui ne refait que les images périmées) et par le test de fraîcheur, qui compare des empreintes
 * sans rien rendre. Côté serveur et scripts seulement (lecture de fichiers).
 */

export type ManifestEntry = { hash: string; bytes: number; manual?: boolean };
export type Manifest = { version: string; images: Record<string, ManifestEntry> };

export const MANIFEST_FILE = join('public', PREVIEW_DIR, 'manifest.json');

export { visualCombinationsOf as visualCombinations } from './combinations';
import { visualCombinationsOf as visualCombinations } from './combinations';

/** Chemin public de l'image, relatif au dossier des aperçus : `<modèle>/<clé visuelle>.jpg`. */
export const imageEntry = (m: AnyModel, c: AnyConfig) => `${m.id}/${visualKey(m, c)}.jpg`;

const fileHashes = new Map<string, string>();
function fileHash(url: string): string {
  let h = fileHashes.get(url);
  if (!h) fileHashes.set(url, (h = createHash('sha256').update(readFileSync(join('public', url))).digest('hex')));
  return h;
}

export const scenePieces = (m: AnyModel, c: AnyConfig): ScenePiece[] =>
  isLibrary(m) ? assembleLibrary(m, c as Parameters<typeof assembleLibrary>[1]) : assembleWorkshop(m as ModelDefinition, c as ConfigState);

/**
 * Empreinte d'une image : version du rendu, gabarit, pièces (fichier, contenu, nœud, matrice), rendu du métal et studio du métal. Tout ce qui
 * change l'image change l'empreinte ; l'origine, qui ne change pas l'image, n'y entre pas.
 */
export function imageHash(m: AnyModel, c: AnyConfig): string {
  const pieces = scenePieces(m, c).map((p) => ({ file: fileHash(p.url), node: p.node, kind: p.kind, matrix: p.matrix.map((v) => +v.toFixed(6)) }));
  const input = { version: PREVIEW_VERSION, template: PREVIEW_TEMPLATE, model: m.id, pieces, metal: METALS[c.metal].render, studio: fileHash(METAL_STUDIO_URL) };
  return createHash('sha256').update(JSON.stringify(input)).digest('hex').slice(0, 32);
}

export function readManifest(): Manifest {
  try {
    return JSON.parse(readFileSync(MANIFEST_FILE, 'utf8')) as Manifest;
  } catch {
    return { version: PREVIEW_VERSION, images: {} };
  }
}

/** Images manquantes ou périmées d'une liste de modèles (une image « manual » n'est jamais périmée). */
export function staleImages(models: AnyModel[], manifest = readManifest()): { entry: string; reason: 'absente' | 'périmée' }[] {
  const out: { entry: string; reason: 'absente' | 'périmée' }[] = [];
  for (const m of models)
    for (const c of visualCombinations(m)) {
      const entry = imageEntry(m, c);
      const e = manifest.images[entry];
      if (!e) out.push({ entry, reason: 'absente' });
      else if (!e.manual && e.hash !== imageHash(m, c)) out.push({ entry, reason: 'périmée' });
    }
  return out;
}
