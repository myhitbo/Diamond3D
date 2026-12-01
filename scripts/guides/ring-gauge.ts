/**
 * Gabarit de taille de bague à imprimer (suggestion de l'atelier, 27/11/2026 : « il y a des PDF où le client pose une
 * bague qu'il a déjà et voit la taille de son doigt »). Une page A4 par langue : un disque par taille européenne, au
 * diamètre intérieur exact de la bague, un trait de 50 mm et un cadre de carte bancaire pour contrôler l'impression.
 *
 *   CHROMIUM_PATH=… npm run guides:gauge              épreuves dans docs/atelier/gabarit/ (mention « à valider »)
 *   CHROMIUM_PATH=… npm run guides:gauge -- --final   sans la mention, même dossier (à déplacer dans public/ pour publier)
 *   python3 scripts/guides/verify_ring_gauge.py       mesure les PDF produits (diamètres, trait, cadre, format)
 *
 * Tout ce qui se mesure est dessiné en SVG dont l'unité est le millimètre (`viewBox` égal à la taille en mm) : le PDF de
 * Chromium garde ces cotes telles quelles. Un test unitaire contrôle les cotes écrites ; le script Python contrôle celles
 * du PDF. Non publié tant que l'atelier ne l'a pas essayé sur des bagues de taille connue.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BUSINESS } from '../../src/config/business';
import { ringSizeRow } from '../../src/content/guides/types';

export type GaugeLocale = 'fr' | 'en' | 'he';
export const GAUGE_LOCALES: GaugeLocale[] = ['fr', 'he', 'en'];

/** Tailles européennes du gabarit : 44 à 70 (le tableau du guide va de 46 à 66 ; l'atelier fabrique toute taille). */
export const GAUGE_SIZES = Array.from({ length: 27 }, (_, i) => 44 + i);
/** Taille européenne (ISO 8653) : le tour intérieur en millimètres. Le diamètre intérieur en découle. */
export const innerDiameterMm = (size: number) => size / Math.PI;
/** Carte bancaire (ISO/IEC 7810, format ID-1) : repère d'échelle que tout le monde a sous la main. */
export const CARD = { width: 85.6, height: 53.98, radius: 3.18 };
export const SCALE_LINE_MM = 50;

/** Grille des disques : sept colonnes de 26 mm, rangs de 33 mm (le plus grand disque fait 22,3 mm). */
export const GRID = { columns: 7, cell: 26, row: 33, discY: 12.6, labelY: 28.4 };

const n3 = (v: number) => String(+v.toFixed(3));
/** Rayons : quatre décimales, soit un diamètre juste au dixième de micron. */
const n4 = (v: number) => String(+v.toFixed(4));

type Copy = {
  dir: 'ltr' | 'rtl';
  title: string;
  lede: string;
  steps: string[];
  scaleTitle: string;
  scaleCard: string;
  scaleLine: string;
  notes: string[];
  other: string[];
  footer: string[];
  draft: string;
  diameter: (mm: string, us: string) => string;
};

const PHONE = BUSINESS.phone ?? '';
const SITE = 'jr-diamond.vercel.app';

