/**
 * Cadres « en diamant » des styles de boutons 6 à 10 (1/12/2026).
 *
 * Chaque cadre est un petit dessin SVG découpé en neuf par `border-image` : les quatre coins gardent leur taille (pans
 * coupés, griffes, éventail de facettes), les quatre côtés s'étirent ou se répètent, le centre reste vide (la table de
 * la pierre est le fond du bouton, en CSS). Rien n'est téléchargé : les dessins sont écrits dans la feuille de style.
 *
 *   npm run buttons:frames                               réécrit les dessins dans Configurator.module.css, entre les deux repères
 *   npx tsx scripts/buttons/gem-frames.ts                affiche le bloc CSS
 *   npx tsx scripts/buttons/gem-frames.ts --json         affiche les dessins bruts (contrôle visuel)
 *
 * `tests/unit/button-styles.test.ts` échoue si la feuille de style ne porte pas ce que ce script produit.
 *
 * Unités : le `viewBox` est en pixels CSS ; `width` et `height` valent trois fois plus, pour rester net sur un écran
 * de téléphone. La valeur de `border-image-slice` d'un cadre est donc trois fois sa valeur `slice`.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

type Pt = [number, number];
/** Arrêt d'un dégradé : position de 0 à 1, couleur. */
type Stop = [number, string];
/** Rang de facettes : jusqu'où il descend (distance au bord), et ses couleurs. */
type Step = { to: number; colors: string[] };
export type GemFrame = {
  /** Côté du dessin, en pixels CSS (`viewBox`). */
  V: number;
  /** Taille d'un coin (`border-image-width`), en pixels CSS. */
  slice: number;
  /** Largeur de la bande de facettes : la bordure transparente du bouton. */
  band: number;
  repeat: 'stretch' | 'round';
  svg: string;
};

const SCALE = 3;
const K = Math.SQRT2 - 1;
const num = (v: number) => String(+v.toFixed(2)).replace(/^0\./, '.').replace(/^-0\./, '-.');
const pts = (list: Pt[]) => list.map(([x, y]) => `${num(x)},${num(y)}`).join(' ');
const polygon = (list: Pt[], fill: string) => `<path d='M${pts(list)}Z' fill='${fill}'/>`;
const closed = (list: Pt[]) => `M${pts(list)}Z`;

const svg = (V: number, defs: string, body: string) =>
  `<svg xmlns='http://www.w3.org/2000/svg' width='${V * SCALE}' height='${V * SCALE}' viewBox='0 0 ${V} ${V}'>${defs ? `<defs>${defs}</defs>` : ''}${body}</svg>`;

/** Dégradé en diagonale sur tout le dessin (métal du chaton). */
const diagonal = (id: string, V: number, stops: Stop[]) =>
  `<linearGradient id='${id}' gradientUnits='userSpaceOnUse' x1='0' y1='0' x2='${V}' y2='${V}'>${stops.map(([o, c]) => `<stop offset='${o}' stop-color='${c}'/>`).join('')}</linearGradient>`;

const GOLD: Stop[] = [
  [0, '#f6e7c0'],
  [0.3, '#b8915a'],
  [0.55, '#f3e4bd'],
  [0.8, '#a88347'],
  [1, '#dcc18a'],
];
const STEEL: Stop[] = [
  [0, '#d3dae1'],
  [0.5, '#8b97a4'],
  [1, '#6f7b88'],
];
const SILVER: Stop[] = [
  [0, '#f4f6f8'],
  [0.35, '#8e97a1'],
  [0.6, '#e3e7eb'],
  [1, '#6c7580'],
];
/* Métal des cadres dont les côtés se répètent : une couleur par côté (haut, droite, bas, gauche), fondue dans les coins.
   Un dégradé en diagonale s'y répéterait en blocs, un par motif. */
const GOLD_SIDES = ['#ecd9aa', '#b8915a', '#a07c42', '#d9c08f'];
const STEEL_SIDES = ['#c9d1d9', '#8d99a6', '#76828f', '#aeb8c2'];
const PLATINUM_SIDES = ['#eef0f3', '#b9c0c8', '#a4acb5', '#d9dde2'];

/** Fondu d'un côté au suivant, pour le coin `k` (0 : haut-gauche, puis dans le sens des aiguilles d'une montre). */
const cornerBlend = (id: string, from: string, to: string, a: Pt, b: Pt) =>
  `<linearGradient id='${id}' gradientUnits='userSpaceOnUse' x1='${num(a[0])}' y1='${num(a[1])}' x2='${num(b[0])}' y2='${num(b[1])}'><stop offset='0' stop-color='${from}'/><stop offset='1' stop-color='${to}'/></linearGradient>`;

