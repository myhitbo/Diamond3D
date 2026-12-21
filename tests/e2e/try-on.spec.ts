import { expect, test, type Page } from '@playwright/test';
import { deflateSync } from 'node:zlib';

/** Essayage sur photo (21/12/2026) : photo du visiteur sous le bijou 3D, réglages, image enregistrée, rien n'est envoyé. */
async function ready(page: Page) {
  await page.waitForFunction(() => window.__jr?.ready === true, null, { timeout: 60_000 });
}

/** PNG uni de 320 × 240 (couleur de peau), fabriqué dans le test : aucune photo de personne dans le dépôt. */
function skinPng() {
  const w = 320;
  const h = 240;
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (b: Buffer) => {
    let c = 0xffffffff;
    for (const x of b) c = crcTable[(c ^ x) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const c = Buffer.alloc(4);
    c.writeUInt32BE(crc(td));
    return Buffer.concat([len, td, c]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) raw.set([224, 172, 140], y * (w * 3 + 1) + 1 + x * 3);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

test('choisir une photo, la placer, enregistrer l’image ; aucune requête ne part avec la photo', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const posts: string[] = [];
  page.on('request', (r) => {
    if (r.method() !== 'GET') posts.push(r.url());
  });
  await page.goto('/fr/configurateur/ring-003?debug=1');
  await ready(page);
  await page.getByTestId('tryon-open').click();
  const bar = page.getByTestId('tryon-bar');
  await expect(bar).toBeVisible();
  await expect(bar).toContainText('Votre photo reste sur votre appareil');
  await page.getByTestId('tryon-file').setInputFiles({ name: 'main.png', mimeType: 'image/png', buffer: skinPng() });
  const photo = page.getByTestId('tryon-backdrop').locator('img');
  await expect(photo).toBeVisible();
  await expect(photo).toHaveJSProperty('complete', true);

  // Mode « Photo » : un glisser déplace la photo, le curseur l'agrandit.
  await bar.getByRole('button', { name: 'Photo', exact: true }).click();
  const gestures = page.getByTestId('tryon-gestures');
  const box = (await gestures.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 40, box.y + box.height / 2 + 20, { steps: 4 });
  await page.mouse.up();
  await expect(photo).toHaveAttribute('style', /translate\(40px, 20px\)/);
  await bar.getByLabel('Taille de la photo').fill('2');
  await expect(photo).toHaveAttribute('style', /scale\(2\)/);
  // Au clavier : 0 remet la photo en place.
  await gestures.focus();
  await page.keyboard.press('0');
  // WebKit écrit `translate(0px)` pour `translate(0px, 0px)`.
  await expect(photo).toHaveAttribute('style', /translate\(0px(, 0px)?\) rotate\(0deg\) scale\(1\)/);

  // Retour au bijou : le calque des gestes disparaît, la 3D reprend la main.
  await bar.getByRole('button', { name: 'Bijou', exact: true }).click();
  await expect(gestures).toHaveCount(0);

  const download = page.waitForEvent('download');
  await page.getByTestId('tryon-save').click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('essayage-jr-diamond-ring-003.jpg');
  const bytes = await (await file.createReadStream()).toArray();
  const jpeg = Buffer.concat(bytes);
  expect(jpeg.subarray(0, 2).toString('hex')).toBe('ffd8');
  expect(jpeg.length).toBeGreaterThan(10_000);
  await expect(page.getByRole('status').filter({ hasText: 'Image enregistrée' })).toBeAttached();

  await bar.getByRole('button', { name: 'Quitter l’essayage' }).click();
  await expect(page.getByTestId('tryon-backdrop')).toHaveCount(0);
  await expect(page.getByTestId('tryon-open')).toBeVisible();
  expect(posts.filter((u) => !u.includes('/_vercel/'))).toEqual([]);
  expect(errors).toEqual([]);
});
