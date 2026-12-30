import * as THREE from 'three';
import { propParts } from './propModels';

/**
 * The Globe Key (snow-globe-plan.md Phase 6): the winding key of the music box
 * under Elaris, at GLOBE_KEY_SITE beside the arena lane. Drawn from
 * its Blender model (assets-src/blender/globe-key.py), or a plain one if that
 * did not load (GLOBE-ART-HANDOFF.md "The Globe Key").
 *
 * Contract: returns a group centred on the 2×2 site, base at y = 0, at most
 * 4.2 tall and 2 wide. `stagesDone` is 0–4 (the civic stages: clear the
 * frozen shaft, reset the stone collar, forge the key stem, fit the key bow);
 * the model shows what has been laid. Static meshes only, no lights, no
 * per-frame work: the town rebuilds the area when a stage changes phase.
 */
export function createGlobeKey(stagesDone: number): THREE.Group {
  const root = new THREE.Group();
  root.name = 'globe-key';
  const model = propParts('globe-key', ['shaft', ...(stagesDone < 1 ? ['ice'] : []), ...['collar', 'stem', 'bow'].slice(0, Math.max(0, stagesDone - 1))]);
  if (model) { root.add(...model); return root; }
  const brass = new THREE.MeshStandardMaterial({ color: 0xb08d3c, metalness: .7, roughness: .38 });
  const stone = new THREE.MeshStandardMaterial({ color: 0x8d8a82, roughness: .95 });
  const frost = new THREE.MeshStandardMaterial({ color: 0xdde8ee, roughness: .6 });
  // The shaft is always there: it comes up from the music box below.
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(.32, .32, 1.1, 10), brass);
  shaft.position.y = .55;
  root.add(shaft);
  if (stagesDone < 1) {
    const ice = new THREE.Mesh(new THREE.CylinderGeometry(.5, .62, .7, 8), frost);
    ice.position.y = .35;
    root.add(ice);
  }
  if (stagesDone >= 2) {
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(.85, .95, .35, 12), stone);
    collar.position.y = .18;
    root.add(collar);
  }
  if (stagesDone >= 3) {
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(.16, .16, 1.6, 8), brass);
    stem.position.y = 1.9;
    root.add(stem);
  }
  if (stagesDone >= 4) {
    // The bow: two loops either side of the stem, like a clockwork key.
    for (const side of [-1, 1]) {
      const loop = new THREE.Mesh(new THREE.TorusGeometry(.48, .11, 8, 20), brass);
      loop.position.set(side * .5, 3.05, 0);
      root.add(loop);
    }
  }
  root.traverse(child => { if (child instanceof THREE.Mesh) { child.castShadow = true; child.receiveShadow = true; } });
  return root;
}
