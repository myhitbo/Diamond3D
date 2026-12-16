import * as THREE from 'three';

/*
 * Matériau du métal poli.
 *
 * Un métal poli ne montre que ce qu'il reflète. Le matériau standard de three.js ne lui fait refléter que le studio, jamais la
 * bague elle-même : le fond d'un creux (entre deux griffes, sous un chaton, entre les deux anneaux) y brille autant qu'une face
 * dégagée. Sur un bijou réel, la lumière y rebondit plusieurs fois sur le métal avant de ressortir : elle y est plus rare et plus
 * teintée (or jaune : vers l'orangé ; or rose : vers le cuivre ; métaux blancs : seulement plus sombre).
 *
 * Le fichier du modèle porte pour chaque sommet son « ouverture » : la part du studio vue de ce point (attribut `color`, écrit
 * par `scripts/models/bake-occlusion.mjs`). Pour une ouverture `a` et une réflectance `F`, la lumière qui ressort après un
 * nombre quelconque de rebonds vaut F·a / (1 − k·F·(1 − a)) : la somme des trajets à 1, 2, 3… rebonds, chaque rebond de plus
 * ne gardant que la part `k` de la lumière (`CAVITY_KEEP`). Aucun rayon n'est lancé à l'affichage : une multiplication par
 * point de l'image.
 */

/**
 * Nombre de niveaux de l'ouverture dans les fichiers : un octet y vaut 0 à 63 (voir `bake-occlusion.mjs`, option `--levels`),
 * et non 0 à 255 ; le shader remet l'échelle.
 */
export const OCCLUSION_LEVELS = 64;

/** Attribut `color` sans aucun creux pour un maillage dont le fichier n'en porte pas : sans lui, le shader lirait du noir. */
export function ensureOcclusion(geometry: THREE.BufferGeometry) {
  if (geometry.getAttribute('color')) return;
  const count = geometry.getAttribute('position').count;
  const data = new Uint8Array(count * 4);
  for (let i = 0; i < data.length; i += 4) data[i] = OCCLUSION_LEVELS - 1;
  geometry.setAttribute('color', new THREE.BufferAttribute(data, 4, true));
}

export type MetalUniforms = {
  /** 1 : toutes les pièces du fichier sont à l'écran (creux comptés avec les pièces voisines) ; 0 : une pièce seule. */
  uJrAll: { value: number };
  /**
   * Creux : force de l'effet (0 : aucun), rugosité au fond d'un creux, part de la lumière qui ressort d'un rebond de plus
   * (1 : aucune perte, le creux garde tout son rouge ; 0 : seul le premier reflet compte, le creux s'assombrit sans se teinter).
   */
  uJrCavity: { value: THREE.Vector3 };
  /** Reflets sombres : nombre de reflets ajoutés dans le noir (0 : aucun), luminance au-delà de laquelle rien n'est ajouté. */
  uJrDeep: { value: THREE.Vector2 };
  /**
   * Reflets sombres éclaircis : part de la couleur du métal ajoutée là où le studio reflété est sombre (0 : aucune). Sur les
   * photos de bagues en or (fond clair, 16/12), les parties sombres d'un or jaune ou rose restent claires (luminance OKLCH 0,6
   * au dixième percentile, contre 0,35 dans notre studio sombre) : le métal reflète une pièce claire et lui-même.
   */
  uJrLift: { value: number };
  /** Force des reflets du métal (1 : le studio tel quel) ; au-delà, les reflets les plus clairs passent au blanc (rendu tonal). */
  uJrGain: { value: number };
};

export type MetalMaterial = THREE.MeshPhysicalMaterial & { jr: MetalUniforms };

/**
 * Part de la lumière gardée à chaque rebond de plus dans un creux. À 1 (aucune perte), le fond d'un creux d'or jaune garde tout
 * son rouge et prend la teinte de l'or rose (63° en OKLCH pour une ouverture de 0,35, contre 79° en surface) : l'or jaune se
 * lisait « rose » dès qu'une bague avait une galerie. À 0,5, le creux est deux fois plus sombre et sa teinte ne glisse que de 5°.
 */
const CAVITY_KEEP = 0.5;

/**
 * Reflets sombres de l'or. Un or qui reflète une zone sombre du studio garde sa teinte : un jaune sombre, que l'œil lit kaki.
 * Sur une vraie bague, les zones sombres sont pour partie la bague qui se reflète elle-même, donc un reflet de plus sur le
 * métal : elles sont plus chaudes, pas kaki. Ici, la teinte du métal est appliquée une fois de plus (0,6 fois dans le noir
 * complet) aux reflets dont la luminance est sous 0,7, en fondu. Mesuré sur le solitaire marquise et l'ensemble (teinte
 * OKLCH) : à 0,6, les tons sombres ont la teinte des tons clairs (or jaune 80° contre 79 à 80° ; or rose 53° contre 51 à 52°) ;
 * sans cet effet, ceux de l'or jaune glissent vers le vert (84°, kaki) ; à 0,9, ils glissent vers l'orangé (77°) et l'or rose
 * se sature au point de se lire « cuivre ». L'or blanc ne change pas, le platine à peine.
 */
