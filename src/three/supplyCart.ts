import * as THREE from 'three';
import { TILE_SIZE } from '../config/platform';
import { propParts } from './propModels';

/**
 * The lost supply cart, from its Blender model (assets-src/blender/supply-cart.py),
 * or a plain grey one if that did not load. Contract: a group
 * named by the container id, standing on y = 0 within about 1.6 × 1 tiles;
 * `opened` shows it emptied. Plain materials and no lights.
 */
export function buildSupplyCart(id: string, x: number, y: number, opened: boolean): THREE.Group {
  const group = new THREE.Group();
  group.name = id;
  group.position.set(x / TILE_SIZE, 0, y / TILE_SIZE);
  group.rotation.y = .35;
  group.userData.opened = opened;
  const model = propParts('supply-cart', opened ? ['cart'] : ['cart', 'cargo']);
  if (model) { group.add(...model); return group; }
  const wood = new THREE.MeshStandardMaterial({ color: 0x8b8b86, roughness: .9 });
  const add = (geometry: THREE.BufferGeometry, px: number, py: number, pz: number, rx = 0, rz = 0) => {
    const mesh = new THREE.Mesh(geometry, wood);
    mesh.position.set(px, py, pz); mesh.rotation.set(rx, 0, rz); mesh.castShadow = true; group.add(mesh);
  };
  // Tipped onto one wheel, the way it was left.
  add(new THREE.BoxGeometry(1.2, .1, .75), 0, .42, 0, .12);
  add(new THREE.BoxGeometry(1.2, .28, .06), 0, .6, .36, .12);
  add(new THREE.BoxGeometry(1.2, .28, .06), 0, .52, -.36, .12);
  add(new THREE.CylinderGeometry(.34, .34, .08, 12), 0, .34, .46, Math.PI / 2);
  add(new THREE.CylinderGeometry(.34, .34, .08, 12), .1, .05, -.62);
  add(new THREE.BoxGeometry(.8, .06, .06), -.95, .3, 0, 0, .3);
  if (!opened) {
    add(new THREE.BoxGeometry(.42, .36, .42), -.28, .66, 0, .12);
    add(new THREE.BoxGeometry(.34, .28, .34), .24, .62, .06, .12);
  }
  return group;
}
