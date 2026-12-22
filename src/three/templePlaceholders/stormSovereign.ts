import { CraftGeometry } from '../craftGeometry';
import * as THREE from 'three';
import type { StormSovereignState, TempleLayout } from '../../content/temples';
import { TILE_SIZE } from '../../config/platform';
import { SOVEREIGN } from '../../simulation/stormSovereign';
import { createSovereignCoreMap } from '../airTempleArt';
import { greyMaterial, setColor } from './shared';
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
  const core = new THREE.Mesh(new THREE.DodecahedronGeometry(1.04),
    new THREE.MeshStandardMaterial({ map: createSovereignCoreMap(), roughness: .78, emissiveIntensity: .28 }));
  core.name = 'core'; core.rotation.y = Math.PI / 4; core.castShadow = true; core.receiveShadow = true; body.add(core);
  const crown = new CraftGeometry();
  crown.ring([0,.54,0],1.08,.1,0xffcb6e);
  crown.ring([0,-.46,0],.94,.055,0xb2abf7);
  for (let i=0;i<10;i++) {
    const a=i*Math.PI/5;
    const h=i%2 ? .56 : .88;
    crown.add(new THREE.OctahedronGeometry(1),i%2 ? 0xa6a2da : 0xe0edff,
      [Math.sin(a)*1.13,.45+h*.64,Math.cos(a)*1.13],[.29,h,.19],[0,a,-.08]);
  }
  for (const s of [-1,1]) for (let i=0;i<3;i++) {
    crown.add(new THREE.OctahedronGeometry(1),i===1 ? 0xb2abf7 : 0xffcb6e,
      [s*(1.12-i*.09),.21-i*.27,.66],[.12,.83-i*.09,.1],[0,0,-s*1.09]);
  }
  crown.ring([0,0,1],.39,.075,0xffcb6e,[0,0,0]);
  crown.finish(body,'sovereign.circlet');
  const eye = new THREE.Mesh(new THREE.OctahedronGeometry(.38),greyMaterial(0x2a3240));
  eye.name='eye'; eye.position.z=1.06; body.add(eye);
  const anchors = new THREE.Group(); anchors.name = 'anchors'; root.add(anchors);
  if (layout.boss?.kind === 'storm-sovereign') for (const anchor of layout.boss.anchors) {
    const marker = new THREE.Mesh(new THREE.OctahedronGeometry(1),greyMaterial(0x4a5568)); marker.scale.set(.47,.95,.47); marker.position.set(anchor.x + .5, .8, anchor.y + .5); anchors.add(marker);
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
  const core = body.getObjectByName('core') as THREE.Mesh<THREE.DodecahedronGeometry, THREE.MeshStandardMaterial>;
  const color = state.phase === 'storm' ? 0xb6d4ff : state.phase === 'islands' ? 0xf2f6ff : state.phase === 'fog' ? 0xa0b48b : 0xae9bb5;
  core.material.color.setHex(color);
  core.material.emissive.setHex(state.phase === 'storm' ? 0x233b96 : 0x000000);
  const eye=body.getObjectByName('eye')!;
  eye.scale.y=state.phase === 'stuck' ? 1 : .32;
  setColor(eye, state.phase === 'stuck' ? 0xffb04a : 0x2a3240, state.phase === 'stuck' ? 0xff7a1a : 0);
  anchors.visible = state.phase === 'islands';
  anchors.children.forEach((marker, index) => setColor(marker, state.anchors[index] ? 0x9ff0ff : 0x4a5568, state.anchors[index] ? 0x3ab0d0 : 0));
  while (strikes.children.length < state.strikes.length) strikes.add(stormRingMesh(SOVEREIGN.strikeRadiusTiles));
  strikes.children.forEach((ring, index) => {
    const entry = state.strikes[index];
    ring.visible = !!entry;
    if (entry) {
      ring.position.set(entry.x / TILE_SIZE, .11, entry.y / TILE_SIZE);
      setColor(ring, entry.impactAtTick - tick <= 20 ? 0xffe066 : 0x8f9fd0, entry.impactAtTick - tick <= 20 ? 0xffc000 : 0, .5);
    }
  });
}
