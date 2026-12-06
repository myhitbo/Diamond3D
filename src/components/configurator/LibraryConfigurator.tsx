'use client';

import dynamic from 'next/dynamic';
import { COLOR_STONES, isColorStone, type ColorStone } from '@/config/colorStones';
import { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react';
import { listModels, getLibraryModel } from '@/models';
import { METALS } from '@/config/metals';
import { STONE_SIZES } from '@/config/stones';
import { DICTIONARIES, formatNumber } from '@/i18n/dictionaries';
import { configuratorPath } from '@/lib/routes';
import { assembleLibrary, libraryFraming, type ScenePiece } from '@/lib/configurator/assembly';
import type { Locale, MetalId } from '@/lib/configurator/schema';
import type { LibraryConfig, LibraryModelDefinition, LibraryShape } from '@/lib/library/schema';
import {
  band,
  bandOptions,
  changeBand,
  changeHead,
  changeMetal,
  changeOrigin,
  changeShape,
  changeSize,
  hasLibraryParams,
  head,
  headOptions,
  libraryDefault,
  libraryFromParams,
  libraryRequestMessage,
  libraryToParams,
  sameConfig,
  shapeOptions,
  sizeOptions,
} from '@/lib/configurator/library';
import { POSTER_DIR } from '@/lib/configurator/logic';
import { caratText, previewImagePath, shareLink, stoneSizeLabel, stoneSizeText } from '@/lib/configurator/share';
import type { Quality, ViewName } from './Viewer';
import { initProbe, setProbe } from './debugProbe';
import { GemIcon, ShapeIcon, type IconShape } from './ChoiceIcons';
import DiagnosticPanel from './DiagnosticPanel';
import QuoteForm from './QuoteForm';
import { BUTTON_STYLES, Choices, DEFAULT_BUTTON_STYLE, Field, HALLMARK, Loader, OnRequest, gemAttribute, hasWebGL, radioKeys, radioTabIndex, replaceUrl, type ButtonStyle } from './Configurator';
import styles from './Configurator.module.css';

const Viewer = dynamic(() => import('./Viewer'), { ssr: false });

type Action =
  | { type: 'set'; config: LibraryConfig }
  | { type: 'reset' }
  | { type: 'shape'; shape: LibraryShape }
  | { type: 'size'; size: string }
  | { type: 'head'; head: string }
  | { type: 'band'; band: string }
  | { type: 'metal'; metal: MetalId }
  | { type: 'origin'; origin: 'natural' | 'lab-grown' };

/** Règles T-1 à T-5 (section 6), toutes dans `src/lib/configurator/library.ts`. */
function reducer(m: LibraryModelDefinition) {
  return (c: LibraryConfig, a: Action): LibraryConfig => {
    switch (a.type) {
      case 'set':
        return a.config;
      case 'reset':
        return libraryDefault(m);
      case 'shape':
        return changeShape(m, c, a.shape);
      case 'size':
        return changeSize(m, c, a.size);
      case 'head':
        return changeHead(m, c, a.head);
      case 'band':
        return changeBand(m, c, a.band);
      case 'metal':
        return changeMetal(m, c, a.metal);
      case 'origin':
        return changeOrigin(m, c, a.origin);
    }
  };
}

const ICON_SHAPES: readonly string[] = ['round', 'oval', 'pear', 'emerald', 'princess', 'marquise', 'heart'];
const iconShape = (s: LibraryShape): IconShape => (ICON_SHAPES.includes(s) ? (s as IconShape) : 'unknown');
const isButtonStyle = (v: string | null): v is ButtonStyle => BUTTON_STYLES.includes(v as ButtonStyle);
const families = (m: LibraryModelDefinition) => [...new Set(m.metals.options.map((id) => METALS[id].family))];
const titres = (m: LibraryModelDefinition, family: string) => m.metals.options.filter((id) => METALS[id].family === family).map((id) => METALS[id].titre);
const pickMetal = (m: LibraryModelDefinition, family: string, titre: string) =>
  m.metals.options.find((id) => METALS[id].family === family && METALS[id].titre === titre) ?? m.metals.options.find((id) => METALS[id].family === family)!;

/**
 * Configurateur d'une bague assemblée (cahier du configurateur, sections 6, 7 et 12). Même mise en page, mêmes composants de
 * choix, même afficheur que les bagues d'atelier (`Configurator.tsx`) ; seuls les groupes et le moteur changent : la 3D est la
 * liste de pièces de `assembleLibrary` (ET-03), l'adresse porte `band`, `head`, `stone-size`, `metal` et `origin` (EF-09).
 */
export default function LibraryConfigurator({
  modelId,
  locale,
  quoteEnabled = true,
  emailQuotes = true,
  diagnostic = false,
}: {
  modelId: string;
  locale: Locale;
  quoteEnabled?: boolean;
  emailQuotes?: boolean;
  diagnostic?: boolean;
}) {
  const model = getLibraryModel(modelId)!;
  const t = DICTIONARIES[locale];
  const L = t.library;
  const otherModels = quoteEnabled && !diagnostic && listModels().length > 1 ? listModels() : null;
  const [config, dispatch] = useReducer(reducer(model), model, libraryDefault);
  const [view, setView] = useState<{ name: ViewName; nonce: number }>({ name: 'hero', nonce: 0 });
  const [ready, setReady] = useState(false);
  const [posterFailed, setPosterFailed] = useState(false);
  const [previewFailed, setPreviewFailed] = useState(false);
  const [bare, setBare] = useState(false);
  const [webgl, setWebgl] = useState<boolean | null>(null);
  const [quality, setQuality] = useState<Quality>('high');
  const [debug, setDebug] = useState(false);
  const [quoteOpen, setQuoteOpen] = useState(false);
  const [request, setRequest] = useState<{ shape?: string; stone?: string }>({});
  const [colorStone, setColorStone] = useState<ColorStone | null>(null);
  const [requestCount, setRequestCount] = useState(0);
  const [shared, setShared] = useState<{ status: 'idle' | 'copied' | 'fallback'; link: string }>({ status: 'idle', link: '' });
  const [buttons, setButtons] = useState<ButtonStyle>(DEFAULT_BUTTON_STYLE);
  /** Chargement d'un élément, l'ancienne bague restant à l'écran (EF-04, ACC-03). */
  const [pending, setPending] = useState(false);
  /** Échec du chargement d'un élément (EF-06) : la bague et le choix précédents restent ; « Réessayer » rejoue le choix. */
  const [failure, setFailure] = useState<{ retry: () => void; wanted: LibraryConfig } | null>(null);
  const [announce, setAnnounce] = useState('');
  /** Dernière configuration entièrement affichée : on y revient si un élément ne se charge pas. */
  const shownConfig = useRef<LibraryConfig>(config);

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
    if (isButtonStyle(wanted)) setButtons(wanted);
    // Lien partagé (T-4) : chaque valeur inconnue ou retirée est remplacée par la valeur par défaut, une à une.
    if (hasLibraryParams(q)) dispatch({ type: 'set', config: libraryFromParams(model, q) });
    // Arrivée depuis la fiche par « Demander un devis » (IMG-15) : formulaire ouvert.
    if (q.get('devis') === '1') setQuoteOpen(true);
    setWebgl(hasWebGL());
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [diagnostic, model]);

  // L'adresse suit la configuration (EF-09), par `replaceUrl` seulement ; elle reste nue tant que rien n'a changé.
  const urlWritten = useRef(false);
  useEffect(() => {
    try {
      const u = new URL(window.location.href);
      if (!urlWritten.current && sameConfig(config, libraryDefault(model))) {
        if (!hasLibraryParams(u.searchParams)) return;
        // Arrivée par un lien : attendre que la configuration lue soit appliquée, pour ne jamais écrire celle par défaut.
        if (!sameConfig(libraryFromParams(model, u.searchParams), config)) return;
      }
      urlWritten.current = true;
      for (const [k, v] of libraryToParams(config)) u.searchParams.set(k, v);
      replaceUrl(u.href);
    } catch {
      // Page sans historique modifiable : rien à faire.
    }
  }, [model, config]);

  useEffect(() => {
    if (debug) setProbe({ quality });
  }, [debug, quality]);
  useEffect(() => {
    if (debug) setProbe({ apply: (query: string) => dispatch({ type: 'set', config: libraryFromParams(model, new URLSearchParams(query)) }) });
  }, [debug, model]);

  // Dépendances primitives (identifiant du modèle) : le modèle est une donnée figée du registre.
  const scene = useMemo(() => assembleLibrary(getLibraryModel(modelId)!, config), [modelId, config]);
  // Cadrage calculé une fois par modèle, sur sa plus grande combinaison (EF-07).
  const framing = useMemo(() => libraryFraming(getLibraryModel(modelId)!), [modelId]);
  const metal = METALS[config.metal];
  const h = config.head ? head(config.head) : undefined;
  const b = band(config.band)!;
  const size = config.stoneSize ? STONE_SIZES[config.stoneSize] : undefined;
  const shapes = shapeOptions(model);
  const headsForShape = h ? headOptions(model).filter((id) => head(id)!.shape === h.shape) : [];
  const sizes = h ? sizeOptions(h) : [];
  const bands = bandOptions(model);

  // Image fixe pendant le chargement : celle de la configuration par défaut dans le métal choisi, seulement si la configuration
  // n'en diffère que par le métal (comme les bagues d'atelier). Sans WebGL : l'image d'aperçu de la configuration choisie (EF-13).
  const d = libraryDefault(model);
  const atDefaultButMetal = config.band === d.band && config.head === d.head && config.stoneSize === d.stoneSize;
  const poster =
    webgl === false
      ? previewFailed
        ? null
        : previewImagePath(model, config)
      : !posterFailed && webgl && !ready && atDefaultButMetal
        ? `${POSTER_DIR}/${model.id}-${config.metal}.webp`
        : null;

  const onReady = useCallback(() => setReady(true), []);
  const lockQuality = useRef(false);
  const onQualityDrop = useCallback(() => {
    if (!lockQuality.current) setQuality('low');
  }, []);
  // Configuration de chaque liste de pièces passée à l'afficheur : quand il en affiche une, on sait quelle bague est à l'écran.
  // Effet de mise en page : enregistré avant les effets de l'afficheur, qui signalent la liste affichée.
  const sceneConfigs = useRef(new WeakMap<ScenePiece[], LibraryConfig>());
  useLayoutEffect(() => {
    sceneConfigs.current.set(scene, config);
  }, [scene, config]);
  const wasPending = useRef(false);
  const onPending = useCallback(
    (p: boolean) => {
      setPending(p);
      setProbe({ pending: p });
      if (p) {
        wasPending.current = true;
        setAnnounce(L.elementLoading);
      }
    },
    [L.elementLoading],
  );
  // Une bague entière est à l'écran : on la retient (EF-06) et on annonce la fin d'un chargement (ACC-03).
  const onShown = useCallback(
    (p: ScenePiece[]) => {
      const c = sceneConfigs.current.get(p);
      if (c) shownConfig.current = c;
      if (wasPending.current) {
        wasPending.current = false;
        setAnnounce(L.elementLoaded);
      }
    },
    [L.elementLoaded],
  );
  const onElementError = useCallback(
    (retry: () => void) => {
      setFailure({ retry, wanted: config });
      setAnnounce(L.elementError);
      dispatch({ type: 'set', config: shownConfig.current });
    },
    [config, L.elementError],
  );
  const retryElement = () => {
    if (!failure) return;
    failure.retry();
    dispatch({ type: 'set', config: failure.wanted });
    setFailure(null);
  };
  const change = (a: Action) => {
    setFailure(null);
    dispatch(a);
  };

  const shapeName = (s: string) => t.shapes[s as keyof typeof t.shapes] ?? s;
  // Équivalent textuel de la vue 3D (ACC-02) : forme, taille, serti, anneau, métal, origine.
  const viewerDescription = [
    `${model.name[locale]}.`,
    h && size ? `${L.stoneShape}${t.colon}${shapeName(h.shape)}. ${L.stoneSize}${t.colon}${stoneSizeLabel(size, locale)}.` : '',
    h ? `${L.head}${t.colon}${h.name[locale]}.` : '',
    `${L.band}${t.colon}${b.name[locale]}.`,
    `${L.metal}${t.colon}${metal.name[locale]}.`,
    config.origin ? `${L.origin}${t.colon}${t.origins[config.origin]}.` : '',
  ]
    .filter(Boolean)
    .join(' ');

  const share = async () => {
    const link = shareLink(locale, model, config, window.location.href);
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
    change({ type: 'reset' });
    setView((v) => ({ name: 'hero', nonce: v.nonce + 1 }));
  };
  const ask = (r: { shape?: string; stone?: string }) => {
    setRequest((x) => ({ ...x, ...r }));
    setRequestCount((n) => n + 1);
    setQuoteOpen(true);
  };
  const widthText = b.nominalWidthMm ? `${formatNumber(locale, b.nominalWidthMm, 1)} ${t.mm}` : null;

  return (
    <div className={styles.shell} data-buttons={buttons} data-gem={gemAttribute(buttons)} data-family="library">
      <section className={styles.stage} aria-label={model.name[locale]}>
        {/* Cadre de la 3D et de l'image fixe : sur téléphone, il s'arrête au-dessus des boutons de vue, qui ne cachent plus la bague. */}
        <div className={styles.frame}>
        {poster && (
          // eslint-disable-next-line @next/next/no-img-element -- image déjà optimisée, servie telle quelle
          <img
            className={styles.poster}
            src={poster}
            alt={webgl === false ? L.previewImageAlt(model.name[locale], viewerDescription) : ''}
            aria-hidden={webgl === false ? undefined : true}
            data-testid="poster"
            fetchPriority="high"
            decoding="async"
            onError={() => (webgl === false ? setPreviewFailed(true) : setPosterFailed(true))}
          />
        )}
        {webgl === false ? (
          <p className={styles.notice} data-over-poster={!!poster}>
            {t.noWebgl}
          </p>
        ) : webgl ? (
          <Viewer
            pieces={scene}
            centerMm={framing.centerMm}
            metal={metal.render}
            centerGem={colorStone ? COLOR_STONES[colorStone] : undefined}
            view={view}
            quality={quality}
            debug={debug}
            label={t.canvasLabel}
            describedBy="viewer-description viewer-keys"
            className={styles.canvas}
            radiusMm={framing.radiusMm}
            shadowYMm={framing.shadowYMm}
            onReady={onReady}
            onQualityDrop={onQualityDrop}
            onPending={onPending}
            onShown={onShown}
            onElementError={onElementError}
            floor={!bare}
            errorFallback={(retry) => (
              <div className={styles.notice} role="alert">
                <p>{t.loadError}</p>
                <button type="button" className={styles.textButton} onClick={retry}>
                  {t.retry}
                </button>
              </div>
            )}
          />
        ) : null}
        </div>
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
        {/* Chargement d'un élément annoncé sans déplacer le focus (ACC-03). */}
        <p className="visually-hidden" aria-live="polite" data-testid="element-status">
          {announce}
        </p>
        {((!ready && webgl !== false) || pending) && <Loader label={pending ? L.elementLoading : t.loading} overPoster={!!poster || pending} />}
        {failure && (
          <div className={`${styles.elementError} on-noir`} role="alert" data-testid="element-error">
            <p>{L.elementError}</p>
            <button type="button" className={styles.textButton} onClick={retryElement}>
              {t.retry}
            </button>
          </div>
        )}
        <div className={styles.stageBar}>
          {webgl !== false && (
            <div className={styles.views} role="group" aria-label={t.viewsLabel}>
              {(Object.keys(t.views) as ViewName[]).map((v) => (
                <button key={v} type="button" className={styles.viewButton} aria-pressed={view.name === v} onClick={() => setView((x) => ({ name: v, nonce: x.nonce + 1 }))}>
                  {t.views[v]}
                </button>
              ))}
            </div>
          )}
          {webgl !== false && <p className={styles.hint}>{t.hint}</p>}
          {quoteEnabled && (
            <a className={styles.stageQuote} href="#summary-title" data-testid="sticky-quote">
              {t.requestQuote}
            </a>
          )}
          {/* Mention de la famille, sous la 3D (EF-10, TXT-02). */}
          <p className={styles.mention} data-testid="family-mention">
            {L.libraryMention}
          </p>
        </div>
      </section>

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
        <h1 className={styles.title}>{model.name[locale]}</h1>
        <p className={styles.lede}>{model.description[locale]}</p>
        {!model.workshopValidated && <p className={styles.badge}>{t.draftBadge}</p>}

        {/* Ordre des groupes (EF-02) : forme, taille, serti, anneau, métal, origine ; un groupe à un seul choix n'est pas affiché. */}
        {h && shapes.length > 1 && (
          <Field title={L.stoneShape}>
            <Choices
              label={L.stoneShape}
              options={shapes.map((s) => ({ id: s, label: shapeName(s), icon: <ShapeIcon shape={iconShape(s)} className={styles.choiceIcon} /> }))}
              value={h.shape}
              onChange={(shape) => change({ type: 'shape', shape })}
            />
          </Field>
        )}
        {h && sizes.length > 1 && (
          <Field title={L.stoneSize}>
            <Choices
              label={L.stoneSize}
              options={sizes.map((id) => ({ id, label: stoneSizeText(STONE_SIZES[id], locale), sub: caratText(STONE_SIZES[id], locale) ?? undefined }))}
              value={config.stoneSize!}
              onChange={(size) => change({ type: 'size', size })}
            />
            {size?.nominalCarat && (
              <p className={styles.note} data-testid="center-carat">
                {t.nominalCarat(formatNumber(locale, size.nominalCarat.value, 2), size.nominalCarat.confirmedByWorkshop)}
              </p>
            )}
          </Field>
        )}
        {h && headsForShape.length > 1 && (
          <Field title={L.head}>
            <Choices
              label={L.head}
              options={headsForShape.map((id) => ({ id, label: head(id)!.name[locale] }))}
              value={h.id}
              onChange={(id) => change({ type: 'head', head: id })}
            />
          </Field>
        )}
        {h && (model.shapesOnRequest.length > 0 || model.stonesOnRequest.length > 0) && (
          <div className={styles.field}>
            {model.shapesOnRequest.length > 0 && (
              <OnRequest
                id="other-shapes-title"
                title={t.otherShapes}
                note={L.otherShapesNote}
                tag={t.onRequest}
                enabled={quoteEnabled}
                options={model.shapesOnRequest.map((s) => ({ id: s, label: t.shapes[s], icon: <ShapeIcon shape={s} className={styles.requestIcon} /> }))}
                onPick={(shape) => ask({ shape })}
              />
            )}
            {model.stonesOnRequest.length > 0 && (
              <OnRequest
                id="other-stones-title"
                title={t.otherStones}
                note={t.otherStonesNote}
                tag={t.onRequest}
                enabled={quoteEnabled}
                options={model.stonesOnRequest.map((stone) => ({ id: stone, label: t.requestStones[stone], icon: <GemIcon stone={stone} className={styles.requestIcon} /> }))}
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
          </div>
        )}
        {(bands.length > 1 || widthText) && (
          <Field title={L.band}>
            {bands.length > 1 && (
              <Choices label={L.band} options={bands.map((id) => ({ id, label: band(id)!.name[locale] }))} value={config.band} onChange={(id) => change({ type: 'band', band: id })} />
            )}
            {/* Largeur nominale de l'anneau, si sa fiche la déclare ; aucune autre cote (EF-11). */}
            {widthText && (
              <p className={styles.value} data-testid="band-width">
                {L.bandWidth}
                {t.colon}
                {widthText}
              </p>
            )}
          </Field>
        )}

        <Field title={t.metal} aside={metal.name[locale]}>
          <div className={styles.swatches} role="radiogroup" aria-label={t.metal} onKeyDown={radioKeys}>
            {families(model).map((family, i) => {
              const id = pickMetal(model, family, metal.titre);
              return (
                <button
                  key={family}
                  type="button"
                  role="radio"
                  aria-checked={metal.family === family}
                  tabIndex={radioTabIndex(metal.family === family, i, true)}
                  className={styles.swatch}
                  style={{ '--swatch': METALS[id].render.color } as React.CSSProperties}
                  onClick={() => change({ type: 'metal', metal: id })}
                >
                  <span className={styles.swatchBall} aria-hidden="true" />
                  <span className={styles.swatchName}>{t.metalFamilies[family]}</span>
                </button>
              );
            })}
          </div>
          {titres(model, metal.family).length > 1 && (
            <>
              <Choices
                label={t.titre}
                options={titres(model, metal.family).map((ti) => ({ id: ti, label: t.titres[ti], sub: `${HALLMARK[ti]} ‰` }))}
                value={metal.titre}
                onChange={(ti) => change({ type: 'metal', metal: pickMetal(model, metal.family, ti) })}
              />
              <p className={styles.note}>{t.titreNote}</p>
            </>
          )}
          {!model.metals.availabilityConfirmed && <p className={styles.note}>{t.metalAvailabilityNote}</p>}
        </Field>

        {model.diamondOrigins && config.origin && model.diamondOrigins.options.length > 1 && (
          <Field title={t.origin}>
            <Choices
              label={t.origin}
              options={model.diamondOrigins.options.map((o) => ({ id: o, label: t.origins[o] }))}
              value={config.origin}
              onChange={(origin) => change({ type: 'origin', origin })}
            />
            <p className={styles.note}>{t.originNote}</p>
          </Field>
        )}

        <section className={styles.summary} aria-labelledby="summary-title">
          <h2 id="summary-title" className={styles.summaryTitle}>
            {t.summary}
          </h2>
          <dl className={styles.summaryList}>
            <div>
              <dt>{L.band}</dt>
              <dd>
                {b.name[locale]}
                {widthText ? ` · ${widthText}` : ''}
              </dd>
            </div>
            {h && size && (
              <>
                <div>
                  <dt>{L.head}</dt>
                  <dd>{h.name[locale]}</dd>
                </div>
                <div>
                  <dt>{L.centerStone}</dt>
                  <dd>
                    {shapeName(h.shape)} {stoneSizeLabel(size, locale)}
                  </dd>
                </div>
              </>
            )}
            <div>
              <dt>{t.metal}</dt>
              <dd>{metal.name[locale]}</dd>
            </div>
            {config.origin && (
              <div>
                <dt>{t.origin}</dt>
                <dd>{t.origins[config.origin]}</dd>
              </div>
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
          <p className={styles.note}>{t.priceNote}</p>
          {quoteEnabled ? (
            <button type="button" className={styles.primary} aria-expanded={quoteOpen} aria-controls="quote-form" onClick={() => setQuoteOpen(true)}>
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
          <p aria-live="polite" className={styles.note}>
            {shared.status === 'copied' && t.shareCopied}
          </p>
          {shared.status === 'fallback' && (
            <p className={styles.note}>
              <label htmlFor="share-link">{t.shareFallback}</label>
              <input id="share-link" className={styles.shareLink} type="text" readOnly dir="ltr" value={shared.link} onFocus={(e) => e.currentTarget.select()} autoFocus />
            </p>
          )}
        </section>

        {quoteEnabled && (
          <div id="quote-form">
            {quoteOpen && (
              <QuoteForm
                modelId={modelId}
                locale={locale}
                state={config}
                t={t.quote}
                suggestedMessage={libraryRequestMessage(t, config, request)}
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
      </div>
    </div>
  );
}
