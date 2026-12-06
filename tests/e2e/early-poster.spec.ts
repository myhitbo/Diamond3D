import { expect, test, type Page } from '@playwright/test';

/**
 * Image fixe dès l'ouverture de la page (5/12/2026, `src/lib/configurator/earlyPoster.ts`).
 *
 * La page du configurateur est écrite à la construction du site : le serveur ne voit pas le métal de l'adresse. La balise
 * de l'image est donc servie sans adresse, et quelques lignes de script écrites à sa suite la lui donnent pendant la lecture
 * du HTML, avant le JavaScript du site. La réponse du serveur porte en plus un en-tête de préchargement : le navigateur
 * demande l'image sans attendre la feuille de style. Ces tests vérifient que l'image est là sans
 * le JavaScript du site, toujours dans le métal du lien, qu'elle n'est demandée qu'une fois, et que React la garde telle
 * quelle en prenant la main.
 *
 * Aucun test n'a besoin de WebGL : ils sont joués dans les cinq navigateurs.
 */

/** Le JavaScript du site n'arrive jamais : la page reste telle que le HTML servi et ses scripts en ligne l'ont faite. */
async function withoutSiteScripts(page: Page) {
  await page.route('**/_next/static/**/*.js', (route) => route.abort());
}

type PosterLog = { src: string[]; removed: number };
/** Relève, dès la création du document, chaque écriture de l'adresse de l'image fixe et chaque retrait de sa balise. */
async function recordPoster(page: Page) {
  await page.addInitScript(() => {
    const log = { src: [] as string[], removed: 0 };
    (window as unknown as { __poster: typeof log }).__poster = log;
    const isPoster = (n: Node) => n instanceof Element && n.getAttribute('data-testid') === 'poster';
    new MutationObserver((records) => {
      for (const r of records) {
        if (r.type === 'attributes' && isPoster(r.target)) log.src.push((r.target as Element).getAttribute('src') ?? '(retirée)');
        for (const n of r.removedNodes) if (isPoster(n)) log.removed += 1;
      }
    }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['src'] });
  });
}
const posterLog = (page: Page) => page.evaluate(() => (window as unknown as { __poster: PosterLog }).__poster);

/** Requêtes vers les images fixes, dans l'ordre. */
function posterRequests(page: Page) {
  const paths: string[] = [];
  page.on('request', (r) => {
    const path = new URL(r.url()).pathname;
    if (path.startsWith('/images/affiches/')) paths.push(path);
  });
  return paths;
}

/**
 * Hauteur du libellé de l'indicateur de chargement dans la scène, de 0 (en haut) à 1 (en bas). Mesurée plutôt que lue dans le
 * style calculé : Chromium 158 y nomme « flow-start » ce que la feuille de style écrit « flex-start ».
 */
const loaderHeight = (page: Page) =>
  page.getByRole('status').evaluate((el) => {
    const box = el.getBoundingClientRect();
    return (el.firstElementChild!.getBoundingClientRect().top - box.top) / box.height;
  });

const loaded = (page: Page) =>
  expect
    .poll(() => page.getByTestId('poster').evaluate((img: HTMLImageElement) => (img.complete ? img.naturalWidth : 0)), { timeout: 15_000 })
    .toBeGreaterThan(0);

