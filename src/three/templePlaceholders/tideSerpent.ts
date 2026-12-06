import * as THREE from 'three';
import type { TempleLayout, TideSerpentState } from '../../content/temples';
import { TILE_SIZE } from '../../config/platform';
import { SERPENT } from '../../simulation/tideSerpent';
import { createTideSerpentScaleMap } from '../waterTempleArt';
import { box, setColor } from './shared';
import { stormRingMesh } from './stormRing';

/**
 * Tide Serpent presentation. Reads only the saved
 * state contract: x, y (pixels), phase submerged / stranded / defeated,
 * wounds 0–3, gillOpen, jets (pixels, impactAtTick), thrashAtTick.
 * Submerged it shows as a dark back breaking the surface; stranded it lies on
 * the drained floor with its gill plate (glowing once split).
 */
const SEGMENTS = 5;
export function createTideSerpentPlaceholder(layout: TempleLayout): THREE.Group {
  const root = new THREE.Group(); root.name = 'temple.boss.tide-serpent';
  const body = new THREE.Group(); body.name = 'body'; root.add(body);
  const scales = new THREE.MeshStandardMaterial({ map: createTideSerpentScaleMap(), roughness: .83 });
  for (let index = 0; index < SEGMENTS; index++) {
    const size = 1.3 - index * .16;
    const segment = new THREE.Mesh(new THREE.BoxGeometry(size, size * .8, size), scales);
    segment.name = `segment-${index}`; segment.castShadow = true; segment.receiveShadow = true;
    if (index > 0) segment.userData.sharedModelTextures = true;
    body.add(segment);
  }
  const gill = box(.5, .5, .08, 0x1c3a44); gill.name = 'gill'; gill.position.set(0, .7, .68); body.getObjectByName('segment-0')!.add(gill);
  for (let index = 0; index < SERPENT.wounds; index++) {
    const wound = box(.1, .5, .05, 0xff6a5a, 1, 0xc0302a); wound.name = `wound-${index}`;
    wound.position.set((index - 1) * .3, .6, -.66); wound.visible = false; body.getObjectByName('segment-0')!.add(wound);
  }
  const jets = new THREE.Group(); jets.name = 'jets'; root.add(jets);
  const thrash = stormRingMesh(SERPENT.thrashRadiusTiles); thrash.name = 'thrash'; setColor(thrash, 0xff4a4a, 0, .5); thrash.visible = false; root.add(thrash);
  root.userData.trail = [] as Array<{ x: number; z: number }>;
  root.userData.arenaY = layout.boss?.arena.y ?? 0;
  return root;
}

export function updateTideSerpentPlaceholder(root: THREE.Group, state: TideSerpentState | null, tick: number, reducedMotion = false): void {
  const body = root.getObjectByName('body')!;
  const jets = root.getObjectByName('jets') as THREE.Group;
  const thrash = root.getObjectByName('thrash')!;
  if (!state) { body.visible = false; jets.visible = false; thrash.visible = false; return; }
  body.visible = true; jets.visible = true;
  const x = state.x / TILE_SIZE, z = state.y / TILE_SIZE;
  // The body follows the head's recent path; presentation only.
  const trail = root.userData.trail as Array<{ x: number; z: number }>;
  // First sight (a fresh load mid-fight): lay the body out straight behind the head.
  if (!trail.length) for (let index = 0; index < SEGMENTS * 2; index++) trail.push({ x: x + index * .5, z });
  const last = trail[0];
  if (!last || Math.hypot(last.x - x, last.z - z) > .5) { trail.unshift({ x, z }); trail.length = Math.min(trail.length, 24); }
  const submerged = state.phase === 'submerged';
  const head = body.getObjectByName('segment-0') as THREE.Mesh<THREE.BoxGeometry, THREE.MeshStandardMaterial>;
  head.material.color.setHex(state.phase === 'defeated' ? 0x7d8989 : submerged ? 0x9bc2d2 : 0xc1e5e3);
  for (let index = 0; index < SEGMENTS; index++) {
    const segment = body.getObjectByName(`segment-${index}`) as THREE.Mesh;
    const point = trail[Math.min(trail.length - 1, index * 2)] ?? { x, z };
    const bob = submerged && !reducedMotion ? Math.sin(tick * .1 + index) * .08 : 0;
    segment.position.set(point.x, submerged ? -.15 + bob : .45, point.z);
  }
  setColor(body.getObjectByName('gill'), state.gillOpen ? 0xffc06a : 0x9f8762, state.gillOpen ? 0xff8a2a : 0);
  for (let index = 0; index < SERPENT.wounds; index++) {
    const wound = body.getObjectByName(`wound-${index}`); if (wound) wound.visible = index < state.wounds;
  }
  while (jets.children.length < state.jets.length) {
    const ring = stormRingMesh(SERPENT.jetRadiusTiles); setColor(ring, 0x6ac0ff, 0x2a8aff, .55); jets.add(ring);
  }
  jets.children.forEach((ring, index) => {
    const entry = state.jets[index];
    ring.visible = !!entry;
    if (entry) ring.position.set(entry.x / TILE_SIZE, .06, entry.y / TILE_SIZE);
  });
  thrash.visible = state.thrashAtTick !== null;
  thrash.position.set(x, .07, z);
}
