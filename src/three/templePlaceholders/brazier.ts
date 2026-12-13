import * as THREE from 'three';
import { CraftGeometry } from '../craftGeometry';
import { Sculpt } from '../characterSculpt';
import { partGroup, type PartPlaceholder } from './shared';
export const brazierPlaceholder:PartPlaceholder<'brazier'>={
  create(def){
    const group=partGroup(def),c=new CraftGeometry();
    c.add(new THREE.CylinderGeometry(.2,.3,.85,6),0x69755c,[0,.425,0]);
    c.add(new THREE.CylinderGeometry(.41,.24,.22,10,1,true),0x657264,[0,.96,0]);
    c.ring([0,1.07,0],.4,.035,0xb7a16d);
    for(let i=0;i<3;i++){const a=i*Math.PI*2/3;c.tube([[Math.cos(a)*.2,.55,Math.sin(a)*.2],
      [Math.cos(a)*.36,.9,Math.sin(a)*.36],[Math.cos(a)*.4,1.13,Math.sin(a)*.4]],.04,0x829278);}
    c.finish(group,'earth.brazier');
    const flame=new Sculpt('compact');
    for(let i=0;i<3;i++)flame.tube([[Math.sin(i*5)*.12,1.03,Math.cos(i*5)*.12],[.08,1.3+i*.04,0],
      [Math.sin(i*3)*.12,1.55+i*.05,0]],[.13,.07,.002],i%2?0xffe5a0:0xe4a35a,8,5);
    const mesh=flame.finish(group,'brazier.flame',.7,0xf5b260);mesh.castShadow=false;return group;
  },
  update(group,_def,state,tick,reducedMotion=false){
    const flame=group.getObjectByName('brazier.flame')!;flame.visible=state.lit;
    flame.scale.set(1,reducedMotion?1:1+Math.sin(tick*.13)*.025,1);
  },
};
