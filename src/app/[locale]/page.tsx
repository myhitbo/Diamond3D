import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import SiteHeader, { MAIN_ID } from '@/components/site/SiteHeader';
import { METALS } from '@/config/metals';
import { SITE_NAME } from '@/config/site';
import { isGuideLocale } from '@/content/guides/types';
import { HOME, type HomeCard } from '@/content/home';
import { LOCALES, type Locale, type MetalId } from '@/lib/configurator/schema';
import { notFoundMetadata, pageMetadata } from '@/lib/metadata';
import { configuratorPath, homePath, languageAlternates, localizedPath, termsPath } from '@/lib/routes';
import styles from './home.module.css';

type Params = Promise<{ locale: string }>;

/**
 * Images : rendus photoréalistes (Blender Cycles) du modèle de ring-001 avant simplification, avec les retouches web demandées
 * par l'atelier, sur fond transparent. Pas des photos : les légendes le disent. À refaire si le modèle change :
 * `scripts/render/render_ring.py` puis `scripts/render/to-webp.mjs`.
 */
const HERO = { src: '/images/rendus/ring-001-hero-cycles-v4.webp', width: 1600, height: 1280 };
const DETAIL = { src: '/images/rendus/ring-001-marquise-detail-cycles-v2.webp', width: 1440, height: 1040 };
const SOLITAIRE = { src: '/images/rendus/ring-001-solitaire-cycles-v2.webp', width: 1200, height: 1200 };
/**
 * Éclats des diamants du premier écran : centre des pierres de `HERO`, en % de l'image (points les plus clairs et sans couleur
 * de chaque pierre, relevés sur le rendu). À relever de nouveau si le rendu change.
 */
const HERO_SPARKS = [
  { x: 57.1, y: 7.0 },
  { x: 48.4, y: 7.5 },
  { x: 58.1, y: 12.3 },
  { x: 51.0, y: 21.7 },
  { x: 55.2, y: 26.2 },
  { x: 61.0, y: 34.1 },
  { x: 62.3, y: 41.0 },
  { x: 65.2, y: 50.4 },
];

const METAL_RENDERS: { metal: MetalId; src: string }[] = [
  { metal: 'yellow-gold-18k', src: '/images/rendus/ring-001-or-jaune-cycles-v4.webp' },
  { metal: 'white-gold-18k', src: '/images/rendus/ring-001-or-blanc-cycles-v2.webp' },
  { metal: 'rose-gold-18k', src: '/images/rendus/ring-001-or-rose-cycles-v2.webp' },
  { metal: 'platinum-950', src: '/images/rendus/ring-001-platine-cycles-v2.webp' },
];

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { locale } = await params;
  if (!LOCALES.includes(locale as Locale)) return notFoundMetadata(locale);
  const c = HOME[locale as Locale];
  return pageMetadata(locale as Locale, {
    // Onglet : la marque en tête, sans le gabarit « · JR Diamond » du layout. Aperçu partagé : le titre seul, la marque est
    // déjà dans `og:site_name`.
    title: `${SITE_NAME} · ${c.shareTitle}`,
    absoluteTitle: true,
    shareTitle: c.shareTitle,
    description: c.description,
    path: homePath(locale as Locale),
    languages: languageAlternates('/'),
  });
}

function Card({ href, card, index }: { href: string; card: HomeCard; index: number }) {
  return (
    <li>
      {/* Numéro décoratif hors du lien : le nom du lien reste son titre et son texte (WCAG 2.5.3). */}
      <span className={styles.cardNum} aria-hidden="true">
        {String(index).padStart(2, '0')}
      </span>
      <Link href={href} className={styles.card}>
        <span className={styles.cardTitle}>{card.title}</span>
        <span className={styles.cardText}>{card.text}</span>
      </Link>
    </li>
  );
}

/** Titre de section : surtitre décoratif (losange entre deux filets) puis titre. */
function SectionTitle({ id, children, align = 'center' }: { id: string; children: React.ReactNode; align?: 'center' | 'start' }) {
  return (
    <div className={align === 'start' ? `${styles.sectionHead} ${styles.sectionHeadStart}` : styles.sectionHead}>
      <span className={styles.ornament} aria-hidden="true" data-reveal="line" />
      <h2 id={id} className={styles.h2} data-reveal="up">
        {children}
      </h2>
    </div>
  );
}

