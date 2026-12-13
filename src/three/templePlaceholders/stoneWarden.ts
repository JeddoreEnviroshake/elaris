import * as THREE from 'three';
import type { StoneWardenState, TempleLayout } from '../../content/temples';
import { StoneWardenArt } from '../stoneWardenArt';
const rigs=new WeakMap<THREE.Group,StoneWardenArt>();
export function createStoneWardenPlaceholder(layout:TempleLayout):THREE.Group {
  const rig=new StoneWardenArt(layout);rigs.set(rig.root,rig);return rig.root;
}
export function updateStoneWardenPlaceholder(group:THREE.Group,state:StoneWardenState|null,tick:number,reducedMotion=false):void {
  rigs.get(group)?.update(state,tick,reducedMotion);
}
