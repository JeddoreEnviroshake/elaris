import * as THREE from 'three';
import type { PartPlaceholder } from './shared';
import { box } from './shared';

/** Wind Vent: a pale translucent column with a marker on its downwind side. */
export const windVentPlaceholder: PartPlaceholder<'wind-vent'> = {
  create(def) {
    const group = new THREE.Group(); group.name = `temple.part.wind-vent.${def.id}`;
    const column = box(def.rect.w, 2, def.rect.h, 0xdfe8ef, .22); column.castShadow = false;
    column.position.set(def.rect.x + def.rect.w / 2, 1, def.rect.y + def.rect.h / 2); group.add(column);
    const marker = box(.25, .25, .25, 0x9fb0c0); marker.position.set(column.position.x + def.dx * def.rect.w * .4, 1.8, column.position.z + def.dy * def.rect.h * .4); group.add(marker);
    return group;
  },
  update() {},
};
