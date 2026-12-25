'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useMemo, useReducer, useRef, useState, useSyncExternalStore, type KeyboardEvent, type ReactNode } from 'react';
import { useProgress } from '@react-three/drei';
import { getConfiguratorModel, isGeneratedReference, isReferenceVariant, listModels, listReferenceModels, REFERENCE_COLLECTIONS, referenceCollection, referenceVariants } from '@/models';
import { METALS } from '@/config/metals';
import { DICTIONARIES, formatNumber } from '@/i18n/dictionaries';
import { configuratorPath, termsPath } from '@/lib/routes';
import { LIBRARY_ENABLED } from '@/config/library';
import { isColorStone, type ColorStone, type StoneLook } from '@/config/colorStones';
import { assembleWorkshop } from '@/lib/configurator/assembly';
import type { ConfigState, Locale, ModelDefinition } from '@/lib/configurator/schema';
import {
  applyChange,
  buildRequestMessage,
  configFromParams,
  configToParams,
  nominalCaratText,
  defaultState,
  hasConfigParams,
  metalFamilies,
  metalTitres,
  metalWeightEstimateG,
  pickMetal,
  posterPath,
  shareUrl,
  stoneChoicesMessage,
  stoneSummary,
  type StoneRequest,
} from '@/lib/configurator/logic';
import { earlyPosterScript } from '@/lib/configurator/earlyPoster';
import type { Quality, ViewName } from './Viewer';
import { initProbe, setProbe } from './debugProbe';
import { GemIcon, ShapeIcon } from './ChoiceIcons';
import DiagnosticPanel from './DiagnosticPanel';
import QuoteForm from './QuoteForm';
import StonePicker, { type StoneRef } from './StonePicker';
import { TryOnBackdrop, TryOnBar, TryOnGestures, useTryOn, type CaptureFn, type MetricsFn } from './PhotoTryOn';
import tryOnStyles from './PhotoTryOn.module.css';
import pickerStyles from './StonePicker.module.css';
import styles from './Configurator.module.css';

// Le moteur 3D n'est chargé qu'à l'affichage du configurateur : il ne pèse pas sur le reste du site.
const Viewer = dynamic(() => import('./Viewer'), { ssr: false });

/** Poinçon de chaque titre, en millièmes (atelier, 16/11 : bagues poinçonnées 585 ou 750 ; platine 950). */
export const HALLMARK = { '14k': '585', '18k': '750', platinum: '950' } as const;

/**
 * Styles des boutons à comparer avec l'atelier (26/11/2026) : « 1 » l'aspect d'origine, par défaut tant que le propriétaire
 * n'a pas choisi ; « 2 » plaques noires cerclées d'or ; « 3 » plaques d'or ; « 4 » haute joaillerie épurée ; « 5 » verre et
 * lumière. Depuis le 1/12/2026, cinq styles « en diamant » (`GEM_STYLES`) : « 6 » taille émeraude, « 7 » brillant, « 8 » pavé,
 * « 9 » diamant noir, « 10 » serti rail. Le paramètre d'adresse `boutons` choisit le style et affiche la barre de
 * comparaison ; rien n'est mémorisé ailleurs que dans l'adresse (la politique de confidentialité annonce un site sans stockage).
 */
export const BUTTON_STYLES = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'] as const;
export type ButtonStyle = (typeof BUTTON_STYLES)[number];
export const DEFAULT_BUTTON_STYLE: ButtonStyle = '1';
const isButtonStyle = (v: string | null): v is ButtonStyle => BUTTON_STYLES.includes(v as ButtonStyle);
/** Styles dont les boutons sont des pierres : la racine porte alors `data-gem` (structure commune dans la feuille de style). */
export const GEM_STYLES: readonly ButtonStyle[] = ['6', '7', '8', '9', '10'];
export const gemAttribute = (n: ButtonStyle): '' | undefined => (GEM_STYLES.includes(n) ? '' : undefined);

type Action = { type: 'change'; change: Partial<ConfigState> } | { type: 'reset' };

/**
 * Écrit l'adresse sans nouvelle entrée d'historique. L'état passé est `null`, comme le prévoit Next : son routeur y
 * recopie le sien et prend note de la nouvelle adresse. Lui repasser `history.state` (qui porte sa marque `__NA`) la lui
 * faisait ignorer : à sa mise à jour suivante, il rétablissait son adresse à lui, sans la configuration, voire avec un autre
 * métal que celui affiché (vu en intégration continue le 1/12/2026 ; test « l'adresse tient » de `configurator.spec.ts`).
 */
export function replaceUrl(href: string) {
  if (href !== window.location.href) window.history.replaceState(null, '', href);
}

function sceneFraming(m: ModelDefinition) {
  const all = Object.values(m.geometry.pieces).flatMap((p) => p.parts.map((x) => x.boundsMm));
  const lo = [0, 1, 2].map((i) => Math.min(...all.map((b) => b[0][i])));
  const hi = [0, 1, 2].map((i) => Math.max(...all.map((b) => b[1][i])));
  const size = hi.map((h, i) => h - lo[i]);
  // Plancher de 10 mm : un petit bijou (pendentif de 9 mm, puce) cadré au plus juste sortait de l'écran en vue 3/4 (contrôle du
  // 7/12 sur la collection moderne) ; avec ce plancher, il garde de la marge, comme une bague.
  const radiusMm = Math.max(Math.hypot(size[0], size[1], size[2]) / 2, 10);
  // Repère Rhino : Z vers le haut, donc la hauteur à l'écran est l'étendue en Z.
  return { radiusMm, shadowYMm: -(size[2] / 2 + 0.3) };
}

/**
 * Groupe de boutons radio au clavier (motif « radio group » de l'ARIA APG) : un seul arrêt de tabulation par groupe, le choix
 * en cours ; les flèches passent au choix voisin et le sélectionnent, comme des boutons radio natifs. En hébreu, gauche et
 * droite suivent le sens de lecture (la flèche gauche va au choix suivant, affiché à gauche).
 */
