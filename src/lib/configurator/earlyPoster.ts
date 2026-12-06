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
 * 2. L'en-tête de préchargement (`earlyPosterHeaderRules`, branché dans `next.config.ts`). La réponse du serveur porte un
 *    en-tête `Link: <image>; rel=preload` : le navigateur demande l'image en même temps que la feuille de style, sans
 *    attendre le script. Le routeur choisit l'en-tête d'après les paramètres, sans exécuter de code, par les mêmes
 *    comparaisons que le script ; sans en-tête (autre composition), il n'y a pas d'image.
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

/** « L'une de ces valeurs », pour le routeur : il encadre l'expression de « ^ » et « $ », d'où le groupe. */
const oneOf = (ids: string[]) => `(?:${ids.map(plainId).join('|')})`;

/**
 * Règles d'en-tête qui font précharger l'image fixe dès la réponse du serveur, pour les adresses `sources` d'un modèle.
 *
 * Elles font les mêmes comparaisons que le script de la page. Aucune règle ne s'applique quand un paramètre qui peut retirer
 * l'image (composition, pierre) porte une de ses autres valeurs connues : il n'y a pas d'image. Sinon, une règle par métal du
 * modèle annonce l'image de ce métal, et une dernière celle du métal par défaut quand le métal est absent, vide ou non
 * proposé. Les règles s'excluent : une adresse en déclenche une au plus.
 *
 * L'adresse de l'image est écrite en toutes lettres dans chaque règle : rien n'est recopié depuis l'adresse de la page, donc
 * aucune règle ne peut annoncer une image qui n'existe pas. (Première version, du 5/12/2026 : une seule règle recopiait le
 * métal lu dans l'adresse. Vercel compare ces valeurs sans distinguer majuscules et minuscules : `?metal=ROSE-GOLD-18K`
 * faisait demander `…-ROSE-GOLD-18K.webp`, qui n'existe pas. Vu sur le site en ligne le 6/12/2026.)
 *
 * L'en-tête n'accompagne que la page elle-même. Le routeur de Next redemande ces adresses en arrière-plan (en-tête de requête
 * `RSC`), entre autres pour préparer les liens visibles de toutes les pages du site : ces réponses n'ont pas l'en-tête, pour
 * qu'aucun navigateur ne précharge l'image d'une page que le visiteur n'a pas ouverte.
 *
 * Écarts connus avec le site, pour des adresses qu'il n'écrit jamais ; l'image affichée reste toujours celle du site, celle
 * de l'en-tête est seulement téléchargée pour rien :
 * - un paramètre répété (`?metal=a&metal=b`) : le routeur lit le dernier, le site le premier ;
 * - sur Vercel, un métal écrit dans une autre casse (`?metal=ROSE-GOLD-18K`) : le routeur de Vercel le reconnaît, le site non
 *   (il montre le métal par défaut).
 */
export function earlyPosterHeaderRules(model: ModelDefinition, sources: string[]): EarlyPosterHeaderRule[] {
  const { b, m, d } = earlyPosterTable(model);
  const link = (metal: string) => ({ key: 'Link' as const, value: `<${b}${plainId(metal)}.webp>; rel=preload; as=image; fetchpriority=high` });
  // Une autre composition, une autre pierre : pas d'image. Une valeur inconnue est ignorée, comme par le site.
  const noPoster = posterParams(model).map((p): RouteCondition => ({ type: 'query', key: p.name, value: oneOf(p.others) }));
  const background: RouteCondition = { type: 'header', key: 'rsc' };
  const rules: EarlyPosterHeaderRule[] = [];
  for (const source of sources) {
    for (const metal of m) rules.push({ source, has: [{ type: 'query', key: 'metal', value: plainId(metal) }], missing: [...noPoster, background], headers: [link(metal)] });
    rules.push({ source, missing: [{ type: 'query', key: 'metal', value: oneOf(m) }, ...noPoster, background], headers: [link(d)] });
  }
  return rules;
}
