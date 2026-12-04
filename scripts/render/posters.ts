// Images fixes de la scène du configurateur : une par modèle et par métal, composition et pierres par défaut, vue 3/4.
// Elles s'affichent pendant le chargement de la 3D, puis la première image 3D les recouvre exactement ; sans WebGL, elles
// la remplacent (`posterPath`, src/lib/configurator/logic.ts).
//
// Usage, après `npm run build` : CHROMIUM_PATH=… npm run render:posters [modèle…]
// Bagues assemblées : NEXT_PUBLIC_LIBRARY_MODELS=1 au build et au lancement du script.
// (serveur de production sur le port 3100 via scripts/perf/serve-and-run.sh).
//
// Capture : le canevas lui-même (`toDataURL`, tampon conservé par `?debug=1`), donc sans l'interface ni le fond de la page,
// avec sa transparence. Sans lumière au sol ni ombre (`affiche=1`) : leur dégradé, coupé au bord du carré, faisait des bandes ;
// elles apparaissent avec la 3D. On garde le carré central de la hauteur du canevas : la caméra a
// un champ vertical fixe, c'est ce carré que la page superpose à la scène (`.poster`, Configurator.module.css).
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import sharp from 'sharp';
import { ALL_LIBRARY_MODELS, MODELS } from '@/models';
import { LIBRARY_ENABLED } from '@/config/library';
import { POSTER_DIR } from '@/lib/configurator/logic';

type Probe = { ready?: boolean; quality?: string };

const SIZE = 800;
const only = process.argv.slice(2);
const out = `public${POSTER_DIR}`;
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
// Écran de 1440 × 900 : scène d'environ 1019 × 763 px CSS ; facteur 2 pour une marge de netteté avant la réduction à 800 px.
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
let count = 0;
// Bagues assemblées (IMG-11) : seulement sur un build fait avec l'interrupteur ouvert, où leur page existe.
for (const m of [...Object.values(MODELS), ...(LIBRARY_ENABLED ? Object.values(ALL_LIBRARY_MODELS) : [])]) {
  if (only.length && !only.includes(m.id)) continue;
  for (const metal of m.metals.options) {
    await page.goto(`http://localhost:3100/fr/configurateur/${m.id}?metal=${metal}&debug=1&quality=high&affiche=1`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => (window as unknown as { __jr?: Probe }).__jr?.ready, null, { timeout: 180_000 });
    await page.waitForTimeout(1500);
    const quality = await page.evaluate(() => (window as unknown as { __jr?: Probe }).__jr?.quality);
    // Le rendu logiciel peut faire basculer la scène en rendu simplifié : l'image ne montrerait pas les vraies pierres.
    if (quality !== 'high') throw new Error(`${m.id} ${metal} : rendu « ${quality} », image non écrite`);
    const dataUrl = await page.evaluate(() => document.querySelector('canvas')!.toDataURL('image/png'));
    const png = Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64');
    const { width = 0, height = 0 } = await sharp(png).metadata();
    const side = Math.min(width, height);
    const file = `${out}/${m.id}-${metal}.webp`;
    await sharp(png)
      .extract({ left: Math.round((width - side) / 2), top: Math.round((height - side) / 2), width: side, height: side })
      .resize(SIZE, SIZE)
      .webp({ quality: 76, alphaQuality: 75, effort: 6 })
      .toFile(file);
    count++;
    console.log(`${file} (canevas ${width} × ${height})`);
  }
}
await browser.close();
if (!count) throw new Error(`aucun modèle ne correspond à ${only.join(', ')}`);
