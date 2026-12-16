import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { OCCLUSION_LEVELS, createMetalMaterial, ensureOcclusion, setMetalLook } from '@/components/configurator/metalMaterial';

/*
 * Le matériau du métal modifie le shader de three.js en remplaçant des lignes `#include <…>` (`metalMaterial.ts`). Si une mise
 * à jour de three.js renomme ou retire l'une d'elles, le remplacement ne fait rien, sans erreur : les creux, la rugosité au fond
 * des creux ou les reflets sombres teintés disparaîtraient en silence. Ces tests échouent dans ce cas.
 */

const ANCHORS = {
  vertex: ['#include <common>', '#include <begin_vertex>'],
  fragment: ['#include <common>', '#include <color_fragment>', '#include <roughnessmap_fragment>', '#include <aomap_fragment>'],
};

const count = (text: string, part: string) => text.split(part).length - 1;

function compiled() {
  const material = createMetalMaterial();
  const shader = {
    uniforms: {} as Record<string, THREE.IUniform>,
    vertexShader: THREE.ShaderLib.physical.vertexShader,
    fragmentShader: THREE.ShaderLib.physical.fragmentShader,
  };
  material.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, {} as THREE.WebGLRenderer);
  return { material, shader };
}

describe('matériau du métal', () => {
  it('chaque point d’accroche existe une seule fois dans le shader physique de three.js', () => {
    for (const a of ANCHORS.vertex) expect(count(THREE.ShaderLib.physical.vertexShader, a), a).toBe(1);
    for (const a of ANCHORS.fragment) expect(count(THREE.ShaderLib.physical.fragmentShader, a), a).toBe(1);
  });

  it('les trois effets sont bien écrits dans le shader', () => {
    const { shader } = compiled();
    expect(shader.vertexShader).toContain('vJrOpen = color.rg');
    expect(shader.fragmentShader).toContain('jrOpen = mix(');
    expect(shader.fragmentShader).toContain('roughnessFactor = mix( roughnessFactor');
    expect(shader.fragmentShader).toContain('reflectedLight.indirectSpecular *= pow( jrHue');
    expect(shader.fragmentShader).toContain('reflectedLight.indirectSpecular += diffuseColor.rgb * uJrLift');
    // Les creux sont lus après la couleur du métal, les reflets sombres après le calcul de la lumière réfléchie.
    expect(shader.fragmentShader.indexOf('jrOpen = mix(')).toBeGreaterThan(shader.fragmentShader.indexOf('#include <color_fragment>'));
    expect(shader.fragmentShader.indexOf('jrHue')).toBeGreaterThan(shader.fragmentShader.indexOf('#include <lights_fragment_end>'));
  });

  it('les réglages du matériau sont des uniformes du programme', () => {
    const { material, shader } = compiled();
    expect(shader.uniforms.uJrCavity).toBe(material.jr.uJrCavity);
    expect(shader.uniforms.uJrDeep).toBe(material.jr.uJrDeep);
    expect(shader.uniforms.uJrAll).toBe(material.jr.uJrAll);
    expect(material.jr.uJrCavity.value.x).toBe(1);
    expect(material.jr.uJrDeep.value.x).toBeGreaterThan(0);
    expect(shader.uniforms.uJrLift).toBe(material.jr.uJrLift);
    expect(shader.uniforms.uJrGain).toBe(material.jr.uJrGain);
  });

  it('les réglages propres à un métal reviennent aux valeurs de base quand il n’en a pas', () => {
    const material = createMetalMaterial();
    const base = material.jr.uJrDeep.value.x;
    setMetalLook(material, { lift: 0.15, deep: 0.3, gain: 1.5 });
    expect(material.jr.uJrLift.value).toBe(0.15);
    expect(material.jr.uJrGain.value).toBe(1.5);
    expect(material.jr.uJrDeep.value.x).toBe(0.3);
    setMetalLook(material, {});
    expect(material.jr.uJrLift.value).toBe(0);
    expect(material.jr.uJrGain.value).toBe(1);
    expect(material.jr.uJrDeep.value.x).toBe(base);
  });

  it('un maillage sans creux calculés reçoit « aucun creux », jamais du noir', () => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
    ensureOcclusion(g);
    const c = g.getAttribute('color') as THREE.BufferAttribute;
    expect(c.count).toBe(3);
    expect(c.normalized).toBe(true);
    expect(Array.from(c.array as Uint8Array).filter((_, i) => i % 4 === 0)).toEqual([OCCLUSION_LEVELS - 1, OCCLUSION_LEVELS - 1, OCCLUSION_LEVELS - 1]);
  });
});
