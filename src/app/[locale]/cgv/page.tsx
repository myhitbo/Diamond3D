import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import LegalPageView from '@/components/site/LegalPageView';
import SiteHeader from '@/components/site/SiteHeader';
import { TERMS, TERMS_UPDATED } from '@/content/legal';
import { LOCALES, type Locale } from '@/lib/configurator/schema';
import { notFoundMetadata, pageMetadata } from '@/lib/metadata';
import { languageAlternates, termsPath } from '@/lib/routes';

type Params = Promise<{ locale: string }>;

/** Conditions générales de vente : `/fr/cgv`, `/en/terms`, `/he/terms` (adresses traduites, `src/lib/routes.ts`). */
export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { locale } = await params;
  if (!LOCALES.includes(locale as Locale)) return notFoundMetadata(locale);
  const c = TERMS[locale as Locale];
  return pageMetadata(locale as Locale, {
    title: c.title,
    description: c.lede,
    path: termsPath(locale as Locale),
    languages: languageAlternates('/cgv'),
  });
}

export default async function TermsPage({ params }: { params: Params }) {
  const { locale: raw } = await params;
  if (!LOCALES.includes(raw as Locale)) notFound();
  const locale = raw as Locale;
  return (
    <>
      <SiteHeader locale={locale} path="/cgv" />
      <LegalPageView page={TERMS[locale]} locale={locale} updated={TERMS_UPDATED} />
    </>
  );
}