export default async function HomePage({ params }: { params: Params }) {
  const { locale: raw } = await params;
  if (!LOCALES.includes(raw as Locale)) notFound();
  const locale = raw as Locale;
  const c = HOME[locale];
  const cards = [
    { href: localizedPath(locale, '/transformation'), card: c.more.transformation },
    // Les guides n'existent qu'en français et en anglais.
    ...(isGuideLocale(locale) && c.more.guides ? [{ href: localizedPath(locale, '/guides'), card: c.more.guides }] : []),
    // Conditions générales de vente juste avant les questions fréquentes (remarque d'Alex, 6/12).
    { href: termsPath(locale), card: c.more.terms },
    { href: localizedPath(locale, '/faq'), card: c.more.faq },
  ];
  return (
    <>
      <SiteHeader locale={locale} path="/" />
      <main id={MAIN_ID} className={`${styles.home} vitrine`}>
        {/* ---------- Premier écran ---------- */}
        <section className={`${styles.hero} on-noir`} aria-labelledby="home-title">
          <div className={styles.heroText}>
            <p className={styles.eyebrow}>{c.eyebrow}</p>
            <h1 id="home-title" className={styles.title}>
              {c.title.map((part, i) =>
                i % 2 ? (
                  <em key={i} className="foil">
                    {part}
                  </em>
                ) : (
                  part
                ),
              )}
            </h1>
            <p className={styles.lede}>{c.lede}</p>
            <div className={styles.action}>
              <Link href={configuratorPath(locale)} className={styles.cta}>
                {c.cta}
              </Link>
              <p className={styles.ctaNote}>{c.ctaNote}</p>
            </div>
            <p className={styles.badge}>{c.draft}</p>
          </div>
          <figure className={styles.heroFigure} data-reveal="light">
            <span className={styles.halo} aria-hidden="true" />
            {/* Profondeur : la bague glisse moins vite que la page et s'incline vers la souris ; un éclat de lumière la traverse une
                fois à l'arrivée, puis à chaque survol. */}
            <span className={styles.ringDepth} data-parallax="-0.08">
              <span className={styles.ringTilt} data-tilt>
                <Image src={HERO.src} width={HERO.width} height={HERO.height} alt={c.image.alt} sizes="(max-width: 900px) 100vw, 55vw" priority />
                <span className={styles.sparks} aria-hidden="true">
                  {HERO_SPARKS.map((p, i) => (
                    <span key={i} style={{ left: `${p.x}%`, top: `${p.y}%`, '--k': i } as React.CSSProperties} />
                  ))}
                </span>
              </span>
            </span>
            {/* L'éclat est hors des calques transformés : sa fusion doit voir le fond du premier écran, pas un calque transparent. */}
            <span className={styles.glint} aria-hidden="true" />
          </figure>
          <ul className={styles.facts}>
            {c.heroFacts.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        </section>

        {/* ---------- Comment nous travaillons : gros plan à gauche, étapes à droite ---------- */}
        <section className={styles.method} aria-labelledby="home-points">
          <figure className={`${styles.detail} on-noir`} data-reveal="frame">
            <Image src={DETAIL.src} width={DETAIL.width} height={DETAIL.height} alt={c.detail.alt} sizes="(max-width: 1000px) 100vw, 50vw" />
          </figure>
          <div className={styles.methodText}>
            <SectionTitle id="home-points" align="start">
              {c.pointsTitle}
            </SectionTitle>
            <ol className={styles.points} data-stagger>
              {c.points.map((p, i) => (
                <li key={p.title}>
                  <span className={styles.num} aria-hidden="true">
                    {String(i + 1).padStart(2, '0')}
                  </span>
                  <div>
                    <strong>{p.title}</strong>
                    <span>{p.text}</span>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* ---------- Un modèle, quatre métaux ---------- */}
        <section className={`${styles.metals} on-noir`} aria-labelledby="home-metals">
          <SectionTitle id="home-metals">{c.metalsTitle}</SectionTitle>
          <p className={styles.metalsText}>
            {c.metalsText}
          </p>
          <ul className={styles.gallery} data-stagger>
            {METAL_RENDERS.map(({ metal, src }) => {
              const name = METALS[metal].name[locale];
              return (
                <li key={metal}>
                  <figure>
                    <span className={styles.galleryRing}>
                      <Image src={src} width={900} height={1125} alt={`${c.setName}, ${name}`} sizes="(max-width: 820px) 50vw, 25vw" />
                      <span className={styles.glint} aria-hidden="true" />
                    </span>
                    <figcaption>{name}</figcaption>
                  </figure>
                </li>
              );
            })}
          </ul>
        </section>

        {/* ---------- Métaux et pierres : texte à gauche, solitaire à droite ---------- */}
        <section className={styles.materialsSection} aria-labelledby="home-materials">
          <div className={styles.materialsText}>
            <SectionTitle id="home-materials" align="start">
              {c.materialsTitle}
            </SectionTitle>
            <dl className={styles.materials}>
              {c.materials.map((m) => (
                <div key={m.term}>
                  <dt>{m.term}</dt>
                  <dd>{m.text}</dd>
                </div>
              ))}
            </dl>
          </div>
          {/* Le solitaire s'allume quand il arrive à l'écran, comme la bague du premier écran. */}
          <figure className={`${styles.solitaire} on-noir`} data-reveal="light">
            <Image src={SOLITAIRE.src} width={SOLITAIRE.width} height={SOLITAIRE.height} alt={c.solitaire.alt} sizes="(max-width: 1000px) 100vw, 50vw" />
            <span className={styles.glint} aria-hidden="true" />
          </figure>
        </section>

        {/* ---------- Fabrication en images : une intention, pas un engagement ---------- */}
        <div className={`${styles.quote} on-noir`}>
          <span className={styles.ornament} aria-hidden="true" data-reveal="line" />
          <p className="foil" data-reveal="up">
            {c.making}
          </p>
        </div>

        {/* ---------- Aussi sur le site ---------- */}
        <section className={styles.section} aria-labelledby="home-more">
          <SectionTitle id="home-more">{c.moreTitle}</SectionTitle>
          <ul className={styles.cards}>
            {cards.map((x, i) => (
              <Card key={x.href} href={x.href} card={x.card} index={i + 1} />
            ))}
          </ul>
        </section>

        {/* ---------- Appel final ---------- */}
        <section className={`${styles.final} on-noir`} aria-labelledby="home-final">
          <h2 id="home-final" className={`${styles.finalTitle} foil`} data-reveal="up">
            {c.finalTitle}
          </h2>
          <Link href={configuratorPath(locale)} className={styles.cta}>
            {c.cta}
          </Link>
        </section>
      </main>
    </>
  );
}
