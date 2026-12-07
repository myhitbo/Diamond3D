import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

/*
 * Deux palettes (bouton de l'en-tête) : noir et or par défaut, palette claire au choix. Le choix tient pendant la navigation
 * interne et n'est enregistré nulle part (aucun cookie, aucun stockage du navigateur) ; la palette claire passe l'audit.
 */
for (const locale of ['fr', 'he'] as const) {
  test(`palette (${locale}) : le bouton passe du noir et or au clair et revient`, async ({ page }) => {
    await page.goto(`/${locale}`);
    const html = page.locator('html');
    await expect(html).not.toHaveAttribute('data-palette', /.+/);
    const header = page.locator('.site-header');
    const dark = await header.evaluate((el) => getComputedStyle(el).backgroundColor);

    await page.locator('.palette-switch').click();
    await expect(html).toHaveAttribute('data-palette', 'claire');
    await expect.poll(() => header.evaluate((el) => getComputedStyle(el).backgroundColor)).not.toBe(dark);

    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    expect(results.violations.map((v) => `${v.id} : ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);

    expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0);
    expect(await page.context().cookies()).toEqual([]);

    await page.locator('.palette-switch').click();
    await expect(html).not.toHaveAttribute('data-palette', /.+/);
  });
}
