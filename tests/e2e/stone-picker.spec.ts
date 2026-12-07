import { expect, test, type Page } from '@playwright/test';

/** Choix pierre par pierre : toucher une pierre sur la bague, la changer, et la retrouver dans le message du devis. */
async function ready(page: Page) {
  await page.waitForFunction(() => window.__jr?.ready === true, null, { timeout: 60_000 });
}

async function tapStone(page: Page, piece: string, stone: number) {
  const pt = await page.evaluate(([k, i]) => window.__jr!.stonePoint(k as string, i as number), [piece, stone]);
  expect(pt).not.toBeNull();
  const box = (await page.locator('canvas').first().boundingBox())!;
  await page.mouse.click(box.x + pt!.x, box.y + pt!.y);
}

test('toucher une petite pierre l’ouvre dans le choix ; rubis, puis toutes les petites pierres, puis le devis', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/fr/configurateur/ring-003?debug=1');
  await ready(page);
  await expect(page.getByTestId('stone-picker')).toHaveCount(0);
  await tapStone(page, 'A__gem_side', 30);
  const picker = page.getByTestId('stone-picker');
  await expect(picker).toBeVisible({ timeout: 30_000 });
  await expect(picker).toContainText('Petite pierre 31 sur 38');
  await picker.getByRole('radio', { name: 'Rubis' }).click();
  await expect(picker.getByRole('radio', { name: 'Rubis' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('#viewer-description')).toContainText('1 petite pierre en rubis');
  await picker.getByRole('button', { name: /Toutes les petites pierres/ }).click();
  await expect(page.locator('#viewer-description')).toContainText('38 petites pierres en rubis');
  await picker.getByRole('button', { name: 'Fermer' }).click();
  await expect(picker).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('au clavier : « Changer une pierre » commence par la pierre centrale ; les flèches changent son aspect', async ({ page }) => {
  await page.goto('/fr/configurateur/ring-003?debug=1');
  await ready(page);
  await page.getByRole('button', { name: 'Changer une pierre' }).click();
  const picker = page.getByTestId('stone-picker');
  await expect(picker).toContainText('Pierre centrale');
  await picker.getByRole('radio', { name: 'Diamant' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(picker.getByRole('radio', { name: 'Émeraude' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('color-preview')).toBeVisible();
  await picker.getByRole('button', { name: 'Pierre suivante' }).click();
  await expect(picker).toContainText('Petite pierre 1 sur 38');
  await picker.getByRole('button', { name: 'Tout en diamant' }).click();
  await expect(page.getByTestId('color-preview')).toHaveCount(0);
});

test('le choix montre d’emblée les petites pierres, sans passer par les flèches', async ({ page }) => {
  await page.goto('/fr/configurateur/ring-003?debug=1');
  await ready(page);
  await page.getByRole('button', { name: 'Changer une pierre' }).click();
  const picker = page.getByTestId('stone-picker');
  const scope = picker.getByRole('group', { name: 'Quelle pierre ?' });
  await expect(scope.getByRole('button', { name: 'Pierre centrale' })).toHaveAttribute('aria-pressed', 'true');
  await scope.getByRole('button', { name: 'Petites pierres (38)' }).click();
  await expect(picker.locator('[aria-live]')).toHaveText('Petite pierre 1 sur 38');
  await expect(scope.getByRole('button', { name: 'Petites pierres (38)' })).toHaveAttribute('aria-pressed', 'true');
  await picker.getByRole('radio', { name: 'Émeraude' }).click();
  await picker.getByRole('button', { name: /Toutes les petites pierres/ }).click();
  await expect(page.locator('#viewer-description')).toContainText('38 petites pierres en émeraude');
  await scope.getByRole('button', { name: 'Pierre centrale' }).click();
  await expect(picker.locator('[aria-live]')).toHaveText('Pierre centrale');
});

test('la bague tourne pour présenter la pierre choisie à la caméra', async ({ page }) => {
  await page.goto('/fr/configurateur/ring-003?debug=1');
  await ready(page);
  // Caméra passée de l'autre côté de la bague, puis la petite pierre la plus cachée.
  await page.evaluate(() => window.__jr!.orbit(180));
  const facings = await page.evaluate(() => Array.from({ length: 38 }, (_, i) => window.__jr!.stoneFacing('A__gem_side', i)));
  const hidden = facings.indexOf(Math.min(...facings));
  expect(facings[hidden]).toBeLessThan(0.3);
  await page.getByRole('button', { name: 'Changer une pierre' }).click();
  const picker = page.getByTestId('stone-picker');
  for (let i = 0; i <= hidden; i++) await picker.getByRole('button', { name: 'Pierre suivante' }).click();
  await expect(picker).toContainText(`Petite pierre ${hidden + 1} sur 38`);
  await expect
    .poll(() => page.evaluate((n) => window.__jr!.stoneFacing('A__gem_side', n), hidden), { timeout: 30_000 })
    .toBeGreaterThan(0.75);
});
