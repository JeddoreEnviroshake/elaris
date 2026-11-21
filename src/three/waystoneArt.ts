import * as THREE from 'three';
import { worldLight } from './pointLightPool';
import { CraftGeometry, CRAFT as C } from './craftGeometry';

/** An open, walk-through astrolabe on a low plaza; no collision at the arrival point. */
export function createWaystoneMonument(): THREE.Group {
  const root = new THREE.Group(), craft = new CraftGeometry();
  root.name = 'waystone.monument';
  craft.add(new THREE.CylinderGeometry(2.35, 2.5, .12, 16), C.stone, [0, .02, 0]);
  craft.ring([0, .09, 0], 2.05, .035, C.brass);
  craft.ring([0, .09, 0], 1.75, .022, C.teal);
  for (let i = 0; i < 8; i++) {
    const angle = i * Math.PI / 4, x = Math.sin(angle), z = Math.cos(angle);
    craft.box([x * 1.9, .10, z * 1.9], [.09, .025, .28], C.brass, [0, angle, 0]);
  }
  for (const side of [-1, 1]) {
    craft.add(new THREE.CylinderGeometry(.3, .42, .3, 6), C.dark, [side * 1.55, .2, 0]);
    craft.box([side * 1.55, 1.35, 0], [.36, 2.3, .48], C.stone, [0, 0, side * .13]);
    for (const y of [.5, 1.2, 2.1]) craft.box([side * 1.55, y, .255], [.25, .07, .035], C.brass);
    craft.add(new THREE.ConeGeometry(.3, .55, 4), C.brass, [side * 1.4, 2.75, 0]);
  }
  craft.finish(root, 'waystone');
  const glow = new THREE.MeshStandardMaterial({ color: 0xa4f7df, emissive: 0x42bfa5,
    emissiveIntensity: 1.35, roughness: .25, metalness: .25 });
  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(.47), glow);
  crystal.name = 'waystone.heart'; crystal.position.y = 2.1; crystal.scale.y = 1.6;
  root.add(crystal);
  for (let i = 0; i < 2; i++) {
    const orbit = new THREE.Group(); orbit.name = `waystone.orbit.${i}`; orbit.position.y = 2.1;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1 + i * .18, .035, 6, 48),
      new THREE.MeshStandardMaterial({ color: C.brass, metalness: .7, roughness: .35 }));
    ring.rotation.x = Math.PI / 3; orbit.add(ring);
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(.10), glow);
    star.position.set(1 + i * .18, 0, 0); orbit.add(star); root.add(orbit);
  }
  const light = worldLight(0x8ff0ce, 2.4, 7, 2);
  light.position.y = 2.1; root.add(light);
  return root;
}

export function animateWaystoneMonument(root: THREE.Object3D, timeMs: number, reducedMotion: boolean): void {
  const t = reducedMotion ? 0 : timeMs / 1000;
  const heart = root.getObjectByName('waystone.heart');
  if (heart) { heart.rotation.y = t * .35; heart.position.y = 2.1 + Math.sin(t * 1.2) * .09; }
  for (let i = 0; i < 2; i++) {
    const orbit = root.getObjectByName(`waystone.orbit.${i}`);
    if (orbit) orbit.rotation.set(0, t * (i ? -.22 : .18) + i * 1.4, i ? .5 : -.35);
  }
}
