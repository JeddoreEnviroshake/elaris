import * as THREE from 'three';
import { expect, it } from 'vitest';
import { FIRE_TEMPLE_LAYOUT } from '../../src/content/fireTemple';
import { createCinderColossus } from '../../src/simulation/cinderColossus';
import { createInitialState } from '../../src/simulation/state';
import { TempleExterior } from '../../src/three/templeExteriors';
import { createCinderColossusPlaceholder, updateCinderColossusPlaceholder } from '../../src/three/templePlaceholders/cinderColossus';
import { createTempleShell } from '../../src/three/templePlaceholders/shell';
import { finishFoundry } from '../../src/three/forgeArchitecture';

it('shows the cold-iron seal and lit sockets according to the saved gate state', () => {
  const art = new TempleExterior('fire');
  const progress = createInitialState(91).elementalTemples.temples;
  progress.earth.rewardClaimed = true;
  art.syncFireGate(progress);
  const seal = art.root.getObjectByName('temple.cold-iron-seal')!;
  expect(seal.visible).toBe(true);
  expect(art.root.getObjectByName('socket.earth')!.userData.lit).toBe(true);
  progress.fire.gateOpen = true;
  art.syncFireGate(progress);
  expect(seal.visible).toBe(false);
  expect(art.root.getObjectByName('socket.fire')!.userData.lit).toBe(false);
});

it('shares one rock scan across the tile batches and keeps lava on two maps', () => {
  const shell=createTempleShell(FIRE_TEMPLE_LAYOUT);
  finishFoundry(shell);
  const floor=shell.getObjectByName('temple.shell.floor') as THREE.InstancedMesh;
  const walls=shell.getObjectByName('temple.shell.walls') as THREE.InstancedMesh;
  const floorMat=floor.material as THREE.MeshStandardMaterial;
  expect(floorMat.map).toBeTruthy();
  expect((walls.material as THREE.MeshStandardMaterial).map).toBe(floorMat.map);
  expect(floor.geometry.getAttribute('position').count).toBe(6);
  expect(walls.geometry.getAttribute('position').count).toBeLessThanOrEqual(72);
  const lava=shell.children.filter(child=>child.name==='temple.lava') as THREE.Mesh<THREE.PlaneGeometry,THREE.MeshBasicMaterial>[];
  expect(lava).toHaveLength(FIRE_TEMPLE_LAYOUT.lava!.length);
  expect(new Set(lava.map(mesh=>mesh.material.map)).size).toBe(2);
});

it('opens the furnace shutters only while overheated and collapses on defeat', () => {
  const boss=FIRE_TEMPLE_LAYOUT.boss;
  if (boss?.kind!=='cinder-colossus') throw new Error('Missing Cinder Colossus');
  const state=createCinderColossus(boss);
  const root=createCinderColossusPlaceholder(FIRE_TEMPLE_LAYOUT);
  const core=root.getObjectByName('core')!;
  const shutter=root.getObjectByName('shell')!.children[0]!;
  updateCinderColossusPlaceholder(root,state,0);
  expect(core.visible).toBe(false);
  const closed=Math.abs(shutter.position.x);
  state.phase='overheated';
  state.cracks=1;
  updateCinderColossusPlaceholder(root,state,2,true);
  expect(core.visible).toBe(true);
  expect(Math.abs(shutter.position.x)).toBeGreaterThan(closed);
  expect(root.getObjectByName('crack-0')!.visible).toBe(true);
  state.phase='defeated';
  updateCinderColossusPlaceholder(root,state,3);
  expect(core.visible).toBe(false);
  expect(root.getObjectByName('body')!.scale.y).toBeLessThan(.5);
});
