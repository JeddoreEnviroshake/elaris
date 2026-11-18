import * as THREE from 'three';
import { CraftGeometry } from '../craftGeometry';
import { partGroup, type PartPlaceholder } from './shared';
import type { TemplePartDefinition, TemplePartState } from '../../content/templeParts';

export function earthDoorRenderer<K extends 'door'|'shortcut-door'>(kind:K):PartPlaceholder<K> {
  const leaves=new WeakMap<THREE.Group,THREE.Group>();
  return {
    create(def) {
      const definition:TemplePartDefinition=def;
      const group=partGroup(def),w=definition.w??1,d=definition.h??1,leaf=new THREE.Group();
      leaf.name='door.carved-leaf';group.add(leaf);leaves.set(group,leaf);
      const c=new CraftGeometry();
      c.box([0,1.3,0],[w,2.6,d*.65],kind==='door'?0x65735b:0x605e44);
      for(let i=0;i<Math.ceil(w*3);i++)c.box([-w/2+(i+.5)*w/Math.ceil(w*3),1.3,d*.34],
        [w/Math.ceil(w*3)-.02,2.3,.045],0x879073);
      for(const y of [.3,2.3])c.box([0,y,d*.39],[w*.9,.12,.09],0xb0a479);
      c.ring([0,1.35,d*.4],Math.min(w*.22,.38),.045,0xb7a676,[0,0,0]);
      c.box([0,1.35,d*.42],[.07,.55,.045],0xc5b383);
      c.finish(leaf,'door.root-inlay');return group;
    },
    update(group,_def,state) {const saved:TemplePartState=state;
      if(saved.kind==='door'||saved.kind==='shortcut-door')leaves.get(group)!.visible=!saved.open;},
  };
}
