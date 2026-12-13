import * as THREE from 'three';
import { createTempleFlowMap } from '../waterTempleArt';
import type { PartPlaceholder } from './shared';
import { box } from './shared';

/** Current direction is painted onto the existing strip. Crushing water keeps its red warning. */
export const currentPlaceholder: PartPlaceholder<'current'> = {
  create(def) {
    const group = new THREE.Group(); group.name = `temple.part.current.${def.id}`;
    // A crushing current reads red: only a Shield survives it.
    const { w, h } = def.rect;
    const geometry = new THREE.BoxGeometry(w, .05, h);
    const position = geometry.getAttribute('position'), uv = geometry.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) {
      const x = position.getX(i), z = position.getZ(i);
      const across = def.dx ? z / h : x / w;
      const downstream = x * def.dx + z * def.dy;
      uv.setXY(i, .5 + across, downstream / 3);
    }
    const strip = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
      map: createTempleFlowMap(), color: def.crushing ? 0xf07865 : 0x8ed6ed,
      transparent: true, opacity: .45, depthWrite: false,
    }));
    strip.position.set(def.rect.x + def.rect.w / 2, .06, def.rect.y + def.rect.h / 2); group.add(strip);
    const marker = box(.25, .07, .25, def.crushing ? 0x9a493a : 0x639aa8); marker.position.set(strip.position.x + def.dx * def.rect.w * .35, .09, strip.position.z + def.dy * def.rect.h * .35); group.add(marker);
    return group;
  },
  update() {},
};
