import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
// Le routeur de Next lui-même : les règles d'en-tête sont jugées par le code qui les appliquera (version de Next épinglée).
import { compileNonPath, matchHas } from 'next/dist/shared/lib/router/utils/prepare-destination';
import nextConfig from '../../next.config';
import { MODELS } from '@/models';
import { configFromParams, configToParams, defaultState, posterPath, SLOT_PARAM } from '@/lib/configurator/logic';
import { LOCALES } from '@/lib/configurator/schema';
import { configuratorPath } from '@/lib/routes';
import {
  earlyPosterHeaderRules,
  earlyPosterScript,
  earlyPosterTable,
  PICK_EARLY_POSTER_JS,
  type EarlyPosterHeaderRule,
  type EarlyPosterTable,
} from '@/lib/configurator/earlyPoster';

// Image fixe dès l'ouverture de la page : le script écrit dans le HTML choisit l'image avant le JavaScript du site. Il doit
// choisir, pour toute adresse, exactement l'image que le configurateur affichera ensuite : jamais un autre métal que celui du
// lien, aucune image quand la configuration n'en a pas.
const pick = new Function(`return ${PICK_EARLY_POSTER_JS}`)() as (t: EarlyPosterTable, search: string) => string | null;

/** Valeurs à essayer pour un paramètre : absent, chaque valeur prévue, une valeur inconnue, une valeur vide. */
const candidates = (valid: readonly string[]) => [null, ...valid, 'inconnu', ''];

function* queries(axes: [name: string, values: (string | null)[]][], chosen: [string, string][] = []): Generator<[string, string][]> {
  if (!axes.length) {
    yield chosen;
    return;
  }
  const [[name, values], ...rest] = axes;
  for (const v of values) yield* queries(rest, v === null ? chosen : [...chosen, [name, v]]);
}

describe('image fixe dès le HTML : même choix que le configurateur', () => {
  for (const m of Object.values(MODELS)) {
    it(`${m.id} : toutes les combinaisons de paramètres, valeurs inconnues et vides comprises`, () => {
      const table = earlyPosterTable(m);
      const axes: [string, (string | null)[]][] = [
        ['composition', candidates(m.compositions.map((c) => c.id))],
        ['metal', candidates(m.metals.options)],
        ['origin', candidates(m.diamondOrigins.options)],
        ...m.stoneSlots.map((slot): [string, (string | null)[]] => [`${SLOT_PARAM}${slot.id}`, candidates(slot.variants.map((v) => v.id))]),
      ];
      let count = 0;
      const seen = new Set<string | null>();
      for (const q of queries(axes)) {
        const params = new URLSearchParams(q);
        const expected = posterPath(m, configFromParams(m, params));
        const got = pick(table, `?${params}`);
        if (got !== expected) expect(got, `?${params}`).toBe(expected);
        seen.add(got);
        count += 1;
      }
      expect(count).toBeGreaterThan(50);
      // Chaque métal proposé a été montré au moins une fois, et rien d'autre que les images du modèle.
      expect([...seen].filter((x) => x !== null).sort()).toEqual(m.metals.options.map((id) => `/images/affiches/${m.id}-${id}.webp`).sort());
      // « Aucune image » n'apparaît que pour un modèle qui a une autre composition ou une autre pierre à proposer.
      expect(seen.has(null)).toBe(table.k.length > 0);
    });

    it(`${m.id} : paramètre répété (le premier compte), autres paramètres ignorés, adresse nue`, () => {
      const table = earlyPosterTable(m);
      const [first, second] = [m.metals.options[0], m.metals.options.at(-1)!];
      for (const search of ['', '?', `?metal=${first}&metal=${second}`, `?debug=1&boutons=7&metal=${second}&quality=low`, `?METAL=${second}`, '?metal=%00']) {
        expect(pick(table, search), search).toBe(posterPath(m, configFromParams(m, new URLSearchParams(search))));
      }
      expect(pick(table, '')).toBe(`/images/affiches/${m.id}-${m.metals.default}.webp`);
    });

    it(`${m.id} : le script tient en peu d'octets et ne peut pas refermer sa balise`, () => {
      const js = earlyPosterScript(m);
      expect(js).not.toContain('<');
      expect(js.length).toBeLessThan(900);
      // Il ne lit que l'adresse de la page : ni cookie, ni stockage, ni requête.
      expect(js).not.toMatch(/cookie|Storage|fetch|XMLHttpRequest|sendBeacon/);
    });
  }
});

