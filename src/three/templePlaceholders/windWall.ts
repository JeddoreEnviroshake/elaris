import * as THREE from 'three';
import { createWindWallMap } from '../airTempleArt';
import type { PartPlaceholder } from './shared';
import { box } from './shared';

/**
 * Wind Wall: a pale, churning sheet of wind three tiles tall. Solid to feet and
 * Levitation; a Gale dash goes straight through. Definition only, no state.
 */
export const windWallPlaceholder: PartPlaceholder<'wind-wall'> = {
  create(def) {
    const group = new THREE.Group(); group.name = `temple.part.wind-wall.${def.id}`;
    const sheet = new THREE.Mesh(new THREE.BoxGeometry(def.rect.w, 3, def.rect.h), new THREE.MeshBasicMaterial({
      map: createWindWallMap(), transparent: true, opacity: .54, depthWrite: false,
    }));
    sheet.name = 'sheet';
    sheet.position.set(def.rect.x + def.rect.w / 2, 1.5, def.rect.y + def.rect.h / 2); group.add(sheet);
    for (let index = 0; index < 3; index++) {
      const streak = box(def.rect.w + .1, .08, def.rect.h + .1, 0xdce9ff, .7); streak.castShadow = false; streak.name = `streak-${index}`;
      streak.position.set(sheet.position.x, .5 + index, sheet.position.z); group.add(streak);
    }
    return group;
  },
  update(group, _def, _state, tick, reducedMotion) {
    if (reducedMotion) return;
    for (let index = 0; index < 3; index++) {
      const streak = group.getObjectByName(`streak-${index}`);
      if (streak) streak.position.y = .2 + ((tick * .05 + index) % 3);
    }
  },
};