/* ---------- Taille à gradins (émeraude) : rectangle à pans coupés, deux rangs de facettes ---------- */

/** Octogone à pans coupés de `c`, rentré de `d` : huit points, du haut à gauche dans le sens des aiguilles d'une montre. */
function octagon(V: number, c: number, d: number): Pt[] {
  const a = c + K * d;
  return [
    [a, d],
    [V - a, d],
    [V - d, a],
    [V - d, V - a],
    [V - a, V - d],
    [a, V - d],
    [d, V - a],
    [d, a],
  ];
}

/**
 * `steps` : rangs de facettes, du bord vers la table ; huit couleurs par rang (haut, pan haut-droit, droite, pan
 * bas-droit, bas, pan bas-gauche, gauche, pan haut-gauche). `prongs` : griffes plates d'or en travers des quatre pans.
 */
function stepCut({ V, c, rim, metal, base, steps, line, light, prongs }: { V: number; c: number; rim: number; metal: Stop[]; base: string; steps: Step[]; line: string; light: string; prongs?: number }) {
  const ring = (d1: number, d2: number, fill: string) => `<path fill-rule='evenodd' fill='${fill}' d='${closed(octagon(V, c, d1))}${closed(octagon(V, c, d2))}'/>`;
  const last = steps[steps.length - 1].to;
  let body = ring(rim, last, base);
  // Arêtes : le contour de chaque rang, puis les arêtes de coin (claires côté lumière, sombres à l'opposé).
  let dark = '';
  let lit = '';
  let from = rim;
  for (const step of steps) {
    const outer = octagon(V, c, from);
    const inner = octagon(V, c, step.to);
    for (let i = 0; i < 8; i++) {
      body += polygon([outer[i], outer[(i + 1) % 8], inner[(i + 1) % 8], inner[i]], step.colors[i]);
      const edge = `M${pts([outer[i]])}L${pts([inner[i]])}`;
      if (i === 0 || i === 7 || i === 6) lit += edge;
      else dark += edge;
    }
    dark += closed(inner);
    from = step.to;
  }
  body += `<g fill='none' stroke-width='.45'><path d='${dark}' stroke='${line}'/><path d='${lit}' stroke='${light}'/></g>`;
  body += ring(0, rim, 'url(#m)');
  if (prongs) {
    const outer = octagon(V, c, 0);
    const inner = octagon(V, c, prongs);
    const bars = [1, 3, 5, 7].map((i) => closed([outer[i], outer[(i + 1) % 8], inner[(i + 1) % 8], inner[i]])).join('');
    body += `<path d='${bars}' fill='url(#m)' stroke='rgba(88,62,22,.6)' stroke-width='.4' stroke-linejoin='round'/>`;
  }
  return svg(V, diagonal('m', V, metal), body);
}

const EMERALD = { V: 32, c: 9, slice: 13, band: 9, repeat: 'stretch' } as const;

const emerald = () =>
  stepCut({
    ...EMERALD,
    rim: 1,
    metal: STEEL,
    base: '#cfd8e1',
    steps: [
      { to: 5.5, colors: ['#ffffff', '#dfe6ee', '#c2ccd7', '#a9b5c2', '#b7c2ce', '#d5dde6', '#eef2f6', '#f8fafc'] },
      { to: 9, colors: ['#e6ecf2', '#cdd6df', '#b3bfcb', '#c3cdd7', '#d3dbe3', '#e3e9ef', '#f6f8fa', '#ffffff'] },
    ],
    line: 'rgba(71,85,100,.38)',
    light: 'rgba(255,255,255,.85)',
  });

const emeraldSet = () =>
  stepCut({
    ...EMERALD,
    rim: 2,
    metal: GOLD,
    base: '#dfe6ee',
    steps: [
      { to: 6, colors: ['#ffffff', '#e6f0fb', '#d3dde8', '#bfcbd8', '#ccd6e0', '#fdeccb', '#ffffff', '#ffffff'] },
      { to: 9, colors: ['#f1f5fa', '#fff0d2', '#c9d4df', '#dbe4ed', '#e4ebf2', '#e3eefa', '#ffffff', '#f4f8fc'] },
    ],
    line: 'rgba(71,85,100,.34)',
    light: 'rgba(255,255,255,.9)',
    prongs: 4.5,
  });

