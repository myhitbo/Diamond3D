import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import SiteHeader, { MAIN_ID } from '@/components/site/SiteHeader';
import { DICTIONARIES } from '@/i18n/dictionaries';
import { LOCALES, type Locale } from '@/lib/configurator/schema';
import { LIBRARY_ENABLED } from '@/config/library';
import { listModels } from '@/models';
import { previewImagePath, previewPagePath, summarize, visualKey } from '@/lib/configurator/share';
import { visualCombinationsOf } from '@/lib/previews/combinations';
import prose from '../../prose.module.css';
import styles from './apercus.module.css';

type Params = Promise<{ locale: string }>;

/**
 * Planche de contrôle des images d'aperçu (cahier du configurateur, IMG-08) : toutes les images, classées par modèle, avec leur
 * clé ; Avraham les valide ici. Non indexée, hors menu ; servie seulement avec l'interrupteur ouvert (SEC-07).
 */
export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { locale } = await params;
  const l = LOCALES.includes(locale as Locale) ? (locale as Locale) : 'fr';
  return { title: DICTIONARIES[l].library.sheetTitle, robots: { index: false, follow: false } };
}

export default async function PreviewSheet({ params }: { params: Params }) {
  const { locale: raw } = await params;
  if (!LIBRARY_ENABLED || !LOCALES.includes(raw as Locale)) notFound();
  const locale = raw as Locale;
  const L = DICTIONARIES[locale].library;
  return (
    <>
      <SiteHeader locale={locale} path="/versions/apercus" />
      <main id={MAIN_ID} className={prose.page}>
        <h1 className={prose.title}>{L.sheetTitle}</h1>
        <p className={prose.lede}>{L.sheetIntro}</p>
        {listModels().map((m) => {
          const combos = visualCombinationsOf(m);
          return (
            <section key={m.id} aria-labelledby={`sheet-${m.id}`} className={styles.model}>
              <h2 id={`sheet-${m.id}`}>
                {m.name[locale]} <span className={styles.count}>· {L.sheetCount(combos.length)}</span>
              </h2>
              <ul className={styles.grid}>
                {combos.map((c) => {
                  const key = visualKey(m, c);
                  const s = summarize(m, c, locale);
                  return (
                    <li key={key} className={styles.item}>
                      <a href={previewPagePath(locale, m, c)}>
                        {/* eslint-disable-next-line @next/next/no-img-element -- images déjà au format final, montrées telles quelles */}
                        <img src={previewImagePath(m, c)} alt={L.previewImageAlt(s.title, s.lines.join(', '))} width={1080} height={1080} loading="lazy" decoding="async" />
                      </a>
                      <code dir="ltr">{key}</code>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </main>
    </>
  );
}
