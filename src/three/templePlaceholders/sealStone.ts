import type { PartPlaceholder } from './shared';
import { box, partGroup, setColor } from './shared';
import * as THREE from 'three';
import { Sculpt } from '../characterSculpt';
import { FIRE_TEMPLE_LAYOUT } from '../../content/fireTemple';

const SEAL_IRON = 0x8c7c6c;

/** Seal Stone: a cast iron slab, copper-red after a hit that fell short or overshot. Gone when broken. */
export const sealStonePlaceholder: PartPlaceholder<'seal-stone'> = {
  create(def) {
    const group = partGroup(def);
    if (FIRE_TEMPLE_LAYOUT.parts.includes(def)) {
      const seal=new Sculpt('compact');
      seal.add(new THREE.BoxGeometry(.89,2,.89),0x806862,[0,1,0]);
      for(const y of [.12,.37,1.63,1.88])
        seal.add(new THREE.BoxGeometry(1,.13,1),0xc68a4c,[0,y,0]);
      for(let i=0;i<4;i++) {
        const a=i*Math.PI/2;
        seal.add(new THREE.BoxGeometry(.62,.62,.086),0x342e30,
          [.46*Math.sin(a),1,.46*Math.cos(a)],[1,1,1],[0,a,.785]);
        seal.add(new THREE.OctahedronGeometry(),0xffad4e,
          [.52*Math.sin(a),1,.52*Math.cos(a)],[.21,.37,.21]);
      }
      seal.finish(group,'forge-seal.carved');
      return group;
    }
    const slab = box(def.w ?? 1, 2, def.h ?? 1, SEAL_IRON); slab.name = 'slab'; slab.position.y = 1; group.add(slab);
    return group;
  },
  update(group, _def, state) {
    group.visible = !state.broken;
    const seal = group.children[0];
    if (seal instanceof THREE.Mesh && seal.name==='forge-seal.carved') {
      seal.material.color.setHex(state.lastDamage > 0 ? 0xff7453 : 0xffffff);
      return;
    }
    setColor(group.getObjectByName('slab'), state.lastDamage > 0 ? 0xb25d42 : SEAL_IRON);
  },
};