const blackDiamond = () =>
  stepCut({
    ...EMERALD,
    rim: 1,
    metal: SILVER,
    base: '#1b1d20',
    steps: [
      { to: 5.5, colors: ['#5d626a', '#3b3f45', '#232629', '#111214', '#191b1e', '#2e3136', '#484c53', '#70757d'] },
      { to: 9, colors: ['#2a2d32', '#1c1e22', '#0f1012', '#25282c', '#34373c', '#40444a', '#1d1f23', '#35383d'] },
    ],
    line: 'rgba(0,0,0,.55)',
    light: 'rgba(255,255,255,.3)',
  });

/* ---------- Taille brillant (coussin) : coins arrondis, couronne de facettes en dents de scie ---------- */

const BRILLIANT = { V: 44, R: 14, B: 9, M: 16, slice: 14, band: 9, repeat: 'round' } as const;

/**
 * Couronne d'un brillant vue de dessus : un rang de losanges (les facettes en cerf-volant), avec entre deux losanges un
 * triangle côté bord et un triangle côté table. `tones` : pour chaque côté (haut, droite, bas, gauche), cinq couleurs :
 * losange 1, losange 2, triangles du bord (deux tons, en alternance), triangle de table. `corners` : les couleurs des
 * deux losanges de chaque coin (haut-gauche, puis dans le sens des aiguilles d'une montre).
 */
