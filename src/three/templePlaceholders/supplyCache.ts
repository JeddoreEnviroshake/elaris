import * as THREE from 'three';
import { CraftGeometry } from '../craftGeometry';
import { partGroup, type PartPlaceholder } from './shared';
export const supplyCachePlaceholder:PartPlaceholder<'supply-cache'>={
  create(def){
    const group=partGroup(def),c=new CraftGeometry();
    c.box([0,.25,0],[.8,.5,.55],0x776348);
    for(const x of [-.28,.28])c.box([x,.27,0],[.07,.55,.57],0xaaa17b);
    c.box([0,.56,0],[.84,.12,.6],def.resource==='cloth-mask'?0x70906b:0xb6a175);
    c.box([0,.3,.29],[.14,.15,.035],0xc0aa70);
    if(def.resource==='cloth-mask'){
      c.box([0,.65,0],[.35,.025,.23],0xd4c9a1);
      for(const side of [-1,1])c.ring([side*.2,.65,0],.075,.015,0xb8b696);
    }else for(let i=0;i<3;i++){
      c.box([(i-1)*.16,.65,0],[.025,.025,.42],0x594c37);
      c.add(new THREE.ConeGeometry(.045,.11,4),0xc9c8ae,[(i-1)*.16,.65,-.25],[1,1,1],[Math.PI/2,0,0]);
    }
    c.finish(group,'earth.supply-cache');return group;
  },update(){},
};
