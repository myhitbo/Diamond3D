import { POSTER_DIR, SLOT_PARAM } from './names';
import type { ModelDefinition } from './schema';

/*
 * Image fixe dès l'ouverture de la page (5/12/2026).
 *
 * Les pages du configurateur sont écrites à la construction du site : le serveur ne voit pas les paramètres de l'adresse
 * (`?metal=…`), donc pas le métal à montrer. Avant ce jour, l'image fixe attendait pour cela le JavaScript du site : 0,35 s sur
 * ordinateur, 4,2 s sur un téléphone ralenti (mesure du 5/12/2026, docs/perf/2026-12-05_chargement.md).
 *
 * Deux mécanismes, qui choisissent la même image que `posterPath` et jamais un autre métal que celui du lien :
 *
 * 1. Le script de la page (`earlyPosterScript`). La page servie contient la balise de l'image, sans adresse, suivie de quelques
 *    lignes de script qui lisent les paramètres et lui donnent l'adresse de l'image du métal demandé. Ce script s'exécute
 *    pendant la lecture du HTML, avant le téléchargement du JavaScript du site ; le navigateur le fait attendre la feuille de
 *    style.
 * 2. L'en-tête de préchargement (`earlyPosterHeaderRules`, branché dans `next.config.ts`). Pour les adresses les plus
 *    courantes, la réponse du serveur porte un en-tête `Link: <image>; rel=preload` : le navigateur demande l'image en même
 *    temps que la feuille de style, sans attendre le script. Le routeur choisit l'en-tête d'après les paramètres, sans exécuter
 *    de code ; une adresse qu'aucune règle ne prévoit n'a pas d'en-tête, et le script suffit.
 *
 * Aucune image pour une autre composition ou une autre pierre (il n'en existe pas). Le script ne lit que l'adresse de la
 * page, n'écrit rien (ni cookie ni stockage) et n'appelle aucun autre domaine.
 *
 * Ce fichier est chargé par `next.config.ts`, qui ne résout pas les alias d'import (`@/…`) : il n'importe que des fichiers
 * voisins sans alias, donc pas `logic.ts`. Il relit les valeurs par défaut dans la définition du modèle, comme `defaultState` ;
 * `tests/unit/early-poster.test.ts` vérifie, sur toutes les adresses possibles, qu'il choisit la même image que `logic.ts`.
 */

/** Paramètres de l'adresse qui peuvent retirer l'image : leur valeur par défaut, et leurs autres valeurs (sans image). */
function posterParams(model: ModelDefinition): { name: string; standard: string; others: string[] }[] {
  return [
    { name: 'composition', standard: model.defaultComposition, others: model.compositions.map((c) => c.id).filter((id) => id !== model.defaultComposition) },
    ...model.stoneSlots.map((slot) => ({
      name: `${SLOT_PARAM}${slot.id}`,
      standard: slot.defaultVariant,
      others: slot.variants.map((v) => v.id).filter((id) => id !== slot.defaultVariant),
    })),
  ].filter((p) => p.others.length > 0);
}

/** Ce que le script doit savoir d'un modèle : des identifiants, écrits dans la page (noms courts : ils partent dans le HTML). */
export type EarlyPosterTable = {
  /** Début de l'adresse des images du modèle (`/images/affiches/ring-001-`) ; suivent le métal et `.webp`. */
  b: string;
  /** Métaux proposés par le modèle. */
  m: string[];
  /** Métal par défaut : celui d'une adresse sans métal, ou dont le métal n'est pas proposé. */
  d: string;
  /** Paramètres dont une de ces valeurs retire l'image : une autre composition, une autre pierre que celles par défaut. */
  k: [param: string, values: string[]][];
};

export function earlyPosterTable(model: ModelDefinition): EarlyPosterTable {
  return {
    b: `${POSTER_DIR}/${model.id}-`,
    m: [...model.metals.options],
    d: model.metals.default,
    k: posterParams(model).map((p) => [p.name, p.others]),
  };
}

/**
 * Choix de l'image d'après les paramètres de l'adresse : `(table, search) => adresse | null`. Texte JavaScript autonome, écrit
 * à la main pour ne dépendre ni du compilateur ni de la minification ; `tests/unit/early-poster.test.ts` l'exécute et vérifie
 * qu'il rend, pour toute adresse, la même image que `posterPath(model, configFromParams(model, params))`. Il ne contient
 * aucun « < » (la boucle compte à rebours) : rien, dans le script entier, ne peut refermer sa balise.
 */