export function radioKeys(e: KeyboardEvent<HTMLElement>) {
  const radios = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]'));
  const i = radios.indexOf(e.target as HTMLElement);
  if (i < 0) return;
  const rtl = getComputedStyle(e.currentTarget).direction === 'rtl';
  const step: Partial<Record<string, number>> = { ArrowDown: 1, ArrowUp: -1, ArrowRight: rtl ? -1 : 1, ArrowLeft: rtl ? 1 : -1 };
  const j = e.key === 'Home' ? 0 : e.key === 'End' ? radios.length - 1 : step[e.key] !== undefined ? (i + step[e.key]! + radios.length) % radios.length : -1;
  if (j < 0) return;
  e.preventDefault();
  radios[j].focus();
  radios[j].click();
}

/** Arrêt de tabulation d'un bouton radio : le choix en cours (ou le premier si aucun n'est choisi). */
export const radioTabIndex = (checked: boolean, index: number, anyChecked: boolean) => (checked || (!anyChecked && index === 0) ? 0 : -1);

const noSubscription = () => () => {};
/**
 * Vrai au rendu du serveur et pendant l'hydratation de la page qu'il a écrite ; faux ensuite, et à tout rendu fait dans le
 * navigateur (arrivée par un lien interne, préversion autonome). Sert à n'écrire un script que dans le HTML servi : React
 * n'exécute jamais une balise de script qu'il crée lui-même dans le navigateur.
 */
export const useServerMarkup = () => useSyncExternalStore(noSubscription, () => false, () => true);

export function hasWebGL() {
  try {
    const c = document.createElement('canvas');
    return !!c.getContext('webgl2') || !!c.getContext('webgl');
  } catch {
    return false;
  }
}

