import { expect, test, type Page } from '@playwright/test';
import { firstFrameAgainstRest } from './first-frame';
import { METALS } from '@/config/metals';

/**
 * Bagues assemblées (cahier du configurateur, REC-04) : page de `lib-solitaire`, chaque groupe change les pièces lues dans la sonde,
 * adresse, partage, devis, sans WebGL, hébreu, échec de chargement d'un élément.
 *
 * Ces pages n'existent qu'avec l'interrupteur ouvert, à la construction du site (SEC-07, REC-07) :
 *
 *   NEXT_PUBLIC_LIBRARY_MODELS=1 npm run build
 *   E2E_LIBRARY=1 npx playwright test tests/e2e/library.spec.ts
 *
 * Avec le build ordinaire, ils sont ignorés ; les autres fichiers y prouvent que le site public est inchangé.
 */
test.skip(!process.env.E2E_LIBRARY, 'Build ordinaire : les bagues assemblées demandent un build avec NEXT_PUBLIC_LIBRARY_MODELS=1.');

const PAGE = '/fr/configurateur/lib-solitaire';
const DEFAULT_PIECES = ['band-classic-18__metal_shank', 'head-round-4__metal_head', 'stone-round__gem_center'];

async function ready(page: Page) {
  await page.waitForFunction(() => window.__jr?.ready === true, null, { timeout: 60_000 });
}
const pieces = (page: Page) => page.evaluate(() => window.__jr!.visibleNodes());
const matrices = (page: Page) => page.evaluate(() => window.__jr!.pieces());
const group = (page: Page, name: string) => page.getByRole('radiogroup', { name, exact: true });

function collectErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  return errors;
}

test('page de la bague assemblée : titre, mention TXT-02 sous la 3D, pièces par défaut, sans erreur', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto(`${PAGE}?debug=1`);
  await ready(page);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Solitaire à composer');
  await expect(page.getByTestId('family-mention')).toHaveText(
    'Aperçu 3D d’illustration, non contractuel. L’atelier modélise votre bague après votre commande ; vous la validez sur une maquette 3D et une vidéo avant la fonte.',
  );
  expect(await pieces(page)).toEqual(DEFAULT_PIECES);
  // Adresse nue tant que rien n'a changé (EF-09).
  expect(new URL(page.url()).searchParams.has('band')).toBe(false);
  // Aucun poids de métal ni cote de fabrication (EF-11) ; largeur nominale de l'anneau affichée.
  await expect(page.getByText(/± 5 %/)).toHaveCount(0);
  await expect(page.getByTestId('band-width')).toHaveText('Largeur de l’anneau : 1,8 mm');
  expect(errors).toEqual([]);
});

test('la première image 3D est déjà la bonne : métal dans sa couleur, ombre calculée', async ({ page }) => {
  // Même contrôle que pour les bagues d'atelier (`configurator.spec.ts`) : ni métal blanc, ni carré blanc sous la bague.
  const frame = await firstFrameAgainstRest(page, `${PAGE}?debug=1`);
  expect(frame.drawn).toBeGreaterThan(0.03);
  expect(frame.changed, `part des pixels qui changent après la première image (écart le plus grand : ${frame.largest})`).toBeLessThan(0.002);
});

test('ordre des groupes (EF-02) et présence dans le choix du modèle (EF-01)', async ({ page }) => {
  await page.goto(PAGE);
  const titles = await page.locator('h2').allTextContents();
  const order = ['Forme de la pierre', 'Taille de la pierre', 'Serti', 'Anneau', 'Métal', 'Origine'].map((t) => titles.findIndex((x) => x.startsWith(t)));
  expect(order.every((i) => i >= 0)).toBe(true);
  expect([...order].sort((a, b) => a - b)).toEqual(order);
  await expect(page.getByRole('navigation', { name: 'Modèles' }).getByRole('link', { name: 'Solitaire à composer' })).toHaveAttribute('aria-current', 'page');
  // Lien vers la bague assemblée depuis une bague d'atelier.
  await page.goto('/fr/configurateur/ring-001');
  await expect(page.getByRole('navigation', { name: 'Modèles' }).getByRole('link', { name: 'Solitaire à composer' })).toBeVisible();
  await expect(page.getByTestId('family-mention')).toContainText('Modèle tiré du fichier de fabrication de l’atelier.');
});