test.describe('dès la réponse du serveur', () => {
  const link = (image: string) => `<${image}>; rel=preload; as=image; fetchpriority=high`;

  for (const [title, url, image] of [
    ['adresse nue : métal par défaut', '/fr/configurateur/ring-001', '/images/affiches/ring-001-yellow-gold-14k.webp'],
    ['métal de l’adresse', '/fr/configurateur/ring-001?metal=rose-gold-18k', '/images/affiches/ring-001-rose-gold-18k.webp'],
    ['lien partagé complet', '/fr/configurateur/ring-001?composition=set&metal=platinum-950&origin=natural&stone-center=marquise-6x3', '/images/affiches/ring-001-platinum-950.webp'],
    ['paramètres sans rapport avec la bague', '/fr/configurateur/ring-001?debug=1&boutons=7&metal=white-gold-14k', '/images/affiches/ring-001-white-gold-14k.webp'],
    ['adresse anglaise, solitaire marquise', '/en/configurator/ring-002?metal=white-gold-14k', '/images/affiches/ring-002-white-gold-14k.webp'],
    ['adresse en hébreu, solitaire cœur', '/he/configurator/ring-003', '/images/affiches/ring-003-yellow-gold-14k.webp'],
    ['autre composition : aucun en-tête', '/fr/configurateur/ring-001?composition=solitaire&metal=rose-gold-18k', null],
    ['métal inconnu : ignoré comme par le site, image du métal par défaut', '/fr/configurateur/ring-001?metal=argent', '/images/affiches/ring-001-yellow-gold-14k.webp'],
    ['métal en capitales : ignoré comme par le site', '/fr/configurateur/ring-001?metal=ROSE-GOLD-18K', '/images/affiches/ring-001-yellow-gold-14k.webp'],
    ['composition inconnue : ignorée comme par le site', '/fr/configurateur/ring-001?composition=inconnue&metal=rose-gold-18k', '/images/affiches/ring-001-rose-gold-18k.webp'],
    ['autre page du site : aucun en-tête', '/fr/faq', null],
  ] as const) {
    test(`en-tête de préchargement, ${title}`, async ({ request }) => {
      const res = await request.get(url);
      expect(res.status()).toBe(200);
      expect(res.headers()['link'] ?? null).toBe(image ? link(image) : null);
    });
  }

  test('demande d’arrière-plan du routeur de Next : aucun en-tête', async ({ request }) => {
    const res = await request.get('/fr/configurateur/ring-001?metal=rose-gold-18k', { headers: { RSC: '1' } });
    expect(res.status()).toBe(200);
    expect(res.headers()['link'] ?? null).toBeNull();
  });

  test('l’image est demandée sans attendre la feuille de style, puis utilisée par la page sans seconde requête', async ({ page }) => {
    await withoutSiteScripts(page);
    const requests = posterRequests(page);
    // Feuilles de style retenues : le script de la page attend, lui ; l'image ne peut venir que de l'en-tête de la réponse.
    let release: () => void = () => {};
    const held = new Promise<void>((r) => (release = r));
    await page.route('**/_next/static/**/*.css', async (route) => {
      await held;
      await route.continue();
    });
    await page.goto('/fr/configurateur/ring-001?metal=rose-gold-18k', { waitUntil: 'commit' });
    await expect.poll(() => requests, { timeout: 15_000 }).toEqual(['/images/affiches/ring-001-rose-gold-18k.webp']);
    release();
    await expect(page.getByTestId('poster')).toHaveAttribute('src', '/images/affiches/ring-001-rose-gold-18k.webp');
    await loaded(page);
    expect(requests).toEqual(['/images/affiches/ring-001-rose-gold-18k.webp']);
  });

  test('une page qui prépare un lien vers le configurateur ne demande pas son image', async ({ page }) => {
    const requests = posterRequests(page);
    // L'accueil porte un lien « Configurer une bague » : dès qu'il est à l'écran, le routeur de Next prépare la page en
    // arrière-plan. Cette réponse n'a pas l'en-tête, et l'image n'est pas demandée.
    const prepared = page.waitForResponse((r) => /\/fr\/configurateur\/ring-001\?(.*&)?_rsc=/.test(r.url()), { timeout: 30_000 });
    await page.goto('/fr');
    await page.getByRole('main').getByRole('link', { name: 'Configurer une bague' }).first().scrollIntoViewIfNeeded();
    expect((await prepared).headers()['link'] ?? null).toBeNull();
    await page.waitForLoadState('networkidle');
    expect(requests).toEqual([]);
  });
});

