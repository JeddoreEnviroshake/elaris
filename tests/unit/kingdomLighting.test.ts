import * as THREE from 'three';
import { expect, it } from 'vitest';
import { KingdomLighting } from '../../src/three/kingdomLighting';
import { TICKS_PER_SECOND } from '../../src/config/balance';
import { EARTH_TEMPLE_LAYOUT } from '../../src/content/earthTemple';
import { createTempleShell, updateTempleShell } from '../../src/three/templePlaceholders/shell';

it('shares one scan across the two instanced masonry batches and keeps the overhead cutaway', () => {
  const shell = createTempleShell(EARTH_TEMPLE_LAYOUT);
  new KingdomLighting(shell);
  const batch = (name:string) => {
    const mesh = shell.getObjectByName('temple.shell.'+name);
    if (!(mesh instanceof THREE.InstancedMesh)) throw new Error('Missing instanced '+name);
    return mesh;
  };
  const floor = batch('floor'), walls = batch('walls');
  expect(floor.material.map).toBeTruthy();
  expect(walls.material.map).toBe(floor.material.map);
  expect(floor.material.customProgramCacheKey()).not.toBe(walls.material.customProgramCacheKey());
  for (const mesh of [floor,walls]) {
    const vertices = mesh.geometry.index?.count ?? mesh.geometry.getAttribute('position').count;
    expect(vertices/3).toBeLessThanOrEqual(mesh===floor ? 2 : 24);
  }
  updateTempleShell(shell,false);
  expect(walls.scale.y).toBe(.24);
  updateTempleShell(shell,true);
  expect(walls.scale.y).toBe(1);
});

function setup() {
  const root = new THREE.Group();
  const beam = new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial());
  beam.name = 'kingdom.shaft.arena';
  root.add(beam);
  return { lighting: new KingdomLighting(root), beam };
}

it('rekindles the road in one second and the arena over two, independent of frame count', () => {
  const {lighting,beam} = setup();
  expect(lighting.update(0,false,false,false)).toBe(0);
  expect(lighting.update(30,true,true,false)).toBeCloseTo(30/TICKS_PER_SECOND);
  const partial=beam.material.opacity;
  lighting.update(30,true,true,false);
  expect(beam.material.opacity).toBe(partial);
  expect(lighting.update(TICKS_PER_SECOND,true,true,false)).toBe(1);
  expect(beam.material.opacity).toBeGreaterThan(partial);
  lighting.update(2*TICKS_PER_SECOND,true,true,false);
  expect(beam.material.opacity).toBeCloseTo(.305);
});

it('opens completed saves fully lit and skips both fades for reduced motion', () => {
  const {lighting,beam} = setup();
  expect(lighting.update(170,true,true,false)).toBe(1);
  const restored=beam.material.opacity;
  lighting.update(171,false,false,false);
  expect(beam.material.opacity).toBeLessThan(restored);
  expect(lighting.update(172,true,true,true)).toBe(1);
  expect(beam.material.opacity).toBe(restored);
});
