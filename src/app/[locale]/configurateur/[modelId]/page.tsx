import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Configurator from '@/components/configurator/Configurator';
import LibraryConfigurator from '@/components/configurator/LibraryConfigurator';
import SiteHeader, { MAIN_ID } from '@/components/site/SiteHeader';
import { LOCALES, type Locale } from '@/lib/configurator/schema';
import { notFoundMetadata, pageMetadata } from '@/lib/metadata';
import { mailerStatus } from '@/lib/quote/mailer';
import { configuratorPath, languageAlternates } from '@/lib/routes';
import { getQuotableModel, listModels, listReferenceModels } from '@/models';

type Params = Promise<{ locale: string; modelId: string }>;

export function generateStaticParams() {
  return LOCALES.flatMap((locale) => [...listModels(), ...listReferenceModels()].map((m) => ({ locale, modelId: m.id })));
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { locale, modelId } = await params;
  const model = getQuotableModel(modelId);
  if (!model || !LOCALES.includes(locale as Locale)) return notFoundMetadata(locale);
  return pageMetadata(locale as Locale, {
    title: model.name[locale as Locale],
    description: model.description[locale as Locale],
    path: configuratorPath(locale as Locale, modelId),
    languages: languageAlternates(`/configurateur/${modelId}`),
  });
}

export default async function Page({ params }: { params: Params }) {
  const { locale, modelId } = await params;
  const model = getQuotableModel(modelId);
  if (!model || !LOCALES.includes(locale as Locale)) notFound();
  return (
    <>
      <SiteHeader locale={locale as Locale} path={`/configurateur/${modelId}`} />
      <main id={MAIN_ID}>
        {/* Sans boîte e-mail branchée (état lu à la construction du site), le devis ne propose que WhatsApp. */}
        {/* Famille du modèle (R-02) : bague d'atelier ou bague assemblée ; même page, même mise en page (EF-01). */}
        {model.source === 'library' ? (
          <LibraryConfigurator modelId={modelId} locale={locale as Locale} emailQuotes={mailerStatus() !== 'unconfigured'} />
        ) : (
          <Configurator modelId={modelId} locale={locale as Locale} emailQuotes={mailerStatus() !== 'unconfigured'} />
        )}
      </main>
    </>
  );
}
