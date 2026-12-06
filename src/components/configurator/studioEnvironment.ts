import * as THREE from 'three';

/**
 * Environnement de studio procédural (HDR, équirectangulaire), généré localement : aucun téléchargement, aucune licence
 * d'image tierce. Il imite un studio de photographie de joaillerie : un studio sombre et de grandes boîtes à lumière
 * dégradées. Le métal poli ne montre que ce qu'il reflète : sur un fond clair uniforme il paraît
 * mat et « en plastique » ; c'est l'alternance de noir et de lumières dégradées qui dessine les rondeurs et les reflets.
 *
 * Repère : longitude = atan2(z, x) en degrés (convention de three.js pour une carte équirectangulaire), latitude = hauteur.
 * La caméra de la vue 3/4 est vers la longitude 44° : la lumière principale est placée de ce côté, derrière l'observateur.
 */
type Light = {
  lon: number;
  lat: number;
  /** Largeur et hauteur en degrés. */
  w: number;
  h: number;
  intensity: number;
  /** Part du bord qui s'estompe (0 : bord net, 1 : dégradé jusqu'au centre). */
  feather: number;
  /** Dégradé vertical dans la boîte (0 : uniforme ; 1 : du plein en haut à zéro en bas). */
  gradient?: number;
  warm?: boolean;
};

// Éclairage « doux » (choisi par le propriétaire le 20/11 : l'éclairage précédent, à bandes fines et points vifs, donnait
// « trop de reflets ») : de grandes boîtes dégradées seulement, un fond moins noir.
const STUDIO: Light[] = [
  { lon: 40, lat: 32, w: 130, h: 70, intensity: 6.5, feather: 0.8, gradient: 0.45 }, // principale, derrière l'observateur
  { lon: 0, lat: 80, w: 360, h: 30, intensity: 3.5, feather: 0.9 }, // plafond
  { lon: -70, lat: 12, w: 50, h: 80, intensity: 4.5, feather: 0.85 }, // côté gauche
  { lon: 130, lat: 12, w: 45, h: 80, intensity: 4.2, feather: 0.85 }, // côté droit
  { lon: -140, lat: 22, w: 110, h: 45, intensity: 3.2, feather: 0.8, warm: true }, // contre-jour chaud
  { lon: 60, lat: -14, w: 150, h: 22, intensity: 2, feather: 0.9 }, // réflecteur bas
];

/**
 * Variante « pierres » : mêmes lumières, plus de nombreuses bandes fines. C'est la technique des photographes de diamants
 * (contraste noir et blanc) : une pierre qui réfracte un fond uniforme paraît grise et terne.
 */
const GEM_STRIPS: Light[] = Array.from({ length: 22 }, (_, i) => ({
  lon: -180 + i * (360 / 22) + (i % 2) * 6,
  lat: -25 + ((i * 37) % 80),
  w: 3 + (i % 3) * 3,
  h: 24 + ((i * 13) % 44),
  intensity: 12 + (i % 4) * 5,
  feather: 0.25,
}));

const smoothstep = (e0: number, e1: number, x: number) => {
  const t = Math.min(Math.max((x - e0) / (e1 - e0), 0), 1);
  return t * t * (3 - 2 * t);
};

/**
 * Studio clair (pages à fond clair) : une tente de lumière, donc un fond lumineux, les mêmes grandes boîtes, et des « drapeaux »
 * sombres (les cartons noirs des photographes) qui dessinent les bords du métal. Sans eux, un métal poli dans une tente blanche
 * est uniformément clair et perd son volume. Ils assombrissent sans aller au noir : sur une page crème, un reflet noir à
 * l'intérieur du jonc se lit comme une brûlure.
 */
const FLAGS: { lon: number; lat: number; w: number; h: number; strength: number }[] = [
  { lon: -105, lat: 5, w: 30, h: 130, strength: 0.7 },
  { lon: 165, lat: 0, w: 40, h: 120, strength: 0.68 },
  { lon: 95, lat: -30, w: 70, h: 36, strength: 0.55 },
  { lon: 0, lat: 28, w: 16, h: 70, strength: 0.5 },
  { lon: -40, lat: -40, w: 60, h: 30, strength: 0.45 },
];

