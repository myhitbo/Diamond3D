import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// Rendus Cycles de l'accueil (scripts/render/) : un rendu refait change de nom (cache de l'optimiseur d'images indexé par
// l'adresse). Ce test vérifie que chaque adresse écrite dans le code existe, et qu'aucun fichier n'est resté sans usage.
const DIR = join('public', 'images', 'rendus');

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}

const used = new Set(sources('src').flatMap((file) => [...readFileSync(file, 'utf8').matchAll(/\/images\/rendus\/([\w.-]+\.webp)/g)].map((m) => m[1])));

describe("rendus de l'accueil", () => {
  it('chaque rendu cité dans le code existe', () => {
    expect(used.size).toBeGreaterThan(0);
    for (const name of used) expect(existsSync(join(DIR, name)), name).toBe(true);
  });

  it('aucun rendu sans usage dans le dossier', () => {
    for (const name of readdirSync(DIR)) expect(used.has(name), name).toBe(true);
  });
});
