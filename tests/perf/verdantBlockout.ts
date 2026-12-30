import * as THREE from 'three';
import type { MillPlot } from '../../src/content/verdantMill';
export { millOptions } from '../../src/simulation/verdantMill';

// Test scene only. Match the Blender base, cap, gallery, hub and sail reach.
export function blockout(plot: MillPlot) {
  const root = new THREE.Group();
  root.position.set(plot.x, 0, plot.z);
  root.rotation.y = plot.facing === 1 ? -Math.PI / 18 : Math.PI + Math.PI / 18;
  function add(shape: THREE.BufferGeometry, color: number, y: number) {
    const mesh = new THREE.Mesh(shape, new THREE.MeshLambertMaterial({ color }));
    mesh.position.y = y;
    root.add(mesh);
    return mesh;
  }
  add(new THREE.CylinderGeometry(1.54, 2.46, 8.74, 12), 0xf6dfb3, 4.37);
  add(new THREE.CylinderGeometry(2.95, 2.95, .2, 12), 0x875031, 4.23);
  add(new THREE.ConeGeometry(2, 2.22, 12), 0x27716b, 9.85);
  for (let i = 0; i < 4; i++) {
    const a = .46 + i * Math.PI / 2;
    const blade = add(new THREE.BoxGeometry(1.1, 4.12, .1), 0xffefcd, 8.2);
    blade.position.z = 3.55;
    blade.rotation.z = a;
    blade.translateY(3.5);
    blade.translateX(.57);
    const spar = add(new THREE.BoxGeometry(.17, 5.66, .16), 0x673d23, 8.2);
    spar.position.z = 3.55;
    spar.rotation.z = a;
    spar.translateY(2.83);
  }
  return root;
}
