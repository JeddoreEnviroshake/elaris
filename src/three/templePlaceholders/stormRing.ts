import * as THREE from 'three';
import type { PartPlaceholder } from './shared';
import { greyMaterial } from './shared';

/** A flat ring on the ground; also used for the Air approach's storm rings. */
export function stormRingMesh(radius: number): THREE.Mesh {
  const ring = new THREE.Mesh(new THREE.RingGeometry(radius * .8, radius, 32), greyMaterial(0x8f9fd0, .35));
  ring.rotation.x = -Math.PI / 2; ring.position.y = .05; ring.name = 'ring';
  return ring;
}
/** Storm Ring: faint until the strike is telegraphed, then red. */
export const stormRingPlaceholder: PartPlaceholder<'storm-ring'> = {
  create(def) {
    const group = new THREE.Group(); group.name = `temple.part.storm-ring.${def.id}`;
    const ring = stormRingMesh(Math.max(def.rect.w, def.rect.h) / 2);
    ring.position.set(def.rect.x + def.rect.w / 2, .05, def.rect.y + def.rect.h / 2); group.add(ring);
    return group;
  },
  update(group, _def, state) {
    const ring = group.getObjectByName('ring');
    if (ring instanceof THREE.Mesh) ring.material = greyMaterial(state.warning ? 0xff4a4a : 0x8f9fd0, state.warning ? .6 : .25);
  },
};
