import { expect, test } from '@playwright/test';

// Dix styles de boutons à comparer avec l'atelier (cinq le 26/11/2026, cinq « en diamant » le 1/12) : paramètre d'adresse
// `boutons`, barre de comparaison dans le configurateur, page de comparaison. L'aspect d'origine reste celui par défaut
// tant que le propriétaire n'a pas choisi.

test('par défaut : aspect d’origine, pas de barre de comparaison', async ({ page }) => {
  await page.goto('/fr/configurateur/ring-001');
  await expect(page.locator('[data-buttons]')).toHaveAttribute('data-buttons', '1');
  await expect(page.getByRole('group', { name: 'Style des boutons' })).toHaveCount(0);
  // Le nom du métal reste lu, même s'il n'est pas affiché dans l'aspect d'origine ; le titre garde son nom court.
  await expect(page.getByRole('radio', { name: 'Or rose', exact: true })).toBeVisible();
  await expect(page.getByRole('radio', { name: '14 carats', exact: true })).toBeVisible();
});

test('le paramètre « boutons » choisit le style ; la barre change le style et l’adresse, sans recharger', async ({ page }) => {
  await page.goto('/fr/configurateur/ring-002?boutons=3');
  const root = page.locator('[data-buttons]');
  await expect(root).toHaveAttribute('data-buttons', '3');
  const bar = page.getByRole('group', { name: 'Style des boutons' });
  await expect(bar.getByRole('button')).toHaveCount(10);
  await expect(bar.getByRole('button', { name: '3 · Plaques d’or' })).toHaveAttribute('aria-pressed', 'true');
  // Dans les versions 2 à 10, le poinçon fait partie du nom du titre, et les pictogrammes sont affichés.
  await expect(page.getByRole('radio', { name: '14 carats 585 ‰' })).toBeVisible();
  await expect(page.getByRole('radio', { name: /Marquise 16,5/ }).locator('svg')).toBeVisible();

  await bar.getByRole('button', { name: '5 · Verre et lumière' }).click();
  await expect(root).toHaveAttribute('data-buttons', '5');
  await expect(page).toHaveURL(/boutons=5/);
  // Un choix du configurateur garde le style dans l'adresse.
  await page.getByRole('radio', { name: /Or rose/ }).click();
  await expect(page).toHaveURL(/metal=rose-gold-14k/);
  await expect(page).toHaveURL(/boutons=5/);
});

test('la barre de comparaison ne masque pas un élément amené en bas de l’écran (focus non masqué, WCAG 2.4.11)', async ({ page }) => {
  await page.goto('/fr/configurateur/ring-002?boutons=2');
  const bar = page.getByRole('group', { name: 'Style des boutons' });
  await expect(bar).toBeVisible();
  for (const target of [page.getByRole('radio', { name: /Platine/ }), page.getByRole('radio', { name: /Synthétique/ })]) {
    await target.evaluate((el) => el.scrollIntoView({ block: 'end' }));
    const [t, b] = await Promise.all([target.boundingBox(), bar.boundingBox()]);
    expect(t!.y + t!.height).toBeLessThanOrEqual(b!.y);
  }
});