export const COPY: Record<GaugeLocale, Copy> = {
  fr: {
    dir: 'ltr',
    title: 'Gabarit de taille de bague',
    lede: 'Pour lire votre taille sur une bague que vous portez déjà.',
    steps: [
      'Imprimez cette page à 100 % (« taille réelle »). Ne choisissez pas « ajuster à la page ».',
      'Contrôlez l’impression : le trait doit mesurer 50 mm à la règle, et une carte bancaire doit recouvrir exactement le cadre. Sinon les disques sont faux : réimprimez.',
      'Posez sur les disques une bague qui va au doigt voulu. Votre taille est celle du disque qui remplit exactement l’intérieur de l’anneau : vous le voyez en entier, sans blanc entre lui et le métal.',
      'Entre deux tailles, prenez la plus grande, et donnez ce chiffre dans votre demande de devis.',
    ],
    scaleTitle: 'Contrôle de l’impression',
    scaleCard: 'Une carte bancaire recouvre exactement ce cadre',
    scaleLine: '50 mm',
    notes: [
      'Les chiffres sont les tailles européennes : le tour intérieur de la bague en millimètres (norme ISO 8653). Sous chaque disque : le diamètre intérieur et l’équivalent américain approché.',
      'Un anneau large serre davantage : prévoyez une taille un peu plus grande. La première mise à taille est offerte.',
      'Sans imprimante : mesurez à la règle le diamètre intérieur de la bague, de bord à bord, et lisez la taille sous le disque de ce diamètre.',
    ],
    other: ['Plus petit', 'ou plus grand ?', 'L’atelier fabrique', 'toute taille.'],
    footer: ['JR Diamond', 'atelier de joaillerie, Ramat Gan', `WhatsApp <bdi dir="ltr">${PHONE}</bdi>`, `<bdi dir="ltr">${SITE}</bdi>`],
    draft: 'Épreuve du 1/12/2026 : à valider par l’atelier avant diffusion.',
    diameter: (mm, us) => `⌀ ${mm} mm · US ${us}`,
  },
  en: {
    dir: 'ltr',
    title: 'Printable ring size gauge',
    lede: 'To read your size from a ring you already wear.',
    steps: [
      'Print this page at 100% (“actual size”). Do not choose “fit to page”.',
      'Check the print: the line must measure 50 mm with a ruler, and a bank card must cover the frame exactly. If not, the discs are wrong: print again.',
      'Place a ring that fits the intended finger over the discs. Your size is the disc that exactly fills the inside of the ring: you see all of it, with no white between it and the metal.',
      'Between two sizes, choose the larger one, and give that number in your quote request.',
    ],
    scaleTitle: 'Print check',
    scaleCard: 'A bank card covers this frame exactly',
    scaleLine: '50 mm',
    notes: [
      'The numbers are European sizes: the inner circumference of the ring in millimetres (ISO 8653). Under each disc: the inner diameter and the approximate US size.',
      'A wide band fits tighter: allow a slightly larger size. The first resizing is free.',
      'No printer? Measure the inner diameter of the ring with a ruler, edge to edge, and read the size under the disc with that diameter.',
    ],
    other: ['Smaller', 'or larger?', 'The workshop makes', 'any size.'],
    footer: ['JR Diamond', 'jewellery workshop, Ramat Gan', `WhatsApp <bdi dir="ltr">${PHONE}</bdi>`, `<bdi dir="ltr">${SITE}</bdi>`],
    draft: 'Proof of 1 December 2026: to be validated by the workshop before release.',
    diameter: (mm, us) => `⌀ ${mm} mm · US ${us}`,
  },
  he: {
    dir: 'rtl',
    title: 'מד מידת טבעת להדפסה',
    lede: 'כדי לקרוא את המידה שלכם מטבעת שאתם כבר עונדים.',
    steps: [
      'הדפיסו את הדף ב־100% („גודל אמיתי”). אל תבחרו „התאמה לדף”.',
      'בדקו את ההדפסה: אורך הקו צריך להיות 50 מ״מ בסרגל, וכרטיס אשראי צריך לכסות בדיוק את המסגרת. אם לא, העיגולים אינם מדויקים: הדפיסו שוב.',
      'הניחו על העיגולים טבעת שמתאימה לאצבע הרצויה. המידה שלכם היא של העיגול שממלא בדיוק את פנים הטבעת: רואים את כולו, בלי רווח לבן בינו לבין המתכת.',
      'בין שתי מידות, בחרו בגדולה, וכתבו את המספר בבקשת הצעת המחיר.',
    ],
    scaleTitle: 'בדיקת ההדפסה',
    scaleCard: 'כרטיס אשראי מכסה בדיוק את המסגרת',
    scaleLine: '50 מ״מ',
    notes: [
      'המספרים הם מידות אירופיות: ההיקף הפנימי של הטבעת במילימטרים (תקן ISO 8653). מתחת לכל עיגול: הקוטר הפנימי והמידה האמריקאית המקורבת.',
      'טבעת רחבה לוחצת יותר: בחרו מידה מעט גדולה יותר. התאמת המידה הראשונה ללא תשלום.',
      'אין מדפסת? מדדו בסרגל את הקוטר הפנימי של הטבעת, מקצה לקצה, וקראו את המידה שמתחת לעיגול בקוטר הזה.',
    ],
    other: ['קטן יותר', 'או גדול יותר?', 'הסדנה מייצרת', 'כל מידה.'],
    footer: ['<bdi dir="ltr">JR Diamond</bdi>', 'סדנת תכשיטים, רמת גן', `וואטסאפ <bdi dir="ltr">${PHONE}</bdi>`, `<bdi dir="ltr">${SITE}</bdi>`],
    draft: 'הגהה מיום 1.12.2026: לאישור הסדנה לפני הפצה.',
    // Marque gauche-à-droite après la taille américaine : sans elle, la fraction (« ¼ ») passe devant « US » dans une ligne en hébreu.
    diameter: (mm, us) => `⌀ ${mm} מ״מ · US ${us}\u200E`,
  },
};

