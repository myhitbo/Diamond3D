import { expect, test } from '@playwright/test';
// Import relatif : `site.ts` n'importe rien du projet (il est aussi lu par `next.config.ts`).
import { TRANSLATED_REDIRECTS_PERMANENT } from '../../src/config/site';

// Déclaration d'accessibilité et politique de confidentialité : trois langues, adresses traduites, pied de page, lien d'évitement,
// et ce que la politique affirme du site (aucun cookie, aucun stockage, aucune requête vers un autre domaine).

// `marks` : nombre minimal de marques « à compléter » attendues. Depuis les réponses de l'atelier du 1/12/2026 (titulaire,
// adresse, contact d'accessibilité, accès au local), la déclaration n'en garde qu'une, l'e-mail du contact ; la politique en
// garde neuf depuis le 5/12 (e-mail, fournisseur de la messagerie, base du transfert, durées de conservation, annulation ; devis et garantie remplis).
// Quand une page n'en a plus, mettre `marks: 0` : le contrôle du texte de la marque ne s'y fait plus.
const PAGES = [
  { url: '/fr/accessibilite', lang: 'fr', dir: 'ltr', h1: 'Déclaration d’accessibilité', todo: '[à compléter :', marks: 1, alt: { en: '/en/accessibility', he: '/he/accessibility' } },
  { url: '/en/accessibility', lang: 'en', dir: 'ltr', h1: 'Accessibility statement', todo: '[to be completed:', marks: 1, alt: { fr: '/fr/accessibilite', he: '/he/accessibility' } },
  { url: '/he/accessibility', lang: 'he', dir: 'rtl', h1: 'הצהרת נגישות', todo: '[להשלמה:', marks: 1, alt: { fr: '/fr/accessibilite', en: '/en/accessibility' } },
  { url: '/fr/confidentialite', lang: 'fr', dir: 'ltr', h1: 'Politique de confidentialité', todo: '[à compléter :', marks: 3, alt: { en: '/en/privacy', he: '/he/privacy' } },
  { url: '/en/privacy', lang: 'en', dir: 'ltr', h1: 'Privacy policy', todo: '[to be completed:', marks: 3, alt: { fr: '/fr/confidentialite', he: '/he/privacy' } },
  { url: '/he/privacy', lang: 'he', dir: 'rtl', h1: 'מדיניות פרטיות', todo: '[להשלמה:', marks: 3, alt: { fr: '/fr/confidentialite', en: '/en/privacy' } },
  { url: '/fr/cgv', lang: 'fr', dir: 'ltr', h1: 'Conditions générales de vente', todo: '[à compléter :', marks: 0, final: true, alt: { en: '/en/terms', he: '/he/terms' } },
  { url: '/en/terms', lang: 'en', dir: 'ltr', h1: 'Terms of sale', todo: '[to be completed:', marks: 0, final: true, alt: { fr: '/fr/cgv', he: '/he/terms' } },
  { url: '/he/terms', lang: 'he', dir: 'rtl', h1: 'תנאי מכירה', todo: '[להשלמה:', marks: 0, final: true, alt: { fr: '/fr/cgv', en: '/en/terms' } },
];

const FOOTER = {
  fr: { accessibility: ['Déclaration d’accessibilité', '/fr/accessibilite'], privacy: ['Politique de confidentialité', '/fr/confidentialite'], terms: ['Conditions générales de vente', '/fr/cgv'] },
  en: { accessibility: ['Accessibility statement', '/en/accessibility'], privacy: ['Privacy policy', '/en/privacy'], terms: ['Terms of sale', '/en/terms'] },
  he: { accessibility: ['הצהרת נגישות', '/he/accessibility'], privacy: ['מדיניות פרטיות', '/he/privacy'], terms: ['תנאי מכירה', '/he/terms'] },
} as const;

