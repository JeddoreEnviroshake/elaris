import * as THREE from 'three';
import { CraftGeometry } from '../craftGeometry';
import { partGroup, type PartPlaceholder } from './shared';
export const templeExitPlaceholder:PartPlaceholder<'temple-exit'>={
  create(def){
    const group=partGroup(def),c=new CraftGeometry();
    for(const side of [-1,1]){
      c.box([side*.7,1.2,0],[.25,2.4,.25],0x77876a);
      c.tube([[side*.7,.2,.15],[side*.8,1.3,.1],[side*.65,2.3,.1]],.045,0xa5a37b);
    }
    c.box([0,2.45,0],[1.65,.25,.3],0x99a183);c.finish(group,'earth.exit-carvings');
    const glow=new THREE.Mesh(new THREE.PlaneGeometry(1.1,2.2),new THREE.MeshBasicMaterial({
      color:0xc9d9a8,transparent:true,opacity:.15,depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true}));
    glow.position.y=1.1;group.add(glow);return group;
  },update(){},
};
