import { expect, test } from '@playwright/test';

/**
 * Fiche d'aperçu (cahier du configurateur, section 11, IMG-12 à IMG-20 ; REC-04) : contenu dans l'ordre, balises d'aperçu de lien,
 * aucun fichier 3D chargé, redirection d'une clé courte, 404 d'une clé inconnue, adresses traduites, boutons vers le configurateur.
 * Comme `library.spec.ts`, lue seulement avec E2E_LIBRARY=1 sur un build fait avec NEXT_PUBLIC_LIBRARY_MODELS=1.
 */
test.skip(!process.env.E2E_LIBRARY, 'Build ordinaire : la fiche d’aperçu demande un build avec NEXT_PUBLIC_LIBRARY_MODELS=1.');

const KEY = 'band-pave-18_head-oval-4_800x600_white-gold-18k_lab-grown';
const FICHE = `/fr/apercu/lib-solitaire/${KEY}`;
const IMAGE = '/images/apercus/v2/lib-solitaire/band-pave-18_head-oval-4_800x600_white-gold-18k.jpg';

test('contenu dans l’ordre, image chargée, aucun fichier 3D, aucune requête vers un autre domaine', async ({ page, baseURL }) => {
  const requests: string[] = [];
  page.on('request', (r) => requests.push(r.url()));
  const res = await page.goto(FICHE);
  expect(res?.status()).toBe(200);
  const img = page.locator('main img');
  await expect(img).toHaveAttribute('src', IMAGE);
  await expect(img).toHaveAttribute('alt', /^Solitaire à composer : Anneau : .*Pierre centrale : ovale 8,0 × 6,0 mm.*Métal : Or blanc 18 carats/);
  expect(await img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth)).toBe(1080);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Solitaire à composer');
  await expect(page.getByTestId('preview-summary').locator('li')).toHaveText([/^Anneau : /, /^Serti : /, /^Pierre centrale : ovale/, /^Métal : /, /^Origine : /]);
  await expect(page.getByTestId('family-mention')).toHaveText(/^Aperçu 3D d’illustration, non contractuel\./);
  const view = page.getByRole('link', { name: 'Voir en 3D et personnaliser' });
  const quote = page.getByRole('link', { name: 'Demander un devis' });
  await expect(view).toHaveAttribute('href', /^\/fr\/configurateur\/lib-solitaire\?band=band-pave-18&head=head-oval-4&stone-size=800x600&metal=white-gold-18k&origin=lab-grown$/);
  await expect(quote).toHaveAttribute('href', /&devis=1$/);
  // Ordre d'IMG-14 : image, nom, résumé, mention, boutons.
  const inOrder = await page.evaluate(() => {
    const els = ['main img', 'main h1', '[data-testid=preview-summary]', 'main [data-testid=family-mention]', 'main a[href*="configurateur"]'].map((q) => document.querySelector(q)!);
    return els.every((el, i) => i === 0 || els[i - 1].compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING);
  });
  expect(inOrder).toBe(true);
  await page.waitForLoadState('networkidle');
  expect(requests.filter((u) => /\.glb(\?|$)|three|draco|meshopt/i.test(u))).toEqual([]);
  const origin = new URL(baseURL!).origin;
  expect(requests.filter((u) => !u.startsWith(origin) && !u.startsWith('data:'))).toEqual([]);
  expect(await page.context().cookies()).toEqual([]);
});

test('balises d’aperçu de lien (IMG-17) et noindex (IMG-18), dans le HTML du serveur', async ({ request }) => {
  const html = await (await request.get(FICHE)).text();
  const meta = (p: string) => html.match(new RegExp(`<meta (?:property|name)="${p}" content="([^"]*)"`))?.[1];
  const title = meta('og:title')!;
  expect(title.length).toBeLessThanOrEqual(70);
  expect(title).toContain('Solitaire à composer');
  expect(title).not.toMatch(/JR Diamond/);
  expect(meta('og:description')!.length).toBeGreaterThan(0);
  expect(meta('og:description')!.length).toBeLessThanOrEqual(80);
  expect(meta('og:url')).toMatch(new RegExp(`${FICHE}$`));
  expect(meta('og:image')).toMatch(new RegExp(`^https?://.+${IMAGE.replace(/\./g, '\\.')}$`));
  expect(meta('og:image:width')).toBe('1080');
  expect(meta('og:image:height')).toBe('1080');
  expect(meta('og:image:type')).toBe('image/jpeg');
  expect(meta('og:image:alt')).toMatch(/^Solitaire à composer : /);
  expect(meta('twitter:card')).toBe('summary_large_image');
  expect(meta('robots')).toMatch(/noindex/);
  // WhatsApp lit les balises dans les 300 premiers Ko.
  expect(html.indexOf('og:image')).toBeLessThan(300_000);
});