test('pages légales en français, anglais et hébreu : 200, titre, langue, badge, marques « à compléter », pied de page', async ({ page }) => {
  for (const c of PAGES) {
    const res = await page.goto(c.url);
    expect(res!.status(), c.url).toBe(200);
    await expect(page).toHaveURL(new RegExp(`${c.url}$`));
    await expect(page.locator('html')).toHaveAttribute('lang', c.lang);
    await expect(page.locator('html')).toHaveAttribute('dir', c.dir);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(c.h1);
    await expect(page).toHaveTitle(`${c.h1} · JR Diamond`);
    // Conditions de vente : texte complet, sans badge ni marque (demande du propriétaire, 6/12).
    const draft = page.locator('main p').filter({ hasText: /Brouillon|Draft|טיוטה|avocat|lawyer|עורך דין/ });
    if ('final' in c) expect(await draft.count(), c.url).toBe(0);
    else await expect(draft.first()).toBeVisible();
    // Informations de l'entreprise pas encore fournies : marquées, visibles, dans la langue de la page.
    const todo = page.locator('main mark');
    if ('final' in c) expect(await todo.count(), c.url).toBe(0);
    expect(await todo.count(), c.url).toBeGreaterThanOrEqual(c.marks);
    if (c.marks > 0) {
      await expect(todo.first()).toContainText(c.todo);
      await expect(todo.first()).toBeVisible();
    }
    // Adresse canonique et versions des autres langues, adresses traduites comprises.
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', new RegExp(`${c.url}$`));
    for (const [l, href] of Object.entries(c.alt)) await expect(page.locator(`link[rel="alternate"][hreflang="${l}"]`)).toHaveAttribute('href', new RegExp(`${href}$`));
    // Pied de page : les deux pages, même libellé partout.
    const footer = page.getByRole('contentinfo');
    for (const [label, href] of Object.values(FOOTER[c.lang as keyof typeof FOOTER])) await expect(footer.getByRole('link', { name: label, exact: true })).toHaveAttribute('href', href);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), c.url).toBeLessThanOrEqual(0);
  }
});

test('adresses françaises sous /en et /he : redirection vers l’adresse traduite, temporaire avant le lancement', async ({ request }) => {
  const cases = [
    ['/en/accessibilite', '/en/accessibility'],
    ['/he/accessibilite', '/he/accessibility'],
    ['/en/confidentialite', '/en/privacy'],
    ['/he/confidentialite', '/he/privacy'],
    ['/en/cgv', '/en/terms'],
    ['/he/cgv', '/he/terms'],
  ];
  for (const [from, to] of cases) {
    const res = await request.get(from, { maxRedirects: 0 });
    expect(res.status(), from).toBe(TRANSLATED_REDIRECTS_PERMANENT ? 308 : 307);
    expect(res.headers()['location'], from).toBe(to);
  }
  expect((await request.get('/en/confidentialite?ref=1', { maxRedirects: 0 })).headers()['location']).toBe('/en/privacy?ref=1');
  expect((await request.get('/fr/accessibilite', { maxRedirects: 0 })).status()).toBe(200);
  expect((await request.get('/fr/confidentialite', { maxRedirects: 0 })).status()).toBe(200);
  // Pas d'adresse anglaise en français.
  expect((await request.get('/fr/privacy')).status()).toBe(404);
});

