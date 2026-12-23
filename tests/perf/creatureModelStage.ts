import * as THREE from 'three';
import type { SpeciesId } from '../../src/simulation/state';
import { createCreatureBody, loadCreatureBodies } from '../../src/three/creatureBodies';
import { createSculptedCreature } from '../../src/three/creatureModels';
import { createSaddle, type CreatureMotion } from '../../src/three/characterRigs';
import { dressDungeonBoss } from '../../src/three/dungeonArt';
import type { DungeonBoss } from '../../src/content/dungeons';

/** Poses side by side: the sculpted creature on top, the Blender one below, then its distant copy. */
export async function renderCreatureModel(species: SpeciesId) {
  const poses: [string, CreatureMotion, number, number][] = [ // label, motion, phase or progress, facing
    ['front', 'idle', 0, Math.PI + .5], ['back', 'idle', 0, .7], ['walk', 'walk', .25, Math.PI + 1.35], ['run', 'run', .3, Math.PI + 1.35], ['attack', 'attack', .36, Math.PI + 1.1], ['hit', 'hit', .2, Math.PI + .7],
  ];
  // What the game puts on its back.
  const bosses: Partial<Record<SpeciesId, DungeonBoss['attack']>> = { 'bulwark-boar': 'slam', masonmole: 'cross', 'glade-stag': 'frost' }, boss = bosses[species];
  if (species === 'bulwark-boar' || species === 'glade-stag') poses.push(['saddle', 'idle', 0, Math.PI + .9]);
  if (boss) poses.push(['boss', 'idle', 0, Math.PI + .9]);
  const cell = 300, renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(cell * poses.length, cell * 3);
  renderer.toneMapping = THREE.AgXToneMapping; renderer.shadowMap.enabled = true;
  renderer.setClearColor(0x8d9a96); document.body.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const sun = new THREE.DirectionalLight(0xffebcf, 3.6); sun.position.set(-5, 9, 7); sun.castShadow = true; sun.shadow.normalBias = .04; sun.shadow.bias = -.0004;
  Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14 }); sun.shadow.mapSize.set(2048, 2048);
  scene.add(sun, new THREE.HemisphereLight(0xe6f6ff, 0x8f8a78, 1.6));
  const camera = new THREE.PerspectiveCamera(32, 1, .1, 60);
  const stats: Record<string, number[]> = {};
  let size = 0;
  const shoot = (row: number) => poses.forEach(([label, motion, at, facing], column) => {
    const rig = (row ? createCreatureBody(species) : null) ?? createSculptedCreature(species);
    rig.animate(0, 'idle', false); rig.animate(1000, motion, false, { phase: at, progress: at });
    if (row === 2) for (const [name, shown] of [[species, false], [`${species}-far`, true]] as const) { const mesh = rig.root.getObjectByName(name); if (mesh) mesh.visible = shown; }
    if (label === 'saddle') { const saddle = createSaddle(species); rig.root.add(saddle); rig.root.updateMatrixWorld(true); rig.joints.body?.attach(saddle); }
    if (label === 'boss') dressDungeonBoss(rig.root, { attack: boss } as DungeonBoss);
    rig.root.rotation.y = facing; scene.add(rig.root);
    if (!size) { const box = new THREE.Box3().setFromObject(rig.root, true); size = Math.max(box.getSize(new THREE.Vector3()).length() * .62, box.max.y * .95); }
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 14).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x5c6450 }));
    floor.receiveShadow = true; scene.add(floor);
    camera.position.set(0, size * .75, size * 2.7); camera.lookAt(0, size * .42, 0);
    renderer.setScissorTest(true); renderer.setViewport(column * cell, (2 - row) * cell, cell, cell); renderer.setScissor(column * cell, (2 - row) * cell, cell, cell);
    renderer.render(scene, camera);
    stats[`${row}:${label}`] = [renderer.info.render.calls - 1, renderer.info.render.triangles - 2];
    scene.remove(rig.root, floor);
  });
  // The sculpted coats load their maps on first use.
  createSculptedCreature(species); await new Promise((resolve) => setTimeout(resolve, 600));
  shoot(0); shoot(0); await loadCreatureBodies(); shoot(1); shoot(2);
  return stats;
}
