import { describe, expect, it } from 'vitest';
import { apercu, type ApercuError, type ApercuOk } from '@/lib/bot/apercu';
import { buildCatalogue } from '@/lib/bot/catalogue';
import { ALL_LIBRARY_MODELS, MODELS } from '@/models';
import type { AnyModel } from '@/lib/configurator/share';

/** Adresse et catalogue du bot (cahier du configurateur, section 13 ; REC-04 côté logique, sans navigateur). */
const ORIGIN = 'https://exemple.test';
const getModel = (id: string): AnyModel | undefined => MODELS[id] ?? ALL_LIBRARY_MODELS[id];
const call = (q: string) => apercu(new URLSearchParams(q), ORIGIN, getModel);
const ok = (q: string) => {
  const r = call(q);
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  return r.body as ApercuOk;
};
const err = (q: string, status = 400) => {
  const r = call(q);
  expect(r.status, JSON.stringify(r.body)).toBe(status);
  return r.body as ApercuError;
};

describe('GET /api/apercu', () => {
  it('exemple de l’annexe C : poids ajusté à la taille proposée la plus proche (BOT-03, BOT-04)', () => {
    const b = ok('model=lib-solitaire&locale=fr&head=head-round-4&carat=1&metal=white-gold-18k&origin=lab-grown');
    expect(b.adjusted).toEqual({ field: 'carat', requested: 1, stoneSize: '650' });
    expect(b.key).toBe('band-classic-18_head-round-4_650_white-gold-18k_lab-grown');
    expect(b.pageUrl).toBe(`${ORIGIN}/fr/apercu/lib-solitaire/${b.key}`);
    expect(b.imageUrl).toBe(`${ORIGIN}/images/apercus/v1/lib-solitaire/band-classic-18_head-round-4_650_white-gold-18k.jpg`);
    expect(b.configuratorUrl).toMatch(new RegExp(`^${ORIGIN}/fr/configurateur/lib-solitaire\\?band=band-classic-18&head=head-round-4&stone-size=650`));
    expect(b.title).toBe('Solitaire à composer');
    expect(b.lines[0]).toMatch(/^Anneau : /);
    expect(b.mention).toMatch(/^Aperçu 3D d’illustration/);
    expect(b.text).toBe([b.title, ...b.lines, b.mention].join('\n'));
    expect(b.text.length).toBeLessThanOrEqual(900);
  });

  it('choix absents : valeurs par défaut ; clé ; largeur ; anglais et hébreu', () => {
    expect(ok('model=lib-solitaire&locale=fr').key).toBe('band-classic-18_head-round-4_650_yellow-gold-14k_natural');
    expect(ok('model=lib-solitaire&locale=en&key=band-pave-18_head-oval-4_800x600_platinum-950_natural').pageUrl).toBe(
      `${ORIGIN}/en/preview/lib-solitaire/band-pave-18_head-oval-4_800x600_platinum-950_natural`,
    );
    const w = ok('model=lib-solitaire&locale=he&head=head-oval-4&width-mm=6.9');
    expect(w.adjusted).toEqual({ field: 'width-mm', requested: 6.9, stoneSize: '900x700' });
    expect(w.pageUrl).toMatch(/\/he\/preview\//);
  });

  it('bague d’atelier : choix un à un et mention TXT-01', () => {
    const b = ok('model=ring-002&locale=fr&metal=white-gold-18k&origin=lab-grown');
    expect(b.key).toMatch(/^solitaire_white-gold-18k_lab-grown_/);
    expect(b.mention).toMatch(/^Modèle tiré du fichier de fabrication/);
    expect(b.imageUrl).toMatch(/\/ring-002\/solitaire_white-gold-18k_/);
  });

  it('erreurs : jamais de remplacement silencieux (BOT-05), paramètre inconnu refusé (BOT-06)', () => {
    expect(err('model=lib-solitaire&locale=fr&metal=silver')).toMatchObject({ field: 'metal', value: 'silver', allowed: expect.arrayContaining(['white-gold-18k']) });
    expect(err('model=lib-solitaire&locale=fr&head=head-oval-4&stone-size=650')).toMatchObject({ field: 'stone-size', allowed: ['700x500', '800x600', '900x700'] });
    // Ovales pesés par l'atelier le 04/12 : 1 ct tombe à égale distance de 0,75 et 1,25, la plus petite est prise.
    expect(ok('model=lib-solitaire&locale=fr&head=head-oval-4&carat=1').adjusted).toEqual({ field: 'carat', requested: 1, stoneSize: '700x500' });
    expect(err('model=lib-solitaire&locale=fr&phone=0500000000')).toMatchObject({ field: 'phone', error: 'paramètre inconnu' });
    expect(err('model=lib-solitaire&locale=de').field).toBe('locale');
    expect(err('locale=fr').field).toBe('model');
    expect(err('model=inconnu&locale=fr', 404).field).toBe('model');
    expect(err('model=lib-solitaire&locale=fr&key=band-classic-18&metal=platinum-950').field).toBe('metal');
    expect(err('model=lib-solitaire&locale=fr&key=x_y').field).toBe('key');
    expect(err('model=lib-solitaire&locale=fr&carat=1&width-mm=6').field).toBe('width-mm');
    expect(err(`model=lib-solitaire&locale=fr&band=${'a'.repeat(101)}`).field).toBe('band');
    expect(err('model=lib-solitaire&locale=fr&metal=platinum-950&metal=white-gold-18k').error).toBe('paramètre répété');
    // Paramètres de l'hébergeur : ignorés.
    expect(ok('model=lib-solitaire&locale=fr&_vercel_share=abc').ok).toBe(true);
  });
});

describe('/catalogue/v1.json', () => {
  const cat = buildCatalogue([...Object.values(MODELS), ...Object.values(ALL_LIBRARY_MODELS)]);

  it('modèles, options, valeurs par défaut, gabarits d’adresse et mentions (BOT-01)', () => {
    expect(cat.version).toBe(1);
    expect(cat.models.map((m) => m.id)).toEqual(['ring-001', 'ring-002', 'ring-003', 'lib-solitaire']);
    const lib = cat.models.find((m) => m.id === 'lib-solitaire')!;
    expect(lib.family).toBe('assembled');
    expect(lib.keyOrder).toEqual(['band', 'head', 'stone-size', 'metal', 'origin']);
    expect(lib.defaults.key).toBe('band-classic-18_head-round-4_650_yellow-gold-14k_natural');
    expect(cat.urlTemplates.page).toEqual({ fr: '/fr/apercu/{model}/{key}', en: '/en/preview/{model}/{key}', he: '/he/preview/{model}/{key}' });
    expect(cat.urlTemplates.image).toBe('/images/apercus/v1/{model}/{visualKey}.jpg');
    expect(cat.stoneSizes.find((s) => s.id === '650')!.nominalCarat).toMatchObject({ value: 1, provisional: false, confirmedByWorkshop: true });
    expect(cat.stoneSizes.find((s) => s.id === '800x600')!.nominalCarat).toMatchObject({ value: 1.25, confirmedByWorkshop: true });
    expect(cat.mentions.assembled.en).toMatch(/^Illustrative 3D preview/);
    expect(JSON.stringify(cat)).not.toMatch(/prix|price|₪/i);
  });
});
