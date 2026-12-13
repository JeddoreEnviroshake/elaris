import * as THREE from 'three';
import { createGustMap } from '../airTempleArt';
import type { PartPlaceholder } from './shared';
import { box } from './shared';

/** Wind Vent: a translucent lane whose painted arrows follow its push direction. */
export const windVentPlaceholder: PartPlaceholder<'wind-vent'> = {
  create(def) {
    const group = new THREE.Group(); group.name = `temple.part.wind-vent.${def.id}`;
    const { w, h } = def.rect;
    const geometry = new THREE.BoxGeometry(w, 2, h);
    const position = geometry.getAttribute('position'), normal = geometry.getAttribute('normal'), uv = geometry.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) {
      const x = position.getX(i), z = position.getZ(i);
      const alongSide = def.dx ? normal.getZ(i) !== 0 : normal.getX(i) !== 0;
      const across = alongSide ? position.getY(i) / 2 : def.dx ? z / h : x / w;
      uv.setXY(i, across + .5, (x * def.dx + z * def.dy) / 4);
    }
    const column = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
      map: createGustMap(), transparent: true, opacity: .56, depthWrite: false,
    }));
    column.position.set(def.rect.x + def.rect.w / 2, 1, def.rect.y + def.rect.h / 2); group.add(column);
    const marker = box(.25, .25, .25, 0x9fb0c0); marker.position.set(column.position.x + def.dx * def.rect.w * .4, 1.8, column.position.z + def.dy * def.rect.h * .4); group.add(marker);
    return group;
  },
  update() {},
};
