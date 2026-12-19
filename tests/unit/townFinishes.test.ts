import { afterEach, expect, it } from 'vitest';
import * as THREE from 'three';
import { carveWard, disposeTownFinishes, finishTownShell } from '../../src/three/townFinishes';
import { finishRoof } from '../../src/three/visualDirection';
import { releaseArt } from '../../src/three/quaterniusArt';

afterEach(disposeTownFinishes);

it('layers detail over the existing roof tint and leaves shared modules untouched',()=>{
  const root=new THREE.Group();
  const roof=new THREE.Mesh(new THREE.BoxGeometry().toNonIndexed(), new THREE.MeshStandardMaterial());
  roof.material.name='MI_RoundTiles';
  roof.name='architecture.batch.MI_RoundTiles';
  const shared=roof.clone();
  shared.material=roof.material.clone();
  shared.geometry=roof.geometry.clone();
  shared.userData.sharedModelGeometry=true;
  root.add(roof,shared);
  finishRoof(root,0xab3366);
  const original=roof.geometry.getAttribute('uv');
  finishTownShell(root);
  const key=roof.material.customProgramCacheKey();
  finishTownShell(root);
  expect(roof.material.customProgramCacheKey()).toBe(key);
  expect(roof.geometry.getAttribute('uv')).toBe(original);
  expect(roof.geometry.getAttribute('townUv').count).toBe(original.count);
  expect(shared.geometry.hasAttribute('townUv')).toBe(false);
  for (const type of ['standard','lambert'] as const) {
    const shader={...THREE.ShaderLib[type],uniforms:{}} as Parameters<THREE.Material['onBeforeCompile']>[0];
    roof.material.onBeforeCompile(shader,{} as THREE.WebGLRenderer);
    expect(shader.fragmentShader).toContain('tileValue');
    expect(shader.fragmentShader).toContain('patina');
    expect(shader.fragmentShader.includes('dFdx(patina)')).toBe(type==='standard');
  }
  shared.geometry.dispose();
  releaseArt(root);
});

it('batches the carved ward under its original focus without adding lights',()=>{
  const root=new THREE.Group();
  carveWard(root);
  expect(root.children).toHaveLength(1);
  const ward=root.children[0] as THREE.Mesh;
  const box=new THREE.Box3().setFromObject(ward);
  expect(box.min.y).toBeCloseTo(0);
  expect(box.max.y).toBeLessThan(3.45);
  expect(box.max.x).toBeLessThan(1);
  expect(ward.geometry.getAttribute('townUv').count).toBe(ward.geometry.getAttribute('position').count);
  releaseArt(root);
});
