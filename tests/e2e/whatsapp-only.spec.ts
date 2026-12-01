import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/**
 * Mode « WhatsApp seul » (décision du propriétaire du 1/12/2026) : l'état de la production tant qu'aucune boîte e-mail
 * n'est branchée (numéro WhatsApp connu, SMTP absent). Les formulaires n'y montrent qu'un bouton, « Envoyer sur
 * WhatsApp », et seulement les champs repris dans le message.
 *
 * Ce mode se décide à la construction du site (`NEXT_PUBLIC_WHATSAPP_NUMBER` est écrit dans le code servi, et les pages
 * lisent `mailerStatus()` quand elles sont générées). Ces tests demandent donc un build fait dans cet état :
 *
 *   NEXT_PUBLIC_WHATSAPP_NUMBER=+972552550455 npm run build
 *   E2E_WHATSAPP_ONLY=1 npx playwright test tests/e2e/whatsapp-only.spec.ts
 *
 * Avec le build ordinaire (sans numéro), ils sont ignorés : les autres fichiers y contrôlent le formulaire par e-mail.
 */
test.skip(!process.env.E2E_WHATSAPP_ONLY, 'Build ordinaire : le mode « WhatsApp seul » demande un build avec NEXT_PUBLIC_WHATSAPP_NUMBER et sans SMTP.');

const NUMBER = '972552550455';
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

type Locale = 'fr' | 'en' | 'he';
const UI: Record<Locale, { configurator: string; quote: string; whatsapp: string; send: string; email: string | RegExp; transformation: string }> = {
  fr: { configurator: '/fr/configurateur/ring-001', quote: 'Demander un devis', whatsapp: 'Envoyer sur WhatsApp', send: 'Envoyer la demande', email: /E-mail/, transformation: '/fr/transformation' },
  en: { configurator: '/en/configurator/ring-001', quote: 'Request a quote', whatsapp: 'Send on WhatsApp', send: 'Send request', email: /Email/, transformation: '/en/transformation' },
  he: { configurator: '/he/configurator/ring-001', quote: 'בקשת הצעת מחיר', whatsapp: 'שליחה בוואטסאפ', send: 'שליחת הבקשה', email: /דוא״ל|אימייל/, transformation: '/he/transformation' },
};

/** `window.open` remplacé : le test relève l'adresse demandée sans ouvrir WhatsApp ni sortir du site. */
async function recordOpenedLinks(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __opened: string[] };
    w.__opened = [];
    window.open = (url?: string | URL) => {
      w.__opened.push(String(url));
      return null;
    };
  });
}
const openedLinks = (page: Page) => page.evaluate(() => (window as unknown as { __opened: string[] }).__opened);

async function openQuote(page: Page, locale: Locale) {
  await page.goto(`${UI[locale].configurator}?debug=1`);
  await page.waitForFunction(() => window.__jr?.ready === true || document.body.textContent?.includes('WebGL'), null, { timeout: 60_000 });
  await page.getByRole('button', { name: UI[locale].quote, exact: true }).click();
  await expect(page.locator('#quote-form form')).toBeVisible();
}

async function expectNoViolations(page: Page, label: string) {
  const { violations } = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
  expect(
    violations.map((v) => `${v.id} : ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`),
    label,
  ).toEqual([]);
}