test('styles « en diamant » : la racine le signale, chaque choix garde son nom, la barre nomme le style en cours', async ({ page }) => {
  await page.goto('/fr/configurateur/ring-002?boutons=7');
  const root = page.locator('[data-buttons]');
  await expect(root).toHaveAttribute('data-buttons', '7');
  await expect(root).toHaveAttribute('data-gem', '');
  const bar = page.getByRole('group', { name: 'Style des boutons' });
  await expect(bar.getByRole('button', { name: '7 · Diamant brillant' })).toHaveAttribute('aria-pressed', 'true');
  await expect(bar).toContainText('Diamant brillant');
  await expect(page.getByRole('radio', { name: '14 carats 585 ‰' })).toBeVisible();
  // La pierre choisie a son cadre serti (calque `::after` visible) ; une pierre au repos ne l'a pas.
  // Le clic tombe pendant la mise en place de la 3D : en rendu logiciel, elle occupe le navigateur par tâches de 0,3 à 1,2 s
  // qui se suivent (2 s en tout sur la machine de développement, avec ou sans clic ; mesuré le 6/12/2026), et aucun relevé ne
  // revient avant leur fin. Sur la machine de l'intégration continue, plus lente, le délai ordinaire de 5 s y passait : deux
  // échecs « mobile » les 4 et 5/12/2026, avec pour dernière valeur reçue celle du deuxième relevé (0,85 puis 0,80, à mi-fondu).
  const opacity = (name: string | RegExp) => page.getByRole('radio', { name }).evaluate((el) => getComputedStyle(el, '::after').opacity);
  const afterSetup = { timeout: 30_000 };
  await page.getByRole('radio', { name: '18 carats 750 ‰' }).click();
  await expect(page.getByRole('radio', { name: '18 carats 750 ‰' })).toHaveAttribute('aria-checked', 'true', afterSetup);
  await expect.poll(() => opacity('18 carats 750 ‰'), afterSetup).toBe('1');
  await expect.poll(() => opacity('14 carats 585 ‰'), afterSetup).toBe('0');
  // Dix boutons sur un seul rang, sans défilement horizontal, chacun d'au moins 24 px de côté (WCAG 2.5.8).
  const boxes = await bar.getByRole('button').evaluateAll((els) => els.map((el) => el.getBoundingClientRect()).map((r) => ({ y: Math.round(r.y), w: r.width, h: r.height })));
  expect(new Set(boxes.map((b) => b.y)).size).toBe(1);
  for (const b of boxes) {
    expect(b.w).toBeGreaterThanOrEqual(24);
    expect(b.h).toBeGreaterThanOrEqual(24);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
  // De retour à un style sans pierres, l'attribut disparaît.
  await bar.getByRole('button', { name: '10 · Serti rail' }).click();
  await expect(root).toHaveAttribute('data-gem', '');
  await bar.getByRole('button', { name: '2 · Noir et or' }).click();
  await expect(root).not.toHaveAttribute('data-gem', /.*/);
});

test('valeur inconnue : aspect d’origine, barre affichée pour choisir', async ({ page }) => {
  await page.goto('/fr/configurateur/ring-001?boutons=99');
  await expect(page.locator('[data-buttons]')).toHaveAttribute('data-buttons', '1');
  await expect(page.getByRole('group', { name: 'Style des boutons' }).getByRole('button', { name: '1 · Original' })).toHaveAttribute('aria-pressed', 'true');
});

test('page de comparaison : dix versions qui fonctionnent, non indexée, sommaire, liens vers le configurateur', async ({ page }) => {
  await page.goto('/fr/versions/boutons');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Dix styles de boutons');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
  const names = ['Original', 'Noir et or', 'Plaques d’or', 'Épuré', 'Verre et lumière', 'Diamant émeraude', 'Diamant brillant', 'Pavé de diamants', 'Diamant noir', 'Serti rail'];
  const index = page.getByRole('navigation', { name: 'Aller à une version' });
  await expect(index.getByRole('link')).toHaveCount(10);
  await expect(index.getByRole('link', { name: '8 · Pavé de diamants' })).toHaveAttribute('href', '#style-8');
  for (const [i, name] of names.entries()) {
    const n = i + 1;
    const block = page.getByRole('region', { name: `Version ${n} · ${name}` });
    await expect(block.locator('[data-buttons]')).toHaveAttribute('data-buttons', String(n));
    // Les styles 6 à 10 sont ceux « en diamant ».
    if (n >= 6) await expect(block.locator('[data-buttons]')).toHaveAttribute('data-gem', '');
    else await expect(block.locator('[data-buttons]')).not.toHaveAttribute('data-gem', /.*/);
    await expect(block.getByRole('link', { name: 'Voir dans le configurateur' })).toHaveAttribute('href', `/fr/configurateur/ring-002?boutons=${n}`);
    // Chaque bloc fonctionne : choisir « Solitaire » le coche, sans toucher aux autres blocs.
    const group = block.getByRole('radiogroup', { name: `Composition, Version ${n}`, exact: true });
    await group.getByRole('radio', { name: 'Solitaire' }).click();
    await expect(group.getByRole('radio', { name: 'Solitaire' })).toHaveAttribute('aria-checked', 'true');
    await expect(block.getByRole('button', { name: /Ronde/ })).toBeVisible();
  }
  // Nom exact : « Version 1 » est aussi le début de « Version 10 ».
  await expect(page.getByRole('radiogroup', { name: 'Composition, Version 1', exact: true }).getByRole('radio', { name: 'Solitaire' })).toHaveAttribute('aria-checked', 'true');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
});

test('page de comparaison en anglais et en hébreu', async ({ page }) => {
  await page.goto('/en/versions/boutons');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ten button styles');
  await expect(page.getByRole('region', { name: 'Version 4 · Refined' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Version 9 · Black diamond' })).toBeVisible();
  await page.goto('/he/versions/boutons');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('עשרה סגנונות לחצנים');
  await expect(page.getByRole('region', { name: 'גרסה 5 · זכוכית ואור' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'גרסה 8 · פאווה יהלומים' })).toBeVisible();
});
