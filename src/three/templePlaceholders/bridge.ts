import * as THREE from 'three';
import { BOSS_WHOLE } from '../../content/templeParts';
import type { PartPlaceholder } from './shared';
import { createEarthTempleSurface } from '../earthTempleArt';
import { box } from './shared';
export const bridgePlaceholder:PartPlaceholder<'bridge'>={
  create(def){const group=new THREE.Group();group.name=`temple.part.bridge.${def.id}`;
    // The Sovereign's temporary floor is slate. Fire's cooling crust stays dark basalt.
    const arenaFloor=def.when.all.includes(BOSS_WHOLE);
    const deck=def.latch===false?box(def.rect.w,.06,def.rect.h,arenaFloor?0x738399:0x2b2624,1,arenaFloor?0:0x3a1206):createEarthTempleSurface('floor',def.rect.w,def.rect.h);deck.position.set(def.rect.x+def.rect.w/2,.045,def.rect.y+def.rect.h/2);group.add(deck);return group;},
  update(group,_def,state){group.visible=state.lowered;},
};