test('chaque groupe change les pièces affichées (sonde)', async ({ page }) => {
  await page.goto(`${PAGE}?debug=1`);
  await ready(page);
  const before = await matrices(page);

  // Taille : même tête, la tête et la pierre changent d'échelle (T-2 inchangé, ET-04).
  await group(page, 'Taille de la pierre').getByRole('radio', { name: /^5,2 mm/ }).click();
  await expect.poll(async () => JSON.stringify(await matrices(page))).not.toBe(JSON.stringify(before));
  expect(await pieces(page)).toEqual(DEFAULT_PIECES);
  const small = (await matrices(page)).find((p) => p.key === 'stone-round__gem_center')!.matrix[0];
  expect(small).toBeCloseTo(5.2 / 6.5, 5);

  // Serti : six griffes, la taille est gardée (T-2).
  await group(page, 'Serti').getByRole('radio', { name: 'Six griffes' }).click();
  await expect.poll(() => pieces(page)).toContain('head-round-6__metal_head');
  await expect(group(page, 'Taille de la pierre').getByRole('radio', { name: /^5,2 mm/ })).toHaveAttribute('aria-checked', 'true');

  // Forme : ovale, première tête ovale, taille au poids le plus proche : 0,50 ct → 0,75 ct (T-1 ; poids de l'atelier, 04/12).
  await group(page, 'Forme de la pierre').getByRole('radio', { name: 'Ovale' }).click();
  await expect.poll(() => pieces(page)).toEqual(['band-classic-18__metal_shank', 'head-oval-4__metal_head', 'stone-oval__gem_center']);
  await expect(group(page, 'Taille de la pierre').getByRole('radio', { name: /^7,0 × 5,0 mm/ })).toHaveAttribute('aria-checked', 'true');

  // Anneau : pavé, avec ses pierres ; rien d'autre ne change (T-3).
  await group(page, 'Anneau').getByRole('radio', { name: /pavé/i }).click();
  await expect.poll(() => pieces(page)).toEqual(
    expect.arrayContaining(['band-pave-18__metal_shank', 'band-pave-18__gem_side', 'head-oval-4__metal_head', 'stone-oval__gem_center']),
  );

  // Métal : seule la couleur change (T-3).
  const nodes = await pieces(page);
  await page.getByRole('radio', { name: 'Or rose', exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.__jr!.metalColor())).toBe(METALS['rose-gold-14k'].render.color);
  expect(await pieces(page)).toEqual(nodes);

  // L'adresse porte toute la configuration (EF-09).
  const q = new URL(page.url()).searchParams;
  expect(Object.fromEntries(q)).toMatchObject({ band: 'band-pave-18', head: 'head-oval-4', 'stone-size': '700x500', metal: 'rose-gold-14k', origin: 'natural' });

  // Réinitialiser (T-5).
  await page.getByRole('button', { name: 'Réinitialiser' }).click();
  await expect.poll(() => pieces(page)).toEqual(DEFAULT_PIECES);
});

test('le cadrage ne bouge pas quand une option change (EF-07)', async ({ page }) => {
  await page.goto(`${PAGE}?debug=1`);
  await ready(page);
  const distance = await page.evaluate(() => window.__jr!.cameraDistance());
  const angles = await page.evaluate(() => window.__jr!.cameraAngles());
  await group(page, 'Anneau').getByRole('radio', { name: /pavé/i }).click();
  await group(page, 'Forme de la pierre').getByRole('radio', { name: 'Ovale' }).click();
  await expect.poll(() => pieces(page)).toContain('stone-oval__gem_center');
  expect(await page.evaluate(() => window.__jr!.cameraDistance())).toBeCloseTo(distance, 6);
  expect(await page.evaluate(() => window.__jr!.cameraAngles())).toEqual(angles);
});

test('lien partagé : configuration lue dans l’adresse, valeurs inconnues ignorées une à une (T-4), adresse qui tient', async ({ page }) => {
  await page.goto(`${PAGE}?debug=1&band=band-pave-18&head=head-inconnue&stone-size=580&metal=white-gold-18k&origin=lab-grown`);
  await ready(page);
  await expect.poll(() => pieces(page)).toEqual(expect.arrayContaining(['band-pave-18__metal_shank', 'head-round-4__metal_head', 'stone-round__gem_center']));
  await expect(group(page, 'Taille de la pierre').getByRole('radio', { name: /^5,8 mm/ })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('radio', { name: 'Synthétique' })).toHaveAttribute('aria-checked', 'true');
  await expect.poll(() => new URL(page.url()).searchParams.get('head')).toBe('head-round-4');
  // Mise à jour du routeur de Next : l'adresse garde la configuration (règle replaceUrl de CLAUDE.md).
  await page.evaluate(() => (window as unknown as { next: { router: { refresh: () => void } } }).next.router.refresh());
  await page.waitForTimeout(500);
  expect(new URL(page.url()).searchParams.get('metal')).toBe('white-gold-18k');
  expect(new URL(page.url()).searchParams.get('band')).toBe('band-pave-18');
});