/** Paramètres tels que le serveur de Next les présente au routeur : une valeur, ou la liste des valeurs d'un paramètre répété. */
function routerQuery(params: URLSearchParams): Record<string, string | string[]> {
  const query: Record<string, string | string[]> = {};
  for (const key of new Set(params.keys())) {
    const all = params.getAll(key);
    query[key] = all.length > 1 ? all : all[0];
  }
  return query;
}

/**
 * Image que la réponse du serveur ferait précharger pour cette adresse ; `null` sans en-tête. Une règle au plus s'applique.
 * `requestHeaders` : en-têtes de la requête (aucun pour l'ouverture d'une page).
 */
function preloaded(rules: EarlyPosterHeaderRule[], source: string, params: URLSearchParams, requestHeaders: Record<string, string> = {}): string | null {
  const values = rules
    .filter((r) => r.source === source)
    .flatMap((r) => {
      const captured = matchHas({ headers: requestHeaders } as never, routerQuery(params), r.has ?? [], r.missing);
      return captured ? r.headers.map((h) => compileNonPath(h.value, captured)) : [];
    });
  expect(values.length, `${source}?${params}`).toBeLessThanOrEqual(1);
  if (!values.length) return null;
  const link = /^<([^>]+)>; rel=preload; as=image; fetchpriority=high$/.exec(values[0]);
  expect(link, values[0]).not.toBeNull();
  return link![1];
}