export const PICK_EARLY_POSTER_JS =
  'function(t,s){var q=new URLSearchParams(s),i,v;for(i=t.k.length;i--;){v=q.get(t.k[i][0]);if(v&&t.k[i][1].indexOf(v)>=0)return null}' +
  'v=q.get("metal");return t.b+(v&&t.m.indexOf(v)>=0?v:t.d)+".webp"}';

/**
 * Script écrit dans la page juste après la balise de l'image fixe (`previousElementSibling`) : il lui donne son adresse si la
 * configuration de l'adresse a une image, et seulement si elle n'en a pas déjà une. Toute erreur est tue : sans lui, l'image
 * arrive avec le JavaScript du site, comme avant.
 */
export function earlyPosterScript(model: ModelDefinition): string {
  // « < » échappé : aucune valeur ne peut refermer la balise du script.
  const table = JSON.stringify(earlyPosterTable(model)).replace(/</g, '\\u003c');
  return (
    '(function(){try{var s=document.currentScript,g=s&&s.previousElementSibling;' +
    `if(g&&g.tagName==="IMG"&&!g.getAttribute("src")){var u=(${PICK_EARLY_POSTER_JS})(${table},location.search);if(u)g.src=u}` +
    '}catch(e){}})()'
  );
}

type RouteCondition = { type: 'query' | 'header'; key: string; value?: string };
/** Règle d'en-tête au format de `headers()` dans `next.config.ts`. */
export type EarlyPosterHeaderRule = { source: string; has?: RouteCondition[]; missing: RouteCondition[]; headers: { key: 'Link'; value: string }[] };

/** Un identifiant entre tel quel dans une expression régulière et dans une adresse : lettres minuscules, chiffres, tirets. */
function plainId(id: string): string {
  if (!/^[a-z0-9-]+$/.test(id)) throw new Error(`Identifiant inattendu dans une règle d'en-tête : « ${id} »`);
  return id;
}

/**
 * Règles d'en-tête qui font précharger l'image fixe dès la réponse du serveur, pour les adresses `sources` d'un modèle.
 *
 * Une règle ne s'applique que si la configuration de l'adresse a bien une image : chaque paramètre qui peut la retirer
 * (composition, pierre) est absent ou porte sa valeur par défaut. Le métal est absent (image du métal par défaut) ou l'un des
 * métaux du modèle (son image, par le groupe nommé `metal`). Les règles s'excluent : une adresse en déclenche une au plus.
 * Toute autre adresse (valeur inconnue, autre composition) n'a pas d'en-tête : rien n'est préchargé à tort.
 *
 * L'en-tête n'accompagne que la page elle-même. Le routeur de Next redemande ces adresses en arrière-plan (en-tête de requête
 * `RSC`), entre autres pour préparer les liens visibles de toutes les pages du site : ces réponses n'ont pas l'en-tête, pour
 * qu'aucun navigateur ne précharge l'image d'une page que le visiteur n'a pas ouverte.
 *
 * Seul écart connu avec le site : un paramètre répété (`?metal=a&metal=b`, que le site n'écrit jamais). Le routeur lit le
 * dernier, le site le premier : l'image préchargée ne sert pas, celle du site est demandée ensuite par le script.
 */
export function earlyPosterHeaderRules(model: ModelDefinition, sources: string[]): EarlyPosterHeaderRule[] {
  const { b, m, d } = earlyPosterTable(model);
  const params = posterParams(model);
  const link = (metal: string) => ({ key: 'Link' as const, value: `<${b}${metal}.webp>; rel=preload; as=image; fetchpriority=high` });
  const anyMetal: RouteCondition = { type: 'query', key: 'metal', value: `(?<metal>${m.map(plainId).join('|')})` };
  const noMetal: RouteCondition = { type: 'query', key: 'metal' };
  const background: RouteCondition = { type: 'header', key: 'rsc' };
  const rules: EarlyPosterHeaderRule[] = [];
  for (const source of sources) {
    // Chaque paramètre qui peut retirer l'image : absent, ou présent avec sa valeur par défaut (toutes les combinaisons).
    for (let mask = 0; mask < 1 << params.length; mask++) {
      const present = params.filter((_, i) => mask & (1 << i)).map((p): RouteCondition => ({ type: 'query', key: p.name, value: plainId(p.standard) }));
      const absent = params.filter((_, i) => !(mask & (1 << i))).map((p): RouteCondition => ({ type: 'query', key: p.name }));
      rules.push({ source, ...(present.length ? { has: present } : {}), missing: [...absent, noMetal, background], headers: [link(plainId(d))] });
      rules.push({ source, has: [...present, anyMetal], missing: [...absent, background], headers: [link(':metal')] });
    }
  }
  return rules;
}
