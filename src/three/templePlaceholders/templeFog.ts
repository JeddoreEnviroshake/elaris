import * as THREE from 'three';
import type { PartPlaceholder } from './shared';
import { createTempleFogVolume, updateTempleFogVolume } from '../templeFogArt';
export const templeFogPlaceholder:PartPlaceholder<'temple-fog'>={
  create(def) {
    const group=new THREE.Group();group.name=`temple.part.temple-fog.${def.id}`;
    for(const rect of def.rects)group.add(createTempleFogVolume(rect));return group;
  },
  update(group,_def,state,tick,reducedMotion=false) {
    group.visible=state.active;
    for(const child of group.children)if(child instanceof THREE.Mesh)updateTempleFogVolume(child,tick,reducedMotion);
  },
};
