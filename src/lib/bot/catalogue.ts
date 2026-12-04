import { STONE_SIZES } from '../../config/stones';
import { METALS } from '../../config/metals';
import { DICTIONARIES } from '../../i18n/dictionaries';
import { LOCALES, type Locale, type ModelDefinition } from '../configurator/schema';
import type { LibraryModelDefinition } from '../library/schema';
import { SLOT_PARAM, defaultState } from '../configurator/logic';
import { band, bandOptions, head, headOptions, libraryDefault, sizeOptions } from '../configurator/library';
import { type AnyModel, PREVIEW_DIR, PREVIEW_SEGMENT, configKey, isLibrary } from '../configurator/share';
import { CONFIGURATOR_SEGMENT } from '../routes';

/*
 * Catalogue lu par le bot, GET /catalogue/v1.json (cahier du configurateur, BOT-01, BOT-08). Fichier statique, fabriqué à la
 * construction du site. Les noms de champs ne changent plus : une évolution ajoute des champs, une rupture passe par v2.
 * Adresses relatives au site (le bot les complète avec l'adresse d'où il a lu le catalogue).
 */

const names = <T extends Record<Locale, string>>(n: T) => Object.fromEntries(LOCALES.map((l) => [l, n[l]])) as Record<Locale, string>;
const byLocale = (f: (l: Locale) => string) => Object.fromEntries(LOCALES.map((l) => [l, f(l)])) as Record<Locale, string>;

function libraryEntry(m: LibraryModelDefinition) {
  const d = libraryDefault(m);
  const hasHead = m.assembly.heads.options.length > 0;
  return {
    id: m.id,
    family: 'assembled',
    status: m.status,
    workshopValidated: m.workshopValidated,
    category: m.category,
    name: names(m.name),
    description: names(m.description),
    keyOrder: [...(hasHead ? ['band', 'head', 'stone-size'] : ['band']), 'metal', ...(m.diamondOrigins ? ['origin'] : [])],
    visualKeyOrder: hasHead ? ['band', 'head', 'stone-size', 'metal'] : ['band', 'metal'],
    defaults: { ...d, key: configKey(m, d) },
    options: {
      band: bandOptions(m).map((id) => ({ id, name: names(band(id)!.name), nominalWidthMm: band(id)!.nominalWidthMm ?? null })),
      head: headOptions(m).map((id) => {
        const h = head(id)!;
        return { id, shape: h.shape, name: names(h.name), stoneSizes: sizeOptions(h), defaultStoneSize: h.sizes.default };
      }),
      metal: m.metals.options,
      origin: m.diamondOrigins?.options ?? [],
    },
    onRequest: { shapes: m.shapesOnRequest, stones: m.stonesOnRequest },
  };
}

function workshopEntry(m: ModelDefinition) {
  const d = defaultState(m);
  return {
    id: m.id,
    family: 'workshop',
    status: m.status,
    workshopValidated: m.workshopValidated,
    category: m.category,
    name: names(m.name),
    description: names(m.description),
    keyOrder: ['composition', 'metal', 'origin', ...m.stoneSlots.map((s) => `${SLOT_PARAM}${s.id}`)],
    visualKeyOrder: ['composition', 'metal', ...m.stoneSlots.map((s) => `${SLOT_PARAM}${s.id}`)],
    defaults: { ...d, key: configKey(m, d) },
    options: {
      composition: m.compositions.map((c) => ({ id: c.id, name: names(c.name) })),
      metal: m.metals.options,
      origin: m.diamondOrigins.options,
      stones: m.stoneSlots.map((s) => ({ param: `${SLOT_PARAM}${s.id}`, name: names(s.name), variants: s.variants.map((v) => ({ id: v.id, name: names(v.name) })) })),
    },
  };
}

export function buildCatalogue(models: AnyModel[]) {
  const sizes = new Set(models.filter(isLibrary).flatMap((m) => headOptions(m).flatMap((id) => sizeOptions(head(id)!))));
  return {
    version: 1,
    api: '/api/apercu',
    urlTemplates: {
      image: `${PREVIEW_DIR}/{model}/{visualKey}.jpg`,
      page: byLocale((l) => `/${l}/${PREVIEW_SEGMENT[l]}/{model}/{key}`),
      configurator: byLocale((l) => `/${l}/${CONFIGURATOR_SEGMENT[l]}/{model}`),
    },
    keySeparator: '_',
    models: models.map((m) => (isLibrary(m) ? libraryEntry(m) : workshopEntry(m))),
    stoneSizes: [...sizes].map((id) => {
      const s = STONE_SIZES[id];
      return {
        id,
        shape: s.shape,
        lengthMm: s.lengthMm,
        widthMm: s.widthMm,
        nominalCarat: s.nominalCarat ? { value: s.nominalCarat.value, provisional: s.nominalCarat.provisional, confirmedByWorkshop: s.nominalCarat.confirmedByWorkshop } : null,
      };
    }),
    metals: Object.fromEntries(Object.entries(METALS).map(([id, m]) => [id, names(m.name)])),
    origins: Object.fromEntries((['natural', 'lab-grown'] as const).map((o) => [o, byLocale((l) => DICTIONARIES[l].origins[o])])),
    /** Mentions de la section 16, à joindre à toute image : `workshop` (TXT-01), `assembled` (TXT-02). */
    mentions: { workshop: byLocale((l) => DICTIONARIES[l].library.workshopMention), assembled: byLocale((l) => DICTIONARIES[l].library.libraryMention) },
  };
}