export default function Configurator({
  modelId,
  locale,
  quoteEnabled = true,
  emailQuotes = true,
  diagnostic = false,
}: {
  modelId: string;
  locale: Locale;
  /** Faux dans la préversion autonome, qui n'a pas de serveur pour envoyer la demande. */
  quoteEnabled?: boolean;
  /** Page cachée /diagnostic : sonde activée d'office et panneau de mesure sous le configurateur. */
  /** Faux quand aucune boîte e-mail n'est branchée : avec un numéro WhatsApp, le devis ne propose alors que WhatsApp. */
  emailQuotes?: boolean;
  diagnostic?: boolean;
}) {
  const model = getConfiguratorModel(modelId)!;
  /** Modèle de référence d'un tiers : ni pierres modélisées, ni poids, ni image fixe ; crédit et mention sous la 3D. */
  const reference = model.source === 'reference';
  const t = DICTIONARIES[locale];
  // La préversion autonome n'a que cette page : pas de liens vers les guides du site.
  const guideLinks = quoteEnabled ? t.guideLinks : null;
  // Autres modèles du catalogue : liens simples (page rechargée, la scène 3D repart de zéro). Ni dans la préversion autonome,
  // qui n'a que cette page, ni sur la page de diagnostic.
  const otherModels = quoteEnabled && !diagnostic && listModels().length > 1 ? listModels() : null;
  const [state, dispatch] = useReducer(
    (s: ConfigState, a: Action) => (a.type === 'reset' ? defaultState(model) : applyChange(model, s, a.change)),
    model,
    defaultState,
  );
  const [view, setView] = useState<{ name: ViewName; nonce: number }>({
    name: 'hero',
    nonce: 0,
  });
  const [ready, setReady] = useState(false);
  // Image fixe introuvable (préversion autonome, qui ne sert pas `public/`) : on n'affiche que l'indicateur de chargement.
  const [posterFailed, setPosterFailed] = useState(false);
  const posterRef = useRef<HTMLImageElement | null>(null);
  const serverMarkup = useServerMarkup();
  // `?affiche=1` : scène sans lumière au sol ni ombre, pour fabriquer les images fixes (scripts/render/posters.ts).
  const [bare, setBare] = useState(false);
  const [webgl, setWebgl] = useState<boolean | null>(null);
  const [quality, setQuality] = useState<Quality>('high');
  const [debug, setDebug] = useState(false);
  const [quoteOpen, setQuoteOpen] = useState(false);
  /** Forme ou pierre non modélisées demandées par un bouton « sur demande » : pré-remplissent le message du devis. */
  const [request, setRequest] = useState<StoneRequest>({});
  // Pierre de couleur montrée à la place du diamant central (aperçu d'une pierre sur demande) ; rien n'entre dans l'adresse.
  const [colorStone, setColorStone] = useState<ColorStone | null>(null);
  /** Petites pierres changées une par une (pièce de la scène → aspect de chaque pierre) ; rien n'entre dans l'adresse. */
  const [sideLooks, setSideLooks] = useState<Record<string, StoneLook[]>>({});
  /** Pierre touchée sur la bague, en cours de changement. */
  const [picked, setPicked] = useState<StoneRef | null>(null);
  const [zoom, setZoom] = useState({ step: 0, nonce: 0 });
  /** Essayage sur photo : photo ou caméra du visiteur sous la 3D, rien n'est envoyé (`PhotoTryOn.tsx`). */
  const captureRef = useRef<CaptureFn | null>(null);
  const frameRef = useRef<HTMLDivElement | null>(null);
  const jewelRef = useRef<HTMLDivElement | null>(null);
  const metricsRef = useRef<MetricsFn | null>(null);
  const tryOn = useTryOn({ innerDiameterMm: model.geometry.fingerSize?.innerDiameterMm, frameRef, jewelRef, metricsRef, captureRef });
  /** Nombre de pierres de chaque pièce de pierres à l'écran (connu quand la 3D a lu ses fichiers). */
  const [stoneCounts, setStoneCounts] = useState<Record<string, number>>({});
  /** Nombre de clics sur un bouton « sur demande » : seul ce geste fait défiler la page jusqu'au formulaire déjà ouvert. */
  const [requestCount, setRequestCount] = useState(0);
  /** Résultat du bouton « partager » : lien copié, ou lien affiché à copier à la main (presse-papiers refusé). */
  const [shared, setShared] = useState<{ status: 'idle' | 'copied' | 'fallback'; link: string }>({ status: 'idle', link: '' });
  /** Style des boutons (paramètre d'adresse `boutons`) et mode comparaison (barre de choix du style affichée). */
  const [buttons, setButtons] = useState<ButtonStyle>(DEFAULT_BUTTON_STYLE);
  const [compare, setCompare] = useState(false);
  const pickButtons = (n: ButtonStyle) => {
    setButtons(n);
    try {
      const u = new URL(window.location.href);
      u.searchParams.set('boutons', n);
      replaceUrl(u.href);
    } catch {
      // Adresse non modifiable (préversion dans un cadre isolé) : le style change quand même.
    }
  };

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    /* eslint-disable react-hooks/set-state-in-effect -- lecture unique de l'environnement navigateur */
    const probe = diagnostic || q.has('debug');
    if (probe) initProbe();
    setDebug(probe);
    if (q.get('quality') === 'low') setQuality('low');
    // `?quality=high` : jamais de rendu simplifié (fabrication des images fixes et d'aperçu, en rendu logiciel lent).
    if (q.get('quality') === 'high') lockQuality.current = true;
    if (q.has('affiche')) setBare(true);
    const wanted = q.get('boutons');
    if (q.has('boutons')) setCompare(true);
    if (isButtonStyle(wanted)) setButtons(wanted);
    // Lien partagé : la configuration de l'adresse remplace celle par défaut (valeurs non prévues ignorées).
    if (hasConfigParams(model, q)) dispatch({ type: 'change', change: configFromParams(model, q) });
    // Arrivée depuis la fiche d'aperçu par « Demander un devis » (cahier du configurateur, IMG-15) : formulaire ouvert.
    if (q.get('devis') === '1') setQuoteOpen(true);
    // Image fixe posée par le script de la page et déjà en échec : l'événement d'erreur est passé avant l'hydratation.
    const img = posterRef.current;
    if (img?.getAttribute('src') && img.complete && img.naturalWidth === 0) setPosterFailed(true);
    setWebgl(hasWebGL());
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [diagnostic, model]);

  // L'adresse suit la configuration (sans nouvelle entrée d'historique) : recharger ou copier la barre d'adresse la conserve.
  // Une adresse arrivée sans configuration reste nue tant que rien n'a changé.
  const urlWritten = useRef(false);
  useEffect(() => {
    try {
      const u = new URL(window.location.href);
      const atDefault = JSON.stringify(state) === JSON.stringify(defaultState(model));
      if (!urlWritten.current && atDefault) {
        if (!hasConfigParams(model, u.searchParams)) return;
        // Arrivée par un lien partagé : la configuration de l'adresse vient d'être lue (effet précédent) et ne s'applique
        // qu'au rendu suivant, qui réécrira l'adresse entière. L'écrire dès maintenant y mettrait, un instant, le métal
        // par défaut à la place de celui du lien.
        if (JSON.stringify(configFromParams(model, u.searchParams)) !== JSON.stringify(state)) return;
      }
      urlWritten.current = true;
      for (const [k, v] of configToParams(model, state)) u.searchParams.set(k, v);
      replaceUrl(u.href);
    } catch {
      // Page sans historique modifiable (préversion dans un cadre isolé) : le bouton « partager » reste disponible.
    }
  }, [model, state]);

  useEffect(() => {
    if (debug) setProbe({ quality });
  }, [debug, quality]);
  useEffect(() => {
    if (debug) setProbe({ apply: (query: string) => dispatch({ type: 'change', change: configFromParams(model, new URLSearchParams(query)) }) });
  }, [debug, model]);

  // Liste des pièces à dessiner (ET-03) : pour un modèle de l'atelier, les nœuds visibles du fichier, sans déplacement.
  const scene = useMemo(() => assembleWorkshop(model, state), [model, state]);
  const framing = useMemo(() => sceneFraming(model), [model]);
  const metal = METALS[state.metal];
  // Pendant le chargement de la 3D, puis jamais plus ; sans WebGL, elle suit les choix de métal (une image par métal).
  const poster = !posterFailed && (webgl === false || (webgl && !ready)) ? posterPath(model, state) : null;
  // La balise de l'image est dans la page dès le HTML servi (`webgl === null` : adresse pas encore lue par React). Le script
  // écrit à sa suite lui a déjà donné l'image du métal de l'adresse (`earlyPoster.ts`) : on n'y touche pas avant de savoir.
  const posterTag = !reference && !posterFailed && (webgl === null || poster !== null);
  const composition = model.compositions.find((c) => c.id === state.composition)!;
  const pieces = composition.pieces;
  const centerSlot = model.stoneSlots.find((s) => pieces.includes(s.piece));
  const centerVariant = centerSlot?.variants.find((v) => v.id === state.stones[centerSlot.id]);
  const stones = stoneSummary(model, state);
  const weight = metalWeightEstimateG(model, state);
  const stoneLine = (g: (typeof stones)[number]) =>
    `${g.count} × ${t.shapes[g.shape as keyof typeof t.shapes]} ${g.sizesMm.map((x) => (locale === 'fr' ? x.replaceAll('.', ',') : x)).join(' – ')} ${t.mm}` +
    (centerVariant?.nominalCarat && g.shape === centerVariant.shape && g.count === 1 ? ` · ≈ ${nominalCaratText(centerVariant.nominalCarat, (v) => formatNumber(locale, v, 2))} ct` : '');
  // Équivalent textuel de la vue 3D (WCAG 1.1.1) : ce qu'elle montre, mis à jour à chaque choix et annoncé poliment.
  const viewerDescription = [
    `${model.name[locale]}.`,
    `${t.composition}${t.colon}${composition.name[locale]}. ${composition.description[locale]}`,
    `${t.metal}${t.colon}${metal.name[locale]}.`,
    ...(reference ? [] : [`${t.stones}${t.colon}${stones.map(stoneLine).join(t.semicolon)}.`, `${t.origin}${t.colon}${t.origins[state.diamondOrigin]}.`]),
    colorStone ? t.colorPreview(t.requestStones[colorStone]) : '',
    stoneChoicesMessage(t.stonePicker, null, sideLooks) ?? '',
  ]
    .filter(Boolean)
    .join(' ');
  const onReady = useCallback(() => setReady(true), []);
  const onPickStone = useCallback((piece: string, stone: number) => setPicked({ piece, stone, touched: true }), []);
  const lockQuality = useRef(false);
  const onQualityDrop = useCallback(() => {
    if (!lockQuality.current) setQuality('low');
  }, []);

  const share = async () => {
    const link = shareUrl(model, state, window.location.href);
    if (navigator.share) {
      try {
        await navigator.share({ title: model.name[locale], url: link });
        setShared({ status: 'idle', link });
        return;
      } catch (e) {
        if ((e as Error)?.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(link);
      setShared({ status: 'copied', link });
    } catch {
      setShared({ status: 'fallback', link });
    }
  };

  const reset = () => {
    dispatch({ type: 'reset' });
    setView((v) => ({ name: 'hero', nonce: v.nonce + 1 }));
  };
  // Choix pierre par pierre : la pierre centrale d'abord, puis les petites pierres de chaque pièce visible.
  const centerPieces = scene.filter((p) => p.kind === 'gem' && p.gem === 'center').map((p) => p.key);
  const pickable = scene
    .filter((p) => p.kind === 'gem' && !p.tint && stoneCounts[p.key])
    .sort((a, b) => Number(b.gem === 'center') - Number(a.gem === 'center'))
    .flatMap((p) => Array.from({ length: stoneCounts[p.key] }, (_, stone) => ({ piece: p.key, stone, center: p.gem === 'center' })));
  const visibleSideLooks = Object.fromEntries(Object.entries(sideLooks).filter(([k]) => stoneCounts[k] && !centerPieces.includes(k)));
  const lookOf = (r: StoneRef): StoneLook => (centerPieces.includes(r.piece) ? (colorStone ?? 'diamond') : (sideLooks[r.piece]?.[r.stone] ?? 'diamond'));
  const setLook = (r: StoneRef, look: StoneLook) => {
    if (centerPieces.includes(r.piece)) {
      setColorStone(look === 'diamond' ? null : look);
      setRequest((q) => ({ ...q, stone: look === 'diamond' ? undefined : look }));
      return;
    }
    setSideLooks((all) => {
      const looks = [...(all[r.piece] ?? Array<StoneLook>(stoneCounts[r.piece] ?? 0).fill('diamond'))];
      looks[r.stone] = look;
      return { ...all, [r.piece]: looks };
    });
  };
  const setAllSide = (look: StoneLook) =>
    setSideLooks(Object.fromEntries(pickable.filter((x) => !x.center).map((x) => [x.piece, Array<StoneLook>(stoneCounts[x.piece]).fill(look)])));
  const resetStones = () => {
    setSideLooks({});
    setColorStone(null);
    setRequest((q) => ({ ...q, stone: undefined }));
  };
  const stoneChoices = stoneChoicesMessage(t.stonePicker, null, visibleSideLooks);
  const requestMessage = [buildRequestMessage(t, model, state, request), stoneChoices].filter(Boolean).join('\n') || undefined;

  // Une forme et une pierre se cumulent : chaque bouton remplace seulement son propre choix.
  const ask = (change: StoneRequest) => {
    setRequest((r) => ({ ...r, ...change }));
    setRequestCount((n) => n + 1);
    setQuoteOpen(true);
  };

  return (
    <div className={compare ? `${styles.shell} ${styles.withStyleBar}` : styles.shell} data-buttons={buttons} data-gem={gemAttribute(buttons)}>
      <section className={styles.stage} aria-label={model.name[locale]} data-tryon={tryOn.active || undefined}>
        {/* Cadre de la 3D et de l'image fixe : sur téléphone, il s'arrête au-dessus des boutons de vue, qui ne cachent plus la bague. */}
        {/* En haut de la scène, avant la 3D dans l'ordre de tabulation, pas dans la barre du bas : là, il remontait les boutons de vue sur le bas de la bague (téléphone). */}
        {webgl && !picked && !tryOn.active && pickable.length > 0 && (
          <button type="button" className={pickerStyles.opener} onClick={() => setPicked(pickable[0])} title={t.stonePicker.hint}>
            {t.stonePicker.open}
          </button>
        )}
        {/* Zoom au doigt sans pincer, et à la souris sans molette : en haut de la scène, à l'opposé de « Changer une pierre ». */}
        {webgl && !tryOn.active && (
          <div className={styles.zoom} role="group" aria-label={t.zoomLabel}>
            <button type="button" className={styles.zoomButton} aria-label={t.zoomIn} onClick={() => setZoom((z) => ({ step: 1, nonce: z.nonce + 1 }))}>
              +
            </button>
            <button type="button" className={styles.zoomButton} aria-label={t.zoomOut} onClick={() => setZoom((z) => ({ step: -1, nonce: z.nonce + 1 }))}>
              −
            </button>
          </div>
        )}
        <div className={styles.frame} ref={frameRef}>
        {tryOn.active && <TryOnBackdrop tryOn={tryOn} alt={t.tryOn.photoAlt} />}
        {/* Placée avant la scène 3D, donc dessous : la première image 3D la recouvre exactement (même cadrage, même éclairage),
            puis elle est retirée. Son adresse dépend du métal de l'adresse de la page, que le serveur ne voit pas : la balise
            est servie sans adresse, et le script qui la suit la lui donne pendant la lecture du HTML, avant le JavaScript du
            site. Jamais un autre métal que celui du lien. */}
        {posterTag && (
          // eslint-disable-next-line @next/next/no-img-element -- la préversion autonome n'a pas next/image ; image déjà optimisée
          <img
            ref={(img) => {
              posterRef.current = img;
              // L'adresse de l'image n'est pas une propriété React : le script de la page l'a peut-être déjà posée, et la
              // réécrire à l'identique relancerait son chargement. Elle n'est écrite que si elle change.
              if (img && poster && img.getAttribute('src') !== poster) img.setAttribute('src', poster);
            }}
            className={styles.poster}
            alt={webgl === false ? `${model.name[locale]}, ${metal.name[locale]}` : ''}
            aria-hidden={webgl === false ? undefined : true}
            data-testid="poster"
            fetchPriority="high"
            decoding="async"
            suppressHydrationWarning
            onError={() => setPosterFailed(true)}
          />
        )}
        {serverMarkup && !reference && <script dangerouslySetInnerHTML={{ __html: earlyPosterScript(model) }} />}
        {webgl === false ? (
          <p className={styles.notice} data-over-poster={!!poster}>
            {t.noWebgl}
          </p>
        ) : webgl ? (
          // Couche du bijou : l'essayage sur photo la déplace, la tourne et la met à l'échelle pour poser la bague sur le doigt.
          <div ref={jewelRef} className={tryOnStyles.jewel} data-testid="tryon-jewel" data-side={tryOn.active ? tryOn.side : undefined}
            data-hidden={tryOn.active && tryOn.hidden ? '' : undefined}
          >
          <Viewer
            pieces={scene}
            metal={metal.render}
            centerGem={colorStone ?? undefined}
            stoneLooks={sideLooks}
            selectedStone={picked}
            onPickStone={onPickStone}
            onStoneCounts={setStoneCounts}
            view={view}
            zoom={zoom}
            quality={quality}
            debug={debug}
            label={t.canvasLabel}
            describedBy="viewer-description viewer-keys"
            className={styles.canvas}
            radiusMm={framing.radiusMm}
            shadowYMm={framing.shadowYMm}
            onReady={onReady}
            onQualityDrop={onQualityDrop}
            floor={!bare && !tryOn.active}
            captureRef={captureRef}
            exposure={tryOn.active ? tryOn.exposure : 1}
            tryOn={tryOn.active && tryOn.view}
            fingerMm={model.geometry.fingerSize?.innerDiameterMm ?? 17.19}
            metricsRef={metricsRef}
            errorFallback={(retry) => (
              <div className={styles.notice} role="alert">
                <p>{t.loadError}</p>
                <button type="button" className={styles.textButton} onClick={retry}>
                  {t.retry}
                </button>
              </div>
            )}
          />
          </div>
        ) : null}
        {tryOn.active && tryOn.source && <TryOnGestures tryOn={tryOn} label={t.tryOn.gesturesLabel} />}
        </div>
        {webgl && picked && pickable.length > 0 && (
          <StonePicker
            t={t.stonePicker}
            stones={pickable}
            picked={picked}
            lookOf={lookOf}
            onPick={setPicked}
            onLook={(look) => setLook(picked, look)}
            onAllSide={setAllSide}
            onReset={resetStones}
            onClose={() => {
              setPicked(null);
              // Retour à la vue 3/4 après un gros plan amené par les boutons du bandeau ; une pierre touchée sur la bague
              // laisse la vue où le visiteur l'a réglée (zoom, rotation).
              if (!picked.touched) setView((x) => ({ name: 'hero', nonce: x.nonce + 1 }));
            }}
            radioKeys={radioKeys}
          />
        )}
        {webgl && (
          <>
            <p id="viewer-description" className="visually-hidden" aria-live="polite" aria-atomic="true">
              {viewerDescription}
            </p>
            <p id="viewer-keys" className="visually-hidden">
              {t.canvasKeys}
            </p>
          </>
        )}
        {!ready && webgl !== false && <Loader label={t.loading} overPoster={!!poster} />}
        <div className={styles.stageBar}>
          {tryOn.active ? (
            <TryOnBar tryOn={tryOn} t={t.tryOn} captureRef={captureRef} fileName={`${t.tryOn.fileName}-${model.id}.jpg`}
              // La caméra a pu reculer bien plus loin pendant l'essayage : retour à la vue 3/4.
              onClose={() => setView((x) => ({ name: 'hero', nonce: x.nonce + 1 }))}
            />
          ) : (
          <>
          {/* Sans WebGL, les vues et l'aide aux gestes ne commanderaient rien : seule l'image fixe est montrée. */}
          {webgl !== false && (
          <div className={styles.views} role="group" aria-label={t.viewsLabel}>
            {(Object.keys(t.views) as ViewName[]).map((v) => (
              <button
                key={v}
                type="button"
                className={styles.viewButton}
                aria-pressed={view.name === v}
                onClick={() => setView((x) => ({ name: v, nonce: x.nonce + 1 }))}
              >
                {t.views[v]}
              </button>
            ))}
          </div>
          )}
          {/* Après les vues dans l'ordre de tabulation : depuis la 3D, Tab mène d'abord aux angles de vue. */}
          {webgl && ready && (
            <button type="button" className={tryOnStyles.open} onClick={() => tryOn.setActive(true)} data-testid="tryon-open">
              {t.tryOn.open}
            </button>
          )}
          {webgl !== false && <p className={styles.hint}>{t.hint}</p>}
          </>
          )}
          {/* Téléphone : la scène reste collée en haut de l'écran ; ce raccourci y reste avec elle et mène au récapitulatif et au devis
              sans recouvrir les choix (une barre collée en bas masquait des boutons, critère 2.5.8). */}
          {quoteEnabled && (
            <a className={styles.stageQuote} href="#summary-title" data-testid="sticky-quote">
              {t.requestQuote}
            </a>
          )}
          {/* Mention de la famille sous la 3D (EF-10, TXT-01), avec les bagues assemblées : interrupteur fermé, rien ne change. */}
          {!reference && LIBRARY_ENABLED && (
            <p className={styles.mention} data-testid="family-mention">
              {t.library.workshopMention}
            </p>
          )}
        </div>
      </section>

      {/* Panneau des choix : contenu principal de la page (titre, options, devis), pas un contenu annexe : pas d'`aside`. */}
      <div className={styles.panel}>
        {diagnostic && <DiagnosticPanel locale={locale} />}
        <p className={styles.eyebrow}>{t.eyebrow}</p>
        {otherModels && (
          <nav className={styles.models} aria-label={t.models}>
            {otherModels.map((m) => (
              <a key={m.id} href={configuratorPath(locale, m.id)} aria-current={m.id === model.id ? 'page' : undefined}>
                {m.name[locale]}
              </a>
            ))}
          </nav>
        )}
        {otherModels && <ReferenceLibrary locale={locale} current={model.id} />}
        <h1 className={styles.title}>{model.name[locale]}</h1>
        <p className={styles.lede}>{model.description[locale]}</p>
        {/* Modèle de référence : mention et crédit sous le titre, pas dans la scène (retour du 6/12 : sous « Demander un devis », ce
            texte n'apparaissait que pour ces modèles et chargeait l'écran du téléphone). Le crédit reste exigé par la licence. */}
        {reference && <ReferenceCredit model={model} locale={locale} />}
        {!model.workshopValidated && <p className={styles.badge}>{t.draftBadge}</p>}

        {/* Nombre de diamants au choix (collection moderne) : chaque nombre est son propre fichier 3D, chargé par sa page ;
            le métal et l'origine choisis suivent. */}
        {reference && referenceVariants(model.id).length > 1 && (
          <Field title={t.reference.diamonds}>
            <nav className={styles.models} aria-label={t.reference.diamonds} data-testid="diamond-count">
              {referenceVariants(model.id).map((v) => (
                <a
                  key={v.id}
                  href={`${configuratorPath(locale, v.id)}?${new URLSearchParams({ metal: state.metal, origin: state.diamondOrigin })}`}
                  aria-current={v.id === model.id ? 'page' : undefined}
                  aria-label={t.reference.diamondCount(v.diamonds)}
                >
                  {v.diamonds}
                </a>
              ))}
            </nav>
          </Field>
        )}

        {/* Un modèle sans variante de composition (un solitaire seul) n'a pas ce choix. */}
        {model.compositions.length > 1 && (
          <Field title={t.composition}>
            <Choices
              label={t.composition}
              options={model.compositions.map((c) => ({
                id: c.id,
                label: c.name[locale],
              }))}
              value={state.composition}
              onChange={(composition) => dispatch({ type: 'change', change: { composition } })}
            />
            <p className={styles.note}>{composition.description[locale]}</p>
          </Field>
        )}

        <Field title={t.metal} aside={metal.name[locale]}>
          <div className={styles.swatches} role="radiogroup" aria-label={t.metal} onKeyDown={radioKeys}>
            {metalFamilies(model).map((family, i) => {
              const id = pickMetal(model, family, metal.titre);
              return (
                <button
                  key={family}
                  type="button"
                  role="radio"
                  aria-checked={metal.family === family}
                  tabIndex={radioTabIndex(metal.family === family, i, true)}
                  className={styles.swatch}
                  style={
                    {
                      '--swatch': METALS[id].render.color,
                    } as React.CSSProperties
                  }
                  onClick={() => dispatch({ type: 'change', change: { metal: id } })}
                >
                  <span className={styles.swatchBall} aria-hidden="true" />
                  <span className={styles.swatchName}>{t.metalFamilies[family]}</span>
                </button>
              );
            })}
          </div>
          {metalTitres(model, metal.family).length > 1 && (
            <>
              <Choices
                label={t.titre}
                options={metalTitres(model, metal.family).map((ti) => ({
                  id: ti,
                  label: t.titres[ti],
                  sub: `${HALLMARK[ti]} ‰`,
                }))}
                value={metal.titre}
                onChange={(ti) =>
                  dispatch({
                    type: 'change',
                    change: { metal: pickMetal(model, metal.family, ti) },
                  })
                }
              />
              <p className={styles.note}>
                {t.titreNote}
                {guideLinks && (
                  <>
                    {' '}
                    <a href={guideLinks.titre.href}>{guideLinks.titre.label}</a>
                  </>
                )}
              </p>
            </>
          )}
          {!model.metals.availabilityConfirmed && <p className={styles.note}>{t.metalAvailabilityNote}</p>}
        </Field>

        {centerSlot && (
          <Field title={centerSlot.name[locale]}>
            <Choices
              label={centerSlot.name[locale]}
              options={centerSlot.variants.map((v) => ({
                id: v.id,
                label: v.name[locale],
                icon: <ShapeIcon shape={v.shape} className={styles.choiceIcon} />,
              }))}
              value={state.stones[centerSlot.id]}
              onChange={(id) =>
                dispatch({
                  type: 'change',
                  change: { stones: { [centerSlot.id]: id } },
                })
              }
            />
            {centerVariant?.nominalCarat && (
              <p className={styles.value} data-testid="center-carat">
                {t.nominalCarat(nominalCaratText(centerVariant.nominalCarat, (v) => formatNumber(locale, v, 2)), centerVariant.nominalCarat.confirmedByWorkshop)}
              </p>
            )}
            {centerSlot.otherSizesOnRequest && <p className={styles.note}>{t.otherSizesNote}</p>}
            {centerSlot.unavailableShapes.length > 0 && (
              <OnRequest
                id="other-shapes-title"
                title={t.otherShapes}
                note={t.otherShapesNote}
                tag={t.onRequest}
                enabled={quoteEnabled}
                options={centerSlot.unavailableShapes.map((u) => ({ id: u.shape, label: t.shapes[u.shape], icon: <ShapeIcon shape={u.shape} className={styles.requestIcon} /> }))}
                onPick={(shape) => ask({ shape })}
              />
            )}
            {centerSlot.stonesOnRequest.length > 0 && (
              <OnRequest
                id="other-stones-title"
                title={t.otherStones}
                note={t.otherStonesNote}
                tag={t.onRequest}
                enabled={quoteEnabled}
                options={centerSlot.stonesOnRequest.map((stone) => ({ id: stone, label: t.requestStones[stone], icon: <GemIcon stone={stone} className={styles.requestIcon} /> }))}
                onPick={(stone) => {
                  setColorStone(isColorStone(stone) ? stone : null);
                  ask({ stone });
                }}
              />
            )}
            {colorStone && (
              <p className={styles.note} data-testid="color-preview">
                {t.colorPreview(t.requestStones[colorStone])}{' '}
                <button type="button" className={styles.textButton} onClick={() => setColorStone(null)}>
                  {t.colorPreviewReset}
                </button>
              </p>
            )}
          </Field>
        )}

        {!reference && (
        <Field title={t.origin}>
          <Choices
            label={t.origin}
            options={model.diamondOrigins.options.map((o) => ({
              id: o,
              label: t.origins[o],
            }))}
            value={state.diamondOrigin}
            onChange={(diamondOrigin) => dispatch({ type: 'change', change: { diamondOrigin } })}
          />
          <p className={styles.note}>{t.originNote}</p>
        </Field>
        )}

        {model.geometry.fingerSize && (
          <Field title={t.size}>
            <p className={styles.value}>
              {t.sizeModeled(model.geometry.fingerSize.label.replace('1/2', '½'), formatNumber(locale, model.geometry.fingerSize.innerDiameterMm))}
            </p>
            <p className={styles.note}>{t.sizeNote}</p>
            {guideLinks && (
              <p className={styles.note}>
                <a href={guideLinks.size.href} className={styles.standaloneLink}>
                  {guideLinks.size.label}
                </a>
              </p>
            )}
          </Field>
        )}

        <section className={styles.summary} aria-labelledby="summary-title">
          <h2 id="summary-title" className={styles.summaryTitle}>
            {t.summary}
          </h2>
          <dl className={styles.summaryList}>
            <div>
              <dt>{t.composition}</dt>
              <dd>{composition.name[locale]}</dd>
            </div>
            <div>
              <dt>{t.metal}</dt>
              <dd>{metal.name[locale]}</dd>
            </div>
            {!reference && (
              <>
                <div>
                  <dt>{t.stones}</dt>
                  <dd>
                    {stones.map((g) => (
                      <span key={g.shape} className={styles.stoneLine}>
                        {stoneLine(g)}
                      </span>
                    ))}
                  </dd>
                </div>
                <div>
                  <dt>{t.origin}</dt>
                  <dd>{t.origins[state.diamondOrigin]}</dd>
                </div>
                <div>
                  <dt>{t.weight}</dt>
                  <dd>{t.weightValue(formatNumber(locale, weight, 1))}</dd>
                </div>
              </>
            )}
            <div>
              <dt>{t.delay}</dt>
              <dd>{t.delayValue}</dd>
            </div>
            <div className={styles.priceRow}>
              <dt>{t.price}</dt>
              <dd>{t.priceOnQuote}</dd>
            </div>
          </dl>
          {!reference && <p className={styles.note}>{t.weightNote}</p>}
          <p className={styles.note}>{t.priceNote}</p>
          {/* Conditions générales de vente au moment du devis (remarque d'Alexandre, 7/12 : « plus visibles »). Pas dans la préversion. */}
          {quoteEnabled && (
            <p className={styles.termsNote}>
              {t.configTermsNote}{' '}
              <a href={termsPath(locale)} className={styles.standaloneLink}>
                {t.navTerms}
              </a>
            </p>
          )}
          {quoteEnabled ? (
            <button
              type="button"
              className={styles.primary}
              aria-expanded={quoteOpen}
              aria-controls="quote-form"
              onClick={() => setQuoteOpen(true)}
            >
              {t.requestQuote}
            </button>
          ) : (
            <>
              <button type="button" className={styles.primary} disabled aria-describedby="quote-site-only">
                {t.requestQuote}
              </button>
              <p id="quote-site-only" className={styles.note}>
                {t.requestQuoteSiteOnly}
              </p>
            </>
          )}
          <div className={styles.summaryActions}>
            <button type="button" className={styles.textButton} onClick={share}>
              {t.share}
            </button>
            <button type="button" className={styles.textButton} onClick={reset}>
              {t.reset}
            </button>
          </div>
          {/* Région annoncée poliment (pas `role=status` : réservé ici à l'indicateur de chargement de la 3D). */}
          <p aria-live="polite" className={styles.note}>
            {shared.status === 'copied' && t.shareCopied}
          </p>
          {shared.status === 'fallback' && (
            <p className={styles.note}>
              <label htmlFor="share-link">{t.shareFallback}</label>
              <input
                id="share-link"
                className={styles.shareLink}
                type="text"
                readOnly
                dir="ltr"
                value={shared.link}
                onFocus={(e) => e.currentTarget.select()}
                autoFocus
              />
            </p>
          )}
        </section>

        {quoteEnabled && (
          <div id="quote-form">
            {quoteOpen && (
              <QuoteForm
                modelId={modelId}
                locale={locale}
                state={state}
                t={t.quote}
                suggestedMessage={requestMessage}
                emailEnabled={emailQuotes}
                scrollRequest={requestCount}
                onClose={() => {
                  setQuoteOpen(false);
                  setRequest({});
                }}
              />
            )}
          </div>
        )}

        <details className={styles.details}>
          <summary>{t.technical}</summary>
          <dl className={styles.techList}>
            {stones.map((g) => (
              <div key={g.shape}>
                <dt>
                  {t.shapes[g.shape as keyof typeof t.shapes]} · {t.stonesCount(g.count)}
                </dt>
                <dd>{t.caratEstimate(formatNumber(locale, g.caratEstimate, 3))}</dd>
              </div>
            ))}
            <div>
              <dt>{t.sourceFile}</dt>
              <dd>
                {model.geometry.source.file} · {model.geometry.source.application}
              </dd>
            </div>
            {!reference && (
            <div>
              <dt>{t.webModel}</dt>
              <dd>
                {t.webModelDetail(
                  formatNumber(locale, model.asset.glbBytes / 1024, 0),
                  formatNumber(locale, model.asset.trianglesWeb, 0),
                  formatNumber(locale, model.asset.maxDeviationMm, 3),
                )}
              </dd>
            </div>
            )}
          </dl>
          <p className={styles.note}>{t.caratNote}</p>
        </details>
      </div>
      {/* Comparaison des styles de boutons avec l'atelier : barre fixe, seulement si l'adresse porte `boutons`. */}
      {compare && (
        <div className={styles.styleBar} role="group" aria-label={t.buttonStyles.label}>
          {/* Décoratif : le groupe porte déjà ce libellé, et le bouton enfoncé dit le style en cours. */}
          <span className={styles.styleBarLabel} aria-hidden="true">
            <span>{t.buttonStyles.label}</span>
            <b className={styles.styleBarName}>{t.buttonStyles.names[buttons]}</b>
          </span>
          <div className={styles.styleBarButtons}>
            {BUTTON_STYLES.map((n) => (
              <button key={n} type="button" aria-pressed={buttons === n} aria-label={`${n} · ${t.buttonStyles.names[n]}`} onClick={() => pickButtons(n)}>
                {n}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function Field({ title, aside, children }: { title: string; aside?: string; children: ReactNode }) {
  return (
    <section className={styles.field}>
      {/* Espace entre les deux parties : sans lui, le nom du titre colle les mots (« MétalOr jaune »). */}
      <h2 className={styles.fieldTitle}>
        <span>{title}</span> {aside && <span className={styles.fieldAside}>{aside}</span>}
      </h2>
      {children}
    </section>
  );
}

export function Choices<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  /** `sub` : précision sous le libellé (poinçon d'un titre). `icon` : pictogramme décoratif placé avant le libellé. */
  options: { id: T; label: string; sub?: string; icon?: ReactNode }[];
  value: T;
  onChange: (id: T) => void;
}) {
  return (
    <div className={styles.choices} role="radiogroup" aria-label={label} onKeyDown={radioKeys}>
      {options.map((o, i) => (
        <button
          key={o.id}
          type="button"
          role="radio"
          aria-checked={value === o.id}
          tabIndex={radioTabIndex(value === o.id, i, options.some((x) => x.id === value))}
          className={styles.choice}
          onClick={() => onChange(o.id)}
        >
          {o.icon}
          <span className={styles.choiceText}>
            <span>{o.label}</span>
            {o.sub && <span className={styles.choiceSub}>{o.sub}</span>}
          </span>
        </button>
      ))}
    </div>
  );
}

/**
 * Choix non modélisés (formes, pierres) : plaques au cadre léger, marquées « sur demande », qui ouvrent le devis avec un message pré-rempli.
 * Ce ne sont pas des options du configurateur (la 3D ne change pas) : un groupe de boutons, pas un groupe radio.
 */
export function OnRequest<T extends string>({
  id,
  title,
  note,
  tag,
  enabled,
  controls = 'quote-form',
  options,
  onPick,
}: {
  id: string;
  title: string;
  note: string;
  tag: string;
  /** Faux dans la préversion autonome : pas de devis, boutons inactifs. */
  enabled: boolean;
  /** Identifiant de la zone ouverte par les boutons (le formulaire de devis) ; `null` s'il n'y en a pas dans la page. */
  controls?: string | null;
  options: { id: T; label: string; icon?: ReactNode }[];
  onPick: (id: T) => void;
}) {
  return (
    <div className={styles.onRequest}>
      <p className={styles.onRequestTitle} id={id}>
        {title}
      </p>
      <div className={styles.requestGrid} role="group" aria-labelledby={id}>
        {options.map((o) => (
          <button
            key={o.id}
            type="button"
            className={styles.choiceOnRequest}
            disabled={!enabled}
            aria-controls={enabled && controls ? controls : undefined}
            onClick={() => onPick(o.id)}
          >
            {o.icon}
            <span>{o.label}</span>
            <span className={styles.onRequestTag}>{tag}</span>
          </button>
        ))}
      </div>
      <p className={styles.note}>{note}</p>
    </div>
  );
}

export function Loader({ label, overPoster }: { label: string; overPoster: boolean }) {
  const { progress } = useProgress();
  return (
    // Sur l'image fixe, l'indicateur se place en haut de la scène pour ne pas couvrir la bague.
    <div className={styles.loader} data-over-poster={overPoster} role="status" aria-live="polite">
      <span className={styles.loaderLabel}>{label}</span>
      <span className={styles.loaderTrack}>
        <span className={styles.loaderBar} style={{ transform: `scaleX(${Math.max(progress, 4) / 100})` }} />
      </span>
    </div>
  );
}

/** Mention et crédit d'un modèle de référence (attribution exigée par CC-BY 4.0 : titre, auteur, licence, source, modifications). */
function ReferenceCredit({ model, locale }: { model: ModelDefinition; locale: Locale }) {
  const t = DICTIONARIES[locale].reference;
  const c = model.credit!;
  const licenseUrl = c.license === 'CC0-1.0' ? 'https://creativecommons.org/publicdomain/zero/1.0/' : 'https://creativecommons.org/licenses/by/4.0/';
  return (
    <div className={styles.referenceCredit} data-testid="family-mention">
      <p>{isGeneratedReference(model.id) ? t.mentionGenerated : t.mention}</p>
      <p data-testid="reference-credit">
        {t.credit(c.title, c.author)} · {t.license}{' '}
        <a href={licenseUrl} rel="license noopener" target="_blank" dir="ltr">
          {c.license === 'CC0-1.0' ? 'CC0 1.0' : 'CC BY 4.0'}
        </a>{' '}
        ·{' '}
        <a href={c.url} rel="noopener" target="_blank" dir="ltr">
          {t.source}
        </a>
        . {c.changes[locale]}
      </p>
    </div>
  );
}

/**
 * Bibliothèque des modèles de référence, rangée par catégorie puis par nom : liens simples, comme le choix des modèles de
 * l'atelier. Toujours repliée à l'arrivée : ouverte, ses 89 liens repoussaient le titre et les choix sous l'écran.
 */
function ReferenceLibrary({ locale, current }: { locale: Locale; current: string }) {
  const t = DICTIONARIES[locale].reference;
  // Les autres nombres de diamants d'un modèle ne sont pas listés : on les choisit sur sa page.
  const all = listReferenceModels().filter((m) => !isReferenceVariant(m.id));
  const groups = (Object.keys(REFERENCE_COLLECTIONS) as (keyof typeof REFERENCE_COLLECTIONS)[])
    .map((col) => ({
      col,
      models: [
        ...(REFERENCE_COLLECTIONS[col].workshop ?? []).map((id) => getConfiguratorModel(id)).filter((m) => m !== undefined),
        ...all.filter((m) => referenceCollection(m.id) === col).toSorted((a, b) => a.name[locale].localeCompare(b.name[locale], locale, { numeric: true })),
      ],
    }))
    .filter((g) => g.models.length);
  if (!all.length) return null;
  return (
    <details className={styles.referenceLibrary} data-testid="reference-library">
      <summary>
        {t.library} ({groups.reduce((n, g) => n + g.models.length, 0)})
      </summary>
      <p className={styles.note}>{t.libraryNote}</p>
      {groups.map((g) => (
        <nav key={g.col} className={styles.models} aria-label={`${t.library} · ${REFERENCE_COLLECTIONS[g.col].name[locale]}`}>
          <h2 className={styles.referenceGroup}>{REFERENCE_COLLECTIONS[g.col].name[locale]}</h2>
          {g.models.map((m) => (
            <a key={m.id} href={configuratorPath(locale, m.id)} aria-current={m.id === current ? 'page' : undefined}>
              {m.name[locale]}
            </a>
          ))}
        </nav>
      ))}
    </details>
  );
}
