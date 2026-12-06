import * as THREE from 'three';
import type { PartPlaceholder } from './shared';
import { createEarthTempleSurface } from '../earthTempleArt';
import { box } from './shared';
export const bridgePlaceholder:PartPlaceholder<'bridge'>={
  create(def){const group=new THREE.Group();group.name=`temple.part.bridge.${def.id}`;
    // A cooling crust (latch: false) is dark basalt over the lava, not a stone deck.
    const deck=def.latch===false?box(def.rect.w,.06,def.rect.h,0x2b2624,1,0x3a1206):createEarthTempleSurface('floor',def.rect.w,def.rect.h);deck.position.set(def.rect.x+def.rect.w/2,.045,def.rect.y+def.rect.h/2);group.add(deck);return group;},
  update(group,_def,state){group.visible=state.lowered;},
};