/** Position (colonne, rang) d'une taille dans la grille ; en hébreu, les tailles se lisent de droite à gauche. */
export function cellOf(index: number, locale: GaugeLocale) {
  const column = index % GRID.columns;
  return { column: COPY[locale].dir === 'rtl' ? GRID.columns - 1 - column : column, row: Math.floor(index / GRID.columns) };
}

/** Grille des disques : un disque plein au diamètre intérieur exact (classe `disc`), son liseré tracé à l'intérieur. */
export function discsSvg(locale: GaugeLocale): string {
  const t = COPY[locale];
  const rows = Math.ceil((GAUGE_SIZES.length + 1) / GRID.columns);
  const width = GRID.columns * GRID.cell;
  const height = rows * GRID.row;
  const guideLocale = locale === 'fr' ? 'fr' : 'en';
  let body = '';
  GAUGE_SIZES.forEach((size, i) => {
    const { column, row } = cellOf(i, locale);
    const cx = column * GRID.cell + GRID.cell / 2;
    const cy = row * GRID.row + GRID.discY;
    const r = innerDiameterMm(size) / 2;
    const info = ringSizeRow(size, guideLocale);
    body += `<circle class="disc" data-size="${size}" cx="${n3(cx)}" cy="${n3(cy)}" r="${n4(r)}"/>`;
    body += `<circle class="rim" cx="${n3(cx)}" cy="${n3(cy)}" r="${n4(r - 0.1)}"/>`;
    body += `<text class="size" x="${n3(cx)}" y="${n3(cy)}">${size}</text>`;
    body += `<text class="dia" x="${n3(cx)}" y="${n3(row * GRID.row + GRID.labelY)}">${t.diameter(info.diameterMm, info.us)}</text>`;
  });
  // Dernière case : l'atelier fabrique aussi les tailles hors du gabarit.
  const last = cellOf(GAUGE_SIZES.length, locale);
  const ox = last.column * GRID.cell + GRID.cell / 2;
  const oy = last.row * GRID.row + GRID.discY - 5.4;
  t.other.forEach((line, k) => {
    body += `<text class="other" x="${n3(ox)}" y="${n3(oy + k * 3.6)}">${line}</text>`;
  });
  return `<svg class="discs" xmlns="http://www.w3.org/2000/svg" width="${width}mm" height="${height}mm" viewBox="0 0 ${width} ${height}">${body}</svg>`;
}

/** Contrôle de l'impression : cadre d'une carte bancaire, avec un trait de 50 mm à l'intérieur. */
export function scaleSvg(locale: GaugeLocale): string {
  const t = COPY[locale];
  const pad = 0.4;
  const width = CARD.width + 2 * pad;
  const height = CARD.height + 2 * pad;
  const x0 = pad + (CARD.width - SCALE_LINE_MM) / 2;
  const y = pad + 33;
  const body =
    `<rect class="card" x="${pad}" y="${pad}" width="${CARD.width}" height="${CARD.height}" rx="${CARD.radius}"/>` +
    `<text class="scaleTitle" x="${n3(width / 2)}" y="${n3(pad + 10)}">${t.scaleTitle}</text>` +
    `<text class="scaleNote" x="${n3(width / 2)}" y="${n3(pad + 16.5)}">${t.scaleCard}</text>` +
    `<line class="scale" x1="${n3(x0)}" y1="${n3(y)}" x2="${n3(x0 + SCALE_LINE_MM)}" y2="${n3(y)}"/>` +
    `<line class="tick" x1="${n3(x0)}" y1="${n3(y - 2.5)}" x2="${n3(x0)}" y2="${n3(y + 2.5)}"/>` +
    `<line class="tick" x1="${n3(x0 + SCALE_LINE_MM)}" y1="${n3(y - 2.5)}" x2="${n3(x0 + SCALE_LINE_MM)}" y2="${n3(y + 2.5)}"/>` +
    `<text class="scaleLabel" x="${n3(width / 2)}" y="${n3(y + 7.5)}">${t.scaleLine}</text>`;
  return `<svg class="check" xmlns="http://www.w3.org/2000/svg" width="${n3(width)}mm" height="${n3(height)}mm" viewBox="0 0 ${n3(width)} ${n3(height)}">${body}</svg>`;
}

