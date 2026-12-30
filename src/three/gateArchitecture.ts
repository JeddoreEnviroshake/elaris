import * as THREE from 'three';
import { Sculpt, type Point } from './characterSculpt';
import { artNoise } from './visualNoise';
import { weather } from './gateSurfaces';

// Three segments per face give a narrow bevel on each edge. Keep the centre
// flat and align the corner normals across the seams of the six faces.
function dressedBlock(size: Point) {
  const shape = new THREE.BoxGeometry(1,1,1,3,3,3);
  const positions = shape.getAttribute('position'), normals = shape.getAttribute('normal');
  const v = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i=0;i<positions.count;i++) {
    v.fromBufferAttribute(positions,i);
    for (let axis=0;axis<3;axis++) {
      const t=v.getComponent(axis);
      n.setComponent(axis, Math.abs(t)>.4 ? Math.sign(t) : 0);
      v.setComponent(axis, Math.sign(t)*(size[axis]!/2-.022));
    }
    n.normalize();
    v.addScaledVector(n,.022);
    positions.setXYZ(i,v.x,v.y,v.z);
    normals.setXYZ(i,n.x,n.y,n.z);
  }
  return shape;
}

/** Private masonry and roof details, all attached to the existing gate frame. */
export function carveGate(gate: THREE.Group, trim: Sculpt): void {
  for (const _ of carveGateSteps(gate, trim)) { /* run to the end */ }
}

/** `carveGate`, yielding between courses so the town can build ahead in frame slices. */
export function* carveGateSteps(gate: THREE.Group, trim: Sculpt): Generator<void, void> {
  const stone = new Sculpt('compact'), roof = new Sculpt('compact');
  const block = (at: Point, size: Point, colour: number, angle = 0) =>
    stone.add(dressedBlock(size), colour, at, [1,1,1], [0,0,angle]);
  const brass = 0xb89959;
  for (const side of [-1, 1]) {
    const x = side * 2.3;
    // Stagger the bed joints. Each cap has a darker drip course below it.
    for (let i = 0; i < 5; i++) {
      const width = .82-i*.033;
      const joint = (i%2 ? .12 : -.12) + .045*artNoise(337,side,i);
      for (const half of [-1,1]) {
        const w = width/2 - half*joint;
        block([x+(joint+half*width/2)/2, .093+i*.186, 0], [w-.006,.18,width],
          i===0 ? 0x646551 : half===side ? 0xb8b2a1 : 0xaba794);
      }
    }
    block([x,.96,0],[.76,.068,.76],0x655d4e);
    block([x,1.056,0],[.86,.126,.86],0xc7c3ad);
    block([x,1.16,0],[.56,.09,.56],0x928975);
    // Corbels fan inward, above the walkable opening.
    for (let i=0;i<3;i++) {
      block([x-side*i*.063,3.04+i*.13,0],[.46+i*.14,.132,.49+i*.047],0xaca794);
    }
    for (let i=0;i<6;i++) {
      const t=(i+.5)*Math.PI/12;
      block([side*(1.26+.88*Math.cos(t)),2.39+.88*Math.sin(t),.12],
        [.217,.232,.28],i%2 ? 0x97917f : 0xb4ae98,side*t);
    }

    // Overlapping slate courses over the original copper flashing. The
    // exposed lips and staggered ends break up the perfectly straight eaves.
    yield;
    for (let row=0;row<12;row++) {
      if (row % 4 === 3) yield;
      const offset=.13+row*.26;
      const count=row%2 ? 6 : 5;
      for (let col=0;col<count;col++) {
        const cut=count===6 && (col===0 || col===5);
        const z=cut ? (col===0 ? -.633 : .633) : (col-(count-1)/2)*.28;
        const wear=artNoise(825+side,row,col);
        roof.add(new THREE.BoxGeometry(.363,.061,cut ? .137 : .277),
          new THREE.Color(0x38454b).lerp(new THREE.Color(0x859291),wear*.72).getHex(),
          [side*offset,4.777-offset*.286+wear*.011,z],[1,1,1],[0,0,-side*.348]);
      }
      const y=4.63-offset*.286;
      trim.add(new THREE.BoxGeometry(.112,.117,1.37),0x5e412a,
        [side*offset,y-.088,0],[1,1,1],[0,0,-side*.28]);
      trim.add(new THREE.IcosahedronGeometry(.026),brass,[side*offset,y-.082,.698]);
    }
    for (const z of [-.618,.618]) {
      roof.add(new THREE.BoxGeometry(3.26,.154,.108),0x5d4332,
        [side*1.55,4.595-1.55*.286,z],[1,1,1],[0,0,-side*.28]);
      trim.add(new THREE.BoxGeometry(3.26,.023,.12),brass,
        [side*1.55,4.647-1.55*.286,z],[1,1,1],[0,0,-side*.28]);
    }
    trim.add(new THREE.BoxGeometry(1.425,.044,.059),brass,[side*.703,2.91,.34]);
    trim.add(new THREE.BoxGeometry(.05,.67,.057),brass,[side*1.368,3.23,.34]);
    yield;
  }
  // The old flat crest sits behind a cast medallion and raised veins.
  trim.add(new THREE.CylinderGeometry(.343,.343,.066,36),0x23443c,[0,4.01,.554],[1,1,1],[Math.PI/2,0,0]);
  trim.add(new THREE.TorusGeometry(.334,.024,6,36),brass,[0,4.01,.6]);
  trim.leaf([-.125,3.79,.606],[.12,4.23,.606],.134,0xdbc178,.036);
  trim.tube([[-.15,3.76,.625],[0,4.01,.657],[.10,4.2,.627]],[.013,.009,.004],0xffdf96,8,5);
  for (let i=0;i<5;i++) {
    roof.add(new THREE.CylinderGeometry(.108,.124,.306,10),0x678078,[0,4.745,(i-2)*.295],[1,1,1],[Math.PI/2,0,0]);
  }
  yield;
  const piers=gate.getObjectByName('gate.weathered-masonry') as THREE.Mesh;
  piers.geometry.dispose();
  piers.geometry=stone.finishGeometry();
  weather(piers,'granite');
  roof.finish(gate,'study.slate-roof',.81);
}
