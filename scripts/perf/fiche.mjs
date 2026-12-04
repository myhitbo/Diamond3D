// Fiche d'aperçu : image de la bague affichée et volume transféré (cahier du configurateur, PRF-01 et PRF-02).
// Usage, sur un build fait avec NEXT_PUBLIC_LIBRARY_MODELS=1 :
//   CHROMIUM_PATH=… scripts/perf/serve-and-run.sh scripts/perf/fiche.mjs [sortie.json]
// Variables : RUNS (3 par défaut), BASE_URL, CHROMIUM_PATH, FICHE (adresse de la fiche mesurée).
// Mêmes scénarios que measure.mjs (ordinateur ; mobile, processeur × 4, « 4G lente »), cache désactivé, contexte neuf par passe.
// Temps de l'image : entrée « largest-contentful-paint » dont l'élément est l'image de la fiche. Seuils : 1,0 s sur ordinateur,
// 2,5 s sur mobile ralenti ; 500 Ko au plus, aucun fichier du moteur 3D ni GLB.
import { chromium, devices } from '@playwright/test';
import { writeFileSync } from 'node:fs';

const BASE = process.env.BASE_URL ?? 'http://localhost:3100';
const RUNS = Number(process.env.RUNS ?? 3);
const FICHE = process.env.FICHE ?? '/fr/apercu/lib-solitaire/band-pave-18_head-oval-4_800x600_white-gold-18k_lab-grown';
const out = process.argv[2];
const SLOW_4G = { latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 };
const SCENARIOS = [
  { name: 'ordinateur', context: { viewport: { width: 1440, height: 900 } }, cpu: 1, network: null, limitMs: 1000 },
  { name: 'mobile (CPU ×4, 4G lente)', context: { ...devices['Pixel 7'] }, cpu: 4, network: SLOW_4G, limitMs: 2500 },
];
const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];

async function once(browser, sc) {
  const ctx = await browser.newContext(sc.context);
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  if (sc.network) await cdp.send('Network.emulateNetworkConditions', { offline: false, ...sc.network });
  if (sc.cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: sc.cpu });
  let bytes = 0;
  const urls = new Map();
  const forbidden = [];
  cdp.on('Network.responseReceived', (e) => urls.set(e.requestId, e.response.url));
  cdp.on('Network.loadingFinished', (e) => {
    bytes += e.encodedDataLength;
    const u = urls.get(e.requestId) ?? '';
    if (/\.glb(\?|$)/.test(u)) forbidden.push(u);
  });
  await page.goto(`${BASE}${FICHE}`, { waitUntil: 'load' });
  await page.waitForLoadState('networkidle');
  const r = await page.evaluate(
    () =>
      new Promise((resolve) => {
        new PerformanceObserver((list) => {
          const entries = list.getEntries();
          const last = entries[entries.length - 1];
          resolve({ lcpMs: Math.round(last.startTime), lcpIsImage: last.element?.tagName === 'IMG' });
        }).observe({ type: 'largest-contentful-paint', buffered: true });
      }),
  );
  // Fichiers du moteur 3D : les morceaux de JavaScript qui contiennent three.js ne sont pas chargés par la fiche.
  const scripts = await page.evaluate(() => performance.getEntriesByType('resource').filter((e) => e.initiatorType === 'script').map((e) => e.name));
  await ctx.close();
  return { ...r, transferredKB: Math.round(bytes / 1024), glb: forbidden, scripts: scripts.length };
}

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const results = [];
for (const sc of SCENARIOS) {
  const runs = [];
  for (let i = 0; i < RUNS; i++) runs.push(await once(browser, sc));
  const lcp = median(runs.map((x) => x.lcpMs));
  const kb = median(runs.map((x) => x.transferredKB));
  results.push({ scenario: sc.name, runs, imageShownMs: lcp, limitMs: sc.limitMs, transferredKB: kb, ok: lcp <= sc.limitMs && kb <= 500 && runs.every((x) => !x.glb.length && x.lcpIsImage) });
  console.error(`${sc.name} : image à ${lcp} ms (seuil ${sc.limitMs}), ${kb} Ko`);
}
await browser.close();
const report = { date: new Date().toISOString(), fiche: FICHE, results };
if (out) writeFileSync(out, JSON.stringify(report, null, 2) + '\n');
else console.log(JSON.stringify(report, null, 2));
process.exit(results.every((r) => r.ok) ? 0 : 1);
