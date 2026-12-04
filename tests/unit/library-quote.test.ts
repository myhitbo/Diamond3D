import { describe, expect, it } from 'vitest';
import { DICTIONARIES } from '@/i18n/dictionaries';
import { ALL_LIBRARY_MODELS, MODELS, getModel } from '@/models';
import { libSolitaire } from '@/models/lib-solitaire/definition';
import { libraryDefault, libraryRequestMessage } from '@/lib/configurator/library';
import { defaultState } from '@/lib/configurator/logic';
import { shareLink, summarize } from '@/lib/configurator/share';
import { buildQuoteEmail, configurationLines, parseQuote } from '@/lib/quote/request';
import { buildWhatsAppMessage } from '@/lib/quote/whatsapp';
import type { LibraryConfig } from '@/lib/library/schema';

/** Section 12 du cahier du configurateur : ce que la demande de devis transmet pour une bague assemblée. */
const anyModel = (id: string) => MODELS[id] ?? ALL_LIBRARY_MODELS[id];
const cfg: LibraryConfig = { band: 'band-pave-18', head: 'head-round-6', stoneSize: '650', metal: 'yellow-gold-18k', origin: 'lab-grown' };
const fields = (config: unknown) => ({
  modelId: 'lib-solitaire',
  locale: 'he',
  config,
  name: 'Jeanne Martin',
  email: 'jeanne@example.com',
  consent: true,
});

describe('devis d’une bague assemblée', () => {
  it('le serveur rejoue la configuration sur la définition et la garde (DVS-01)', () => {
    const r = parseQuote(fields(cfg), anyModel);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.state).toEqual(cfg);
  });

  it.each([
    ['taille non proposée par la tête', { ...cfg, stoneSize: '900' }],
    ['tête inconnue', { ...cfg, head: 'head-x' }],
    ['anneau inconnu', { ...cfg, band: 'band-x' }],
    ['taille d’une autre forme', { ...cfg, stoneSize: '800x600' }],
    ['configuration d’une bague d’atelier', defaultState(getModel('ring-001')!)],
  ])('refuse : %s', (_, config) => {
    const r = parseQuote(fields(config), anyModel);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.code).toBe('invalid_config');
  });

  it('refuse un champ en trop (schéma strict)', () => {
    expect(parseQuote(fields({ ...cfg, composition: 'set' }), anyModel).ok).toBe(false);
  });

  it('refuse une configuration assemblée envoyée pour une bague d’atelier', () => {
    const r = parseQuote({ ...fields(cfg), modelId: 'ring-001' }, anyModel);
    expect(r.ok).toBe(false);
  });

  it('lignes du récapitulatif dans l’ordre de DVS-02, sans poids du métal, puis la ligne TXT-04 (DVS-03)', () => {
    expect(configurationLines(libSolitaire, cfg)).toEqual([
      'Modèle : Solitaire à composer (lib-solitaire)',
      'Anneau : pavé 1,8 mm',
      'Serti : six griffes',
      'Pierre centrale : ronde 6,5 mm (≈ 1,00 ct)',
      'Métal : Or jaune 18 carats',
      'Origine : synthétique',
      'Visuel d’illustration composé sur le site : ce n’est pas un fichier de fabrication.',
    ]);
  });

  it('mêmes lignes que la fiche et le bot (DVS-07)', () => {
    expect(configurationLines(libSolitaire, cfg).slice(1, -1)).toEqual(summarize(libSolitaire, cfg, 'fr').lines);
  });

  it('e-mail en français, langue du client indiquée, lien de la fiche (DVS-04, DVS-05)', () => {
    const r = parseQuote(fields(cfg), anyModel);
    if (!r.ok) throw new Error('refusé');
    const { subject, text } = buildQuoteEmail(r.model, r.state, r.fields, [], 'https://jr.example');
    expect(text).toContain('Langue du client : hébreu');
    expect(text).toContain('Page : https://jr.example/he/preview/lib-solitaire/band-pave-18_head-round-6_650_yellow-gold-18k_lab-grown');
    expect(text).toContain('Visuel d’illustration composé sur le site : ce n’est pas un fichier de fabrication.');
    expect(text).not.toMatch(/Poids du métal|± 5 %/);
    expect(subject).toBe('Devis Solitaire à composer · pavé 1,8 mm · Or jaune 18 carats — Jeanne Martin');
  });

  it('message WhatsApp en français avec la ligne TXT-04 et le lien de la fiche', () => {
    const link = shareLink('en', libSolitaire, cfg, 'https://jr.example/en/configurator/lib-solitaire?band=band-pave-18');
    expect(link).toBe('https://jr.example/en/preview/lib-solitaire/band-pave-18_head-round-6_650_yellow-gold-18k_lab-grown');
    const text = buildWhatsAppMessage(libSolitaire, cfg, { ringSize: '54' }, link);
    expect(text.split('\n')).toEqual([
      'Bonjour, je souhaite un devis pour ce bijou JR Diamond :',
      ...configurationLines(libSolitaire, cfg),
      'Taille de doigt : 54',
      '',
      link,
    ]);
  });

  it('interrupteur fermé : une bague d’atelier garde l’ancien lien du configurateur', () => {
    const m = getModel('ring-001')!;
    expect(shareLink('fr', m, defaultState(m), 'https://jr.example/fr/configurateur/ring-001?debug=1')).toBe(
      'https://jr.example/fr/configurateur/ring-001?composition=set&metal=yellow-gold-14k&origin=natural&stone-center=marquise-6x3',
    );
  });

  it('boutons « sur demande » : forme et pierre se cumulent ; en synthétique, les pierres de l’anneau pavé restent des diamants synthétiques', () => {
    const t = DICTIONARIES.fr;
    const d = libraryDefault(libSolitaire);
    expect(libraryRequestMessage(t, d, { shape: 'pear' })).toBe('Je souhaite ce bijou avec une pierre centrale de forme : Poire.');
    expect(libraryRequestMessage(t, d, {})).toBeUndefined();
    expect(libraryRequestMessage(t, { ...d, origin: 'lab-grown' }, { stone: 'ruby' })).toBe('Je souhaite ce bijou avec un rubis naturel en pierre centrale.');
    expect(libraryRequestMessage(t, cfg, { stone: 'ruby', shape: 'pear' })).toBe(
      'Je souhaite ce bijou avec un rubis naturel en pierre centrale, de forme : Poire. Les autres pierres restent des diamants synthétiques.',
    );
    expect(libraryRequestMessage(t, cfg, { stone: 'colored-diamond' })).toBe('Je souhaite ce bijou avec un diamant de couleur en pierre centrale.');
  });

  it('TXT-04 est la même chaîne dans les trois dictionnaires (message à l’atelier toujours en français)', () => {
    expect(DICTIONARIES.en.library.atelierNote).toBe(DICTIONARIES.fr.library.atelierNote);
    expect(DICTIONARIES.he.library.atelierNote).toBe(DICTIONARIES.fr.library.atelierNote);
  });
});