test('devis : un seul bouton d’envoi, WhatsApp ; ni e-mail, ni photos, ni case d’accord', async ({ page }) => {
  await recordOpenedLinks(page);
  await openQuote(page, 'fr');
  const form = page.locator('#quote-form form');
  await expect(form.getByRole('button', { name: UI.fr.whatsapp })).toHaveAttribute('type', 'submit');
  await expect(form.getByRole('button', { name: UI.fr.send })).toHaveCount(0);
  await expect(form.getByRole('textbox', { name: UI.fr.email })).toHaveCount(0);
  await expect(form.locator('input[type=file]')).toHaveCount(0);
  await expect(form.locator('input[name=consent]')).toHaveCount(0);
  // Rien n'est obligatoire : le nom ne porte plus d'astérisque, et la phrase sur les champs obligatoires a disparu.
  await expect(form.locator('input[name=name]')).not.toHaveAttribute('required', /.*/);
  await expect(page.locator('#quote-form')).not.toContainText('*');

  await form.locator('input[name=name]').fill('Camille Essai');
  await form.locator('input[name=ringSize]').fill('54');
  await form.locator('input[name=surprise]').check();
  await form.locator('textarea[name=message]').fill('Bonjour, une question sur la gravure.');
  await form.getByRole('button', { name: UI.fr.whatsapp }).click();

  const [link, ...others] = await openedLinks(page);
  expect(others).toEqual([]);
  expect(link.startsWith(`https://wa.me/${NUMBER}?text=`)).toBe(true);
  const text = decodeURIComponent(link.split('?text=')[1]);
  expect(text).toContain('Bonjour, je souhaite un devis pour ce bijou JR Diamond');
  expect(text).toContain('Taille de doigt : 54');
  expect(text).toContain('C’est une surprise : merci de me répondre uniquement ici.');
  expect(text).toContain('Nom : Camille Essai');
  expect(text).toContain('Bonjour, une question sur la gravure.');
  // Le lien de la configuration part avec le message.
  expect(text).toMatch(/\/fr\/configurateur\/ring-001\?composition=/);
  // Aucun envoi au site : le formulaire reste ouvert, sans message d'erreur ni de succès.
  await expect(form).toBeVisible();
  await expect(page.locator('#quote-form [role=alert]')).toHaveCount(0);
});

test('devis : la touche Entrée dans un champ ouvre WhatsApp, sans rien exiger', async ({ page }) => {
  await recordOpenedLinks(page);
  await openQuote(page, 'fr');
  await page.locator('#quote-form input[name=ringSize]').press('Enter');
  const links = await openedLinks(page);
  expect(links).toHaveLength(1);
  expect(links[0].startsWith(`https://wa.me/${NUMBER}?text=`)).toBe(true);
  await expect(page.locator('#quote-form [role=alert]')).toHaveCount(0);
});

test('bijou de famille : un seul bouton d’envoi, WhatsApp, avec la description saisie', async ({ page }) => {
  await recordOpenedLinks(page);
  await page.goto(UI.fr.transformation);
  const form = page.locator('form');
  await expect(form.getByRole('button', { name: UI.fr.whatsapp })).toHaveAttribute('type', 'submit');
  await expect(form.getByRole('button', { name: UI.fr.send })).toHaveCount(0);
  await expect(form.locator('input[type=file]')).toHaveCount(0);
  await expect(form.getByRole('textbox', { name: UI.fr.email })).toHaveCount(0);
  await form.locator('textarea[name=jewel]').fill('Bague de ma grand-mère, or jaune, un diamant rond.');
  await form.getByRole('button', { name: UI.fr.whatsapp }).click();
  const links = await openedLinks(page);
  expect(links).toHaveLength(1);
  expect(links[0].startsWith(`https://wa.me/${NUMBER}?text=`)).toBe(true);
  expect(decodeURIComponent(links[0].split('?text=')[1])).toContain('Bague de ma grand-mère');
});

for (const locale of ['fr', 'en', 'he'] as const) {
  test(`axe-core : devis ouvert et bijou de famille, en mode WhatsApp seul (${locale})`, async ({ page }) => {
    await openQuote(page, locale);
    const form = page.locator('#quote-form form');
    await expect(form.getByRole('button', { name: UI[locale].whatsapp })).toBeVisible();
    await expect(form.getByRole('button', { name: UI[locale].send })).toHaveCount(0);
    await expectNoViolations(page, `${locale} devis, WhatsApp seul`);
    await page.goto(UI[locale].transformation);
    await expect(page.locator('form').getByRole('button', { name: UI[locale].whatsapp })).toBeVisible();
    await expectNoViolations(page, `${locale} bijou de famille, WhatsApp seul`);
  });
}

test('cibles tactiles et largeur : le formulaire tient dans l’écran, son bouton fait au moins 44 px de haut', async ({ page }) => {
  await openQuote(page, 'fr');
  const button = page.locator('#quote-form form').getByRole('button', { name: UI.fr.whatsapp });
  const box = await button.boundingBox();
  expect(box!.height).toBeGreaterThanOrEqual(44);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
});
