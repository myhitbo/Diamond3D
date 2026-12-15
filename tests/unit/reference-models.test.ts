import { existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ModelDefinition } from '@/lib/configurator/schema';
import { MODELS, REFERENCE_COLLECTIONS, REFERENCE_MODELS, getConfiguratorModel, getQuotableModel, listModels } from '@/models';
import { posterPath, defaultState } from '@/lib/configurator/logic';
import { configurationLines } from '@/lib/quote/request';
import catalog from '@/models/reference/catalog.json';

// Modèles de référence de tiers (6/12/2026) : licences, crédits, fichiers et séparation d'avec les bagues d'atelier.
const all = Object.values(REFERENCE_MODELS);

describe('modèles de référence', () => {
  it('le registre ne sert que les modèles rangés dans une collection (ni scans usés, ni modèles retirés), sans collision', () => {
    const entries = catalog.models as { id: string; worn?: boolean; collection?: string }[];
    const kept = entries.filter((e) => e.collection);
    expect(kept.every((e) => !e.worn)).toBe(true);
    expect(all.map((m) => m.id).toSorted()).toEqual(kept.map((e) => e.id).toSorted());
    for (const e of entries.filter((x) => !x.collection)) expect(REFERENCE_MODELS[e.id], e.id).toBeUndefined();
    for (const e of kept) expect(Object.keys(REFERENCE_COLLECTIONS)).toContain(e.collection);
    for (const m of all) expect(MODELS[m.id]).toBeUndefined();
    expect(all.every((m) => m.id.startsWith('ref-'))).toBe(true);
  });

  it('chaque modèle suit le schéma, porte un crédit complet et une licence qui permet l’usage commercial', () => {
    for (const m of all) {
      expect(() => ModelDefinition.parse(m), m.id).not.toThrow();
      expect(m.source).toBe('reference');
      expect(['CC0-1.0', 'CC-BY-4.0']).toContain(m.credit?.license);
      expect(m.credit!.author.length, m.id).toBeGreaterThan(0);
      expect(m.credit!.url, m.id).toMatch(/^https:\/\//);
      expect(m.workshopValidated).toBe(false);
    }
  });

  it('aucun modèle écarté ne revient (personnage protégé, objets hors bijouterie)', () => {
    const titles = all.map((m) => m.credit!.title).join('\n');
    for (const banned of ['Mickey', 'RemoTouch', 'Torah shield', 'astrolabe', 'Triptych', 'Jewelry case', 'Phallic', 'Mould']) expect(titles).not.toContain(banned);
  });

  it('chaque fichier 3D est servi par le site et pèse moins de 400 Ko', () => {
    for (const m of all) {
      const file = join('public', m.asset.glb);
      expect(existsSync(file), file).toBe(true);
      expect(statSync(file).size, file).toBeLessThan(400 * 1024);
      expect(statSync(file).size).toBe(m.asset.glbBytes);
    }
  });

  it('pas d’image fixe, pas de fiche d’aperçu ; le devis les accepte', () => {
    for (const m of all) {
      expect(posterPath(m, defaultState(m))).toBeNull();
      expect(getConfiguratorModel(m.id)).toBe(m);
      expect(getQuotableModel(m.id)).toBe(m);
    }
    expect(listModels().some((m) => m.id.startsWith('ref-'))).toBe(false);
  });

  it('le récapitulatif du devis donne la source et l’auteur, sans poids ni origine de pierre', () => {
    const m = REFERENCE_MODELS['ref-signet-ring'];
    const lines = configurationLines(m, defaultState(m));
    expect(lines.join('\n')).toContain('Modèle de référence : chevaliere-or, Mint (CC0-1.0)');
    expect(lines.join('\n')).not.toMatch(/Poids|Origine/);
  });
});
