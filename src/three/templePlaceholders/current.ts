import * as THREE from 'three';
import type { PartPlaceholder } from './shared';
import { box } from './shared';

/** Current: a translucent blue strip with a darker marker on its downstream side. */
export const currentPlaceholder: PartPlaceholder<'current'> = {
  create(def) {
    const group = new THREE.Group(); group.name = `temple.part.current.${def.id}`;
    const strip = box(def.rect.w, .05, def.rect.h, 0x4a8fd0, .45); strip.castShadow = false;
    strip.position.set(def.rect.x + def.rect.w / 2, .06, def.rect.y + def.rect.h / 2); group.add(strip);
    const marker = box(.25, .07, .25, 0x1d4f88); marker.position.set(strip.position.x + def.dx * def.rect.w * .35, .09, strip.position.z + def.dy * def.rect.h * .35); group.add(marker);
    return group;
  },
  update() {},
};
