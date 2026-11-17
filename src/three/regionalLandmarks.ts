import * as THREE from 'three';
import type { RegionalLandmarkKind } from '../content/regions';
import { Sculpt } from './characterSculpt';

/** Carved details share two surfaces and add no lights or gameplay obstacles. */
export function addRegionalLandmarkCraft(parent:THREE.Group,kind:RegionalLandmarkKind):void {
  const root=new THREE.Group();root.name=`landmark-craft.${kind}`;parent.add(root);
  const stone=new Sculpt('compact'),metal=new Sculpt('compact');
  if(kind==='sunwheel-orchard') {
    stone.add(new THREE.TorusGeometry(2.12,.09,5,40),0x959477,[0,.025,0],[1,1,1],[Math.PI/2,0,0]);
    stone.add(new THREE.CylinderGeometry(.82,.95,.10,16),0x747c5c,[0,.015,0]);
    for(let ray=0;ray<12;ray++) {
      const a=ray*Math.PI/6;
      metal.leaf([Math.cos(a)*.56,.08,Math.sin(a)*.56],[Math.cos(a)*1.13,.08,Math.sin(a)*1.13],.10,
        ray%2?0xd1b76e:0xa9a36b,.015);
      stone.add(new THREE.BoxGeometry(.18,.055,.28),0xaaa78a,[Math.cos(a)*2.10,.09,Math.sin(a)*2.10],[1,1,1],[0,-a,0]);
    }
  } else {
    stone.add(new THREE.CylinderGeometry(1.56,1.68,.18,12),0x738e87,[0,-.025,0]);
    for(let point=0;point<8;point++) {
      const a=point*Math.PI/4;
      stone.add(new THREE.BoxGeometry(.16,.10,.46),0xa4b5a2,[Math.cos(a)*1.48,.10,Math.sin(a)*1.48],[1,1,1],[0,-a,0]);
      metal.leaf([Math.cos(a)*1.19,.19,Math.sin(a)*1.19],[Math.cos(a)*1.35,.19,Math.sin(a)*1.35],.07,0xb7cbb3,.01);
    }
    metal.add(new THREE.TorusGeometry(.49,.085,5,30,Math.PI*1.55),0xd4cfaa,[0,4.68,0],[1,1,1],[0,0,-.85]);
    for(const side of [-1,1])metal.tube([[side*.28,.45,0],[side*.48,1.45,0],[side*.32,2.9,0],[0,3.35,0]],
      [.03,.035,.026,.01],0x9abcb0,12,5);
  }
  stone.finish(root,'landmark.weathered-carvings',.94);
  metal.finish(root,'landmark.inlaid-symbols',.6);
}
