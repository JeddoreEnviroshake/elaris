import * as THREE from 'three';
import { CraftGeometry } from './craftGeometry';
import type { Honor } from '../simulation/defenseLegacy';

const gold = 0xf3bc52, slate = 0x263546, oak = 0x764126;

export function towerCrown(root: THREE.Group) {
  const c = new CraftGeometry();
  c.add(new THREE.CylinderGeometry(.4,.56,.36,8),slate,[0,1.9,0]);
  for (const y of [1.75,2.06]) c.ring([0,y,0],y<2 ? .54 : .42,.05,gold);
  for (let i=0;i<4;i++) {
    const x = Math.cos(i*Math.PI/2), z = Math.sin(i*Math.PI/2);
    c.tube([[x*.24,2,z*.24],[x*.62,2.36,z*.62],[x*.49,2.83,z*.49]],.058,gold);
  }
  c.add(new THREE.OctahedronGeometry(.42),0x77fbff,[0,2.62,0],[1,1.65,1]);
  c.ring([0,2.62,0],.55,.025,0x47dcd5,[Math.PI/2,.4,.38]);
  c.finish(root,'elarium-tower');
}

// Each decoration bakes to a single vertex-colored mesh. No sprite colliders,
// occupancy records or light sources are created.
export function honorModel(root: THREE.Group, id: Honor, ghost: boolean, lift: number) {
  const c = new CraftGeometry();
  if (id === 'first' || id === 'streak' || id === 'commander') {
    const cloth = id === 'first' ? 0x167567 : id === 'streak' ? 0x374caf : 0x952e46;
    c.box([0,1.32,0],[.085,2.64,.085],oak);
    c.box([0,2.45,0],[1.25,.085,.1],gold);
    c.add(new THREE.OctahedronGeometry(.14),gold,[0,2.7,0],[1,1.5,1]);
    c.box([0,1.87,0],[1,.99,.055],cloth);
    for (const side of [-1,1]) {
      c.box([side*.46,1.87,0],[.04,1.05,.08],gold);
      c.box([side*.25,1.37,0],[.5,.36,.055],cloth,[0,0,side*.23]);
    }
    if (id === 'commander') {
      for (const i of [-1,0,1]) c.box([i*.18,1.92,0],[.12,i ? .36 : .58,.1],gold,[0,0,-i*.28]);
      c.box([0,1.69,0],[.59,.09,.11],gold);
    } else {
      c.add(new THREE.OctahedronGeometry(.28),gold,[0,1.94,0],[1,1.18,.45]);
      if (id === 'streak') for (const i of [-1,0,1]) c.box([i*.21,1.48,0],[.14,.14,.11],gold,[0,0,.785]);
    }
  } else {
    c.add(new THREE.CylinderGeometry(.38,.51,.71,8),slate,[0,.36,0]);
    for (const y of [.1,.72]) c.add(new THREE.CylinderGeometry(.49,.49,.1,8),gold,[0,y,0]);
    if (id === 'burrower') {
      for (const i of [-1,0,1]) c.add(new THREE.OctahedronGeometry(.3),i ? 0x377e9a : 0x90f7ee,
        [i*.29,i ? 1.08 : 1.36,0],[.81,i ? 1.6 : 2.6,1],[0,0,-i*.42]);
    } else if (id === 'colossus') {
      c.box([0,1.12,0],[.68,.69,.59],0x6d5141);
      for (let i=0;i<4;i++) c.box([-.36+i*.24,1.54,.08],[.21,.49,.64],i%2 ? 0xb37840 : gold,[.2,0,0]);
      c.box([.44,1.24,.29],[.29,.6,.32],gold,[0,0,-.7]);
    } else {
      c.add(new THREE.CylinderGeometry(.61,.61,.14,8),gold,[0,1.41,0],[1,1,1],[Math.PI/2,0,0]);
      c.add(new THREE.CylinderGeometry(.49,.49,.18,8),slate,[0,1.41,0],[1,1,1],[Math.PI/2,0,0]);
      for (let i=0;i<4;i++) c.box([0,1.41,0],[.09,.85,.21],gold,[0,0,i*Math.PI/4]);
    }
  }
  for (const mesh of c.finish(root,'honor-'+id)) {
    mesh.position.y = lift;
    mesh.castShadow = false;
    if (ghost) {
      const material = mesh.material as THREE.MeshStandardMaterial;
      material.transparent = true;
      material.opacity = .53;
      material.emissive.setHex(0x2dadaa);
      material.depthWrite = false;
    }
  }
}
