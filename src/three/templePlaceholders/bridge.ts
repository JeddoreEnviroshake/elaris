import * as THREE from 'three';
import { BOSS_WHOLE } from '../../content/templeParts';
import type { PartPlaceholder } from './shared';
import { createEarthTempleSurface } from '../earthTempleArt';
import { CraftGeometry } from '../craftGeometry';
import { box } from './shared';
export const bridgePlaceholder:PartPlaceholder<'bridge'>={
  create(def){const group=new THREE.Group();group.name=`temple.part.bridge.${def.id}`;
    // The Sovereign's temporary floor is slate. Fire's cooling crust stays dark basalt.
    const arenaFloor=def.when.all.includes(BOSS_WHOLE);
    const deck=def.latch===false?box(def.rect.w,.06,def.rect.h,arenaFloor?0x738399:0x2b2624,1,arenaFloor?0:0x3a1206):createEarthTempleSurface('floor',def.rect.w,def.rect.h);deck.position.set(def.rect.x+def.rect.w/2,.045,def.rect.y+def.rect.h/2);group.add(deck);
    if (def.id === 'lift-bridge') {
      // The restored gangway and the machinery it powers appear together.
      const light = new CraftGeometry();
      for (const z of [77.5,59.5]) {
        light.ring([80.5,.095,z],2.01,.058,0xffcc55);
        for (const side of [-1,1]) {
          light.add(new THREE.OctahedronGeometry(1),0x5fffd6,[80.5+side*2.65,3.27,z],[.33,.65,.33]);
        }
      }
      for (const side of [-1,1]) light.box([80.5+side*.93,.11,83.15],[.1,.04,6.7],0xffcc55);
      for (const mesh of light.finish(group,'kingdom.power')) {
        const material = mesh.material as THREE.MeshStandardMaterial;
        material.emissive.setHex(0xffb544);
        material.emissiveIntensity = .95;
      }
    }
    return group;
  },
  update(group,_def,state){group.visible=state.lowered;},
};