const DEEP_REFLECTIONS = 0.6;
const DEEP_BELOW = 0.7;

/**
 * Creux comptés avec les autres pièces du fichier (toutes à l'écran : ensemble) ou avec la pièce seule (une composition qui n'en
 * montre qu'une) : voir le canal vert de l'attribut `color`.
 */
export function countNeighbours(material: MetalMaterial, all: boolean) {
  material.jr.uJrAll.value = all ? 1 : 0;
}

/** Reflets du studio sur le métal : au-dessus de 1, le métal est plus lumineux que le studio n'est peint. */
export const METAL_ENV_INTENSITY = 1.5;

/** Réglages d'un métal propres à ce matériau (`render.lift`, `render.deep` du catalogue des métaux) ; absents : valeurs de base. */
export function setMetalLook(material: MetalMaterial, look: { lift?: number; deep?: number; gain?: number }) {
  material.jr.uJrGain.value = look.gain ?? 1;
  material.jr.uJrLift.value = look.lift ?? 0;
  material.jr.uJrDeep.value.x = look.deep ?? DEEP_REFLECTIONS;
}

export function createMetalMaterial(): MetalMaterial {
  const material = new THREE.MeshPhysicalMaterial({ metalness: 1, roughness: 0.08, envMapIntensity: METAL_ENV_INTENSITY }) as MetalMaterial;
  const uniforms: MetalUniforms = {
    uJrAll: { value: 1 },
    uJrCavity: { value: new THREE.Vector3(1, 0.22, CAVITY_KEEP) },
    uJrDeep: { value: new THREE.Vector2(DEEP_REFLECTIONS, DEEP_BELOW) },
    uJrLift: { value: 0 },
    uJrGain: { value: 1 },
  };
  material.jr = uniforms;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    // `color` : rouge = ouverture de la pièce seule, vert = ce que les autres pièces du fichier masquent en plus.
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 color;\nvarying vec2 vJrOpen;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvJrOpen = color.rg * ${(255 / (OCCLUSION_LEVELS - 1)).toFixed(6)};`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uJrAll;\nuniform vec3 uJrCavity;\nuniform vec2 uJrDeep;\nuniform float uJrLift;\nuniform float uJrGain;\nvarying vec2 vJrOpen;\nfloat jrOpen = 1.0;')
      .replace(
        '#include <color_fragment>',
        /* glsl */ `#include <color_fragment>
// Creux : la réflectance du métal devient celle de tous les rebonds qui ressortent (voir l'en-tête du fichier).
jrOpen = mix( 1.0, clamp( vJrOpen.x - vJrOpen.y * uJrAll, 0.0, 1.0 ), uJrCavity.x );
diffuseColor.rgb = diffuseColor.rgb * jrOpen / ( 1.0 - uJrCavity.z * diffuseColor.rgb * ( 1.0 - jrOpen ) );`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        /* glsl */ `#include <roughnessmap_fragment>
// Au fond d'un creux, le reflet est un mélange de rebonds : il perd sa netteté.
roughnessFactor = mix( roughnessFactor, max( roughnessFactor, uJrCavity.y ), 1.0 - jrOpen );`,
      )
      .replace(
        '#include <aomap_fragment>',
        /* glsl */ `#include <aomap_fragment>
// Reflets sombres : pour partie la bague qui se reflète elle-même, donc un reflet de plus sur le métal. Seule la teinte du
// métal est appliquée (réflectance rapportée à sa plus forte composante) : un métal blanc n'est pas assombri.
reflectedLight.indirectSpecular *= uJrGain;
float jrLum = dot( reflectedLight.indirectSpecular, vec3( 0.2126, 0.7152, 0.0722 ) );
vec3 jrHue = max( diffuseColor.rgb, vec3( 0.001 ) ) / max( max( diffuseColor.r, diffuseColor.g ), max( diffuseColor.b, 0.001 ) );
reflectedLight.indirectSpecular *= pow( jrHue, vec3( uJrDeep.x * ( 1.0 - smoothstep( 0.0, uJrDeep.y, jrLum ) ) ) );
reflectedLight.indirectSpecular += diffuseColor.rgb * uJrLift * ( 1.0 - smoothstep( 0.0, uJrDeep.y, jrLum ) );`,
      );
  };
  // Un seul programme pour ce matériau, distinct de celui d'un MeshPhysicalMaterial ordinaire.
  material.customProgramCacheKey = () => 'jr-metal-9';
  return material;
}
