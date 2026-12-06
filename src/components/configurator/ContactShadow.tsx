'use client';

import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { HorizontalBlurShader, VerticalBlurShader } from 'three-stdlib';

/**
 * Ombre de contact sous la bague, calculée une fois par bague affichée. Même calcul que `ContactShadows` de drei (rendu de
 * profondeur vu de dessous, deux flous), avec deux différences :
 * - `version` relance le calcul sans remonter le composant (drei se remontait à chaque bague par une `key`) ;
 * - les cibles de rendu, la géométrie et les matériaux sont libérés au démontage. Drei ne les libérait pas : chaque changement
 *   d'option laissait 1 géométrie et 2 textures dans la mémoire du moteur (mesuré le 3/12 ; cahier du configurateur, ET-10).
 * L'ombre est prête dès la première image où la bague est dessinée (test « la première image 3D est déjà la bonne »).
 */
export default function ContactShadow({
  version,
  position,
  scale,
  far,
  blur,
  opacity,
  resolution = 512,
  color = '#000000',
}: {
  version: string;
  position: [number, number, number];
  scale: number;
  far: number;
  blur: number;
  opacity: number;
  resolution?: number;
  color?: string;
}) {
  const invalidate = useThree((s) => s.invalidate);
  const group = useRef<THREE.Group>(null);
  const camera = useRef<THREE.OrthographicCamera>(null);
  const mesh = useRef<THREE.Mesh>(null);
  const pending = useRef(true);
  /** Ressources du calcul, créées au montage et libérées au démontage (dans une référence : modifiées à chaque calcul). */
  const res = useRef<ReturnType<typeof createResources> | null>(null);
  // Plan visible de l'ombre (géométrie libérée au démontage).
  const plane = useMemo(() => new THREE.PlaneGeometry(scale, scale).rotateX(Math.PI / 2), [scale]);
  useEffect(() => () => plane.dispose(), [plane]);

  // Effets de mise en page : ils passent avant la première image. Avec des effets ordinaires, cette image était dessinée avant
  // eux quand le montage de la bague occupait le fil principal : le plan de l'ombre, encore sans son matériau, s'affichait en
  // blanc opaque (un grand carré blanc sous la bague, vu le 6/12), et l'ombre n'était calculée qu'à l'image suivante.
  useLayoutEffect(() => {
    const r = createResources(resolution, scale, color);
    res.current = r;
    if (mesh.current) mesh.current.material = r.shown;
    pending.current = true;
    invalidate();
    return () => {
      res.current = null;
      r.dispose();
    };
  }, [resolution, scale, color, invalidate]);

  useLayoutEffect(() => {
    pending.current = true;
    invalidate();
  }, [version, invalidate]);

  useFrame(({ scene, gl }) => {
    const r = res.current;
    if (!r || !pending.current || !camera.current || !group.current) return;
    pending.current = false;
    r.shown.opacity = opacity;
    const background = scene.background;
    const override = scene.overrideMaterial;
    group.current.visible = false;
    scene.background = null;
    scene.overrideMaterial = r.depth;
    gl.setRenderTarget(r.target);
    gl.render(scene, camera.current);
    r.blur(gl, camera.current, blur);
    r.blur(gl, camera.current, blur * 0.4);
    gl.setRenderTarget(null);
    group.current.visible = true;
    scene.overrideMaterial = override;
    scene.background = background;
  });

  return (
    <group ref={group} rotation-x={Math.PI / 2} position={position}>
      <mesh ref={mesh} geometry={plane} scale={[1, -1, 1]} rotation={[-Math.PI / 2, 0, 0]} />
      <orthographicCamera ref={camera} args={[-scale / 2, scale / 2, scale / 2, -scale / 2, 0, far]} />
    </group>
  );
}

function createResources(resolution: number, scale: number, color: string) {
  const target = new THREE.WebGLRenderTarget(resolution, resolution);
  const targetBlur = new THREE.WebGLRenderTarget(resolution, resolution);
  target.texture.generateMipmaps = targetBlur.texture.generateMipmaps = false;
  const blurPlane = new THREE.Mesh(new THREE.PlaneGeometry(scale, scale).rotateX(Math.PI / 2));
  const depth = new THREE.MeshDepthMaterial();
  depth.depthTest = depth.depthWrite = false;
  depth.onBeforeCompile = (shader) => {
    shader.uniforms = { ...shader.uniforms, ucolor: { value: new THREE.Color(color) } };
    shader.fragmentShader = shader.fragmentShader.replace('void main() {', 'uniform vec3 ucolor;\nvoid main() {');
    shader.fragmentShader = shader.fragmentShader.replace('vec4( vec3( 1.0 - fragCoordZ ), opacity );', 'vec4( ucolor * fragCoordZ * 2.0, ( 1.0 - fragCoordZ ) * 1.0 );');
  };
  const horizontal = new THREE.ShaderMaterial(HorizontalBlurShader);
  const vertical = new THREE.ShaderMaterial(VerticalBlurShader);
  horizontal.depthTest = vertical.depthTest = false;
  const shown = new THREE.MeshBasicMaterial({ transparent: true, map: target.texture, depthWrite: false });
  return {
    target,
    depth,
    shown,
    blur(gl: THREE.WebGLRenderer, camera: THREE.Camera, amount: number) {
      blurPlane.visible = true;
      blurPlane.material = horizontal;
      horizontal.uniforms.tDiffuse.value = target.texture;
      horizontal.uniforms.h.value = amount / 256;
      gl.setRenderTarget(targetBlur);
      gl.render(blurPlane, camera);
      blurPlane.material = vertical;
      vertical.uniforms.tDiffuse.value = targetBlur.texture;
      vertical.uniforms.v.value = amount / 256;
      gl.setRenderTarget(target);
      gl.render(blurPlane, camera);
      blurPlane.visible = false;
    },
    dispose() {
      target.dispose();
      targetBlur.dispose();
      blurPlane.geometry.dispose();
      depth.dispose();
      horizontal.dispose();
      vertical.dispose();
      shown.dispose();
    },
  };
}
