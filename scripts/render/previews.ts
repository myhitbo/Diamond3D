// Images d'aperçu (cahier du configurateur, section 11) : une par combinaison visuelle de chaque modèle affiché, bagues d'atelier
// comprises, au format IMG-02 (JPEG 1080 × 1080, sRGB, 200 Ko au plus), sur le gabarit de `src/config/previews.ts`.
//
// Usage, après un build avec l'interrupteur ouvert (NEXT_PUBLIC_LIBRARY_MODELS=1 npm run build) :
//   CHROMIUM_PATH=… NEXT_PUBLIC_LIBRARY_MODELS=1 npm run render:previews [-- <modèle>…] [--essai] [--tout]
// (serveur de production sur le port 3100 via scripts/perf/serve-and-run.sh).
//
// Incrémental (IMG-06) : seules les images absentes ou périmées d'après le manifeste sont refaites ; `--tout` les refait toutes ;
// une image « manual » n'est jamais touchée. `--essai` : les six images d'essai du gabarit (deux formes, trois métaux, IMG-04),
// écrites aussi dans `public/images/apercus/essai/`.
//
// Méthode : la page du configurateur, en qualité complète, sans lumière au sol ni ombre (`affiche=1`), est ouverte une fois par
// modèle ; chaque configuration y est appliquée par la sonde (`__jr.apply`), sans recharger la page. On attend que les pièces
// affichées soient exactement celles de la configuration (sonde), puis on lit le canevas (transparent) et on le pose sur le fond
// du gabarit. La caméra est celle de la scène (EF-07) ; le cadrage de l'image est fixé une fois par modèle, sur toutes ses géométries.
// Le script s'arrête si la scène passe en rendu simplifié (IMG-05).
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { chromium, type Page } from 'playwright';
import sharp from 'sharp';
import { ALL_LIBRARY_MODELS, MODELS } from '@/models';
import { PREVIEW_TEMPLATE as T } from '@/config/previews';
import { LIBRARY_ENABLED } from '@/config/library';
import { configParams, PREVIEW_DIR, PREVIEW_VERSION, type AnyConfig, type AnyModel } from '@/lib/configurator/share';
import { imageEntry, imageHash, readManifest, scenePieces, visualCombinations, MANIFEST_FILE, type Manifest } from '@/lib/previews/manifest';

type Probe = { ready?: boolean; quality?: string; pending?: boolean; apply: (q: string) => void; pieces: () => { key: string; matrix: number[] }[] };

const args = process.argv.slice(2);
const all = args.includes('--tout');
const trial = args.includes('--essai');
const only = args.filter((a) => !a.startsWith('--'));
if (!LIBRARY_ENABLED) throw new Error('interrupteur fermé : lancer avec NEXT_PUBLIC_LIBRARY_MODELS=1, sur un build fait de même');

const models: AnyModel[] = [...Object.values(MODELS), ...Object.values(ALL_LIBRARY_MODELS)].filter((m) => !only.length || only.includes(m.id));
if (!models.length) throw new Error(`aucun modèle ne correspond à ${only.join(', ')}`);
const OUT = join('public', PREVIEW_DIR);
const manifest: Manifest = readManifest();
manifest.version = PREVIEW_VERSION;

/** Six images d'essai (IMG-04) : deux formes de pierre, trois métaux, les deux anneaux. */
const TRIAL: Record<string, string>[] = [
  { band: 'band-classic-18', head: 'head-round-4', 'stone-size': '650', metal: 'yellow-gold-14k' },
  { band: 'band-classic-18', head: 'head-oval-4', 'stone-size': '800x600', metal: 'white-gold-18k' },
  { band: 'band-pave-18', head: 'head-round-6', 'stone-size': '580', metal: 'rose-gold-14k' },
  { band: 'band-pave-18', head: 'head-oval-4', 'stone-size': '900x700', metal: 'yellow-gold-14k' },
  { band: 'band-classic-18', head: 'head-round-6', 'stone-size': '520', metal: 'platinum-950' },
  { band: 'band-pave-18', head: 'head-round-4', 'stone-size': '650', metal: 'white-gold-18k' },
];