const STYLE = `
@page { size: A4; margin: 0; }
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; }
body { width: 210mm; height: 297mm; color: #1f1c18; font-family: 'Jost', 'Assistant', sans-serif; font-size: 9.4pt; line-height: 1.42; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
[dir='rtl'] body, body[dir='rtl'] { font-family: 'Assistant', 'Jost', sans-serif; font-size: 10pt; }
.page { position: relative; width: 210mm; height: 297mm; padding: 13mm 14mm 0; overflow: hidden; }
.brand { display: flex; align-items: center; gap: 3mm; font-size: 7.6pt; letter-spacing: 0.32em; text-transform: uppercase; color: #7d6232; }
.brand::after { content: ''; flex: 1; height: 0.2mm; background: #c9b38a; }
[dir='rtl'] .brand { letter-spacing: 0.2em; }
h1 { margin: 3.2mm 0 0; font-family: 'Bodoni Moda', 'Frank Ruhl Libre', serif; font-size: 25pt; font-weight: 400; line-height: 1.05; letter-spacing: -0.01em; }
[dir='rtl'] h1 { font-family: 'Frank Ruhl Libre', 'Bodoni Moda', serif; font-weight: 500; letter-spacing: 0; }
.lede { margin: 1.6mm 0 0; font-size: 10.5pt; color: #6d665c; }
.top { display: flex; gap: 7mm; align-items: flex-start; margin-top: 5.5mm; }
.steps { flex: 1; margin: 0; padding: 0; list-style: none; counter-reset: step; }
.steps li { position: relative; margin: 0 0 2.6mm; padding-inline-start: 8mm; counter-increment: step; }
.steps li::before { content: counter(step); position: absolute; inset-inline-start: 0; top: -0.6mm; width: 5.6mm; height: 5.6mm; border: 0.2mm solid #9c7f4c; border-radius: 50%; font-family: 'Bodoni Moda', 'Frank Ruhl Libre', serif; font-size: 10pt; line-height: 5.2mm; text-align: center; color: #7d6232; }
svg { display: block; flex: none; }
.card { fill: none; stroke: #1f1c18; stroke-width: 0.2; stroke-dasharray: 1.4 0.9; }
.scale { stroke: #1f1c18; stroke-width: 0.3; }
.tick { stroke: #1f1c18; stroke-width: 0.2; }
.check text, .discs text { text-anchor: middle; font-family: 'Jost', 'Assistant', sans-serif; fill: #1f1c18; }
[dir='rtl'] .check text, [dir='rtl'] .discs text { font-family: 'Assistant', 'Jost', sans-serif; }
.scaleTitle { font-size: 2.7px; letter-spacing: 0.5px; text-transform: uppercase; fill: #7d6232 !important; }
[dir='rtl'] .scaleTitle { letter-spacing: 0.2px; font-size: 3.1px; }
.scaleNote { font-size: 3px; }
.scaleLabel { font-size: 3.4px; font-weight: 500; }
.discs { margin: 5mm auto 0; }
.disc { fill: #e3d6b8; }
.rim { fill: none; stroke: #1f1c18; stroke-width: 0.2; }
.size { font-size: 4.6px; font-weight: 500; dominant-baseline: central; }
.dia { font-size: 2.6px; fill: #4a443c !important; }
.other { font-size: 2.9px; fill: #6d665c !important; }
.notes { margin: 3.5mm 0 0; padding: 0; list-style: none; font-size: 8.6pt; color: #4a443c; }
.notes li { margin: 0 0 1.2mm; }
[dir='rtl'] .notes { font-size: 9.2pt; }
footer { position: absolute; inset-inline: 14mm; bottom: 8mm; padding-top: 2mm; border-top: 0.2mm solid #c9b38a; font-size: 7.6pt; line-height: 1.5; color: #6d665c; }
footer span { display: block; }
footer bdi { white-space: nowrap; }
footer .draft { color: #7d6232; }
`;