test('« Partager » donne le lien de la fiche d’aperçu (EF-14)', async ({ page }) => {
  await page.addInitScript(() => {
    // Ni partage du système ni presse-papiers (WebKit refuse la lecture aux tests) : le lien s'affiche, le même partout.
    Object.defineProperty(navigator, 'share', { value: undefined });
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('refusé')) } });
  });
  await page.goto(`${PAGE}?band=band-pave-18&metal=platinum-950`);
  await page.getByRole('button', { name: 'Partager cette configuration' }).click();
  await expect(page.locator('#share-link')).toHaveValue(/\/fr\/apercu\/lib-solitaire\/band-pave-18_head-round-4_650_platinum-950_natural$/);
});

test('devis : la configuration assemblée part au serveur, qui la revérifie (DVS-01)', async ({ page, request }) => {
  await page.goto(`${PAGE}?band=band-pave-18&head=head-round-6&stone-size=520&metal=yellow-gold-18k&origin=lab-grown`);
  await page.getByRole('button', { name: 'Demander un devis', exact: true }).click();
  const form = page.locator('#quote-form form');
  await expect(form).toBeVisible();
  const posted = page.waitForRequest((r) => r.url().endsWith('/api/devis'));
  await form.getByLabel(/Nom/).first().fill('Jeanne Martin');
  const email = form.getByLabel(/E-mail/);
  if (await email.count()) {
    await email.fill('jeanne@example.com');
    await form.getByRole('checkbox', { name: /J’accepte|accepte/ }).first().check();
    await form.getByRole('button', { name: 'Envoyer la demande' }).click();
    const body = (await posted).postData() ?? '';
    expect(body).toContain('"band":"band-pave-18"');
    expect(body).toContain('"head":"head-round-6"');
    expect(body).toContain('"stoneSize":"520"');
    await expect(page.getByRole('heading', { name: /Demande envoyée|reçue/ })).toBeVisible();
  }
  // Valeur non prévue : refusée par le serveur.
  const bad = await request.post('/api/devis', {
    multipart: {
      modelId: 'lib-solitaire',
      locale: 'fr',
      config: JSON.stringify({ band: 'band-pave-18', head: 'head-round-6', stoneSize: '900', metal: 'yellow-gold-18k', origin: 'natural' }),
      name: 'Jeanne Martin',
      email: 'jeanne@example.com',
      consent: 'on',
    },
  });
  expect([400, 503]).toContain(bad.status());
  if (bad.status() === 400) expect((await bad.json()).error.code).toBe('invalid_config');
});

test('un élément qui ne se charge pas : message, « Réessayer », la bague et le choix précédents restent (EF-06)', async ({ page }) => {
  let block = true;
  await page.route('**/models/library/head-round-6/**', (route) => (block ? route.abort() : route.continue()));
  await page.goto(`${PAGE}?debug=1`);
  await ready(page);
  await group(page, 'Serti').getByRole('radio', { name: 'Six griffes' }).click();
  await expect(page.getByTestId('element-error')).toBeVisible();
  await expect(group(page, 'Serti').getByRole('radio', { name: 'Quatre griffes' })).toHaveAttribute('aria-checked', 'true');
  expect(await pieces(page)).toEqual(DEFAULT_PIECES);
  block = false;
  await page.getByTestId('element-error').getByRole('button', { name: 'Réessayer' }).click();
  await expect.poll(() => pieces(page)).toContain('head-round-6__metal_head');
  await expect(page.getByTestId('element-error')).toHaveCount(0);
});