describe('image fixe préchargée dès la réponse du serveur : jamais une autre image que celle du configurateur', () => {
  for (const m of Object.values(MODELS)) {
    const sources = LOCALES.map((l) => configuratorPath(l, m.id));
    const rules = earlyPosterHeaderRules(m, sources);
    const table = earlyPosterTable(m);
    const known: Record<string, string[]> = {
      metal: m.metals.options,
      composition: m.compositions.map((c) => c.id),
      ...Object.fromEntries(m.stoneSlots.map((slot) => [`${SLOT_PARAM}${slot.id}`, slot.variants.map((v) => v.id)])),
    };

    it(`${m.id} : toutes les combinaisons de paramètres, dans les trois langues`, () => {
      const axes: [string, (string | null)[]][] = [
        ['composition', candidates(known.composition)],
        ['metal', candidates(known.metal)],
        ['origin', candidates(m.diamondOrigins.options)],
        ...m.stoneSlots.map((slot): [string, (string | null)[]] => [`${SLOT_PARAM}${slot.id}`, candidates(known[`${SLOT_PARAM}${slot.id}`])]),
      ];
      let withHeader = 0;
      let withoutHeader = 0;
      for (const q of queries(axes)) {
        const params = new URLSearchParams(q);
        // L'en-tête annonce l'image du configurateur, valeurs inconnues et vides comprises ; sans image, pas d'en-tête.
        const expected = posterPath(m, configFromParams(m, params));
        for (const source of sources) {
          const got = preloaded(rules, source, params);
          if (got !== expected) expect(got, `${source}?${params}`).toBe(expected);
          if (got === null) withoutHeader += 1;
          else withHeader += 1;
        }
      }
      expect(withHeader).toBeGreaterThan(20);
      // Des adresses sans en-tête n'existent que pour un modèle qui a une autre composition ou une autre pierre à proposer.
      expect(withoutHeader > 0).toBe(table.k.length > 0);
    });

    it(`${m.id} : adresse nue, chaque métal seul et lien de partage complet ont leur en-tête`, () => {
      for (const source of sources) {
        expect(preloaded(rules, source, new URLSearchParams())).toBe(`/images/affiches/${m.id}-${m.metals.default}.webp`);
        for (const metal of m.metals.options) {
          const image = `/images/affiches/${m.id}-${metal}.webp`;
          expect(preloaded(rules, source, new URLSearchParams({ metal }))).toBe(image);
          expect(preloaded(rules, source, configToParams(m, { ...defaultState(m), metal }))).toBe(image);
          // Paramètres sans rapport avec la configuration : ils ne changent rien.
          expect(preloaded(rules, source, new URLSearchParams({ debug: '1', metal, boutons: '7', devis: '1' }))).toBe(image);
        }
      }
    });

    it(`${m.id} : métal inconnu, vide ou écrit en capitales : image du métal par défaut, comme le site`, () => {
      const standard = `/images/affiches/${m.id}-${m.metals.default}.webp`;
      for (const metal of ['argent', '', m.metals.options.at(-1)!.toUpperCase(), `x${m.metals.options[0]}x`]) {
        const params = new URLSearchParams({ metal });
        expect(posterPath(m, configFromParams(m, params)), metal).toBe(standard);
        for (const source of sources) expect(preloaded(rules, source, params), metal).toBe(standard);
      }
    });

    it(`${m.id} : aucun en-tête sur les demandes d'arrière-plan du routeur de Next (liens préparés, navigation interne)`, () => {
      for (const source of sources) {
        for (const params of [new URLSearchParams(), new URLSearchParams({ metal: m.metals.options[1] }), new URLSearchParams({ _rsc: 'abc' })]) {
          expect(preloaded(rules, source, params, { rsc: '1' })).toBeNull();
          expect(preloaded(rules, source, params, { rsc: '1', 'next-router-prefetch': '1' })).toBeNull();
        }
      }
    });

    it(`${m.id} : écart connu, un paramètre répété (le routeur lit le dernier, le site le premier)`, () => {
      const [first, last] = [m.metals.options[0], m.metals.options.at(-1)!];
      const params = new URLSearchParams(`metal=${first}&metal=${last}`);
      expect(posterPath(m, configFromParams(m, params))).toBe(`/images/affiches/${m.id}-${first}.webp`);
      expect(preloaded(rules, sources[0], params)).toBe(`/images/affiches/${m.id}-${last}.webp`);
      // Même écart pour un paramètre qui retire l'image : le site lit la première valeur (autre composition, pas d'image),
      // le routeur la dernière (composition par défaut, image annoncée et téléchargée pour rien).
      for (const [name, others] of table.k) {
        const standard = name === 'composition' ? m.defaultComposition : m.stoneSlots.find((slot) => `${SLOT_PARAM}${slot.id}` === name)!.defaultVariant;
        const repeated = new URLSearchParams(`${name}=${others[0]}&${name}=${standard}`);
        expect(posterPath(m, configFromParams(m, repeated))).toBeNull();
        expect(preloaded(rules, sources[0], repeated)).toBe(`/images/affiches/${m.id}-${m.metals.default}.webp`);
      }
    });

    it(`${m.id} : les règles portent sur les adresses publiques du configurateur, et sur elles seules`, () => {
      expect([...new Set(rules.map((r) => r.source))].sort()).toEqual([...sources].sort());
      for (const r of rules) expect(r.headers).toHaveLength(1);
      // Une règle par métal et une pour le métal par défaut, par adresse.
      expect(rules).toHaveLength(sources.length * (m.metals.options.length + 1));
    });

    it(`${m.id} : aucune règle ne peut annoncer une image qui n'existe pas`, () => {
      // L'adresse de l'image est écrite en toutes lettres dans chaque règle : rien n'y est recopié depuis l'adresse de la page
      // (ni « :nom » ni « $nom »). Un routeur qui lit les valeurs autrement que Next (Vercel ne distingue pas majuscules et
      // minuscules, vu en ligne le 6/12/2026) peut se tromper de métal, jamais annoncer un fichier absent.
      const images = new Set(m.metals.options.map((id) => `/images/affiches/${m.id}-${id}.webp`));
      for (const r of rules) {
        const value = r.headers[0].value;
        const link = /^<([^>:$()]+)>; rel=preload; as=image; fetchpriority=high$/.exec(value);
        expect(link, value).not.toBeNull();
        expect(images.has(link![1]), value).toBe(true);
        expect(existsSync(join(process.cwd(), 'public', link![1])), link![1]).toBe(true);
      }
      // Chaque image du modèle est annoncée par une règle au moins.
      expect(new Set(rules.map((r) => /^<([^>]+)>/.exec(r.headers[0].value)![1]))).toEqual(images);
    });
  }
});

describe('configuration du site', () => {
  it('next.config.ts porte les règles de toutes les bagues du registre, et rien d’autre sur les images fixes', async () => {
    const all = await nextConfig.headers!();
    const posters = all.filter((r) => r.headers.some((h) => h.key === 'Link'));
    const expected = Object.values(MODELS).flatMap((m) =>
      earlyPosterHeaderRules(
        m,
        LOCALES.map((l) => configuratorPath(l, m.id)),
      ),
    );
    expect(posters).toEqual(expected);
    expect(posters.length).toBeGreaterThan(0);
  });
});
