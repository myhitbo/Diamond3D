import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import SiteHeader, { MAIN_ID } from '@/components/site/SiteHeader';
import { LIBRARY_ENABLED } from '@/config/library';
import { PREVIEW_TEMPLATE } from '@/config/previews';
import { DICTIONARIES } from '@/i18n/dictionaries';
import { LOCALES, type Locale } from '@/lib/configurator/schema';
import {
  type AnyConfig,
  type AnyModel,
  configKey,
  configuratorUrl,
  isLibrary,
  parseKey,
  previewImagePath,
  previewPagePath,
  shareTexts,
  summarize,
} from '@/lib/configurator/share';
import { libraryDefault } from '@/lib/configurator/library';
import { defaultState } from '@/lib/configurator/logic';
import { notFoundMetadata, pageMetadata } from '@/lib/metadata';
import { hasPreviewImage } from '@/lib/previews/available';
import { configuratorPath, languageAlternates } from '@/lib/routes';
import { getAnyModel, listModels } from '@/models';
import styles from './apercu.module.css';

/*
 * Fiche d'aperçu d'une configuration (cahier du configurateur, section 11, IMG-12 à IMG-20) : image, nom du modèle, résumé,
 * mention de la famille, « Voir en 3D et personnaliser » et « Demander un devis ». C'est le lien de « Partager » et du bot.
 * Page statique : la configuration par défaut de chaque modèle est construite avec le site, les autres à la première visite,
 * puis gardées en cache (IMG-13). Aucun moteur 3D, aucun fichier GLB (IMG-16). Jamais indexée (IMG-18).
 * Servie seulement avec l'interrupteur ouvert (SEC-07) : sinon, 404.
 */

type Params = Promise<{ locale: string; modelId: string; key: string }>;

const defaultConfig = (m: AnyModel): AnyConfig => (isLibrary(m) ? libraryDefault(m) : defaultState(m));

export function generateStaticParams() {
  if (!LIBRARY_ENABLED) return [];
  return LOCALES.flatMap((locale) => listModels().map((m) => ({ locale, modelId: m.id, key: configKey(m, defaultConfig(m)) })));
}

function resolve(locale: string, modelId: string, key: string) {
  if (!LIBRARY_ENABLED || !LOCALES.includes(locale as Locale)) return null;
  const model = getAnyModel(modelId);
  const parsed = model ? parseKey(model, decodeURIComponent(key)) : null;
  return model && parsed ? { locale: locale as Locale, model, ...parsed } : null;
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { locale, modelId, key } = await params;
  const r = resolve(locale, modelId, key);
  if (!r) return notFoundMetadata(locale);
  const texts = shareTexts(r.model, r.config, r.locale);
  const internal = `/apercu/${r.model.id}/${configKey(r.model, r.config)}`;
  const { sizePx } = PREVIEW_TEMPLATE;
  return pageMetadata(r.locale, {
    title: texts.title,
    description: texts.description,
    path: previewPagePath(r.locale, r.model, r.config),
    languages: languageAlternates(internal),
    image: hasPreviewImage(r.model, r.config)
      ? { url: previewImagePath(r.model, r.config), width: sizePx, height: sizePx, type: 'image/jpeg', alt: texts.alt }
      : undefined,
    noindex: true,
  });
}

export default async function PreviewPage({ params }: { params: Params }) {
  const { locale: raw, modelId, key } = await params;
  const r = resolve(raw, modelId, key);
  if (!r) notFound();
  const { locale, model, config, complete, retired } = r;
  // Clé plus courte que prévu (ancien lien, ou lien écrit à la main) : vers la clé complète (IMG-19).
  if (!complete) redirect(previewPagePath(locale, model, config));
  const L = DICTIONARIES[locale].library;
  const summary = summarize(model, config, locale);
  const texts = shareTexts(model, config, locale);
  const { sizePx } = PREVIEW_TEMPLATE;
  const withImage = hasPreviewImage(model, config);
  return (
    <>
      <SiteHeader locale={locale} path={`/apercu/${model.id}/${configKey(model, config)}`} />
      <main id={MAIN_ID} className={styles.page}>
        <div className={styles.media}>
          {withImage && (
            // eslint-disable-next-line @next/next/no-img-element -- image déjà au format final (IMG-02) : ni optimiseur ni JavaScript, pour l'afficher au plus vite (2,5 s sur téléphone lent)
            <img className={styles.image} src={previewImagePath(model, config)} width={sizePx} height={sizePx} alt={texts.alt} fetchPriority="high" />
          )}
        </div>
        <div className={styles.body}>
          <p className={styles.eyebrow}>{L.previewTitle}</p>
          <h1 className={styles.title}>{summary.title}</h1>
          {retired.length > 0 && (
            <p className={styles.notice} role="status" data-testid="retired-notice">
              {L.retired}
            </p>
          )}
          <ul className={styles.lines} data-testid="preview-summary">
            {summary.lines.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
          <p className={styles.mention} data-testid="family-mention">
            {summary.mention}
          </p>
          <div className={styles.actions}>
            {retired.length > 0 ? (
              <a className={`${styles.button} ${styles.primary}`} href={configuratorPath(locale, model.id)}>
                {L.retiredBack}
              </a>
            ) : (
              <>
                <a className={`${styles.button} ${styles.primary}`} href={configuratorUrl(locale, model, config)}>
                  {L.viewIn3d}
                </a>
                <a className={styles.button} href={configuratorUrl(locale, model, config, { quote: true })}>
                  {L.requestQuote}
                </a>
              </>
            )}
          </div>
        </div>
      </main>
    </>
  );
}