test('jamais de bague incomplète pendant un chargement lent (EF-04, EF-05)', async ({ page }) => {
  let release: () => void = () => {};
  const held = new Promise<void>((r) => (release = r));
  await page.route('**/models/library/stone-oval/**', async (route) => {
    await held;
    await route.continue();
  });
  await page.goto(`${PAGE}?debug=1`);
  await ready(page);
  await group(page, 'Forme de la pierre').getByRole('radio', { name: 'Ovale' }).click();
  // L'ancienne bague reste entière, l'indicateur est affiché et le chargement est annoncé (ACC-03).
  await expect(page.getByRole('status')).toBeVisible();
  await expect(page.getByTestId('element-status')).toHaveText('Chargement de l’élément choisi');
  expect(await pieces(page)).toEqual(DEFAULT_PIECES);
  release();
  await expect.poll(() => pieces(page)).toEqual(['band-classic-18__metal_shank', 'head-oval-4__metal_head', 'stone-oval__gem_center']);
  await expect(page.getByTestId('element-status')).toHaveText('Aperçu 3D mis à jour.');
});

test('sans WebGL : l’image d’aperçu de la configuration choisie remplace la 3D (EF-13)', async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      if (type === 'webgl' || type === 'webgl2' || type === 'experimental-webgl') return null;
      return (original as (...a: unknown[]) => unknown).call(this, type, ...rest);
    } as typeof original;
  });
  await page.goto(`${PAGE}?band=band-pave-18&head=head-oval-4&stone-size=900x700&metal=rose-gold-18k`);
  await expect(page.getByText('WebGL indisponible', { exact: false })).toBeVisible();
  const poster = page.getByTestId('poster');
  await expect(poster).toHaveAttribute('src', '/images/apercus/v2/lib-solitaire/band-pave-18_head-oval-4_900x700_rose-gold-18k.jpg');
  await expect(poster).toHaveAttribute('alt', /^Solitaire à composer : /);
});

test('hébreu : page de droite à gauche, sans défilement horizontal, tailles de gauche à droite', async ({ page }) => {
  await page.goto('/he/configurator/lib-solitaire');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.getByTestId('family-mention')).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  await expect(page.getByRole('radio', { name: /8\.0 × 6\.0|6\.5/ }).first()).toBeVisible();
});

test('anglais : adresse traduite et mention en anglais', async ({ page }) => {
  await page.goto('/en/configurator/lib-solitaire');
  await expect(page.getByTestId('family-mention')).toHaveText(/^Illustrative 3D preview, not contractual\./);
  await expect(page.getByRole('radiogroup', { name: 'Stone size', exact: true })).toBeVisible();
});

test('rien ne fuit : mêmes compteurs du moteur d’un tour de toutes les options au suivant (ET-10)', async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto(`${PAGE}?debug=1&quality=high`);
  await ready(page);
  const heads: [string, string[]][] = [
    ['head-round-4', ['520', '580', '650']],
    ['head-round-6', ['520', '580', '650']],
    ['head-oval-4', ['700x500', '800x600', '900x700']],
  ];
  const metals = ['yellow-gold-14k', 'white-gold-14k', 'rose-gold-14k', 'yellow-gold-18k', 'white-gold-18k', 'rose-gold-18k', 'platinum-950'];
  const tour = async () => {
    let i = 0;
    for (const band of ['band-classic-18', 'band-pave-18'])
      for (const [head, sizes] of heads)
        for (const size of sizes) {
          const metal = metals[i++ % metals.length];
          await page.evaluate((q) => window.__jr!.apply(q), `band=${band}&head=${head}&stone-size=${size}&metal=${metal}&origin=natural`);
          await page.waitForFunction(([h]) => !window.__jr!.pending && window.__jr!.visibleNodes().includes(`${h}__metal_head`), [head]);
        }
    await page.evaluate(() => window.__jr!.apply('band=band-classic-18&head=head-round-4&stone-size=650&metal=yellow-gold-14k&origin=natural'));
    await page.waitForFunction(() => !window.__jr!.pending && window.__jr!.visibleNodes().includes('head-round-4__metal_head'));
    // Compteurs relevés une fois stables : une image en cours (ombre recalculée) peut tenir une géométrie de plus un instant.
    let last = await page.evaluate(() => window.__jr!.memory());
    for (let k = 0; k < 10; k++) {
      await page.waitForTimeout(300);
      const now = await page.evaluate(() => window.__jr!.memory());
      if (JSON.stringify(now) === JSON.stringify(last)) return now;
      last = now;
    }
    return last;
  };
  // Le premier tour remplit les caches (sous WebKit, deux géométries de plus au second tour, puis plus rien) : une fuite, elle,
  // grandit à chaque tour. On compare donc le deuxième et le troisième tour.
  await tour();
  const second = await tour();
  const third = await tour();
  expect(third).toEqual(second);
});