test('clé courte : redirection vers la clé complète ; clé inconnue : 404 (IMG-19)', async ({ page }) => {
  await page.goto('/fr/apercu/lib-solitaire/band-pave-18');
  await expect(page).toHaveURL(/\/fr\/apercu\/lib-solitaire\/band-pave-18_head-round-4_650_yellow-gold-14k_natural$/);
  const res = await page.goto('/fr/apercu/lib-solitaire/band-inconnu_head-round-4');
  expect(res?.status()).toBe(404);
  expect((await page.goto('/fr/apercu/modele-inconnu/x'))?.status()).toBe(404);
});

test('redirection d’une clé courte : un seul en-tête Location, jamais mis en cache (WebKit)', async ({ request }) => {
  // Clé jamais demandée dans cette suite : premier passage, celui où Next 16.4 doublait l'en-tête en rendu statique.
  for (let i = 0; i < 2; i++) {
    const res = await request.get('/fr/apercu/ring-001/set_rose-gold-18k_lab-grown', { maxRedirects: 0 });
    expect(res.status()).toBe(307);
    const locations = res.headersArray().filter((h) => h.name.toLowerCase() === 'location');
    expect(locations.map((h) => h.value)).toEqual(['/fr/apercu/ring-001/set_rose-gold-18k_lab-grown_marquise-6x3']);
    expect(res.headers()['cache-control']).toMatch(/no-store/);
  }
});

test('bague d’atelier : fiche avec la mention TXT-01', async ({ page }) => {
  await page.goto('/fr/apercu/ring-001/set_yellow-gold-14k_natural');
  await expect(page).toHaveURL(/\/fr\/apercu\/ring-001\/set_yellow-gold-14k_natural_.+/);
  await expect(page.getByTestId('family-mention')).toHaveText(/^Modèle tiré du fichier de fabrication de l’atelier\./);
  await expect(page.locator('main img')).toHaveAttribute('src', /^\/images\/apercus\/v2\/ring-001\/set_yellow-gold-14k_/);
});

test('adresses traduites : /en/preview et /he/preview ; /en/apercu redirige', async ({ page }) => {
  await page.goto(`/en/preview/lib-solitaire/${KEY}`);
  await expect(page.getByRole('link', { name: 'View in 3D and customise' })).toHaveAttribute('href', /^\/en\/configurator\/lib-solitaire\?/);
  await expect(page.getByRole('link', { name: 'Request a quote' })).toBeVisible();
  await page.goto(`/en/apercu/lib-solitaire/${KEY}`);
  await expect(page).toHaveURL(new RegExp(`/en/preview/lib-solitaire/${KEY}$`));
  await page.goto(`/he/preview/lib-solitaire/${KEY}`);
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('« Demander un devis » ouvre le configurateur sur la configuration, formulaire ouvert (IMG-15)', async ({ page }) => {
  await page.goto(FICHE);
  await page.getByRole('link', { name: 'Demander un devis' }).click();
  await expect(page).toHaveURL(/\/fr\/configurateur\/lib-solitaire\?.*band=band-pave-18/);
  await expect(page.getByRole('radio', { name: /Or blanc/ }).first()).toBeVisible();
  await expect(page.locator('form').first()).toBeVisible();
});

test('/api/apercu : succès, taille ajustée, erreurs, en-têtes (BOT-02 à BOT-07)', async ({ request, baseURL }) => {
  const r = await request.get('/api/apercu?model=lib-solitaire&locale=fr&head=head-round-4&carat=1&metal=white-gold-18k&origin=lab-grown');
  expect(r.status()).toBe(200);
  expect(r.headers()['access-control-allow-origin']).toBe('*');
  expect(r.headers()['cache-control']).toMatch(/public/);
  const b = await r.json();
  expect(b.adjusted).toEqual({ field: 'carat', requested: 1, stoneSize: '650' });
  expect(b.pageUrl).toBe(`${new URL(baseURL!).origin}/fr/apercu/lib-solitaire/band-classic-18_head-round-4_650_white-gold-18k_lab-grown`);
  // L'image et la fiche annoncées existent.
  expect((await request.get(b.imageUrl)).status()).toBe(200);
  expect((await request.get(b.pageUrl)).status()).toBe(200);
  const e = await request.get('/api/apercu?model=lib-solitaire&locale=fr&metal=silver');
  expect(e.status()).toBe(400);
  expect(await e.json()).toMatchObject({ ok: false, field: 'metal', value: 'silver' });
  expect((await request.get('/api/apercu?model=lib-solitaire&locale=fr&name=Jeanne')).status()).toBe(400);
  expect((await request.get('/api/apercu?model=inconnu&locale=fr')).status()).toBe(404);
});

test('/catalogue/v1.json : modèles et gabarits d’adresse (BOT-01)', async ({ request }) => {
  const r = await request.get('/catalogue/v1.json');
  expect(r.status()).toBe(200);
  const c = await r.json();
  expect(c.version).toBe(1);
  expect(c.models.map((m: { id: string }) => m.id)).toContain('lib-solitaire');
  expect(c.urlTemplates.page.en).toBe('/en/preview/{model}/{key}');
});
