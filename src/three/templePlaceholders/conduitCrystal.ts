import * as THREE from 'three';
import { CraftGeometry } from '../craftGeometry';
import type { PartPlaceholder } from './shared';
import { greyMaterial, partGroup, setColor } from './shared';

/** Conduit Crystal: a tall thin crystal, pale blue while charged. */
export const conduitCrystalPlaceholder: PartPlaceholder<'conduit-crystal'> = {
  create(def) {
    const group = partGroup(def);
    const stand=new CraftGeometry();
    stand.add(new THREE.CylinderGeometry(.23,.42,.26,8),0x46486d,[0,.13,0]);
    stand.ring([0,.27,0],.24,.045,0xe5b56d);
    for(const s of [-1,1]) {
      stand.add(new THREE.OctahedronGeometry(1),0xe1dbf2,[s*.33,.63,0],[.09,.53,.11],[0,0,-s*.23]);
    }
    for (const mesh of stand.finish(group,'storm-crown.pylon')) mesh.castShadow=false;
    const crystal=new THREE.Mesh(new THREE.OctahedronGeometry(1),greyMaterial(0x5b6b8a));
    crystal.name='crystal'; crystal.scale.set(.29,.74,.29); crystal.position.y=1.08; group.add(crystal);
    return group;
  },
  update(group, _def, state, tick) {
    const charged = state.chargedUntilTick !== null && state.chargedUntilTick > tick;
    setColor(group.getObjectByName('crystal'), charged ? 0xbfe6ff : 0x5b6b8a, charged ? 0x4aa0ff : 0);
  },
};
