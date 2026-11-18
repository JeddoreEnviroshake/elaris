import * as THREE from 'three';
import type { PartPlaceholder } from './shared';
import { createEarthTempleSurface } from '../earthTempleArt';
export const bridgePlaceholder:PartPlaceholder<'bridge'>={
  create(def){const group=new THREE.Group();group.name=`temple.part.bridge.${def.id}`;
    const deck=createEarthTempleSurface('floor',def.rect.w,def.rect.h);deck.position.set(def.rect.x+def.rect.w/2,.045,def.rect.y+def.rect.h/2);group.add(deck);return group;},
  update(group,_def,state){group.visible=state.lowered;},
};
