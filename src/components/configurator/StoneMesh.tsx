'use client';

import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { MeshBVH, MeshBVHUniformStruct, SAH, shaderIntersectFunction, shaderStructs } from 'three-mesh-bvh';
import { COLOR_STONES, STONE_LOOKS, type StoneLook } from '@/config/colorStones';

/**
 * Pierres en rendu complet : diamants, rubis, saphirs et émeraudes, pierre par pierre dans un même maillage.
 *
 * Repris de `MeshRefractionMaterial` de drei (N8Programs, licence MIT) : la lumière entre dans la pierre, rebondit sur ses
 * facettes (lancer de rayons dans la pierre, `three-mesh-bvh`) et ressort vers le studio. Chaque sommet porte le numéro de sa
 * pierre (attribut `stone`, `stoneIslands`), et chaque pierre a son aspect (`looks`) :
 * - diamant : le calcul de drei tel quel (image réfractée, blanchie aux angles rasants) : l'aspect des diamants ne change pas ;
 * - pierre de couleur (6/12, « vraiment fake » puis « trop fake », propriétaire ; réglée sur des photos de bagues réelles) :
 *   studio contrasté vu à travers la pierre (zones sombres, éclats), couleur qui passe de `thin` à `deep` le long du trajet,
 *   reflet de surface dosé par la loi de Fresnel, dispersion faible, léger flou (`haze`), compression sur la luminance seule
 *   (la teinte reste saturée au lieu de pâlir). Aucune lumière ajoutée : la pierre n'est pas éclairée de l'intérieur.
 * La pierre choisie (`selected`) est cerclée d'or, pour qu'on voie laquelle on change.
 */
const MAX_STONES = 128;

const vertexShader = /* glsl */ `
  attribute float stone;
  flat varying float vStone;
  varying vec3 vWorldPosition;
  varying vec3 vNormal;
  varying mat4 vModelMatrixInverse;
  uniform mat4 viewMatrixInverse;
  void main() {
    vStone = stone;
    vModelMatrixInverse = inverse(modelMatrix);
    vWorldPosition = (modelMatrix * vec4(position, 1.0)).xyz;
    vNormal = normalize((viewMatrixInverse * vec4(normalMatrix * normal, 0.0)).xyz);
    gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
  }`;

