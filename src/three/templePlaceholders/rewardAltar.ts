import { MoltenHeartArt } from '../moltenHeartArt';
import type { PartPlaceholder } from './shared';
import { partGroup } from './shared';
import type { Group } from 'three';
const altars=new WeakMap<Group,MoltenHeartArt>();
export const rewardAltarPlaceholder:PartPlaceholder<'reward-altar'>={
  create(def){const group=partGroup(def),altar=new MoltenHeartArt(def.id==='storm-crown'?'storm':def.id==='pressure-bell'?'tide':'ember');group.add(altar.root);altars.set(group,altar);return group;},
  update(group,_def,state,tick,reducedMotion=false){altars.get(group)?.update(state.claimed,tick,reducedMotion);},
};
