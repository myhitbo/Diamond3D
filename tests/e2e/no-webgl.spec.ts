import { expect, test } from '@playwright/test';

// WebGL coupé dans la page elle-même (getContext renvoie null pour webgl et webgl2) :
// marche dans tous les navigateurs, contrairement aux options de lancement propres à Chromium.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      if (type === 'webgl' || type === 'webgl2' || type === 'experimental-webgl') return null;
      return (original as (...a: unknown[]) => unknown).call(this, type, ...rest);
    } as typeof original;
  });
});

test('sans WebGL : message explicite, options toujours lisibles', async ({ page }) => {
  await page.goto('/fr/configurateur/ring-001');
  await expect(page.getByText('WebGL indisponible', { exact: false })).toBeVisible();
  // « exact » : la bibliothèque de modèles dit aussi « réalisés par l’atelier sur devis ».
  await expect(page.getByText('Sur devis', { exact: true })).toBeVisible();
});

test('sans WebGL : image fixe de la bague dans le métal choisi, sans les commandes de la vue 3D', async ({ page }) => {
  await page.goto('/fr/configurateur/ring-001?metal=rose-gold-18k');
  const poster = page.getByTestId('poster');
  await expect(poster).toBeVisible();
  await expect(poster).toHaveAttribute('src', '/images/affiches/ring-001-rose-gold-18k.webp');
  await expect(poster).toHaveAttribute('alt', 'Ensemble marquise, Or rose 18 carats');
  await expect.poll(() => poster.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth)).toBeGreaterThan(0);
  // Les vues et l'aide aux gestes ne commanderaient rien.
  await expect(page.getByRole('group', { name: 'Angles de vue' })).toHaveCount(0);
  await expect(page.getByText('Glisser ou flèches du clavier', { exact: false })).toHaveCount(0);
});