test.describe('avant le JavaScript du site', () => {
  test('l’image fixe est déjà là, dans le métal de l’adresse, et l’indicateur de chargement est au-dessus de la bague', async ({ page }) => {
    await withoutSiteScripts(page);
    const requests = posterRequests(page);
    await page.goto('/fr/configurateur/ring-001?metal=rose-gold-18k');
    const poster = page.getByTestId('poster');
    await expect(poster).toHaveAttribute('src', '/images/affiches/ring-001-rose-gold-18k.webp');
    await loaded(page);
    await expect(poster).toBeVisible();
    // Décorative tant que la 3D charge : le lecteur d'écran l'ignore (la description de la bague arrive avec la 3D).
    await expect(poster).toHaveAttribute('alt', '');
    await expect(poster).toHaveAttribute('aria-hidden', 'true');
    // Jamais le métal par défaut, même un instant : une seule image demandée, celle du lien.
    expect(requests).toEqual(['/images/affiches/ring-001-rose-gold-18k.webp']);
    // L'indicateur est en haut de la scène, pas sur la bague.
    await expect(page.getByRole('status')).toBeVisible();
    expect(await loaderHeight(page)).toBeLessThan(0.15);
  });

  for (const [title, url, src] of [
    ['adresse nue : métal par défaut du modèle', '/fr/configurateur/ring-001', '/images/affiches/ring-001-yellow-gold-14k.webp'],
    ['métal inconnu : métal par défaut', '/fr/configurateur/ring-001?metal=argent', '/images/affiches/ring-001-yellow-gold-14k.webp'],
    ['lien partagé complet', '/fr/configurateur/ring-001?composition=set&metal=platinum-950&origin=natural&stone-center=marquise-6x3', '/images/affiches/ring-001-platinum-950.webp'],
    ['solitaire marquise', '/fr/configurateur/ring-002?metal=white-gold-14k', '/images/affiches/ring-002-white-gold-14k.webp'],
    ['solitaire cœur', '/fr/configurateur/ring-003', '/images/affiches/ring-003-yellow-gold-14k.webp'],
    ['adresse anglaise', '/en/configurator/ring-001?metal=yellow-gold-18k', '/images/affiches/ring-001-yellow-gold-18k.webp'],
    ['adresse en hébreu', '/he/configurator/ring-001?metal=rose-gold-14k', '/images/affiches/ring-001-rose-gold-14k.webp'],
  ] as const) {
    test(`${title}`, async ({ page }) => {
      await withoutSiteScripts(page);
      await page.goto(url);
      await expect(page.getByTestId('poster')).toHaveAttribute('src', src);
      await loaded(page);
    });
  }

  test('autre composition que celle par défaut : aucune image (elle montrerait d’autres pièces), rien n’est demandé', async ({ page }) => {
    await withoutSiteScripts(page);
    const requests = posterRequests(page);
    await page.goto('/fr/configurateur/ring-001?composition=solitaire&metal=rose-gold-18k');
    const poster = page.getByTestId('poster');
    await expect(poster).toHaveCount(1);
    expect(await poster.getAttribute('src')).toBeNull();
    await expect(poster).toBeHidden();
    // Réseau au repos : une requête partie avec la page aurait été annoncée.
    await page.waitForLoadState('networkidle');
    expect(requests).toEqual([]);
    // Sans image dessous, l'indicateur reste au centre de la scène.
    const height = await loaderHeight(page);
    expect(height).toBeGreaterThan(0.35);
    expect(height).toBeLessThan(0.6);
  });
});