/**
 * Ton du studio reflété par le métal :
 * - `dark` : studio sombre à grandes boîtes dégradées (éclairage « doux » choisi le 20/11). Ses fonds presque noirs, reflétés
 *   par tout le jonc, tirent l'or jaune vers le bronze, l'or rose vers le cuivre et l'or blanc vers l'acier (critique du 30/11) ;
 * - `light` : tente claire et drapeaux sombres, pour les pages à fond clair (version C de l'accueil) ;
 * - `mid` : la même tente, plus sombre sous l'horizon, avec des drapeaux plus marqués. Le métal garde sa teinte et le poli son
 *   contraste ; le fond reste celui de la page, puisque le canevas est transparent (planche A/B/C du 30/11, ligne C).
 */
export type StudioTone = 'dark' | 'light' | 'mid' | 'jewel';

type Flag = { lon: number; lat: number; w: number; h: number; strength: number };

/**
 * Ton `jewel` (6/12) : le studio que reflète le métal du configurateur. Boîtes à lumière très claires sur une tente en
 * demi-teinte, dessous plus sombre, drapeaux noirs en accents : le métal poli a des reflets clairs (presque blancs au cœur des
 * boîtes, teintés sur leurs bords) et des reflets sombres, comme sous les boîtes d'un photographe de joaillerie. Dans une tente
 * presque uniforme (`mid`), il n'avait ni les uns ni les autres : l'or y tournait au kaki, l'or blanc à l'acier gris.
 *
 * Dessiné pour la vue 3/4 (la caméra est vers 46° de longitude, 30° de latitude), que le studio suit quand la caméra tourne
 * (`Rig`, `Viewer.tsx`). Dans cette vue, la surface extérieure de l'anneau reflète un cercle du fond du studio : la boîte de
 * droite, le contre-jour chaud, et entre eux les drapeaux ; les faces verticales (griffes) reflètent la latitude −30°, où se
 * trouve le réflecteur bas. Niveaux contrôlés avec un relevé de ces directions : l'anneau ne doit tomber ni dans le noir
 * (sous 0,05 : un métal blanc paraît noirci) ni dans une demi-teinte uniforme (0,3 partout : il paraît satiné).
 */
type Pair = [number, number];
type Tent = { horizon: number; zenith: number; nadir: number; fall: number; lights: Light[]; flags: Flag[]; tint: { base: Pair; light: Pair; warm: Pair } };
const JEWEL: Tent = {
  // Lumière presque neutre (vert et bleu rapportés au rouge) : plus chaude, comme dans les autres tons, elle tirait l'or blanc
  // et le platine vers le crème ; tout à fait neutre, l'or jaune tournait au citron (planche du 6/12).
  tint: { base: [0.978, 0.945], light: [0.99, 0.972], warm: [0.9, 0.77] },
  horizon: 0.55,
  zenith: 0.9,
  nadir: 0.12,
  fall: 1.5,
  lights: [
    { lon: 50, lat: 38, w: 110, h: 60, intensity: 9, feather: 0.6, gradient: 0.35 }, // principale, derrière l'observateur
    { lon: 0, lat: 82, w: 360, h: 28, intensity: 3, feather: 0.9 }, // plafond
    { lon: -70, lat: 12, w: 44, h: 80, intensity: 7, feather: 0.6 }, // côté gauche
    { lon: 132, lat: 12, w: 40, h: 80, intensity: 7, feather: 0.6 }, // côté droit
    { lon: -140, lat: 24, w: 100, h: 44, intensity: 6, feather: 0.6, warm: true }, // contre-jour chaud
    { lon: 44, lat: -26, w: 150, h: 30, intensity: 2, feather: 0.8 }, // réflecteur bas, côté observateur
  ],
  flags: [
    { lon: -105, lat: 5, w: 36, h: 140, strength: 0.8 },
    { lon: 170, lat: 22, w: 36, h: 80, strength: 0.85 },
    { lon: 150, lat: -40, w: 60, h: 36, strength: 0.6 },
    { lon: 92, lat: -34, w: 70, h: 40, strength: 0.6 },
    { lon: 0, lat: 28, w: 20, h: 80, strength: 0.75 },
    { lon: -40, lat: -44, w: 70, h: 34, strength: 0.5 },
    { lon: 95, lat: 40, w: 24, h: 70, strength: 0.75 },
  ],
};

