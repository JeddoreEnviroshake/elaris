import * as THREE from 'three';
import { shareMaterial } from './sharedMaterials';
import { Workshop, brass, bronze, steel, turn } from './globeMetalwork';

export type GiantObjectKind = 'button' | 'thimble' | 'pin' | 'matchstick' | 'bead' | 'coin';

const enamel = shareMaterial(new THREE.MeshStandardMaterial({
  vertexColors: true, roughness: 0.62,
}));
const glass = shareMaterial(new THREE.MeshStandardMaterial({
  vertexColors: true, transparent: true, opacity: 0.8, roughness: 0.14, depthWrite: true,
}));
const snow = 0xdce7de, moss = 0x68713c, verdigris = 0x437268;
const halfPi = Math.PI / 2;

function crust(w: Workshop, x: number, y: number, z: number, size: number, color = moss) {
  w.add(new THREE.IcosahedronGeometry(size).scale(1,0.32,0.74),color,x,y,z);
}

function button(w: Workshop) {
  const disk = new THREE.Shape();
  disk.absarc(0,0,4.55,0,turn,false);
  for (const x of [-1,1]) for (const z of [-1,1]) {
    const hole = new THREE.Path();
    hole.absarc(x,z,0.62,0,turn,true);
    disk.holes.push(hole);
  }
  w.add(new THREE.ExtrudeGeometry(disk,{
    depth: 0.65, curveSegments: 10, bevelSegments: 2, bevelSize: 0.1, bevelThickness: 0.1,
  }).rotateX(-halfPi),0x7b3428,0,-0.23);
  w.lathe([[4.35,-0.28],[4.9,-0.25],[5,0.32],[4.91,0.72],[4.68,0.83],[4.36,0.71],[4.22,0.42]],0xb05b36,48);
  w.lathe([[3.88,0.52],[3.84,0.56],[3.78,0.52]],brass,48);
  for (let i=0;i<14;i++) {
    const a = 0.14*i;
    crust(w,3.66*Math.sin(a),0.53,3.66*Math.cos(a),0.49+0.27*Math.sin(i),i%4 ? moss : snow);
  }
}

function thimble(w: Workshop) {
  // Leave the centre open, with staggered fractures above the +Z entrance.
  for (let i=0;i<3;i++) {
    const y = i*1.15, r = 4-y*0.08, gap = [0.41,0.46,0.32][i]!;
    w.lathe([[r-0.3,y],[r,y],[r-0.092,y+1.15],[r-0.392,y+1.15],[r-0.3,y]],
      i ? bronze : brass,32,gap,turn-2*gap);
    for (const sign of [-1,1]) {
      w.box(0.24,1.15,0.35,bronze,0,y+0.575,r-0.2).rotateY(sign*gap);
    }
  }
  w.lathe([[3.424,3.45],[3.724,3.45],[3.24,9.5],[3.15,9.8],[2.94,9.8],[3.424,3.45]],brass);
  for (const y of [3.6,4,9.55]) {
    const r = 4-y*0.08;
    w.lathe([[r,y-0.11],[r+0.09,y],[r-0.02,y+0.12]],bronze);
  }
  for (let row=0;row<6;row++) for (let j=0;j<20;j++) {
    const y = 4.55+row*0.88;
    w.add(new THREE.CircleGeometry(0.32,7).rotateX(-0.08),
      (row+j)%7 ? 0x714426 : verdigris,0,y,4.012-y*0.08).rotateY((j+row%2/2)*turn/20);
  }
  for (let i=0;i<8;i++) {
    crust(w,3.11*Math.sin(i*0.2),9.8421,3.11*Math.cos(i*0.2),0.58,snow);
    crust(w,3.32*Math.sin(i+1),0.15,3.32*Math.cos(i+1),0.51);
  }
}

function pin(w: Workshop) {
  const angle = 55*Math.PI/180;
  const shaft = new THREE.CylinderGeometry(0.28,0.2,25,20).translate(0,15.5,0);
  w.add(shaft.rotateZ(-angle),steel);
  w.add(new THREE.ConeGeometry(0.2,3,16).rotateZ(Math.PI).translate(0,1.5,0).rotateZ(-angle),bronze);
  w.add(new THREE.CylinderGeometry(0.44,0.3,0.52,20).translate(0,27.89,0).rotateZ(-angle),brass);
  const x = 29*Math.sin(angle), y = 29*Math.cos(angle);
  w.add(new THREE.SphereGeometry(1,24,16),0xb43225,x,y);
  crust(w,x-0.12,y+0.87,0,0.52,snow);
  for (let i=0;i<8;i++) crust(w,2+i*0.24,1.63+i*0.165,0,0.26,i%3 ? moss : bronze);
}