/** Fond du gabarit : le dégradé de la scène, en SVG, rendu une fois. */
async function background(): Promise<Buffer> {
  const s = T.sizePx;
  const b = T.background;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}"><defs><radialGradient id="g" cx="${b.center[0]}" cy="${b.center[1]}" r="0.5" gradientTransform="translate(${b.center[0]} ${b.center[1]}) scale(${b.ellipse[0] * 2} ${b.ellipse[1] * 2}) translate(${-b.center[0]} ${-b.center[1]})"><stop offset="0" stop-color="${b.inner}"/><stop offset="${b.middleStop}" stop-color="${b.middle}"/><stop offset="1" stop-color="${b.outer}"/></radialGradient></defs><rect width="100%" height="100%" fill="${b.outer}"/><rect width="100%" height="100%" fill="url(#g)"/></svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

async function waitShown(page: Page, expected: { key: string; matrix: number[] }[]) {
  const want = JSON.stringify(expected.map((p) => [p.key, p.matrix.map((v) => +v.toFixed(5))]).sort());
  await page.waitForFunction(
    (w) => {
      const jr = (window as unknown as { __jr?: Probe }).__jr;
      if (!jr?.ready || jr.pending) return false;
      return JSON.stringify(jr.pieces().map((p) => [p.key, p.matrix.map((v) => +v.toFixed(5))]).sort()) === w;
    },
    want,
    { timeout: 120_000 },
  );
  // Deux images de plus : compilation des matériaux des pierres, puis rendu stable.
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 250)))));
}

