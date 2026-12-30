import { CraftGeometry } from '../craftGeometry';
import * as THREE from 'three';
import type { TempleLayout } from '../../content/temples';
import type { TemplePlatform } from '../../content/templeElevation';
import type { GameState } from '../../simulation/state';

/** The same authored solids used by verticalMovement; no separate art-only heights. */
export function createTempleElevation(layout: TempleLayout): THREE.Group {
  const root = new THREE.Group(); root.name = 'temple.elevation';
  const facing = new CraftGeometry();
  for (const p of layout.platforms ?? []) {
    const group = new THREE.Group(); group.name = `temple.elevation.${p.id}`; group.userData.platform = p;
    const material = new THREE.MeshStandardMaterial({ color: p.stair ? 0x667172 : 0x596869, roughness: .92 });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(p.w, (p.top - p.bottom) / 1000, p.h), material);
    mesh.position.set(p.x + p.w / 2, (p.top + p.bottom) / 2000, p.y + p.h / 2);
    mesh.castShadow = mesh.receiveShadow = true; group.add(mesh);
    const tread = new THREE.Mesh(new THREE.BoxGeometry(Math.max(.05, p.w - .04), .025, Math.max(.05, p.h - .04)), material);
    tread.position.set(p.x + p.w / 2, p.top / 1000 + .006, p.y + p.h / 2); tread.receiveShadow = true; group.add(tread);
    if (p.stair) {
      const h = p.top / 1000;
      const north = p.w > p.h;
      for(const side of [-1,1]) {
        const x = p.x + p.w/2 + (north?side*1.21:0);
        const z = p.y + p.h/2 + (north?0:side*1.21);
        facing.box([x,h+.026,z],north?[.14,.02,.47]:[.47,.02,.14],0xefba69);
        for(let row=0;row<h-.05;row+=.275){
          const height=Math.min(.26,h-row);
          const color = (row*4+h)%2>1 ? 0x33494d : 0x435958;
          facing.box([x+(north?side*.29:0),row+height/2,z+(north?0:side*.29)],
            north?[.06,height,.48]:[.48,height,.06],color);
        }
      }
    }
    if (!p.stair) {
      const trim = new THREE.Mesh(new THREE.BoxGeometry(p.w, .08, .07), material);
      trim.position.set(p.x + p.w / 2, p.top / 1000 - .08, p.y + .03); group.add(trim);
    }
    root.add(group);
  }
  facing.finish(root,'kingdom.stair-stone');
  for (const rect of layout.jumpGaps ?? []) {
    for (const x of [rect.x - .07, rect.x + rect.w + .07]) {
      const lip = new THREE.Mesh(new THREE.BoxGeometry(.13, .035, rect.h), new THREE.MeshStandardMaterial({ color: 0xe4bc6a, roughness: .8, emissive: 0x5c3912, emissiveIntensity: .25 }));
      lip.position.set(x, 2.22, rect.y + rect.h / 2); root.add(lip);
    }
  }
  return root;
}

export function updateTempleElevation(parent: THREE.Object3D, state: GameState, firstPerson: boolean): void {
  const root = parent.getObjectByName('temple.elevation');
  if (!root) return;
  const x = state.player.x / 16, z = state.player.y / 16, feet = (state.player.elevation ?? 0) / 1000;
  for (const group of root.children) {
    const p = group.userData.platform as TemplePlatform | undefined;
    if (!p) continue;
    const underneath = !firstPerson && !p.stair && feet < p.bottom / 1000
      && x > p.x - .5 && x < p.x + p.w + .5 && z > p.y - .5 && z < p.y + p.h + .5;
    for (const child of group.children) if (child instanceof THREE.Mesh) {
      const material = child.material as THREE.MeshStandardMaterial;
      material.transparent = underneath; material.opacity = underneath ? .2 : 1; material.depthWrite = !underneath;
    }
  }
}