function cushion({ rim, metal, base, tones, corners, line, prongs }: { rim: number; metal: string[]; base: string; tones: string[][]; corners: string[][]; line: string; prongs?: { at: number; r: number } }) {
  const { V, R, B, M } = BRILLIANT;
  const turn = ([x, y]: Pt, k: number): Pt => {
    let p: Pt = [x, y];
    for (let i = 0; i < k; i++) p = [V - p[1], p[0]];
    return p;
  };
  const ro = R - rim;
  const ri = R - B;
  const rm = (ro + ri) / 2;
  const mid = (rim + B) / 2;
  const w = M / 2;
  const at = (deg: number, r: number): Pt => [R + r * Math.cos((deg * Math.PI) / 180), R + r * Math.sin((deg * Math.PI) / 180)];
  /** Triangle dont un côté suit un arc, tourné de k quarts de tour. */
  const wedge = (a: Pt, b: Pt, r: number, apex: Pt, k: number, fill: string) => `<path d='M${pts([turn(a, k)])}A${num(r)},${num(r)} 0 0 1 ${pts([turn(b, k)])}L${pts([turn(apex, k)])}Z' fill='${fill}'/>`;
  const tri = (list: Pt[], k: number, fill: string) => polygon(list.map((p) => turn(p, k)), fill);
  const roundRect = (inset: number, r: number) => {
    const a = inset;
    const b = V - inset;
    const arc = `A${num(r)},${num(r)} 0 0 1 `;
    return `M${num(a + r)},${num(a)}H${num(b - r)}${arc}${num(b)},${num(a + r)}V${num(b - r)}${arc}${num(b - r)},${num(b)}H${num(a + r)}${arc}${num(a)},${num(b - r)}V${num(a + r)}${arc}${num(a + r)},${num(a)}Z`;
  };
  let body = `<path fill-rule='evenodd' fill='${base}' d='${roundRect(rim, ro)}${roundRect(B, ri)}'/>`;
  body += `<g stroke='${line}' stroke-width='.35' stroke-linejoin='round'>`;
  for (let k = 0; k < 4; k++) {
    const [kite1, kite2, edge1, edge2, star] = tones[k];
    const [, , , beforeEdge, beforeStar] = tones[(k + 3) % 4];
    // Coin : deux losanges en éventail (plus larges vers le bord), avec leurs triangles de bord et de table.
    body += wedge(at(180, ro), at(202.5, ro), ro, at(180, rm), k, beforeEdge);
    body += wedge(at(202.5, ro), at(247.5, ro), ro, at(225, rm), k, edge1);
    body += wedge(at(247.5, ro), at(270, ro), ro, at(270, rm), k, edge2);
    body += wedge(at(180, ri), at(202.5, ri), ri, at(180, rm), k, beforeStar);
    body += wedge(at(202.5, ri), at(247.5, ri), ri, at(225, rm), k, star);
    body += wedge(at(247.5, ri), at(270, ri), ri, at(270, rm), k, star);
    body += tri([at(180, rm), at(202.5, ro), at(225, rm), at(202.5, ri)], k, corners[k][0]);
    body += tri([at(225, rm), at(247.5, ro), at(270, rm), at(247.5, ri)], k, corners[k][1]);
    // Côté : deux losanges, répétés par le navigateur sur toute la longueur. Le motif commence et finit au point où deux
    // losanges se touchent : les triangles coupés par le bord du motif se referment avec le motif voisin ou avec le coin.
    const x = (u: number) => R + u;
    body += tri([[x(0), rim], [x(w / 2), rim], [x(0), mid]], k, edge2);
    body += tri([[x(w / 2), rim], [x((3 * w) / 2), rim], [x(w), mid]], k, edge1);
    body += tri([[x((3 * w) / 2), rim], [x(2 * w), rim], [x(2 * w), mid]], k, edge2);
    body += tri([[x(0), B], [x(w / 2), B], [x(0), mid]], k, star);
    body += tri([[x(w / 2), B], [x((3 * w) / 2), B], [x(w), mid]], k, star);
    body += tri([[x((3 * w) / 2), B], [x(2 * w), B], [x(2 * w), mid]], k, star);
    body += tri([[x(0), mid], [x(w / 2), rim], [x(w), mid], [x(w / 2), B]], k, kite1);
    body += tri([[x(w), mid], [x((3 * w) / 2), rim], [x(2 * w), mid], [x((3 * w) / 2), B]], k, kite2);
  }
  body += '</g>';
  // Chaton : une bande par côté, un quart d'anneau fondu par coin.
  let defs = '';
  for (let k = 0; k < 4; k++) {
    body += polygon(([[R, 0], [V - R, 0], [V - R, rim], [R, rim]] as Pt[]).map((p) => turn(p, k)), metal[k]);
    const [p0, p1, p2, p3] = ([[0, R], [R, 0], [R, rim], [rim, R]] as Pt[]).map((p) => turn(p, k));
    defs += cornerBlend(`r${k}`, metal[(k + 3) % 4], metal[k], p0, p1);
    body += `<path d='M${pts([p0])}A${R},${R} 0 0 1 ${pts([p1])}L${pts([p2])}A${num(ro)},${num(ro)} 0 0 0 ${pts([p3])}Z' fill='url(#r${k})'/>`;
  }
  if (prongs) {
    defs += `<radialGradient id='p' cx='.36' cy='.3' r='.8'><stop offset='0' stop-color='#fff6dc'/><stop offset='.5' stop-color='#d9b877'/><stop offset='1' stop-color='#8d6d3a'/></radialGradient>`;
    body += `<g fill='url(#p)' stroke='rgba(88,62,22,.6)' stroke-width='.4'>`;
    for (let k = 0; k < 4; k++) {
      const [cx, cy] = turn(at(225, prongs.at), k);
      body += `<circle cx='${num(cx)}' cy='${num(cy)}' r='${prongs.r}'/>`;
    }
    body += '</g>';
  }
  return svg(V, defs, body);
}

const brilliant = () =>
  cushion({
    rim: 1,
    metal: STEEL_SIDES,
    base: '#cfd8e1',
    tones: [
      ['#ffffff', '#e4ebf2', '#b7c3cf', '#cdd6df', '#f6f9fb'],
      ['#dde5ec', '#c3ced9', '#96a5b4', '#aebac7', '#e8edf2'],
      ['#d3dce5', '#bcc8d3', '#909faf', '#a8b5c2', '#e2e8ee'],
      ['#f8fafc', '#e0e7ee', '#b2becb', '#c8d2dc', '#f2f5f8'],
    ],
    corners: [
      ['#f4f7fa', '#ffffff'],
      ['#e9eef3', '#cfd8e1'],
      ['#c9d3dd', '#b9c5d1'],
      ['#d5dee6', '#eef2f6'],
    ],
    line: 'rgba(70,84,99,.3)',
  });

const brilliantSet = () =>
  cushion({
    rim: 2,
    metal: GOLD_SIDES,
    base: '#dfe6ee',
    tones: [
      ['#ffffff', '#fdebc8', '#c3cedb', '#d9e6f5', '#ffffff'],
      ['#e6edf4', '#d8e7f8', '#a9b7c5', '#bfcad6', '#f0f4f8'],
      ['#dfe6ee', '#fff0d2', '#a3b1c0', '#b9c5d1', '#ebf0f5'],
      ['#ffffff', '#e1ecf8', '#bdc9d5', '#d3dce5', '#f8fafc'],
    ],
    corners: [
      ['#ffffff', '#ffffff'],
      ['#f3f6f9', '#dde7f3'],
      ['#d9e1e9', '#c9d3dd'],
      ['#fdeccb', '#f4f8fc'],
    ],
    line: 'rgba(70,84,99,.28)',
    prongs: { at: 9.9, r: 3.6 },
  });

