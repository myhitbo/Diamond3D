'use client';

import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { MeshBVH, MeshBVHUniformStruct, SAH, shaderIntersectFunction, shaderStructs } from 'three-mesh-bvh';
import type { GemOptics } from '@/config/colorStones';

/**
 * Pierre de couleur en rendu complet (rubis, saphir, émeraude). Repris de `MeshRefractionMaterial` de drei (N8Programs, licence
 * MIT), qui ne fait que multiplier l'image réfractée par une couleur : une pierre teintée de façon uniforme se lisait comme un
 * diamant coloré ou du verre (« vraiment fake », propriétaire, 6/12). Trois différences :
 * - couleur dans la masse : la lumière est absorbée le long du trajet dans la pierre (loi de Beer-Lambert, `absorption` par
 *   diamètre de pierre traversé). Les zones épaisses et les rebonds multiples sont saturés et sombres, les bords et la table
 *   plus clairs : c'est ce contraste qui fait une pierre de couleur ;
 * - reflet de surface blanc, dosé par la loi de Fresnel avec l'indice de la pierre (8 % à la verticale pour le corindon) :
 *   il dessine les facettes par-dessus la couleur, sans la teinter ;
 * - dispersion faible (0,018 pour le corindon, 0,014 pour l'émeraude, contre 0,044 pour le diamant), et `glow` : la lumière
 *   diffusée dans la masse, qui garde une pierre lumineuse même quand elle réfracte un fond sombre ; `haze` adoucit l'image
 *   réfractée de l'émeraude (inclusions, son « jardin »).
 * Le trajet est mesuré dans le repère de la pierre : ses sommets y sont intégrés en millimètres (`bakeToFloat`).
 */
const vertexShader = /* glsl */ `
  varying vec3 vWorldPosition;
  varying vec3 vNormal;
  varying mat4 vModelMatrixInverse;
  uniform mat4 viewMatrixInverse;
  void main() {
    vModelMatrixInverse = inverse(modelMatrix);
    vWorldPosition = (modelMatrix * vec4(position, 1.0)).xyz;
    vNormal = normalize((viewMatrixInverse * vec4(normalMatrix * normal, 0.0)).xyz);
    gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
  }`;

const fragmentShader = /* glsl */ `
  #define ENVMAP_TYPE_CUBE_UV
  precision highp isampler2D;
  precision highp usampler2D;
  varying vec3 vWorldPosition;
  varying vec3 vNormal;
  varying mat4 vModelMatrixInverse;
  uniform sampler2D envMap;
  uniform float bounces;
  ${shaderStructs}
  ${shaderIntersectFunction}
  uniform BVH bvh;
  uniform float ior;
  uniform vec2 resolution;
  uniform mat4 modelMatrix;
  uniform mat4 projectionMatrixInverse;
  uniform mat4 viewMatrixInverse;
  uniform float aberrationStrength;
  uniform vec3 absorption;
  uniform float sizeInv;
  uniform float f0;
  uniform vec3 glow;
  uniform float haze;
  uniform float exposure;

  // Trajet réfracté dans la pierre ; renvoie la direction de sortie (monde) et la longueur parcourue (repère de la pierre).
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
    vec2 uv = gl_FragCoord.xy / resolution;
    vec3 camDir = (projectionMatrixInverse * vec4(uv * 2.0 - 1.0, 0.0, 1.0)).xyz;
    camDir = normalize((viewMatrixInverse * vec4(camDir, 0.0)).xyz);
    vec3 normal = normalize(vNormal);
    vec3 viewDir = normalize(vWorldPosition - cameraPosition);
    if (dot(viewDir, normal) > 0.0) normal = -normal;

    float pathLen;
    vec3 dirG = trace(viewDir, normal, ior, vModelMatrixInverse, pathLen);
    vec3 dirR = normalize(dirG + vec3(aberrationStrength / 2.0));
    vec3 dirB = normalize(dirG - vec3(aberrationStrength / 2.0));
    vec3 refracted = vec3(
      sampleEnv(dirR, camDir, haze).r,
      sampleEnv(dirG, camDir, haze).g,
      sampleEnv(dirB, camDir, haze).b
    );
    // Beer-Lambert, en diamètres de pierre traversés.
    // Plus une épaisseur minimale : un cabochon ou une petite pierre du pavé, traversés de part en part en un trajet court,
    // restaient pâles et grisâtres (broche du 6/12).
    vec3 transmittance = exp(-absorption * (pathLen * sizeInv + 0.35));
    // Compression douce : une boîte à lumière vue à travers la pierre reste de sa couleur au lieu de virer au blanc.
    vec3 body = 1.0 - exp(-(refracted * transmittance * exposure + glow));

    float cosT = clamp(dot(-viewDir, normal), 0.0, 1.0);
    float F = f0 + (1.0 - f0) * pow(1.0 - cosT, 5.0);
    // Même compression pour le reflet : une boîte à lumière s'y lit en blanc franc sans couvrir toute la facette.
    vec3 surface = 1.0 - exp(-sampleEnv(reflect(viewDir, normal), camDir, 0.0));
    gl_FragColor = vec4(mix(body, surface, F), 1.0);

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

export function ColorGemMesh({
  name,
  geometry,
  matrix,
  envMap,
  bounces,
  optics,
}: {
  name: string;
  geometry: THREE.BufferGeometry;
  matrix: THREE.Matrix4;
  envMap: THREE.Texture;
  bounces: number;
  optics: GemOptics;
}) {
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
        ior: { value: optics.ior },
        resolution: { value: new THREE.Vector2() },
        projectionMatrixInverse: { value: new THREE.Matrix4() },
        viewMatrixInverse: { value: new THREE.Matrix4() },
        aberrationStrength: { value: optics.dispersion },
        absorption: { value: new THREE.Vector3(...optics.absorption) },
        sizeInv: { value: 1 / Math.max(geometry.boundingSphere!.radius * 2, 1e-3) },
        f0: { value: ((optics.ior - 1) / (optics.ior + 1)) ** 2 },
        glow: { value: new THREE.Color(...optics.glow) },
        haze: { value: optics.haze },
        exposure: { value: optics.exposure },
      },
    });
  }, [geometry, envMap, bounces, optics]);
  useEffect(
    () => () => {
      material.uniforms.bvh.value.dispose();
      material.dispose();
    },
    [material],
  );
  // Mises à jour par l'objet affiché (et non par la valeur du hook) : avant chaque image, la première comprise.
  const ref = useRef<THREE.Mesh>(null);
  useFrame(({ camera, gl }) => {
    const m = ref.current?.material as THREE.ShaderMaterial | undefined;
    if (!m) return;
    gl.getDrawingBufferSize(m.uniforms.resolution.value);
    m.uniforms.viewMatrixInverse.value = camera.matrixWorld;
    m.uniforms.projectionMatrixInverse.value = camera.projectionMatrixInverse;
  });
  return <mesh ref={ref} name={name} geometry={geometry} matrix={matrix} matrixAutoUpdate={false} material={material} />;
}