const fragmentShader = /* glsl */ `
  #define ENVMAP_TYPE_CUBE_UV
  precision highp isampler2D;
  precision highp usampler2D;
  flat varying float vStone;
  varying vec3 vWorldPosition;
  varying vec3 vNormal;
  varying mat4 vModelMatrixInverse;
  uniform sampler2D envMap;
  uniform float bounces;
  ${shaderStructs}
  ${shaderIntersectFunction}
  uniform BVH bvh;
  uniform vec2 resolution;
  uniform mat4 modelMatrix;
  uniform mat4 projectionMatrixInverse;
  uniform mat4 viewMatrixInverse;
  uniform float sizeInv;
  uniform vec4 looks[${MAX_STONES / 4}];
  uniform float selected;
  // Aspects : 0 diamant, puis les pierres de couleur dans l'ordre de STONE_LOOKS.
  uniform float lookIor[${STONE_LOOKS.length}];
  uniform vec3 lookThin[${STONE_LOOKS.length}];
  uniform vec3 lookDeep[${STONE_LOOKS.length}];
  uniform float lookDensity[${STONE_LOOKS.length}];
  uniform float lookHaze[${STONE_LOOKS.length}];
  uniform float lookContrast[${STONE_LOOKS.length}];
  uniform float lookDispersion[${STONE_LOOKS.length}];

  vec3 trace(vec3 rd, vec3 normal, float n, mat4 modelMatrixInverse, out float pathLen) {
    vec3 rayDirection = refract(rd, normal, 1.0 / n);
    vec3 rayOrigin = vWorldPosition + rayDirection * 0.001;
    rayOrigin = (modelMatrixInverse * vec4(rayOrigin, 1.0)).xyz;
    rayDirection = normalize((modelMatrixInverse * vec4(rayDirection, 0.0)).xyz);
    pathLen = 0.0;
    for (float i = 0.0; i < bounces; i++) {
      uvec4 faceIndices = uvec4(0u);
      vec3 faceNormal = vec3(0.0, 0.0, 1.0);
      vec3 barycoord = vec3(0.0);
      float side = 1.0;
      float dist = 0.0;
      bvhIntersectFirstHit(bvh, rayOrigin, rayDirection, faceIndices, faceNormal, barycoord, side, dist);
      pathLen += dist;
      vec3 hitPos = rayOrigin + rayDirection * max(dist - 0.001, 0.0);
      vec3 tempDir = refract(rayDirection, faceNormal, n);
      if (length(tempDir) != 0.0) {
        rayDirection = tempDir;
        break;
      }
      rayDirection = reflect(rayDirection, faceNormal);
      rayOrigin = hitPos + rayDirection * 0.01;
    }
    return normalize((modelMatrix * vec4(rayDirection, 0.0)).xyz);
  }

  #include <common>
  #include <cube_uv_reflection_fragment>

  vec3 sampleEnv(vec3 dir, vec3 smoothDir, float blur) {
    vec2 uvv = equirectUv(dir);
    vec2 smoothUv = equirectUv(smoothDir);
    vec3 sharp = textureGrad(envMap, uvv, dFdx(smoothUv), dFdy(smoothUv)).rgb;
    if (blur <= 0.0) return sharp;
    vec3 soft = textureGrad(envMap, uvv, dFdx(smoothUv) * 24.0 + vec2(0.012), dFdy(smoothUv) * 24.0 + vec2(0.012)).rgb;
    return mix(sharp, soft, blur);
  }

  void main() {
    int s = int(vStone + 0.5);
    int look = int(looks[s / 4][s - (s / 4) * 4] + 0.5);
    vec2 uv = gl_FragCoord.xy / resolution;
    vec3 camDir = (projectionMatrixInverse * vec4(uv * 2.0 - 1.0, 0.0, 1.0)).xyz;
    camDir = normalize((viewMatrixInverse * vec4(camDir, 0.0)).xyz);
    vec3 normal = vNormal;
    vec3 viewDir = normalize(vWorldPosition - cameraPosition);

    float ior = lookIor[look];
    float pathLen;
    vec3 dirG = trace(viewDir, normal, ior, vModelMatrixInverse, pathLen);
    float aberration = lookDispersion[look];
    vec3 dirR = normalize(dirG + vec3(aberration / 2.0));
    vec3 dirB = normalize(dirG - vec3(aberration / 2.0));
    float haze = lookHaze[look];
    vec3 refracted = vec3(sampleEnv(dirR, camDir, haze).r, sampleEnv(dirG, camDir, haze).g, sampleEnv(dirB, camDir, haze).b);

    vec3 col;
    if (look == 0) {
      // Diamant : le calcul de MeshRefractionMaterial (fresnel 0,9).
      float nFresnel = pow(1.0 + dot(viewDir, normal), 10.0) * 0.9;
      col = mix(refracted, vec3(1.0), nFresnel);
    } else {
      // Extinction : le studio vu à travers la pierre est contrasté (les zones sombres plus sombres, les lumières gardées).
      vec3 lit = pow(max(refracted, vec3(0.0)), vec3(lookContrast[look])) * 1.5 + refracted * 0.2;
      // Couleur selon le trajet dans la pierre : vive au bord, sombre au cœur.
      float depth = 1.0 - exp(-lookDensity[look] * (pathLen * sizeInv + 0.2));
      vec3 body = lit * mix(lookThin[look], lookDeep[look], depth);
      vec3 n = dot(viewDir, normal) > 0.0 ? -normal : normal;
      float cosT = clamp(dot(-viewDir, n), 0.0, 1.0);
      float f0 = pow((ior - 1.0) / (ior + 1.0), 2.0);
      float F = f0 + (1.0 - f0) * pow(1.0 - cosT, 5.0);
      // Reflet de surface atténué : le photographe de joaillerie masque la grande boîte à lumière qui blanchirait la table.
      vec3 surface = 0.6 * (1.0 - exp(-0.8 * sampleEnv(reflect(viewDir, n), camDir, 0.0)));
      col = mix(body, surface, F);
      // Compression sur la luminance seule : la teinte reste saturée au lieu de pâlir vers le pastel.
      float L = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col *= (1.0 - exp(-L)) / max(L, 1e-4);
    }
    if (abs(vStone - selected) < 0.5) {
      // Pierre choisie : cerclée d'or, sur ses bords seulement (dorée en entier, une émeraude passait pour un péridot).
      float rim = smoothstep(0.45, 0.9, 1.0 - abs(dot(viewDir, normal)));
      col = mix(col, vec3(1.0, 0.78, 0.32), 0.85 * rim);
    }
    gl_FragColor = vec4(col, 1.0);

    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

/** Réglages de la texture de cube que `cube_uv_reflection_fragment` exige, comme drei les calcule pour une carte équirectangulaire. */
function envDefines(envMap: THREE.Texture) {
  const w = (envMap.image as { width?: number } | undefined)?.width ?? 1024;
  const lodMax = Math.floor(Math.log2(w / 4));
  const cube = 2 ** lodMax;
  return {
    CUBEUV_TEXEL_WIDTH: `${1 / (3 * Math.max(cube, 16 * 7))}`,
    CUBEUV_TEXEL_HEIGHT: `${1 / (4 * cube)}`,
    CUBEUV_MAX_MIP: `${lodMax}.0`,
  };
}

/** Diamant : indice 2,42, dispersion 0,005 (réglage du 30/11 : 0,012 dessinait des blocs rouges et bleus). */
const DIAMOND_LOOK = { ior: 2.42, thin: '#ffffff', deep: '#ffffff', density: 0, contrast: 1, haze: 0, dispersion: 0.005 };

/** Couleur sRGB d'un réglage, en valeurs linéaires pour le calcul. */
const linear = (hex: string) => {
  const c = new THREE.Color(hex);
  return new THREE.Vector3(c.r, c.g, c.b);
};

function lookUniforms() {
  const all = [DIAMOND_LOOK, ...STONE_LOOKS.slice(1).map((k) => COLOR_STONES[k as Exclude<StoneLook, 'diamond'>].optics)];
  return {
    lookIor: { value: all.map((o) => o.ior) },
    lookThin: { value: all.map((o) => linear(o.thin)) },
    lookDeep: { value: all.map((o) => linear(o.deep)) },
    lookDensity: { value: all.map((o) => o.density) },
    lookContrast: { value: all.map((o) => o.contrast) },
    lookHaze: { value: all.map((o) => o.haze) },
    lookDispersion: { value: all.map((o) => o.dispersion) },
  };
}

export function StoneMesh({
  name,
  geometry,
  envMap,
  bounces,
  looks,
  selected = -1,
  onPick,
}: {
  name: string;
  geometry: THREE.BufferGeometry;
  envMap: THREE.Texture;
  bounces: number;
  /** Aspect de chaque pierre du maillage, par numéro ; une pierre absente est un diamant. */
  looks: readonly StoneLook[];
  selected?: number;
  onPick?: (stone: number) => void;
}) {
  const invalidate = useThree((s) => s.invalidate);
  // Construit pendant le rendu, donc avant la première image où la pierre paraît (règle de la première image 3D).
  const material = useMemo(() => {
    if (!geometry.boundingSphere) geometry.computeBoundingSphere();
    const bvh = new MeshBVHUniformStruct();
    bvh.updateFrom(new MeshBVH(geometry.clone().toNonIndexed(), { strategy: SAH }));
    return new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      defines: envDefines(envMap),
      toneMapped: false,
      uniforms: {
        envMap: { value: envMap },
        bounces: { value: bounces },
        bvh: { value: bvh },
        resolution: { value: new THREE.Vector2() },
        projectionMatrixInverse: { value: new THREE.Matrix4() },
        viewMatrixInverse: { value: new THREE.Matrix4() },
        sizeInv: { value: 1 / Math.max((geometry.userData.stoneDiameter as number | undefined) ?? geometry.boundingSphere!.radius * 2, 1e-3) },
        looks: { value: Array.from({ length: MAX_STONES / 4 }, () => new THREE.Vector4()) },
        selected: { value: -1 },
        ...lookUniforms(),
      },
    });
  }, [geometry, envMap, bounces]);
  useEffect(
    () => () => {
      material.uniforms.bvh.value.dispose();
      material.dispose();
    },
    [material],
  );

  // Aspects et pierre choisie posés avant l'image qui les montre (effet de mise en page).
  const ref = useRef<THREE.Mesh>(null);
  useLayoutEffect(() => {
    const m = ref.current?.material as THREE.ShaderMaterial | undefined;
    if (!m) return;
    const v = m.uniforms.looks.value as THREE.Vector4[];
    for (let i = 0; i < MAX_STONES; i++) v[i >> 2].setComponent(i & 3, Math.max(0, STONE_LOOKS.indexOf(looks[i] ?? 'diamond')));
    (m.uniforms.selected as { value: number }).value = selected;
    invalidate();
  }, [material, looks, selected, invalidate]);

  useFrame(({ camera, gl }) => {
    const m = ref.current?.material as THREE.ShaderMaterial | undefined;
    if (!m) return;
    gl.getDrawingBufferSize(m.uniforms.resolution.value);
    (m.uniforms.viewMatrixInverse.value as THREE.Matrix4).copy(camera.matrixWorld);
    (m.uniforms.projectionMatrixInverse.value as THREE.Matrix4).copy(camera.projectionMatrixInverse);
  });

  // Toucher une pierre la choisit ; un glisser (rotation de la vue) ne choisit rien.
  const pick = onPick
    ? (e: ThreeEvent<MouseEvent>) => {
        if (e.delta > 6 || e.faceIndex == null) return;
        e.stopPropagation();
        const ids = geometry.getAttribute('stone');
        const vertex = geometry.index ? geometry.index.getX(e.faceIndex * 3) : e.faceIndex * 3;
        onPick(Math.round(ids.getX(vertex)));
      }
    : undefined;

  return <mesh ref={ref} name={name} geometry={geometry} matrixAutoUpdate={false} material={material} onClick={pick} />;
}