/* ---------- Pavé : un rang de petits diamants ronds dans un canal de métal, avec ses grains ---------- */

const PAVE = { V: 29, slice: 10, band: 10, M: 9, repeat: 'round' } as const;

function pave({ metal, seat, bead }: { metal: string[]; seat: string; bead: string }) {
  const { V, slice: S, M } = PAVE;
  const turn = ([x, y]: Pt, k: number): Pt => {
    let p: Pt = [x, y];
    for (let i = 0; i < k; i++) p = [V - p[1], p[0]];
    return p;
  };
  const box = (d: number) => closed([[d, d], [V - d, d], [V - d, V - d], [d, V - d]]);
  // Une pierre : son rondiste, huit facettes de couronne aux tons alternés (c'est l'alternance qui fait l'éclat), sa table.
  const ring = (r: number): Pt[] => Array.from({ length: 8 }, (_, i): Pt => [r * Math.cos(((22.5 + 45 * i) * Math.PI) / 180), r * Math.sin(((22.5 + 45 * i) * Math.PI) / 180)]);
  const outer = ring(3.7);
  const table = ring(1.85);
  const crown = ['#c3ceda', '#8796a6', '#dbe3ea', '#ffffff', '#f1f5f9', '#ffffff', '#e3e9ef', '#aab7c4'];
  let stone = `<circle r='3.8' fill='#b4c0cc' stroke='${seat}' stroke-width='.45'/>`;
  for (let i = 0; i < 8; i++) stone += polygon([outer[i], outer[(i + 1) % 8], table[(i + 1) % 8], table[i]], crown[i]);
  stone += polygon(table, '#fbfdff');
  let defs = `<g id='s'>${stone}</g>`;
  // Canal de métal : une bande par côté, un carré fondu par coin.
  let body = '';
  for (let k = 0; k < 4; k++) {
    body += polygon(([[S, 0], [V - S, 0], [V - S, S], [S, S]] as Pt[]).map((q) => turn(q, k)), metal[k]);
    defs += cornerBlend(`r${k}`, metal[(k + 3) % 4], metal[k], turn([0, S], k), turn([S, 0], k));
    body += `<path d='${closed(([[0, 0], [S, 0], [S, S], [0, S]] as Pt[]).map((q) => turn(q, k)))}' fill='url(#r${k})'/>`;
  }
  body += `<path fill='none' stroke='${seat}' stroke-width='.5' d='${box(0.25)}${box(S - 0.25)}'/>`;
  let stones = '';
  let beads = '';
  for (let k = 0; k < 4; k++) {
    const corner = turn([S / 2, S / 2], k);
    const side = turn([S + M / 2, S / 2], k);
    stones += `<use href='#s' x='${num(corner[0])}' y='${num(corner[1])}'/><use href='#s' x='${num(side[0])}' y='${num(side[1])}'/>`;
    for (const u of [S, S + M]) {
      for (const v of [1.5, S - 1.5]) {
        const [cx, cy] = turn([u, v], k);
        beads += `<circle cx='${num(cx)}' cy='${num(cy)}' r='.9'/>`;
      }
    }
  }
  body += `${stones}<g fill='${bead}' stroke='${seat}' stroke-width='.3'>${beads}</g>`;
  return svg(V, defs, body);
}

const pavePlatinum = () => pave({ metal: PLATINUM_SIDES, seat: 'rgba(60,72,86,.6)', bead: '#f7f9fa' });
const paveGold = () => pave({ metal: GOLD_SIDES, seat: 'rgba(88,62,22,.7)', bead: '#fbeecb' });

/* ---------- Baguette : rectangle à gradins, angles vifs, sans chaton (le rail d'or du groupe l'entoure) ---------- */

const BAGUETTE = { V: 20, slice: 8, band: 7, repeat: 'stretch' } as const;