/** `gem-center` : studio des pierres resserré pour la pierre centrale, dont les grandes facettes montrent de larges zones. */
export type StudioVariant = 'metal' | 'gem' | 'gem-center';

/**
 * Petites sources vives, en plus des bandes, pour la pierre centrale : une marquise de 16,5 mm réfracte de grandes zones du
 * studio, qui paraissent grises et unies sans ces points (technique des photographes : nombreuses petites lumières).
 */
const GEM_SPARKS: Light[] = Array.from({ length: 36 }, (_, i) => ({
  lon: -180 + i * 10 + ((i * 7) % 5),
  lat: -12 + ((i * 53) % 78),
  w: 1.5 + (i % 3),
  h: 5 + ((i * 11) % 16),
  intensity: 18 + (i % 5) * 5,
  feather: 0.3,
}));

/**
 * Le calcul ne parcourt que la boîte de chaque source et de chaque drapeau : son coût suit la surface éclairée, pas le produit
 * « pixels × sources » (3,7 millions de passages pour le seul studio des pierres auparavant, sur le fil principal au montage).
 */
export function createStudioEnvironment(width = 1024, variant: StudioVariant = 'metal', tone: StudioTone = 'dark'): THREE.DataTexture {
  const gem = variant !== 'metal';
  // Les pierres gardent le studio sombre à bandes quel que soit le ton : c'est le contraste qui les fait briller.
  const tent = !gem && tone !== 'dark';
  const mid = tone === 'mid';
  const jewel = tent && tone === 'jewel' ? JEWEL : null;
  const lights = variant === 'gem-center' ? [...STUDIO, ...GEM_STRIPS, ...GEM_SPARKS] : gem ? [...STUDIO, ...GEM_STRIPS] : (jewel?.lights ?? STUDIO);
  const height = width / 2;
  const count = width * height;
  const r = new Float32Array(count);
  const g = new Float32Array(count);
  const b = new Float32Array(count);
  const latOf = (y: number) => -90 + (y / (height - 1)) * 180;
  const lonOf = (x: number) => (x / width) * 360 - 180;
  /** Lignes et colonnes (avec le raccord à ±180°) couvertes par une boîte centrée en (lon, lat), de w × h degrés. */
  const box = (lon: number, lat: number, w: number, h: number, visit: (i: number, ax: number, ay: number, lat: number) => void) => {
    const y0 = Math.max(0, Math.floor(((lat - h / 2 + 90) / 180) * (height - 1)));
    const y1 = Math.min(height - 1, Math.ceil(((lat + h / 2 + 90) / 180) * (height - 1)));
    const span = Math.min(width, 2 * Math.ceil((w / 2 / 360) * width) + 3);
    const first = Math.round(((lon + 180) / 360) * width) - Math.floor(span / 2);
    for (let y = y0; y <= y1; y++) {
      const la = latOf(y);
      const ay = Math.abs(la - lat) / (h / 2);
      if (ay >= 1) continue;
      for (let c = first; c < first + span; c++) {
        const x = ((c % width) + width) % width;
        let dl = Math.abs(lonOf(x) - lon);
        if (dl > 180) dl = 360 - dl;
        const ax = dl / (w / 2);
        if (ax < 1) visit(y * width + x, ax, ay, la);
      }
    }
  };

  for (let y = 0; y < height; y++) {
    // Ligne 0 = bas de la texture (v = 0) = sol ; dernière ligne = zénith.
    const lat = latOf(y);
    // Fond presque noir, sol à peine plus clair (le bijou s'y reflète par-dessous) et fine ligne d'horizon.
    const floor = lat < 0 ? 0.16 * smoothstep(0, -40, lat) : 0;
    const horizon = 0.12 * Math.exp(-((lat / 5) ** 2));
    const sinLat = Math.sin((lat * Math.PI) / 180);
    // Tente : lumineuse au zénith, plus sombre sous l'horizon (le métal garde des ombres, sans noir).
    // Pierres sur page claire : un fond de studio gris clair au lieu du noir (elles restent contrastées par les bandes).
    const gemLift = tone === 'light' && gem ? 0.3 + 0.2 * Math.max(sinLat, 0) : 0;
    const base = jewel
      ? sinLat >= 0
        ? jewel.horizon + (jewel.zenith - jewel.horizon) * sinLat
        : jewel.nadir + (jewel.horizon - jewel.nadir) * (1 + sinLat) ** jewel.fall
      : tent
        ? (mid ? 0.42 : 0.62) + 0.5 * Math.max(sinLat, 0) - (mid ? 0.34 : 0.24) * Math.max(-sinLat, 0)
        : 0.05 + floor + horizon + gemLift;
    r.fill(base, y * width, (y + 1) * width);
    g.fill(base * (jewel ? jewel.tint.base[0] : 0.97), y * width, (y + 1) * width);
    b.fill(base * (jewel ? jewel.tint.base[1] : 0.92), y * width, (y + 1) * width);
  }
  for (const s of lights) {
    box(s.lon, s.lat, s.w, s.h, (i, ax, ay, lat) => {
      let k = s.intensity * smoothstep(1, 1 - s.feather, ax) * smoothstep(1, 1 - s.feather, ay);
      if (s.gradient) k *= 1 - s.gradient * (0.5 - (0.5 * (lat - s.lat)) / (s.h / 2));
      r[i] += k;
      const tint = jewel ? (s.warm ? jewel.tint.warm : jewel.tint.light) : s.warm ? [0.88, 0.72] : [0.985, 0.96];
      g[i] += k * tint[0];
      b[i] += k * tint[1];
    });
  }
  if (tent) {
    for (const f of jewel?.flags ?? FLAGS) {
      const strength = Math.min(f.strength * (mid ? 1.3 : 1), 0.93);
      box(f.lon, f.lat, f.w, f.h, (i, ax, ay) => {
        const keep = 1 - strength * smoothstep(1, 0.55, ax) * smoothstep(1, 0.55, ay);
        r[i] *= keep;
        g[i] *= keep;
        b[i] *= keep;
      });
    }
  }
  if (gem) {
    // Couronne segmentée au zénith (comme un éclairage annulaire) : vue de dessus, la pierre renvoie surtout la lumière
    // située derrière l'observateur.
    for (let y = 0; y < height; y++) {
      const lat = latOf(y);
      if (lat <= 50) continue;
      const k = 9 * smoothstep(50, 58, lat);
      for (let x = 0; x < width; x++) {
        if (Math.sin((lonOf(x) * 14 * Math.PI) / 180) <= 0.2) continue;
        const i = y * width + x;
        r[i] += k;
        g[i] += k * 0.98;
        b[i] += k * 0.95;
      }
    }
  }
  // Demi-flottants : filtrage linéaire garanti en WebGL2, y compris sur iOS (le Float32 ne l'est pas).
  const h = THREE.DataUtils.toHalfFloat;
  const one = h(1);
  const data = new Uint16Array(count * 4);
  for (let i = 0; i < count; i++) {
    data[i * 4] = h(r[i]);
    data[i * 4 + 1] = h(g[i]);
    data[i * 4 + 2] = h(b[i]);
    data[i * 4 + 3] = one;
  }
  const tex = new THREE.DataTexture(data, width, height, THREE.RGBAFormat, THREE.HalfFloatType);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.LinearSRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}
