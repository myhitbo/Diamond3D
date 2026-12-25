import { expect, test, type Page } from '@playwright/test';
import { deflateSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

/**
 * Essayage sur photo (21/12/2026, deuxième version) : la main est détectée sur l'appareil, la bague se pose seule sur
 * l'annulaire ; le visiteur la corrige au doigt ; l'image s'enregistre ; rien n'est envoyé, aucune requête vers un autre domaine.
 */
const fixture = (name: string) => fileURLToPath(new URL(`../fixtures/essayage/${name}`, import.meta.url));

async function ready(page: Page) {
  await page.waitForFunction(() => window.__jr?.ready === true, null, { timeout: 60_000 });
}

/** Pose écrite par la page sur la couche du bijou : centre (x, y), largeur du doigt et angle, en pixels CSS du cadre. */
async function placement(page: Page) {
  const v = await page.getByTestId('tryon-jewel').getAttribute('data-placement');
  if (!v) return null;
  const [x, y, width, angle] = v.split(',').map(Number);
  return { x, y, width, angle };
}

/** Attend la fin de la détection (le modèle se charge à la première photo ; lent en rendu logiciel). */
async function detected(page: Page) {
  const status = page.getByTestId('tryon-status');
  await expect(status).toHaveAttribute('data-status', /^(found|none|error)$/, { timeout: 90_000 });
  return status.getAttribute('data-status');
}

/** PNG uni de 320 × 240 (couleur de peau), fabriqué dans le test : aucune main dessus. */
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

test('la bague se pose seule sur l’annulaire, se règle au doigt, s’enregistre ; rien ne part du navigateur', async ({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const sent: string[] = [];
  const hosts = new Set<string>();
  page.on('request', (r) => {
    if (r.method() !== 'GET') sent.push(r.url());
    // Les adresses blob: et data: (photo locale, image enregistrée) n'ont pas d'hôte : seules les requêtes réseau comptent.
    const u = new URL(r.url());
    if (u.protocol === 'http:' || u.protocol === 'https:') hosts.add(u.host);
  });
  await page.goto('/fr/configurateur/ring-003?debug=1');
  await ready(page);
  const base = new URL(page.url()).host;
  await page.getByTestId('tryon-open').click();
  const bar = page.getByTestId('tryon-bar');
  await expect(bar).toContainText('Votre photo reste sur votre appareil');

  await page.getByTestId('tryon-file').setInputFiles(fixture('mains-dos.jpg'));
  expect(await detected(page)).toBe('found');
  const jewel = page.getByTestId('tryon-jewel');
  await expect(jewel).toHaveAttribute('data-side', 'back');
  const frame = (await page.getByTestId('tryon-backdrop').boundingBox())!;
  const p = (await placement(page))!;
  // Photo de deux mains, montrée entière : la bague est sur la main de gauche, à la largeur d'un doigt, doigt vers le haut.
  expect(p.x).toBeGreaterThan(0);
  expect(p.x).toBeLessThan(frame.width / 2);
  expect(p.width).toBeGreaterThan(frame.width * 0.015);
  expect(p.width).toBeLessThan(frame.width * 0.12);
  expect(Math.abs(p.angle + 90)).toBeLessThan(30);

  // Autre doigt : la bague change de place.
  await bar.getByRole('button', { name: 'Majeur', exact: true }).click();
  await expect.poll(async () => (await placement(page))!.x).not.toBe(p.x);
  await bar.getByRole('button', { name: 'Annulaire', exact: true }).click();
  await expect.poll(async () => (await placement(page))!.x).toBe(p.x);

  // Glisser déplace la bague ; « Replacer sur le doigt » la remet.
  const gestures = page.getByTestId('tryon-gestures');
  const g = (await gestures.boundingBox())!;
  await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2);
  await page.mouse.down();
  await page.mouse.move(g.x + g.width / 2 + 30, g.y + g.height / 2 + 10, { steps: 4 });
  await page.mouse.up();
  await expect.poll(async () => Math.round((await placement(page))!.x - p.x)).toBe(30);
  await page.getByTestId('tryon-replace').click();
  await expect.poll(async () => (await placement(page))!.x).toBe(p.x);
  // Au clavier : + agrandit, 0 replace.
  await gestures.focus();
  await page.keyboard.press('+');
  await expect.poll(async () => (await placement(page))!.width).toBeGreaterThan(p.width);
  await page.keyboard.press('0');
  await expect.poll(async () => (await placement(page))!.width).toBe(p.width);

  const download = page.waitForEvent('download');
  await page.getByTestId('tryon-save').click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('essayage-jr-diamond-ring-003.jpg');
  const jpeg = Buffer.concat(await (await file.createReadStream()).toArray());
  expect(jpeg.subarray(0, 2).toString('hex')).toBe('ffd8');
  expect(jpeg.length).toBeGreaterThan(10_000);
  await expect(page.getByRole('status').filter({ hasText: 'Image enregistrée' })).toBeAttached();

  // Paume vers l'objectif : la 3D montre le dessous de l'anneau.
  await page.getByTestId('tryon-file').setInputFiles(fixture('main-paume.jpg'));
  await expect(page.getByTestId('tryon-status')).toHaveAttribute('data-status', 'found', { timeout: 60_000 });
  await expect(jewel).toHaveAttribute('data-side', 'palm');

  // Sans main sur la photo : la bague attend au centre, le message dit quoi faire.
  await page.getByTestId('tryon-file').setInputFiles({ name: 'mur.png', mimeType: 'image/png', buffer: skinPng() });
  expect(await detected(page)).toBe('none');
  await expect(page.getByTestId('tryon-status')).toContainText('Aucune main trouvée');
  const c = (await placement(page))!;
  expect(Math.abs(c.x - frame.width / 2)).toBeLessThan(2);

  await bar.getByRole('button', { name: 'Quitter l’essayage' }).click();
  await expect(page.getByTestId('tryon-backdrop')).toHaveCount(0);
  await expect(jewel).not.toHaveAttribute('data-placement');
  await expect(page.getByTestId('tryon-open')).toBeVisible();
  expect(sent.filter((u) => !u.includes('/_vercel/'))).toEqual([]);
  expect([...hosts].filter((h) => h !== base)).toEqual([]);
  expect(errors).toEqual([]);
});

/**
 * Vraies mains de femme, sans bijou (Wikimedia Commons et Burst, voir `tests/fixtures/essayage/README.md`) : la bague se pose sur la première
 * phalange de l'annulaire. Position attendue relevée sur chaque photo et contrôlée à l'œil le 21/12 (planche
 * `/mnt/project-files/essayage-photo/`), en fraction de l'image affichée (u à droite, v vers le bas) ; w = largeur du doigt.
 * Sur une photo à deux mains de même taille, la main retenue peut changer d'un moteur à l'autre : chaque annulaire possible
 * est alors listé.
 */
// `problem` : pose que l'essayage ne sait pas montrer juste (`poseProblem`, captures annotées du propriétaire du 22/12) : la bague
// n'est pas montrée et le message dit comment reprendre la photo. Sa pose n'est qu'approchée : l'écart au point attendu n'est
// mesuré que sur les mains à plat (le doigt pointé vers l'objectif de `femme-soin` donnait 1,49 largeur dans l'intégration continue
// d'iPhone et 0,17 ici).
const WOMEN_HANDS: { file: string; side?: 'back' | 'palm'; problem?: string; rings: { u: number; v: number; w: number }[] }[] = [
  // Largeurs mesurées en travers du doigt sur l'image le 21/12 au soir (relevés d'abord à l'œil, 0,068 et 0,044 pour la paume, trop étroits).
  { file: 'femme-dos-1.jpg', side: 'back', rings: [{ u: 0.386, v: 0.449, w: 0.098 }] },
  // Dos et paume côte à côte : la paume, plus grande dans l'image, est retenue.
  { file: 'femme-dos-paume.jpg', side: 'palm', problem: 'palm', rings: [{ u: 0.818, v: 0.53, w: 0.052 }] },
  { file: 'femme-mains.jpg', problem: 'side', rings: [{ u: 0.327, v: 0.172, w: 0.054 }] },
  { file: 'femme-soin.jpg', problem: 'toward', rings: [{ u: 0.419, v: 0.669, w: 0.081 }] },
];

test('vraies mains de femme : la bague se pose sur l’annulaire de chaque photo', async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto('/fr/configurateur/ring-003?debug=1');
  await ready(page);
  await page.getByTestId('tryon-open').click();
  for (const hand of WOMEN_HANDS) {
    const photo = page.getByTestId('tryon-backdrop').locator('img');
    const before = (await photo.count()) ? await photo.getAttribute('src') : null;
    await page.getByTestId('tryon-file').setInputFiles(fixture(hand.file));
    // La photo précédente reste affichée jusqu'à la nouvelle : attendre que celle-ci soit chargée avant de lire la détection.
    await expect
      .poll(() => photo.evaluate((img: HTMLImageElement, prev) => img.src !== prev && img.complete && img.naturalWidth > 0, before), { timeout: 30_000 })
      .toBe(true);
    await expect.poll(() => detected(page), { timeout: 90_000 }).toBe('found');
    if (hand.side) await expect(page.getByTestId('tryon-jewel')).toHaveAttribute('data-side', hand.side);
    const jewel = page.getByTestId('tryon-jewel');
    if (hand.problem) {
      // Bague cachée, consigne affichée, enregistrement impossible ; « Afficher quand même » la montre.
      await expect(page.getByTestId('tryon-status')).toHaveAttribute('data-problem', hand.problem);
      await expect(jewel).toHaveAttribute('data-hidden', '');
      await expect(page.getByTestId('tryon-save')).toBeDisabled();
      await page.getByTestId('tryon-force').click();
      await expect(jewel).not.toHaveAttribute('data-hidden');
      await expect(page.getByTestId('tryon-save')).toBeEnabled();
      await expect(page.getByTestId('tryon-status')).toContainText('approchée');
    } else {
      await expect(page.getByTestId('tryon-status')).not.toHaveAttribute('data-problem');
      await expect(jewel).not.toHaveAttribute('data-hidden');
    }
    // Pose stable : un message plus long (doigt tourné vers l'objectif) agrandit la barre, le cadre rapetisse et la pose est
    // recalculée une image plus tard ; lue avant, elle vaut pour l'ancien cadre (échec iPhone du 21/12 sur `femme-soin`).
    await expect
      .poll(
        async () => {
          const a = await page.getByTestId('tryon-jewel').getAttribute('data-placement');
          await page.waitForTimeout(400);
          return a !== null && a === (await page.getByTestId('tryon-jewel').getAttribute('data-placement'));
        },
        { timeout: 15_000 },
      )
      .toBe(true);
    // Écart au point attendu, en largeurs de doigt, et largeur posée comparée à celle attendue (image affichée en contain).
    const m = await page.evaluate((rings) => {
      const jewel = document.querySelector<HTMLElement>('[data-testid=tryon-jewel]');
      const img = document.querySelector<HTMLImageElement>('[data-testid=tryon-backdrop] img');
      if (!jewel?.dataset.placement || !img?.naturalWidth || !jewel.parentElement) return null;
      const [x, y, width] = jewel.dataset.placement.split(',').map(Number);
      const f = jewel.parentElement.getBoundingClientRect();
      const b = img.getBoundingClientRect();
      const s = Math.min(b.width / img.naturalWidth, b.height / img.naturalHeight);
      const cw = img.naturalWidth * s;
      const ch = img.naturalHeight * s;
      const ox = b.x + (b.width - cw) / 2 - f.x;
      const oy = b.y + (b.height - ch) / 2 - f.y;
      // L'annulaire attendu le plus proche de la bague posée.
      const fits = rings.map(({ u, v, w }) => ({
        offset: Math.round((Math.hypot(x - ox - u * cw, y - oy - v * ch) / (w * cw)) * 100) / 100,
        width: Math.round((width / (w * cw)) * 100) / 100,
      }));
      // Pose, cadre et image relevés dans le message d'échec (un écart vu seulement dans l'intégration continue, 22/12).
      const where = `pose ${jewel.dataset.placement}, cadre ${Math.round(f.width)}×${Math.round(f.height)}, image ${Math.round(ox)},${Math.round(oy)} ${Math.round(cw)}×${Math.round(ch)}`;
      return { ...fits.sort((a, b) => a.offset - b.offset)[0], where };
    }, hand.rings);
    expect(m, hand.file).not.toBeNull();
    if (hand.problem) continue;
    expect(m!.offset, `${hand.file} : écart au point attendu (largeurs de doigt) ; ${m!.where}`).toBeLessThan(0.75);
    expect(m!.width, `${hand.file} : largeur posée / attendue`).toBeGreaterThan(0.75);
    expect(m!.width, `${hand.file} : largeur posée / attendue`).toBeLessThan(1.3);
  }
});
