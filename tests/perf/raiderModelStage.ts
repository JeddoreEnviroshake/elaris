import * as THREE from 'three';
import { createRaiderRig, type RaiderMotion } from '../../src/three/raiderRigs';
import { loadRaiderModels } from '../../src/three/raiderModels';
import { RAIDER_BODY } from '../../src/content/raiders';
import type { RaiderKindId } from '../../src/simulation/state';

/** Poses side by side: the code-built rig on top, the Blender one below, then its distant copy. */
export async function renderRaiderModel(kind: RaiderKindId) {
  const poses: [string, RaiderMotion, number, number][] = [ // label, motion, ms or progress, facing
    ['front', 'idle', 0, .35], ['back', 'idle', 0, Math.PI + .5], ['walk', 'walk', 500, 1.1], ['raise', 'windup', .85, .5], ['slam', 'windup', 1, 1.0], ['stagger', 'stagger', 110, .6],
  ];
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
  const shoot = (row: number, far = false) => poses.forEach(([label, motion, at, facing], column) => {
    const rig = createRaiderRig(kind);
    rig.animate(0, 'idle', false); rig.animate(10, motion, false, at); rig.animate(motion === 'windup' ? 900 : 10 + at, motion, false, at);
    if (motion === 'walk') rig.animate(at + 400, motion, false);
    const model = rig as unknown as { near?: THREE.Mesh; far?: THREE.Mesh };
    if (far && model.near) { model.near.visible = false; model.far!.visible = true; }
    rig.root.rotation.y = facing; scene.add(rig.root);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 14).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x5c6450 }));
    floor.receiveShadow = true; scene.add(floor);
    const { top } = RAIDER_BODY[kind];
    camera.position.set(0, top * .73, top * 2.94); camera.lookAt(0, top * .55, 0);
    renderer.setScissorTest(true); renderer.setViewport(column * cell, (2 - row) * cell, cell, cell); renderer.setScissor(column * cell, (2 - row) * cell, cell, cell);
    renderer.render(scene, camera);
    stats[`${row}:${label}`] = [renderer.info.render.calls - 1, renderer.info.render.triangles - 2];
    scene.remove(rig.root, floor);
  });
  shoot(0); await loadRaiderModels(); shoot(1); shoot(2, true);
  return stats;
}
