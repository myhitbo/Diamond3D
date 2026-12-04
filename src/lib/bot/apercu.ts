import { z } from 'zod';
import { STONE_SIZES } from '../../config/stones';
import { LOCALES, type ConfigState, type Locale, type MetalId, type ModelDefinition } from '../configurator/schema';
import type { LibraryConfig, LibraryModelDefinition } from '../library/schema';
import { SLOT_PARAM, applyChange, defaultState } from '../configurator/logic';
import { bandOptions, changeBand, changeMetal, changeOrigin, changeSize, head, headOptions, libraryDefault, sizeOptions } from '../configurator/library';
import {
  type AnyConfig,
  type AnyModel,
  absolute,
  configKey,
  configuratorUrl,
  isLibrary,
  parseKey,
  previewImagePath,
  previewPagePath,
  summarize,
  summaryText,
} from '../configurator/share';

/*
 * Adresse du bot, GET /api/apercu (cahier du configurateur, section 13, BOT-02 à BOT-08). Fonction pure : la route ne fait que
 * passer les paramètres et l'origine du site, puis renvoyer la réponse. Aucune donnée de client (BOT-06).
 */

export type ApercuError = { ok: false; error: string; field?: string; value?: string; allowed?: string[] };
export type ApercuOk = {
  ok: true;
  modelId: string;
  config: AnyConfig;
  /** Aide à la taille (BOT-03) : taille demandée par un poids ou une largeur, et taille proposée la plus proche. */
  adjusted: null | { field: 'carat' | 'width-mm'; requested: number; stoneSize: string };
  key: string;
  pageUrl: string;
  imageUrl: string;
  configuratorUrl: string;
  title: string;
  lines: string[];
  mention: string;
  text: string;
};
export type ApercuResult = { status: 200 | 400 | 404; body: ApercuOk | ApercuError };

const MAX_VALUE = 100;
const LIBRARY_CHOICES = ['band', 'head', 'stone-size', 'carat', 'width-mm', 'metal', 'origin'];
const WORKSHOP_CHOICES = ['composition', 'metal', 'origin'];
const Value = z.string().min(1).max(MAX_VALUE);
const Positive = z.coerce.number().positive().max(100);

const bad = (field: string, value: string, allowed?: readonly string[], error = 'valeur non admise'): ApercuResult => ({
  status: 400,
  body: { ok: false, error, field, value, ...(allowed ? { allowed: [...allowed] } : {}) },
});

/** Lit les paramètres et renvoie la réponse de l'adresse. `getModel` : modèles affichés par le site. */
export function apercu(params: URLSearchParams, origin: string, getModel: (id: string) => AnyModel | undefined): ApercuResult {
  // BOT-06 : chaque paramètre est connu (sauf ceux de l'hébergeur, qui commencent par « _ »), présent une fois, de longueur bornée.
  const seen = new Set<string>();
  for (const [name, value] of params) {
    if (name.startsWith('_')) continue;
    if (seen.has(name)) return bad(name, value, undefined, 'paramètre répété');
    seen.add(name);
    if (!Value.safeParse(value).success) return bad(name, value.slice(0, MAX_VALUE), undefined, `valeur vide ou de plus de ${MAX_VALUE} caractères`);
  }
  const modelId = params.get('model');
  const locale = params.get('locale');
  if (!modelId) return { status: 400, body: { ok: false, error: 'paramètre obligatoire absent', field: 'model' } };
  if (!locale) return { status: 400, body: { ok: false, error: 'paramètre obligatoire absent', field: 'locale' } };
  if (!LOCALES.includes(locale as Locale)) return bad('locale', locale, LOCALES);
  const model = getModel(modelId);
  if (!model) return { status: 404, body: { ok: false, error: 'modèle inconnu', field: 'model', value: modelId } };

  const choices = isLibrary(model) ? LIBRARY_CHOICES : [...WORKSHOP_CHOICES, ...model.stoneSlots.map((s) => `${SLOT_PARAM}${s.id}`)];
  const known = new Set(['model', 'locale', 'key', ...choices]);
  for (const name of seen) if (!known.has(name)) return bad(name, params.get(name)!, [...known], 'paramètre inconnu');

  let resolved: { config: AnyConfig; adjusted: ApercuOk['adjusted'] } | ApercuResult;
  const key = params.get('key');
  if (key) {
    const other = choices.find((c) => params.has(c));
    if (other) return bad(other, params.get(other)!, undefined, '« key » donne toute la configuration : ne pas y ajouter de choix un à un');
    const parsed = parseKey(model, key);
    if (!parsed) return bad('key', key, undefined, 'clé de configuration non reconnue pour ce modèle');
    if (parsed.retired.length) return bad('key', key, undefined, `option(s) retirée(s) : ${parsed.retired.join(', ')}`);
    resolved = { config: parsed.config, adjusted: null };
  } else {
    resolved = isLibrary(model) ? libraryChoices(model, params) : workshopChoices(model, params);
  }
  if ('status' in resolved) return resolved;

  const { config, adjusted } = resolved;
  const l = locale as Locale;
  const s = summarize(model, config, l);
  return {
    status: 200,
    body: {
      ok: true,
      modelId: model.id,
      config,
      adjusted,
      key: configKey(model, config),
      pageUrl: absolute(origin, previewPagePath(l, model, config)),
      imageUrl: absolute(origin, previewImagePath(model, config)),
      configuratorUrl: absolute(origin, configuratorUrl(l, model, config)),
      title: s.title,
      lines: s.lines,
      mention: s.mention,
      text: summaryText(s),
    },
  };
}

