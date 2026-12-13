import * as THREE from 'three';
import type { StormSovereignState, TempleLayout } from '../../content/temples';
import { TILE_SIZE } from '../../config/platform';
import { SOVEREIGN } from '../../simulation/stormSovereign';
import { createSovereignCoreMap } from '../airTempleArt';
import { box, setColor } from './shared';
import { stormRingMesh } from './stormRing';

/**
 * Storm Sovereign presentation. Reads only the saved state contract: x, y
 * (pixels), phase storm / islands / fog / stuck / defeated, awake, anchors
 * (one per outer island, struck or not), stuckUntilTick and strikes (pixels,
 * impactAtTick). The anchor tiles are layout.boss.anchors.
 *
 * A hovering crown of silver facets over the central island: pale blue in its
 * storm, white in the islands phase, sickly green in fog, its eye glowing
 * orange while it is stuck.
 */
export function createStormSovereignPlaceholder(layout: TempleLayout): THREE.Group {
  const root = new THREE.Group(); root.name = 'temple.boss.storm-sovereign';
  const body = new THREE.Group(); body.name = 'body'; root.add(body);
  const core = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.6, 1.6),
    new THREE.MeshStandardMaterial({ map: createSovereignCoreMap(), roughness: .78, emissiveIntensity: .28 }));
  core.name = 'core'; core.rotation.y = Math.PI / 4; core.castShadow = true; core.receiveShadow = true; body.add(core);
  for (let index = 0; index < 4; index++) {
    const spike = box(.35, 1.1, .35, 0xd4dbf1); spike.name = `spike-${index}`;
    const angle = index * Math.PI / 2;
    spike.position.set(Math.cos(angle) * 1.1, .9, Math.sin(angle) * 1.1); body.add(spike);
  }
  const eye = box(.55, .55, .1, 0x2a3240); eye.name = 'eye'; eye.position.set(0, .2, .82); body.add(eye);
  const anchors = new THREE.Group(); anchors.name = 'anchors'; root.add(anchors);
  if (layout.boss?.kind === 'storm-sovereign') for (const anchor of layout.boss.anchors) {
    const marker = box(.6, 1.6, .6, 0x4a5568); marker.position.set(anchor.x + .5, .8, anchor.y + .5); anchors.add(marker);
  }
  const strikes = new THREE.Group(); strikes.name = 'strikes'; root.add(strikes);
  return root;
}

export function updateStormSovereignPlaceholder(root: THREE.Group, state: StormSovereignState | null, tick: number, reducedMotion = false): void {
  const body = root.getObjectByName('body')!;
  const anchors = root.getObjectByName('anchors') as THREE.Group;
  const strikes = root.getObjectByName('strikes') as THREE.Group;
  if (!state) { body.visible = false; anchors.visible = false; strikes.visible = false; return; }
  body.visible = state.phase !== 'defeated'; strikes.visible = true;
  const bob = reducedMotion ? 0 : Math.sin(tick * .05) * .2;
  body.position.set(state.x / TILE_SIZE, state.phase === 'stuck' ? 1.2 : 3 + bob, state.y / TILE_SIZE);
  const core = body.getObjectByName('core') as THREE.Mesh<THREE.BoxGeometry, THREE.MeshStandardMaterial>;
  const color = state.phase === 'storm' ? 0xb6d4ff : state.phase === 'islands' ? 0xf2f6ff : state.phase === 'fog' ? 0xa0b48b : 0xae9bb5;
  core.material.color.setHex(color);
  core.material.emissive.setHex(state.phase === 'storm' ? 0x233b96 : 0x000000);
  setColor(body.getObjectByName('eye'), state.phase === 'stuck' ? 0xffb04a : 0x2a3240, state.phase === 'stuck' ? 0xff7a1a : 0);
  anchors.visible = state.phase === 'islands';
  anchors.children.forEach((marker, index) => setColor(marker, state.anchors[index] ? 0x9ff0ff : 0x4a5568, state.anchors[index] ? 0x3ab0d0 : 0));
  while (strikes.children.length < state.strikes.length) strikes.add(stormRingMesh(SOVEREIGN.strikeRadiusTiles));
  strikes.children.forEach((ring, index) => {
    const entry = state.strikes[index];
    ring.visible = !!entry;
    if (entry) {
      ring.position.set(entry.x / TILE_SIZE, .06, entry.y / TILE_SIZE);
      setColor(ring, entry.impactAtTick - tick <= 20 ? 0xffe066 : 0x8f9fd0, entry.impactAtTick - tick <= 20 ? 0xffc000 : 0, .5);
    }
  });
}
