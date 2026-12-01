import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DICTIONARIES } from '@/i18n/dictionaries';
import { LOCALES } from '@/lib/configurator/schema';
import { cssBlock, END, FRAMES, START } from '../../scripts/buttons/gem-frames';

// Styles de boutons « en diamant » (6 à 10) : les cadres de la feuille de style viennent du script qui les dessine, et les
// réglages de chaque style lui correspondent. Sans ce contrôle, un dessin retouché à la main ou un script modifié sans
// `--write` passerait inaperçu jusqu'à l'écran.

const css = readFileSync('src/components/configurator/Configurator.module.css', 'utf8');

/** Variables posées sur `.panel` par un style : `[data-buttons='N'] .panel { --gem-…: …; }`. */
function settings(style: string): Record<string, string> {
  const block = css.match(new RegExp(`\\[data-buttons='${style}'\\] \\.panel \\{([^}]*)\\}`));
  expect(block, `réglages du style ${style}`).not.toBeNull();
  return Object.fromEntries([...block![1].matchAll(/(--gem-[a-z-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
}

const frameOf = (value: string) => value.match(/^var\(--gem-([a-z-]+)\)$/)?.[1] ?? '';

describe('cadres des boutons « en diamant »', () => {
  it('la feuille de style porte les dessins tels que le script les produit (sinon : npm run buttons:frames)', () => {
    const a = css.indexOf(START);
    const b = css.indexOf(END);
    expect(a).toBeGreaterThan(-1);
    expect(b).toBeGreaterThan(a);
    expect(css.slice(a + START.length, b).trim()).toBe(cssBlock());
  });

  it('chaque dessin annonce sa taille, trois fois celle de son `viewBox` : sans elle, un navigateur ne sait pas le découper', () => {
    for (const [name, f] of Object.entries(FRAMES)) {
      expect(f.svg.startsWith(`<svg xmlns='http://www.w3.org/2000/svg' width='${f.V * 3}' height='${f.V * 3}' viewBox='0 0 ${f.V} ${f.V}'>`), name).toBe(true);
      // Les coins ne se chevauchent pas, et la bande de facettes tient dans un coin.
      expect(f.slice * 2, name).toBeLessThan(f.V);
      expect(f.band, name).toBeLessThanOrEqual(f.slice);
      // Rien qui sorte du site : ni lien, ni image, ni script.
      expect(f.svg, name).not.toMatch(/https?:(?!\/\/www\.w3\.org\/2000\/svg)|<script|<image|xlink/);
    }
  });

  it('chaque style règle sa bordure, son coin et sa coupe sur le dessin qu’il emploie', () => {
    for (const style of ['6', '7', '8', '9', '10']) {
      const v = settings(style);
      const rest = FRAMES[frameOf(v['--gem-frame'])];
      const chosen = FRAMES[frameOf(v['--gem-frame-on'])];
      expect(rest, `cadre au repos du style ${style}`).toBeDefined();
      expect(chosen, `cadre choisi du style ${style}`).toBeDefined();
      expect(FRAMES[frameOf(v['--gem-frame-cta'])], `cadre du bouton principal, style ${style}`).toBeDefined();
      expect(FRAMES[frameOf(v['--gem-frame-cta-hover'])], `cadre du bouton principal survolé, style ${style}`).toBeDefined();
      expect(v['--gem-band'], style).toBe(`${rest.band}px`);
      expect(v['--gem-slice'], style).toBe(`${rest.slice}px`);
      expect(v['--gem-cut'], style).toBe(String(rest.slice * 3));
      expect(v['--gem-repeat'], style).toBe(rest.repeat);
      // Les deux calques se superposent : même découpe pour la pierre au repos et la pierre choisie.
      expect([chosen.V, chosen.slice, chosen.band, chosen.repeat], style).toEqual([rest.V, rest.slice, rest.band, rest.repeat]);
    }
  });

  it('le bouton n’est jamais découpé : un `clip-path` rognerait son indicateur de focus', () => {
    const a = css.indexOf(END);
    const b = css.indexOf('/* Animations réduites');
    expect(b).toBeGreaterThan(a);
    expect(css.slice(a, b)).not.toMatch(/clip-path\s*:/);
  });
});

describe('dix styles de boutons, nommés dans les trois langues', () => {
  it('un nom par style, de 1 à 10', () => {
    for (const locale of LOCALES) {
      const names = DICTIONARIES[locale].buttonStyles.names;
      expect(Object.keys(names).sort((x, y) => Number(x) - Number(y)), locale).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10']);
      for (const name of Object.values(names)) expect(name.trim().length, locale).toBeGreaterThan(2);
      expect(new Set(Object.values(names)).size, locale).toBe(10);
    }
  });
});
