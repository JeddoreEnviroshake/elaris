import * as THREE from 'three';
import type { CinderColossusState, TempleLayout } from '../../content/temples';
import { TILE_SIZE } from '../../config/platform';
import { COLOSSUS } from '../../simulation/cinderColossus';
import { createColossusArmorMap } from '../fireTempleArt';
import { box, setColor } from './shared';
import { stormRingMesh } from './stormRing';

/**
 * Cinder Colossus presentation. Reads only the saved
 * state contract: x, y (pixels), phase armored / overheated / defeated,
 * cracks 0–3, slag rings (pixels, impactAtTick).
 */
export function createCinderColossusPlaceholder(layout: TempleLayout): THREE.Group {
  const root = new THREE.Group(); root.name = 'temple.boss.cinder-colossus';
  const body = new THREE.Group(); body.name = 'body'; root.add(body);
  const shell = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.6, 2.4),
    new THREE.MeshStandardMaterial({ map: createColossusArmorMap(), roughness: .86, emissiveIntensity: .44 }));
  shell.name = 'shell'; shell.position.y = 1.3; shell.castShadow = true; shell.receiveShadow = true; body.add(shell);
  const core = box(1.1, 1.1, 1.1, 0x5a2a1c); core.name = 'core'; core.position.y = 1.5; core.scale.setScalar(.6); body.add(core);
  for (let index = 0; index < COLOSSUS.cracks; index++) {
    const crack = box(.12, 1.6, .05, 0xffb347, 1, 0xff7a1a); crack.name = `crack-${index}`;
    crack.position.set((index - 1) * .6, 1.4, 1.23); crack.visible = false; body.add(crack);
  }
  const slag = new THREE.Group(); slag.name = 'slag'; root.add(slag);
  root.userData.arenaY = layout.boss?.arena.y ?? 0;
  return root;
}

export function updateCinderColossusPlaceholder(root: THREE.Group, state: CinderColossusState | null, tick: number, reducedMotion = false): void {
  const body = root.getObjectByName('body')!;
  const slag = root.getObjectByName('slag') as THREE.Group;
  if (!state) { body.visible = false; slag.visible = false; return; }
  body.visible = true; slag.visible = true;
  body.position.set(state.x / TILE_SIZE, 0, state.y / TILE_SIZE);
  const hot = state.phase === 'overheated';
  const shell = body.getObjectByName('shell') as THREE.Mesh<THREE.BoxGeometry, THREE.MeshStandardMaterial>;
  shell.material.color.setHex(state.phase === 'defeated' ? 0x77706b : hot ? 0xffa165 : 0xe3d6c9);
  shell.material.emissive.setHex(hot ? 0xff5a1a : 0);
  shell.scale.set(1, state.phase === 'defeated' ? .45 : 1, 1);
  shell.position.y = state.phase === 'defeated' ? .6 : 1.3;
  const core = body.getObjectByName('core')!;
  core.scale.setScalar(hot ? (reducedMotion ? 1.15 : 1.1 + Math.sin(tick * .2) * .06) : .6);
  setColor(core, hot ? 0xffd27a : 0x5a2a1c, hot ? 0xff8a2a : 0);
  for (let index = 0; index < COLOSSUS.cracks; index++) {
    const crack = body.getObjectByName(`crack-${index}`); if (crack) crack.visible = index < state.cracks;
  }
  while (slag.children.length < state.slag.length) {
    const ring = stormRingMesh(COLOSSUS.slagRadiusTiles);
    setColor(ring, 0xff6a2a, 0xff4a10, .55); slag.add(ring);
  }
  slag.children.forEach((ring, index) => {
    const entry = state.slag[index];
    ring.visible = !!entry;
    if (entry) ring.position.set(entry.x / TILE_SIZE, .06, entry.y / TILE_SIZE);
  });
}
