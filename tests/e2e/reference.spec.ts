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

test('bibliothèque : repliée, rangée en trois collections, chaque lien mène à son modèle', async ({ page }) => {
  await page.goto('/fr/configurateur/ring-001');
  const library = page.getByTestId('reference-library');
  await expect(library).not.toHaveAttribute('open');
  await library.locator('summary').click();
  for (const name of ['Signature diamant', 'Perles', 'Or classique'])
    await expect(library.getByRole('navigation', { name: `Bibliothèque de modèles · ${name}` })).toBeVisible();
  const signature = library.getByRole('navigation', { name: 'Bibliothèque de modèles · Signature diamant' });
  await expect(signature.getByRole('link').first()).toHaveAttribute('href', '/fr/configurateur/ring-001');
  await expect(library.getByRole('navigation')).toHaveCount(3);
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

test('CAO générée : six bagues complètes, avec leurs pierres, présentées comme des modèles de base', async ({ page }) => {
  for (const [id, nodes] of [
    ['ref-cao-solitaire-4-griffes', ['gems', 'metal']],
    ['ref-cao-solitaire-6-griffes', ['gems', 'metal']],
    ['ref-cao-alliance-demi-eternite', ['gems', 'metal']],
    ['ref-cao-alliance-eternite', ['gems', 'metal']],
    ['ref-cao-alliance-confort', ['metal']],
    ['ref-cao-alliance-demi-jonc', ['metal']],
  ] as const) {
    await page.goto(`/fr/configurateur/${id}?debug=1`);
    await ready(page);
    expect(await page.evaluate(() => window.__jr!.visibleNodes()), id).toEqual(nodes);
    await expect(page.getByTestId('family-mention')).toContainText('dessiné en CAO');
    await expect(page.getByTestId('family-mention')).not.toContainText('tiers');
  }
});

test('scans archéologiques usés : absents de la bibliothèque publique', async ({ page }) => {
  const res = await page.goto('/fr/configurateur/ref-roman-dolphin-brooch');
  expect(res?.status()).toBe(404);
});
