import * as THREE from 'three';
import { CraftGeometry } from '../craftGeometry';
import type { PartPlaceholder } from './shared';
import { greyMaterial, partGroup, setColor } from './shared';

const LEVEL_COLORS = { high: 0x2f6fd8, mid: 0x4f9fd8, low: 0x9fd0e8 } as const;
const HEIGHT = { low: .35, mid: .59, high: .83 };

function showLevel(group: THREE.Group, level: keyof typeof HEIGHT) {
  const float = group.getObjectByName('tide-float');
  float!.position.y = HEIGHT[level];
  setColor(group.getObjectByName('wheel'), LEVEL_COLORS[level], 0x195580);
}

export const waterValvePlaceholder: PartPlaceholder<'water-valve'> = {
  create(def) {
    const group = partGroup(def);
    const c = new CraftGeometry();
    const gold = 0xe5b567;
    c.add(new THREE.CylinderGeometry(.28,.42,.2,8),0x456775,[0,.12,0]);
    c.add(new THREE.CylinderGeometry(.11,.14,1.18,8),0x29505b,[0,.75,0]);
    for (const y of Object.values(HEIGHT)) c.ring([0,y,0],.18,.026,gold);
    for (let i=0;i<4;i++) c.box([0,1.36,.11],[.065,.8,.07],gold,[0,0,i*Math.PI/4]);
    c.add(new THREE.OctahedronGeometry(.14),gold,[0,1.36,.19]);
    for (const mesh of c.finish(group,'cathedral.valve')) mesh.castShadow=false;
    const wheel=new THREE.Mesh(new THREE.TorusGeometry(.4,.072,6,24),greyMaterial(LEVEL_COLORS[def.initial]));
    wheel.name='wheel'; wheel.position.set(0,1.36,.12); group.add(wheel);
    const float=new THREE.Mesh(new THREE.CylinderGeometry(.19,.19,.14,12),new THREE.MeshBasicMaterial({color:0x76fff4}));
    float.name='tide-float'; group.add(float);
    showLevel(group,def.initial);
    return group;
  },
  update(group, _def, state) { showLevel(group,state.level); },
};