/** La page entière, pour une langue. `fontsCss` : règles @font-face (fichiers locaux) ; vide dans les tests. */
export function gaugeHtml(locale: GaugeLocale, options: { draft: boolean; fontsCss?: string }): string {
  const t = COPY[locale];
  return `<!doctype html>
<html lang="${locale}" dir="${t.dir}">
<head>
<meta charset="utf-8">
<title>${t.title} · JR Diamond</title>
<style>${options.fontsCss ?? ''}${STYLE}</style>
</head>
<body dir="${t.dir}">
<div class="page">
  <div class="brand">JR Diamond</div>
  <h1>${t.title}</h1>
  <p class="lede">${t.lede}</p>
  <div class="top">
    <ol class="steps">${t.steps.map((s) => `<li>${s}</li>`).join('')}</ol>
    ${scaleSvg(locale)}
  </div>
  ${discsSvg(locale)}
  <ul class="notes">${t.notes.map((s) => `<li>${s}</li>`).join('')}</ul>
  <footer><span>${t.footer.join(' · ')}</span>${options.draft ? `<span class="draft">${t.draft}</span>` : ''}</footer>
</div>
</body>
</html>
`;
}

/* ---------- Fabrication des PDF (hors des tests) ---------- */

const here = path.dirname(fileURLToPath(import.meta.url));

/** Polices du site (Google Fonts, licence OFL), téléchargées une fois dans `.fonts/` (hors du dépôt). */
function fontsCss(): string {
  const dir = path.join(here, '.fonts');
  const file = path.join(dir, 'fonts.css');
  if (!fs.existsSync(file)) {
    fs.mkdirSync(dir, { recursive: true });
    const api = 'https://fonts.googleapis.com/css2?family=Bodoni+Moda:opsz,wght@6..96,400..600&family=Jost:wght@400;500&family=Frank+Ruhl+Libre:wght@400;500&family=Assistant:wght@400;600&display=swap';
    const ua = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36';
    const css = execFileSync('curl', ['-sS', '--max-time', '40', '-A', ua, api], { encoding: 'utf8' });
    const keep: string[] = [];
    let n = 0;
    for (const m of css.matchAll(/\/\* ([a-z-]+) \*\/\s*(@font-face \{[^}]*\})/g)) {
      if (!['latin', 'latin-ext', 'hebrew'].includes(m[1])) continue;
      const url = m[2].match(/url\((https:[^)]+)\)/)?.[1];
      if (!url) continue;
      const name = `police-${n++}.woff2`;
      execFileSync('curl', ['-sS', '--max-time', '60', '-o', path.join(dir, name), url]);
      keep.push(m[2].replace(url, name));
    }
    if (!keep.length) throw new Error('Polices : aucune règle @font-face reçue de Google Fonts.');
    fs.writeFileSync(file, `${keep.join('\n')}\n`);
    console.log(`polices : ${keep.length} fichiers téléchargés`);
  }
  // Adresses absolues : la page est ouverte depuis un autre dossier.
  return fs.readFileSync(file, 'utf8').replace(/url\((police-\d+\.woff2)\)/g, (_, f: string) => `url(file://${path.join(dir, f)})`);
}

export const fileName = (locale: GaugeLocale) => `JR-Diamond_gabarit-taille-bague_${locale}.pdf`;

async function build() {
  const draft = !process.argv.includes('--final');
  const outDir = path.resolve(here, '../../docs/atelier/gabarit');
  fs.mkdirSync(outDir, { recursive: true });
  const css = fontsCss();
  const { chromium } = await import('playwright');
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  try {
    for (const locale of GAUGE_LOCALES) {
      const html = path.join(here, '.fonts', `gabarit-${locale}.html`);
      fs.writeFileSync(html, gaugeHtml(locale, { draft, fontsCss: css }));
      const page = await browser.newPage();
      await page.goto(`file://${html}`);
      await page.evaluate(() => document.fonts.ready);
      // La page ne doit pas déborder : une seconde page décalerait tout à l'impression recto.
      const overflow = await page.evaluate(() => document.documentElement.scrollHeight - Math.round((297 * 96) / 25.4));
      if (overflow > 1) throw new Error(`${locale} : la page dépasse de ${overflow} px.`);
      const out = path.join(outDir, fileName(locale));
      await page.pdf({ path: out, format: 'A4', printBackground: true, margin: { top: '0', right: '0', bottom: '0', left: '0' }, preferCSSPageSize: true });
      await page.close();
      fs.rmSync(html);
      console.log(`${path.relative(process.cwd(), out)} : ${(fs.statSync(out).size / 1024).toFixed(0)} Ko${draft ? ' (épreuve)' : ''}`);
    }
  } finally {
    await browser.close();
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  build().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
