import * as THREE from 'three';
import { Sculpt, type Point } from './characterSculpt';
import { artNoise } from './visualNoise';
import { ELARIS_WEST_ENTRANCE } from '../content/townDefences';

import { weather } from './gateSurfaces';
import { carveGateSteps } from './gateArchitecture';
import { plantBanksSteps } from './gatePlanting';

// Only the development benchmark can opt back into the original entrance.
export const gateStudy = () => !import.meta.env.DEV || typeof window === 'undefined'
  || new URLSearchParams(window.location.search).get('gateDemo') !== '0';

export function dressForge(group: THREE.Group) {
  group.traverse(child=>{
    if (!(child instanceof THREE.Mesh)) return;
    switch (child.name) {
      case 'forge.ashlar-and-firebrick': case 'ruin.broken-masonry': weather(child,'granite'); break;
      case 'forge.fuel-and-flue': case 'ruin.charred-beams': weather(child,'oak'); break;
    }
  });
}

export function buildOakDeck(root: THREE.Group, tiles: readonly {x:number;z:number}[]) {
  const deck=new Sculpt();
  const {x,top,bottom}=ELARIS_WEST_ENTRANCE;
  const width=(bottom-top)/2;
  // One transverse board per course, continuing across the four bridge tiles.
  const rows = new Set(tiles.filter(t=>t.z===top+.5 && t.x<x &&
    tiles.filter(other=>other.x===t.x && other.z>=top && other.z<bottom).length===width*2).map(t=>t.x));
  for (const tile of tiles) {
    const full=rows.has(tile.x) && tile.z>=top && tile.z<bottom;
    if (full && tile.z!==top+.5) continue;
    for(let i=0;i<5;i++) {
      const shift=artNoise(123,Math.floor(tile.x*10)+i,Math.floor(tile.z));
      const colour=new THREE.Color(0x907f69).multiplyScalar(.67+.5*shift);
      const cx=tile.x-.4+i*.2;
      deck.add(new THREE.BoxGeometry(.194,.055,full?width*2:1,1,1,8),p=>{
        const shade=1-.48*Math.pow(Math.abs(p.z)/(full?width:.5),4);
        return colour.clone().multiplyScalar(shade).getHex();
      },[cx,.099+shift*.003,full?top+width:tile.z]);
    }
  }
  if (tiles.length) {
    const crossing=deck.finish(root,'study.oak-crossing');
    crossing.userData.boardCentres=[...rows];
    weather(crossing,'oak');
  }
}

export function dressGateway(root: THREE.Group): void {
  for (const _ of dressGatewaySteps(root)) { /* run to the end */ }
}

/** `dressGateway`, yielding between pieces: it is ~115 ms of sculpting at phone speed, built ahead in frame slices. */
export function* dressGatewaySteps(root: THREE.Group): Generator<void, void> {
  const gate=root.getObjectByName('entrance.warden-gate') as THREE.Group;
  const wood=gate.getObjectByName('gate.carved-timber') as THREE.Mesh;
  weather(wood,'oak');
  const copper=(gate.getObjectByName('gate.patinated-canopy') as THREE.Mesh).material as THREE.MeshStandardMaterial;
  copper.metalness=.54;
  copper.roughness=.44;
  const trim=new Sculpt('compact');
  const bar=(p:Point,s:Point,color:number,angle=0)=>trim.add(new THREE.BoxGeometry(...s),color,p,[1,1,1],[0,0,angle]);
  for(const side of [-1,1]) {
    yield;
    const x=side*2.3;
    for (const dy of [-.22,.22]) {
      trim.add(new THREE.IcosahedronGeometry(.032),0xefcc88,[side*1.23,3.23+dy,.343]);
    }
    bar([side*1.16,3.23,.343],[.095,.095,.028],0xd4b56c,Math.PI/4);
    // Raised seams, hammered caps, lattice lantern cages and pegged joints.
    bar([side*1.48,4.20,.486],[3.1,.052,.068],0xc7a35c,-side*.28);
    bar([side*.83,3.89,.13],[1.42,.105,.16],0x825032,-side*.59);
    for(const y of [1.22,1.43,2.32,2.86,3.3]) {
      if (y===1.43 || y===2.32) bar([x,y,0],[.355,.106,.413],0x493b2c);
      for(const dy of [-.055,.055]) bar([x,y+dy,0],[.408,.024,.47],0x493d33);
      trim.add(new THREE.IcosahedronGeometry(.046),0xe6ba69,[x,y,.234]);
    }
    for(const y of [2.51,2.76]) bar([x,y,.62],[.25,.022,.25],0x684428);
    for(const dx of [-.108,0,.108]) bar([x+dx,2.64,.739],[.015,.30,.014],0x553820);
    for(let i=0;i<7;i++) {
      const u=1.52+i*.218;
      bar([side*u,4.47-u*.284,.484],[.017,.19,.023],0x614733,-side*.277);
    }
  }
  // Paired rows of dark fasteners along the bridge stringers.
  const centres: number[]=root.getObjectByName('study.oak-crossing')?.userData.boardCentres ?? [];
  yield;
  for (const side of [-1,1]) for (const cx of centres) for (let row=0;row<5;row++) {
    if (row === 0 && cx === centres[0]) yield;
    const z=gate.position.x-cx+(row-2)*.20;
    trim.add(new THREE.CylinderGeometry(.019,.022,.008,6),0x463b31,[side*1.79,.131,z]);
    if (row===2) {
      bar([side*1.955,.315,z],[.107,.44,.115],0x694a32);
      bar([side*1.955,.51,z],[.118,.044,.126],0x38332c);
      trim.add(new THREE.CylinderGeometry(.08,.095,.056,4),0x956c43,[side*1.955,.559,z],[1,1,1],[0,Math.PI/4,0]);
    }
  }
  yield* carveGateSteps(gate,trim);
  yield* plantBanksSteps(trim);
  yield;
  trim.finish(gate,'study.ironwork-and-ivy').castShadow=false;
}

/** Same span and hinge as the original leaf. Both faces carry the straps. */
export function buildOakLeaf(pivot: THREE.Group, width: number, side: number) {
  const panel=new Sculpt('compact');
  for(let i=0;i<10;i++) {
    const t=(i+.5)/10;
    const h=.71+.2*Math.sin(t*Math.PI);
    panel.add(new THREE.BoxGeometry(width/10-.008,h,.113),
      i%3===0?0x94633d:0x835138,[side*t*width,.026+h/2,0]);
  }
  for (const face of [-1,1]) {
    for (const y of [.18,.63]) {
      panel.add(new THREE.BoxGeometry(width*.98,.078,.025),0x322e28,[side*width/2,y,face*.065]);
      for(let i=0;i<5;i++) panel.add(new THREE.IcosahedronGeometry(.025),0xf1c17a,
        [side*width*(.05+.225*i),y,face*.085]);
    }
    panel.add(new THREE.TorusGeometry(.072,.014,5,14),0xe0a859,[side*(width-.17),.441,face*.096]);
    panel.add(new THREE.BoxGeometry(.055,.122,.052),0x383025,[side*(width-.17),.51,face*.076]);
  }
  weather(panel.finish(pivot,'study.oak-leaf'),'oak');
}