function match(w: Workshop) {
  w.box(1.78,1.78,19,0xca975f,0,0.71,-2.5);
  for (let j=0;j<6;j++) {
    w.box(0.04,0.025,13-j,0x99613c,j*0.28-0.69,1.6,-4+j%3);
    crust(w,0.35*Math.cos(j),1.61,j-10,0.67,j<4 ? snow : moss);
  }
  w.box(1.8,1.8,3,0x60321e,0,0.72,8.5);
  for (let j=0;j<5;j++) {
    w.box(1.82,1.82,0.55,0x302726,0,0.72,7.8+j*0.55).rotateZ(0.018*Math.sin(j));
  }
  w.add(new THREE.SphereGeometry(1,16,12).scale(1,1,1.55),0x392b2b,0,0.8,10.45);
  for (let j=0;j<7;j++) crust(w,0.43*Math.cos(j),1.58,9+j*0.31,0.29,0x746861);
}

function bead(w: Workshop) {
  const profile: [number,number][] = [];
  for (let i=-9;i<=9;i++) profile.push([3*Math.cos(i*0.15),3*Math.sin(i*0.15)]);
  const shell = w.lathe(profile,0x34acac,40).rotateX(halfPi);
  const p = shell.getAttribute('position'), color = shell.getAttribute('color');
  const deep = new THREE.Color(0x08415d), light = new THREE.Color(0x87e9ce);
  const tint = new THREE.Color();
  for (let i=0;i<p.count;i++) {
    const wave = Math.sin(p.getX(i)*2 + p.getY(i)*3 + p.getZ(i));
    tint.lerpColors(deep,light,0.34 + 0.23*wave + 0.13*p.getY(i));
    color.setXYZ(i,tint.r,tint.g,tint.b);
  }
  w.lathe([[0.658,2.927],[0.56,2.8],[0.56,-2.8],[0.658,-2.927]],0x17485b,32).rotateX(halfPi);
  for (let j=0;j<9;j++) {
    const a = j*0.18;
    crust(w,2.69*Math.sin(a),0.07,2.69*Math.cos(a),0.36);
  }
  crust(w,-0.22,2.87,0,0.47,snow);
}

function coin(w: Workshop) {
  w.add(new THREE.CylinderGeometry(6,6,0.72,64).rotateX(halfPi),bronze);
  for (const sign of [-1,1]) {
    w.add(new THREE.TorusGeometry(5.68,0.16,6,48),brass,0,0,sign*0.36);
    for (let i=0;i<24;i++) {
      w.box(0.14,0.32,0.12,i%5 ? brass : verdigris,0,5.1,sign*0.39).rotateZ(i*turn/24);
    }
    // Eight-point compass stamp.
    for (let i=0;i<8;i++) {
      const h = i%2 ? 2.85 : 4.62;
      w.add(new THREE.ConeGeometry(0.94,h,4).scale(1,1,0.26),brass,0,h/2,sign*0.37).rotateZ(i*turn/8);
    }
  }
  for (let i=0;i<12;i++) {
    const a = (i-6)*0.083;
    crust(w,5.8666*Math.sin(a),5.8666*Math.cos(a),0,0.49,i<3 ? moss : snow);
  }
}

export function createGiantObject(kind: GiantObjectKind): THREE.Group {
  const w = new Workshop();
  ({button, thimble, pin, matchstick: match, bead, coin})[kind](w);
  const root = w.finish(kind==='bead' ? glass : kind==='matchstick' || kind==='button' ? enamel : undefined);
  const geometry = (root.children[0] as THREE.Mesh).geometry;
  if (kind==='pin') geometry.translate(-15*Math.sin(55*Math.PI/180),-1,0);
  // Keep the placement envelope exact despite polygon sampling and snow caps.
  if (kind==='thimble' || kind==='matchstick' || kind==='bead') {
    geometry.computeBoundingBox();
    const size = geometry.boundingBox!.getSize(new THREE.Vector3());
    if (kind==='thimble') geometry.scale(8/size.x,10/size.y,1);
    if (kind==='matchstick') geometry.scale(1,2/size.y,1);
    if (kind==='bead') geometry.scale(1,1,6/size.z);
  }
  return root;
}

