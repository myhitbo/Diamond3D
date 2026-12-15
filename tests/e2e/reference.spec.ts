import { expect, test, type Page } from '@playwright/test';

// Modèles de référence de tiers dans le configurateur (6/12/2026) : bibliothèque par catégorie, crédit, métal, devis.
const SIGNET = '/fr/configurateur/ref-signet-ring';

async function ready(page: Page) {
  await page.waitForFunction(() => window.__jr?.ready === true, null, { timeout: 60_000 });
}

test('modèle de référence : 3D chargée, crédit et licence sous la 3D, ni pierres ni poids', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${SIGNET}?debug=1`);
  await ready(page);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Chevalière');
  expect(await page.evaluate(() => window.__jr!.visibleNodes())).toEqual(['metal']);
  const credit = page.getByTestId('reference-credit');
  await expect(credit).toContainText('par Mint');
  await expect(credit.getByRole('link', { name: 'CC0 1.0' })).toHaveAttribute('href', 'https://creativecommons.org/publicdomain/zero/1.0/');
  await expect(page.getByTestId('family-mention')).toContainText('pas un fichier de fabrication de l’atelier');
  await expect(page.getByRole('radiogroup', { name: 'Origine du diamant' })).toHaveCount(0);
  const summary = page.locator('[aria-labelledby="summary-title"]');
  await expect(summary).toContainText('Sur devis');
  await expect(summary).not.toContainText('± 5 %');
  expect(errors).toEqual([]);
});

test('modèle de référence : le métal change le matériau et l’adresse', async ({ page }) => {
  await page.goto(`${SIGNET}?debug=1`);
  await ready(page);
  const before = await page.evaluate(() => window.__jr!.metalColor());
  await page.getByRole('radiogroup', { name: 'Métal' }).getByRole('radio', { name: /Or rose/ }).click();
  await expect.poll(() => page.evaluate(() => window.__jr!.metalColor())).not.toBe(before);
  await expect(page).toHaveURL(/metal=rose-gold-14k/);
});

test('bibliothèque : repliée, rangée en dix collections, chaque lien mène à son modèle', async ({ page }) => {
  await page.goto('/fr/configurateur/ring-001');
  const library = page.getByTestId('reference-library');
  await expect(library).not.toHaveAttribute('open');
  await library.locator('summary').click();
  const collections = ['Signature diamant', 'Alliances', 'Boucles d’oreilles', 'Pendentifs', 'Bracelet tennis', 'Maguen David', 'Haï', 'Ha’esh sheli (Breslev)', 'Perles', 'Or classique'];
  for (const name of collections)
    await expect(library.getByRole('navigation', { name: `Bibliothèque de modèles · ${name}` })).toBeVisible();
  const signature = library.getByRole('navigation', { name: 'Bibliothèque de modèles · Signature diamant' });
  await expect(signature.getByRole('link').first()).toHaveAttribute('href', '/fr/configurateur/ring-001');
  await expect(library.getByRole('navigation')).toHaveCount(collections.length);
  // Les autres nombres de diamants d'un modèle se choisissent sur sa page, pas dans la bibliothèque.
  await expect(library.getByRole('link', { name: /Alliance demi-éternité 2,2 mm/ })).toHaveCount(1);
  // Retirés le 6/12 au soir : modèles d'allure ancienne, de musée ou de kits de jeu (propriétaire).
  for (const id of ['ref-mossi-ring', 'ref-ruby-and-emerald-brooch', 'ref-kluger-cufflinks', 'ref-millennium-ring', 'ref-ring-shapes-set', 'ref-diamond-wedding-ring'])
    expect(await page.goto(`/fr/configurateur/${id}`).then((r) => r?.status()), id).toBe(404);
  await page.goto('/fr/configurateur/ring-001');
  await library.locator('summary').click();
  await library.getByRole('link', { name: 'Chevalière', exact: true }).click();
  await expect(page).toHaveURL(/\/fr\/configurateur\/ref-signet-ring/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Chevalière');
});

test('modèle de référence en hébreu et en anglais : adresse traduite, crédit traduit', async ({ page }) => {
  await page.goto('/en/configurator/ref-signet-ring');
  await expect(page.getByTestId('reference-credit')).toContainText('by Mint');
  await page.goto('/he/configurator/ref-signet-ring');
  await expect(page.getByTestId('reference-credit')).toContainText('מאת Mint');
});

test('perles d’un modèle de référence : leur propre nœud', async ({ page }) => {
  await page.goto('/fr/configurateur/ref-pearl-necklace?debug=1');
  await ready(page);
  expect(await page.evaluate(() => window.__jr!.visibleNodes())).toEqual(['pearls']);
});

test('collection moderne : bijoux complets, avec leurs pierres, présentés comme des modèles de base', async ({ page }) => {
  for (const [id, nodes] of [
    ['ref-bague-solitaire-4g-cathedrale-1ct', ['gems', 'metal']],
    ['ref-alliance-confort-4mm', ['metal']],
    ['ref-puces-perle-7mm', ['metal', 'pearls']],
    ['ref-bracelet-tennis-17cm', ['gems', 'metal']],
    ['ref-pendentif-maguen-david-pave', ['gems', 'metal']],
  ] as const) {
    await page.goto(`/fr/configurateur/${id}?debug=1`);
    await ready(page);
    expect([...(await page.evaluate(() => window.__jr!.visibleNodes()))].sort(), id).toEqual(nodes);
    await expect(page.getByTestId('family-mention')).toContainText('dessiné en CAO');
    await expect(page.getByTestId('family-mention')).not.toContainText('tiers');
  }
  // Métal de son rendu à l'arrivée.
  await page.goto('/fr/configurateur/ref-bague-solitaire-halo-cache-1ct');
  await expect(page.getByRole('radiogroup', { name: 'Métal' }).getByRole('radio', { name: /Or rose/ })).toHaveAttribute('aria-checked', 'true');
  // Pièces détachées : pas de page.
  for (const id of ['ref-bracelet-tennis-segment-5', 'ref-bracelet-tennis-fermoir', 'ref-bracelet-maguen-david-motif'])
    expect(await page.goto(`/fr/configurateur/${id}`).then((r) => r?.status()), id).toBe(404);
});

test('nombre de diamants au choix : chaque nombre charge son modèle, le métal suit', async ({ page }) => {
  await page.goto('/fr/configurateur/ref-alliance-demi-eternite-2-2mm?metal=yellow-gold-18k');
  const counts = page.getByTestId('diamond-count');
  await expect(counts.getByRole('link')).toHaveText(['3', '5', '7', '9', '11', '13', '15']);
  await expect(counts.getByRole('link', { name: '11 diamants', exact: true })).toHaveAttribute('aria-current', 'page');
  await counts.getByRole('link', { name: '5 diamants', exact: true }).click();
  await expect(page).toHaveURL(/ref-alliance-demi-eternite-2-2mm-05d\?.*metal=yellow-gold-18k/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Alliance demi-éternité 2,2 mm, 5 diamants');
  await expect(page.getByTestId('diamond-count').getByRole('link', { name: '5 diamants', exact: true })).toHaveAttribute('aria-current', 'page');
  await page.goto('/fr/configurateur/ref-bague-empilable-7-diamants');
  await expect(page.getByTestId('diamond-count').getByRole('link')).toHaveCount(7);
  await page.goto('/fr/configurateur/ref-bague-solitaire-ovale-150ct');
  await expect(page.getByTestId('diamond-count')).toHaveCount(0);
});

test('scans archéologiques usés : absents de la bibliothèque publique', async ({ page }) => {
  const res = await page.goto('/fr/configurateur/ref-roman-dolphin-brooch');
  expect(res?.status()).toBe(404);
});