/** `steps` : rangs de facettes ; quatre couleurs par rang (haut, droite, bas, gauche). */
function baguette({ steps, base, line, light, seat }: { steps: Step[]; base: string; line: string; light: string; seat: string }) {
  const { V } = BAGUETTE;
  const rect = (d: number): Pt[] => [
    [d, d],
    [V - d, d],
    [V - d, V - d],
    [d, V - d],
  ];
  const last = steps[steps.length - 1].to;
  let body = `<path fill-rule='evenodd' fill='${base}' d='${closed(rect(0))}${closed(rect(last))}'/>`;
  let from = 0;
  let dark = '';
  let lit = '';
  for (const step of steps) {
    const outer = rect(from);
    const inner = rect(step.to);
    for (let i = 0; i < 4; i++) {
      body += polygon([outer[i], outer[(i + 1) % 4], inner[(i + 1) % 4], inner[i]], step.colors[i]);
      const edge = `M${pts([outer[i]])}L${pts([inner[i]])}`;
      if (i === 0 || i === 3) lit += edge;
      else dark += edge;
    }
    dark += closed(inner);
    from = step.to;
  }
  body += `<g fill='none' stroke-width='.45'><path d='${dark}' stroke='${line}'/><path d='${lit}' stroke='${light}'/><path d='${closed(rect(0.3))}' stroke='${seat}' stroke-width='.6'/></g>`;
  return svg(V, '', body);
}

const baguetteWhite = () =>
  baguette({
    base: '#cfd8e1',
    steps: [
      { to: 4, colors: ['#ffffff', '#c6d0db', '#b3bfcb', '#eef2f6'] },
      { to: 7, colors: ['#e3e9f0', '#b9c4d0', '#d3dbe3', '#f8fafc'] },
    ],
    line: 'rgba(71,85,100,.38)',
    light: 'rgba(255,255,255,.85)',
    seat: 'rgba(88,62,22,.65)',
  });

const baguetteOnyx = () =>
  baguette({
    base: '#17181b',
    steps: [
      { to: 4, colors: ['#5d626a', '#232629', '#191b1e', '#484c53'] },
      { to: 7, colors: ['#2a2d32', '#0f1012', '#34373c', '#1d1f23'] },
    ],
    line: 'rgba(0,0,0,.6)',
    light: 'rgba(255,255,255,.28)',
    seat: 'rgba(40,28,8,.85)',
  });

/* ---------- Sortie ---------- */

export const FRAMES: Record<string, GemFrame> = {
  emerald: { ...EMERALD, svg: emerald() },
  'emerald-set': { ...EMERALD, svg: emeraldSet() },
  noir: { ...EMERALD, svg: blackDiamond() },
  brilliant: { ...BRILLIANT, svg: brilliant() },
  'brilliant-set': { ...BRILLIANT, svg: brilliantSet() },
  pave: { ...PAVE, svg: pavePlatinum() },
  'pave-gold': { ...PAVE, svg: paveGold() },
  baguette: { ...BAGUETTE, svg: baguetteWhite() },
  onyx: { ...BAGUETTE, svg: baguetteOnyx() },
};

/** Écriture en `url("data:…")` : seuls les caractères qui gêneraient une adresse sont encodés (le reste reste lisible). */
const dataUrl = (text: string) => `url("data:image/svg+xml,${text.replace(/%/g, '%25').replace(/#/g, '%23').replace(/</g, '%3C').replace(/>/g, '%3E')}")`;

export function cssBlock() {
  const lines = Object.entries(FRAMES).map(([name, f]) => `  --gem-${name}: ${dataUrl(f.svg)};`);
  return `[data-gem] .panel {\n${lines.join('\n')}\n}`;
}

export const START = '/* gem-frames:début (écrit par scripts/buttons/gem-frames.ts, ne pas modifier à la main) */';
export const END = '/* gem-frames:fin */';

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--json')) {
    process.stdout.write(JSON.stringify(FRAMES, null, 1));
  } else if (process.argv.includes('--write')) {
    const file = new URL('../../src/components/configurator/Configurator.module.css', import.meta.url);
    const css = readFileSync(file, 'utf8');
    const a = css.indexOf(START);
    const b = css.indexOf(END);
    if (a < 0 || b < a) throw new Error('Repères « gem-frames » introuvables dans Configurator.module.css');
    writeFileSync(file, `${css.slice(0, a)}${START}\n${cssBlock()}\n${css.slice(b)}`);
    console.log(`Cadres réécrits : ${Object.keys(FRAMES).length} dessins, ${cssBlock().length} caractères.`);
  } else {
    console.log(cssBlock());
  }
}