test('sélecteur de langue et pied de page : vers l’adresse traduite de la même page', async ({ page }) => {
  await page.goto('/fr/confidentialite');
  const lang = page.getByRole('navigation', { name: 'Langue / Language' });
  await lang.getByRole('link', { name: 'EN', exact: true }).click();
  await expect(page).toHaveURL(/\/en\/privacy$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Privacy policy');
  await lang.getByRole('link', { name: 'עב', exact: true }).click();
  await expect(page).toHaveURL(/\/he\/privacy$/);
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await lang.getByRole('link', { name: 'FR', exact: true }).click();
  await expect(page).toHaveURL(/\/fr\/confidentialite$/);

  await page.goto('/he/faq');
  await page.getByRole('contentinfo').getByRole('link', { name: 'הצהרת נגישות' }).click();
  await expect(page).toHaveURL(/\/he\/accessibility$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('הצהרת נגישות');
});

test('lien d’évitement : premier élément au clavier, vers le contenu puis vers la déclaration', async ({ page }) => {
  await page.goto('/en/faq');
  await page.keyboard.press('Tab');
  const skip = page.getByRole('link', { name: 'Skip to content' });
  await expect(skip).toBeFocused();
  expect((await skip.boundingBox())!.width).toBeGreaterThan(40);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/en\/faq#contenu$/);
  await expect(page.locator('main#contenu')).toHaveCount(1);

  await page.goto('/fr/transformation');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  const statement = page.getByRole('banner').getByRole('link', { name: 'Déclaration d’accessibilité' });
  await expect(statement).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/fr\/accessibilite$/);
  // Hors focus, les liens d'évitement ne prennent pas de place à l'écran.
  expect((await page.getByRole('link', { name: 'Aller au contenu' }).boundingBox())!.width).toBeLessThanOrEqual(1);
});

test('déclaration : état de conformité daté ; formulaires : lien vers la politique', async ({ page }) => {
  await page.goto('/fr/accessibilite');
  const status = page.locator('section#etat');
  await expect(status.getByRole('heading', { level: 2 })).toHaveText('État de conformité');
  await expect(status).toContainText('Dernière vérification');
  await expect(status).toContainText('6 décembre 2026');
  // Vérification du 15/11, refaite les 16, 17, 20, 26 et 30/11, puis les 1er et 6/12 : contrôles automatiques (axe-core et contrôles complémentaires), pas de lecteur d'écran.
  await expect(status).toContainText('Partielle au niveau AA');
  await expect(status).toContainText('axe-core 4.14.0');
  await expect(status.getByRole('heading', { level: 3, name: 'Lecteurs d’écran testés' })).toBeVisible();
  await expect(status).toContainText('Aucun pour l’instant.');
  await expect(status.getByRole('heading', { level: 3, name: 'Limites connues' })).toBeVisible();
  await expect(status).toContainText('pas encore été essayé avec un lecteur d’écran');
  await expect(page.getByRole('link', { name: /IS 5568/ })).toHaveAttribute('href', /^https:\/\/www\.gov\.il\//);

  await page.goto('/fr/transformation');
  const link = page.getByRole('link', { name: 'politique de confidentialité (nouvel onglet)' });
  await expect(link).toHaveAttribute('href', '/fr/confidentialite');
  await expect(link).toHaveAttribute('target', '_blank');

  await page.goto('/en/configurator/ring-001');
  await page.getByRole('button', { name: 'Request a quote' }).click();
  await expect(page.getByRole('link', { name: 'privacy policy (opens in a new tab)' })).toHaveAttribute('href', '/en/privacy');
});

test('ce que dit la politique : aucun cookie, aucun stockage, aucune requête vers un autre domaine', async ({ page, baseURL }) => {
  const foreign: string[] = [];
  page.on('request', (r) => {
    const url = r.url();
    if (!url.startsWith(baseURL!) && !/^(data|blob):/.test(url)) foreign.push(url);
  });
  await page.goto('/fr');
  await page.goto('/fr/configurateur/ring-001?debug=1');
  await page.waitForFunction(() => window.__jr?.ready === true, null, { timeout: 60_000 });
  // Autres modèles : leur fichier 3D est servi par le site, comme le premier.
  // Modèle de référence : son fichier aussi ; les liens vers la licence et la source ne chargent rien.
  for (const id of ['ring-002', 'ring-003', 'ref-signet-ring']) {
    await page.goto(`/fr/configurateur/${id}?debug=1`);
    await page.waitForFunction(() => window.__jr?.ready === true, null, { timeout: 60_000 });
  }
  // Styles de boutons à comparer : le style choisi ne vit que dans l'adresse (ni cookie, ni stockage).
  await page.goto('/fr/configurateur/ring-002?debug=1&boutons=5');
  await page.waitForFunction(() => window.__jr?.ready === true, null, { timeout: 60_000 });
  await page.getByRole('group', { name: 'Style des boutons' }).getByRole('button', { name: '4 · Épuré' }).click();
  await page.goto('/fr/versions/boutons');
  await page.waitForLoadState('networkidle');
  await page.goto('/he/faq');
  // Bagues assemblées (IMG-20) : fiche d'aperçu et configurateur, avec l'interrupteur ouvert seulement.
  if (process.env.E2E_LIBRARY) {
    await page.goto('/fr/apercu/lib-solitaire/band-pave-18_head-oval-4_800x600_white-gold-18k_lab-grown');
    await page.waitForLoadState('networkidle');
    await page.goto('/fr/configurateur/lib-solitaire?debug=1');
    await page.waitForFunction(() => window.__jr?.ready === true, null, { timeout: 60_000 });
  }
  // Versions de l'accueil à l'essai : même modèle 3D, polices servies par le site.
  for (const id of ['a', 'b', 'c']) {
    await page.goto(`/fr/versions/${id}`);
    await page.waitForLoadState('networkidle');
  }
  // Envoi d'une demande (envoi simulé pendant les tests).
  await page.goto('/fr/transformation');
  await page.getByLabel('Nom *').fill('Jeanne Martin');
  await page.getByLabel('E-mail *').fill('jeanne@example.com');
  await page.getByLabel('Le bijou que vous avez *').fill('Bague en or jaune avec un diamant');
  await page.getByRole('checkbox', { name: /uniquement pour répondre/ }).check();
  const res = page.waitForResponse((r) => r.url().endsWith('/api/transformation'));
  await page.getByRole('button', { name: 'Envoyer la demande' }).click();
  expect((await res).status()).toBe(200);
  await page.waitForLoadState('networkidle');

  expect(foreign).toEqual([]);
  expect(await page.context().cookies()).toEqual([]);
  expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0);
});

test('interrupteur fermé (SEC-07) : ni fiche d’aperçu, ni planche, ni bague assemblée', async ({ request }) => {
  test.skip(!!process.env.E2E_LIBRARY, 'Build avec l’interrupteur ouvert.');
  for (const url of [
    '/fr/apercu/ring-001/set_yellow-gold-14k_natural',
    '/en/preview/ring-001/set_yellow-gold-14k_natural',
    '/fr/versions/apercus',
    '/fr/configurateur/lib-solitaire',
  ])
    expect((await request.get(url)).status(), url).toBe(404);
});

test('interrupteur fermé (SEC-07) : ni adresse du bot, ni catalogue', async ({ request }) => {
  test.skip(!!process.env.E2E_LIBRARY, 'Build avec l’interrupteur ouvert.');
  expect((await request.get('/api/apercu?model=ring-001&locale=fr')).status()).toBe(404);
  expect((await request.get('/catalogue/v1.json')).status()).toBe(404);
});

test('menu : lien vers les conditions générales de vente, juste avant la FAQ (remarque d’Alexandre, 6/12)', async ({ page }) => {
  for (const [url, names, href] of [
    ['/fr/faq', /^(CGV|Conditions générales de vente)$/, '/fr/cgv'],
    ['/en/faq', /^(Terms|Terms of sale)$/, '/en/terms'],
    ['/he/faq', /^תנאי מכירה$/, '/he/terms'],
  ] as const) {
    await page.goto(url);
    // Tablette et téléphone : menu replié derrière le bouton « Menu ».
    const menu = page.getByRole('banner').locator('details.menu');
    if (await menu.isVisible()) await menu.locator('summary').click();
    const links = page.locator('.site-header nav a:visible');
    const hrefs = await links.evaluateAll((els) => els.map((e) => e.getAttribute('href')));
    const at = hrefs.indexOf(href);
    expect(at, url).toBeGreaterThanOrEqual(0);
    expect(hrefs[at + 1], url).toBe(url);
    await expect(page.locator('.site-header nav a:visible').filter({ hasText: names })).toHaveAttribute('href', href);
  }
  await page.goto('/fr/faq');
  const menu = page.getByRole('banner').locator('details.menu');
  if (await menu.isVisible()) await menu.locator('summary').click();
  await page.locator('.site-header nav a:visible').filter({ hasText: /^(CGV|Conditions générales de vente)$/ }).click();
  await expect(page).toHaveURL(/\/fr\/cgv$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Conditions générales de vente');
  // La page des questions fréquentes ne porte plus l'encadré des CGV : elles sont dans le menu.
  await page.goto('/fr/faq');
  await expect(page.getByRole('main').getByRole('link', { name: 'Lire les conditions générales de vente' })).toHaveCount(0);
});

test('accueil : la carte des conditions générales de vente précède celle des questions fréquentes (remarque d’Alex, 6/12)', async ({ page }) => {
  for (const [url, terms, faq, href] of [
    ['/fr', 'Conditions générales de vente', 'Questions fréquentes', '/fr/cgv'],
    ['/en', 'Terms of sale', 'Frequently asked questions', '/en/terms'],
    ['/he', 'תנאי מכירה', 'שאלות נפוצות', '/he/terms'],
  ]) {
    await page.goto(url);
    const links = page.getByRole('main').locator('ul li a');
    const hrefs = await links.evaluateAll((els) => els.map((e) => e.getAttribute('href')));
    const i = hrefs.indexOf(href);
    expect(i, url).toBeGreaterThanOrEqual(0);
    expect(hrefs[i + 1], url).toBe(`${url}/faq`);
    await expect(links.nth(i)).toContainText(terms);
    await expect(links.nth(i + 1)).toContainText(faq);
  }
});

test('CGV visibles sans ouvrir le menu : bandeau de l’en-tête (hors téléphone) et configurateur, près du devis (remarque d’Alexandre, 7/12)', async ({ page }) => {
  for (const [locale, label, href] of [
    ['fr', 'Conditions générales de vente', '/fr/cgv'],
    ['en', 'Terms of sale', '/en/terms'],
    ['he', 'תנאי מכירה', '/he/terms'],
  ] as const) {
    await page.goto(`/${locale}/faq`);
    const topbar = page.locator('.topbar');
    if (await topbar.isVisible()) await expect(topbar.getByRole('link', { name: label, exact: true })).toHaveAttribute('href', href);
    await page.goto(`/${locale}/configurateur/ring-001`.replace('/en/configurateur', '/en/configurator').replace('/he/configurateur', '/he/configurator'));
    const link = page.getByRole('main').getByRole('link', { name: label, exact: true });
    await expect(link).toHaveAttribute('href', href);
    await link.scrollIntoViewIfNeeded();
    await expect(link).toBeVisible();
  }
});