async function capture(page: Page): Promise<{ png: Buffer }> {
  const quality = await page.evaluate(() => (window as unknown as { __jr?: Probe }).__jr?.quality);
  if (quality !== 'high') throw new Error(`rendu « ${quality} » : la scène est passée en rendu simplifié, image non écrite (IMG-05)`);
  const dataUrl = await page.evaluate(() => document.querySelector('canvas')!.toDataURL('image/png'));
  return { png: Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64') };
}

/** Boîte des pixels non transparents du canevas : [gauche, haut, droite, bas], en pixels. */
async function alphaBox(png: Buffer): Promise<[number, number, number, number]> {
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let [l, t, r, b] = [info.width, info.height, -1, -1];
  for (let y = 0; y < info.height; y++)
    for (let x = 0; x < info.width; x++)
      if (data[(y * info.width + x) * 4 + 3] > 8) {
        if (x < l) l = x;
        if (x > r) r = x;
        if (y < t) t = y;
        if (y > b) b = y;
      }
  if (r < 0) throw new Error('canevas vide : aucune bague à l’écran');
  return [l, t, r + 1, b + 1];
}

type Crop = { cx: number; cy: number; side: number };

/**
 * Cadrage d'un modèle, le même pour toutes ses images : carré centré sur la boîte qui contient toutes ses géométries, assez
 * grand pour que la plus large couvre `ringWidth` de l'image et que la plus haute tienne dans `ringHeight`.
 */
function cropFor(boxes: [number, number, number, number][]): Crop {
  const l = Math.min(...boxes.map((b) => b[0]));
  const t = Math.min(...boxes.map((b) => b[1]));
  const r = Math.max(...boxes.map((b) => b[2]));
  const b = Math.max(...boxes.map((x) => x[3]));
  return { cx: (l + r) / 2, cy: (t + b) / 2, side: Math.ceil(Math.max((r - l) / T.ringWidth, (b - t) / T.ringHeight)) };
}

/** Image finale : le carré du cadrage, ramené à 1080 px, posé sur le fond du gabarit. */
async function compose(png: Buffer, crop: Crop, bg: Buffer): Promise<Buffer> {
  const pad = crop.side;
  const ring = await sharp(
    await sharp(png)
      .extend({ top: pad, bottom: pad, left: pad, right: pad, background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png()
      .toBuffer(),
  )
    .extract({ left: Math.round(crop.cx - crop.side / 2 + pad), top: Math.round(crop.cy - crop.side / 2 + pad), width: crop.side, height: crop.side })
    .resize(T.sizePx, T.sizePx)
    .png()
    .toBuffer();
  let q: number = T.jpegQuality;
  for (;;) {
    const jpg = await sharp(bg)
      .composite([{ input: ring }])
      .flatten({ background: T.background.outer })
      .toColorspace('srgb')
      .jpeg({ quality: q, mozjpeg: true, chromaSubsampling: '4:4:4' })
      .toBuffer();
    if (jpg.length <= T.maxBytes || q <= 60) return jpg;
    q -= 4;
  }
}

const apply = (page: Page, m: AnyModel, c: AnyConfig) => page.evaluate((q) => (window as unknown as { __jr: Probe }).__jr.apply(q), configParams(m, c).toString());

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
// Scène carrée de 1080 px CSS au facteur 1 : le carré central du canevas fait la taille finale avant agrandissement.
const page = await browser.newPage({ viewport: { width: 1600, height: 1080 + 137 }, deviceScaleFactor: 1.5 });
const bg = await background();
const started = Date.now();
let written = 0;
if (trial) rmSync(join('public/images/apercus/essai'), { recursive: true, force: true });

for (const m of models) {
  const combos: AnyConfig[] = visualCombinations(m);
  const todo = trial
    ? combos.filter((c) => TRIAL.some((t) => Object.entries(t).every(([k, v]) => configParams(m, c).get(k) === v)))
    : combos.filter((c) => {
        const e = manifest.images[imageEntry(m, c)];
        return !e?.manual && (all || !e || e.hash !== imageHash(m, c));
      });
  if (!todo.length) {
    console.log(`${m.id} : ${combos.length} images à jour`);
    continue;
  }
  await page.goto(`http://localhost:3100/fr/configurateur/${m.id}?debug=1&quality=high&affiche=1`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => (window as unknown as { __jr?: Probe }).__jr?.ready, null, { timeout: 180_000 });
  // Cadrage du modèle : mesuré sur chacune de ses géométries (toutes les combinaisons dans un seul métal), gardé pour toutes
  // ses images : d'une image à l'autre, la bague ne bouge pas et garde son échelle.
  const shapes = combos.filter((c) => c.metal === combos[0].metal);
  const boxes: [number, number, number, number][] = [];
  for (const c of shapes) {
    await apply(page, m, c);
    await waitShown(page, scenePieces(m, c));
    boxes.push(await alphaBox((await capture(page)).png));
  }
  const crop = cropFor(boxes);

  for (const c of todo) {
    const t0 = Date.now();
    await apply(page, m, c);
    await waitShown(page, scenePieces(m, c));
    const jpg = await compose((await capture(page)).png, crop, bg);
    const entry = imageEntry(m, c);
    const file = join(OUT, entry);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, jpg);
    if (trial) {
      mkdirSync('public/images/apercus/essai', { recursive: true });
      writeFileSync(join('public/images/apercus/essai', entry.replace('/', '__')), jpg);
    }
    manifest.images[entry] = { hash: imageHash(m, c), bytes: jpg.length };
    // Manifeste réécrit après chaque image : une interruption ne perd rien.
    writeFileSync(MANIFEST_FILE, `${JSON.stringify(sortManifest(manifest), null, 2)}\n`);
    written++;
    console.log(`${entry} — ${Math.round(jpg.length / 1024)} Ko, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  }
}
await browser.close();
const seconds = (Date.now() - started) / 1000;
console.log(`${written} image(s) écrite(s) en ${seconds.toFixed(0)} s${written ? `, ${(seconds / written).toFixed(1)} s par image en moyenne (IMG-06 : 8 s au plus)` : ''}.`);

function sortManifest(x: Manifest): Manifest {
  return { version: x.version, images: Object.fromEntries(Object.entries(x.images).sort(([a], [b]) => a.localeCompare(b))) };
}