test.describe('avec le JavaScript du site', () => {
  test('React garde l’image posée par la page : une seule écriture de son adresse, une seule requête, aucune erreur', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    await recordPoster(page);
    const requests = posterRequests(page);
    // Modèle 3D retenu : la page est hydratée pendant que l'image fixe tient la place de la scène.
    let release: () => void = () => {};
    const held = new Promise<void>((r) => (release = r));
    await page.route('**/*.glb', async (route) => {
      await held;
      await route.continue();
    });
    await page.goto('/fr/configurateur/ring-001?metal=white-gold-18k&debug=1');
    // Sonde posée par le configurateur à son montage : React a pris la main et lu l'adresse.
    await page.waitForFunction(() => window.__jr !== undefined, null, { timeout: 60_000 });
    await expect(page.getByRole('radio', { name: /^Or blanc/ }).first()).toBeChecked();
    const poster = page.getByTestId('poster');
    await expect(poster).toHaveAttribute('src', '/images/affiches/ring-001-white-gold-18k.webp');
    await loaded(page);
    // Le script de la page a perdu sa balise (il ne sert qu'une fois), l'image est restée la même.
    expect(await posterLog(page)).toEqual({ src: ['/images/affiches/ring-001-white-gold-18k.webp'], removed: 0 });
    expect(requests).toEqual(['/images/affiches/ring-001-white-gold-18k.webp']);
    release();
    // Avec WebGL, la première image 3D la remplace ; sans WebGL (Firefox ici), elle reste et prend un texte de remplacement.
    const webgl = await page.evaluate(() => {
      const c = document.createElement('canvas');
      return !!(c.getContext('webgl2') || c.getContext('webgl'));
    });
    if (webgl) {
      await page.waitForFunction(() => window.__jr?.ready === true, null, { timeout: 60_000 });
      await expect(poster).toHaveCount(0);
      expect(await posterLog(page)).toEqual({ src: ['/images/affiches/ring-001-white-gold-18k.webp'], removed: 1 });
    } else {
      await expect(poster).toHaveAttribute('alt', 'Ensemble marquise, Or blanc 18 carats');
    }
    expect(requests).toEqual(['/images/affiches/ring-001-white-gold-18k.webp']);
    expect(errors).toEqual([]);
  });

  test('autre composition : la balise servie vide est retirée par React, rien n’est demandé', async ({ page }) => {
    const requests = posterRequests(page);
    await page.route('**/*.glb', (route) => route.abort());
    await page.goto('/fr/configurateur/ring-001?composition=band&debug=1');
    await page.waitForFunction(() => window.__jr !== undefined, null, { timeout: 60_000 });
    await expect(page.getByTestId('poster')).toHaveCount(0);
    await page.waitForLoadState('networkidle');
    expect(requests).toEqual([]);
  });

  test('arrivée par un lien du site (page non rechargée) : l’image fixe vient du configurateur, dans le métal du lien', async ({ page }) => {
    const requests = posterRequests(page);
    let release: () => void = () => {};
    const held = new Promise<void>((r) => (release = r));
    await page.route('**/*.glb', async (route) => {
      await held;
      await route.continue();
    });
    // Version A de l'accueil : son lien « Configurer une bague » est un lien interne du routeur, avec le métal choisi dans la page.
    // Le configurateur est alors dessiné par le navigateur : aucun script de page ne s'exécute, c'est lui qui pose l'image.
    await page.goto('/fr/versions/a');
    await page.getByRole('button', { name: 'Métal suivant' }).click();
    await page.getByRole('main').getByRole('link', { name: 'Configurer une bague' }).first().click();
    await expect(page).toHaveURL(/\/fr\/configurateur\/ring-001\?metal=white-gold-18k(&|$)/, { timeout: 30_000 });
    await expect(page.getByTestId('poster')).toHaveAttribute('src', '/images/affiches/ring-001-white-gold-18k.webp', { timeout: 30_000 });
    // La liste des requêtes ne se lit qu'une fois l'image chargée. Avec `page.route`, Playwright n'annonce une requête qu'après
    // l'avoir interceptée, un instant après que la page a reçu l'attribut : lue trop tôt, la liste était vide une fois sur dix
    // (4 échecs sur 40 passes le 6/12/2026, la requête partait bien).
    await loaded(page);
    expect(requests).toEqual(['/images/affiches/ring-001-white-gold-18k.webp']);
    release();
  });
});