function libraryChoices(m: LibraryModelDefinition, p: URLSearchParams): { config: LibraryConfig; adjusted: ApercuOk['adjusted'] } | ApercuResult {
  let c = libraryDefault(m);
  let adjusted: ApercuOk['adjusted'] = null;
  const b = p.get('band');
  if (b) {
    if (!bandOptions(m).includes(b)) return bad('band', b, bandOptions(m));
    c = changeBand(m, c, b);
  }
  const h = p.get('head');
  if (h) {
    if (!c.head || !headOptions(m).includes(h)) return bad('head', h, headOptions(m));
    c = { ...c, head: h, stoneSize: head(h)!.sizes.default };
  }
  const sizeParams = ['stone-size', 'carat', 'width-mm'].filter((k) => p.has(k));
  if (sizeParams.length > 1) return bad(sizeParams[1], p.get(sizeParams[1])!, undefined, `un seul de « stone-size », « carat » et « width-mm »`);
  if (sizeParams.length) {
    if (!c.head) return bad(sizeParams[0], p.get(sizeParams[0])!, undefined, 'ce modèle n’a pas de pierre centrale');
    const sizes = sizeOptions(head(c.head)!);
    const field = sizeParams[0] as 'stone-size' | 'carat' | 'width-mm';
    const raw = p.get(field)!;
    if (field === 'stone-size') {
      if (!sizes.includes(raw)) return bad('stone-size', raw, sizes);
      c = changeSize(m, c, raw);
    } else {
      const n = Positive.safeParse(raw);
      if (!n.success) return bad(field, raw, undefined, 'nombre positif attendu');
      // BOT-03 : la taille proposée la plus proche ; à égalité, la plus petite. Un poids n'est comparé que si toutes les tailles en ont un.
      const measure = (id: string) => (field === 'carat' ? STONE_SIZES[id].nominalCarat?.value : STONE_SIZES[id].widthMm);
      if (sizes.some((id) => measure(id) === undefined))
        return bad(field, raw, undefined, 'les tailles de cette tête n’ont pas de poids indicatif : choisir par « stone-size » ou « width-mm »');
      const best = [...sizes].sort((a, b2) => Math.abs(measure(a)! - n.data) - Math.abs(measure(b2)! - n.data) || measure(a)! - measure(b2)!)[0];
      c = changeSize(m, c, best);
      adjusted = { field, requested: n.data, stoneSize: best };
    }
  }
  const metal = p.get('metal');
  if (metal) {
    if (!m.metals.options.includes(metal as MetalId)) return bad('metal', metal, m.metals.options);
    c = changeMetal(m, c, metal as MetalId);
  }
  const origin = p.get('origin');
  if (origin) {
    const allowed = m.diamondOrigins?.options ?? [];
    if (!allowed.includes(origin as 'natural')) return bad('origin', origin, allowed);
    c = changeOrigin(m, c, origin as 'natural' | 'lab-grown');
  }
  return { config: c, adjusted };
}

function workshopChoices(m: ModelDefinition, p: URLSearchParams): { config: ConfigState; adjusted: null } | ApercuResult {
  let s = defaultState(m);
  const apply = (field: string, value: string, change: Partial<ConfigState>, allowed: string[], ok: (n: ConfigState) => boolean) => {
    const next = applyChange(m, s, change);
    if (!ok(next)) return bad(field, value, allowed);
    s = next;
    return null;
  };
  const composition = p.get('composition');
  if (composition) {
    const e = apply('composition', composition, { composition }, m.compositions.map((c) => c.id), (n) => n.composition === composition);
    if (e) return e;
  }
  const metal = p.get('metal');
  if (metal) {
    const e = apply('metal', metal, { metal: metal as MetalId }, m.metals.options, (n) => n.metal === metal);
    if (e) return e;
  }
  const origin = p.get('origin');
  if (origin) {
    const e = apply('origin', origin, { diamondOrigin: origin as ConfigState['diamondOrigin'] }, m.diamondOrigins.options, (n) => n.diamondOrigin === origin);
    if (e) return e;
  }
  for (const slot of m.stoneSlots) {
    const name = `${SLOT_PARAM}${slot.id}`;
    const v = p.get(name);
    if (!v) continue;
    const e = apply(name, v, { stones: { [slot.id]: v } }, slot.variants.map((x) => x.id), (n) => n.stones[slot.id] === v);
    if (e) return e;
  }
  return { config: s, adjusted: null };
}
