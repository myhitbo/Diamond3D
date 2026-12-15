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
  // Une pierre tournée vers la caméra : une pierre cachée par l'anneau ne se choisit plus à travers le métal (7/12).
  await tapStone(page, 'A__gem_side', 28);
  const picker = page.getByTestId('stone-picker');
  await expect(picker).toBeVisible({ timeout: 30_000 });
  await expect(picker).toContainText('Petite pierre 29 sur 38');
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

test('chaque petite pierre visible se choisit en la touchant, même à quelques pixels de son centre ; un glisser ne choisit rien', async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto('/fr/configurateur/ring-003?debug=1');
  await ready(page);
  const box = (await page.locator('canvas').first().boundingBox())!;
  // Pierres bien tournées vers la caméra, dans le cadre.
  const stones = await page.evaluate(() => {
    const out: { stone: number; x: number; y: number }[] = [];
    for (let s = 0; s < 38; s++) {
      const pt = window.__jr!.stonePoint('A__gem_side', s);
      if (pt && window.__jr!.stoneFacing('A__gem_side', s) > 0.6) out.push({ stone: s, x: pt.x, y: pt.y });
    }
    return out;
  });
  expect(stones.length).toBeGreaterThan(5);
  const picker = page.getByTestId('stone-picker');
  for (const s of stones) {
    // 3 px à côté du centre : l'ancien toucher exact, sur une pierre de 8 px, échouait déjà là sur téléphone.
    await page.mouse.click(box.x + s.x + 3, box.y + s.y);
    await expect(picker.locator('[aria-live]'), `pierre ${s.stone + 1}`).toHaveText(`Petite pierre ${s.stone + 1} sur 38`, { timeout: 30_000 });
    await picker.getByRole('button', { name: 'Fermer' }).click();
    await expect(picker).toHaveCount(0);
    // La vue revient au 3/4 : attendre que la pierre suivante soit revenue à sa place.
    await expect.poll(async () => (await page.evaluate((i) => window.__jr!.stonePoint('A__gem_side', i), s.stone))?.x, { timeout: 30_000 }).toBeCloseTo(s.x, 0);
  }
  // Un glisser sur une pierre fait tourner la vue et ne choisit rien.
  const first = stones[0];
  await page.mouse.move(box.x + first.x, box.y + first.y);
  await page.mouse.down();
  await page.mouse.move(box.x + first.x + 40, box.y + first.y + 5, { steps: 4 });
  await page.mouse.up();
  await expect(picker).toHaveCount(0);
});

test('zoomer sur une pierre puis la toucher : la vue reste où le visiteur l’a réglée', async ({ page, browserName, isMobile }) => {
  await page.goto('/fr/configurateur/ring-003?debug=1');
  await ready(page);
  const start = await page.evaluate(() => window.__jr!.cameraDistance());
  // Zoom de la molette vers une petite pierre : elle reste sous le pointeur et grossit.
  const box = (await page.locator('canvas').first().boundingBox())!;
  const before = (await page.evaluate(() => window.__jr!.stonePoint('A__gem_side', 28)))!;
  // WebKit mobile n'a pas de molette dans Playwright : le bouton + y fait le zoom (vers le centre de la vue).
  if (browserName === 'webkit' && isMobile) {
    await page.getByRole('group', { name: 'Zoom' }).getByRole('button', { name: 'Zoomer', exact: true }).click();
  } else {
    await page.mouse.move(box.x + before.x, box.y + before.y);
    await page.mouse.wheel(0, -600);
  }
  await expect.poll(() => page.evaluate(() => window.__jr!.cameraDistance()), { timeout: 30_000 }).toBeLessThan(start * 0.9);
  await page.waitForTimeout(1_500);
  const distance = await page.evaluate(() => window.__jr!.cameraDistance());
  await tapStone(page, 'A__gem_side', 28);
  const picker = page.getByTestId('stone-picker');
  await expect(picker.locator('[aria-live]')).toHaveText('Petite pierre 29 sur 38', { timeout: 30_000 });
  // Pierre touchée : ni rotation ni zoom automatiques, et « Fermer » ne ramène pas la vue de départ.
  await page.waitForTimeout(1_000);
  expect(await page.evaluate(() => window.__jr!.cameraDistance())).toBeCloseTo(distance, 1);
  await picker.getByRole('button', { name: 'Fermer' }).click();
  await page.waitForTimeout(1_000);
  expect(await page.evaluate(() => window.__jr!.cameraDistance())).toBeCloseTo(distance, 1);
  // Un bouton de vue recentre la bague entière.
  await page.getByRole('button', { name: 'Dessus' }).click();
  await expect.poll(() => page.evaluate(() => window.__jr!.cameraDistance()), { timeout: 30_000 }).toBeCloseTo(start, 0);
  const zoomIn = page.getByRole('group', { name: 'Zoom' }).getByRole('button', { name: 'Zoomer', exact: true });
  for (let i = 0; i < 4; i++) await zoomIn.click();
  // Quatre pas d'un quart : la caméra est au moins deux fois plus près, plus près que l'ancienne limite (45 %).
  await expect.poll(() => page.evaluate(() => window.__jr!.cameraDistance()), { timeout: 30_000 }).toBeLessThan(start * 0.4);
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
