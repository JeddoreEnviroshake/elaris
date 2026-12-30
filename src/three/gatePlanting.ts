import * as THREE from 'three';
import { artNoise } from './visualNoise';
import { Sculpt, surface, type Point } from './characterSculpt';

// Lobes and a raised midrib without transparent cards.
function ivyLeaf() {
  const outline = [[0,0],[-.65,.15],[-.51,-.25],[-1,-.55],[-.46,-.66],
    [0,-1.52],[.46,-.66],[1,-.55],[.51,-.25],[.65,.15]] as const;
  const vertices = [0,-.44,.27], faces: number[] = [];
  outline.forEach(([x,y],i) => {
    vertices.push(x,y,i%2 ? .08 : 0);
    faces.push(0,1+i,1+(i+1)%outline.length);
  });
  return surface(vertices,new Array(vertices.length/3*2).fill(0),faces);
}

export function plantBanks(trim: Sculpt): void {
  for (const _ of plantBanksSteps(trim)) { /* run to the end */ }
}

/** `plantBanks`, yielding between strands and clumps so the town can build ahead in frame slices. */
export function* plantBanksSteps(trim: Sculpt): Generator<void, void> {
  const leaf = ivyLeaf();
  // Pigments run per vertex: reuse colours instead of allocating them there.
  const shade = new THREE.Color(), root = new THREE.Color(0x2e391e), seedHead = new THREE.Color(0xd1a864), bladeTip = new THREE.Color(0xaab65b);
  for (const side of [-1,1]) {
    const seed = 6201+side;
    for (let strand=0; strand<21; strand++) {
      const high = strand<14;
      const anchor = high ? 1.51+strand*.112 : 2.02+(strand-14)*.085;
      const knots: Point[] = [];
      const length = 3+Math.floor(artNoise(seed,strand,72)**2*(high ? 15 : 7));
      for (let i=0; i<length; i++) {
        const r=artNoise(seed,strand,i);
        const x=side*(anchor+.069*Math.sin(i*.77+strand)+i*.006);
        const y=(high ? 4.755-anchor*.286 : 1.118)-i*.072;
        const z=(high ? .715 : .456-i*.009)+.022*Math.sin(i*.96);
        knots.push([x,y,z]);
        const w=.047+r*.055, angle=(i%2 ? 1 : -1)*(.42+r*.95);
        const tint = new THREE.Color(0x19311e).lerp(new THREE.Color(0x9fa64b),.08+.78*r*r);
        trim.add(leaf.clone(),p=>shade.copy(tint).multiplyScalar(.76+p.z*2.3-p.y*.12).getHex(),
          [x,y,z],[w,w,w],[.39-r*.85,r-.5,angle]);
      }
      trim.tube(knots,[.012,.009,.002],0x645437,length*2,3);
      yield;
    }

    // All roots stay out of the crossing. Mix tall seed heads and short sedges.
    for(let clump=0;clump<34;clump++) {
      const u=artNoise(seed,clump,155);
      const x=side*(2.25+u*3.25);
      const z=(clump%2 ? 6.55 : .42)+artNoise(seed,clump,88)*.77;
      const height=.24+.62*artNoise(seed,clump,98);
      for(let j=0;j<12;j++) {
        const r=artNoise(seed+8,clump,j);
        const h=height*(.5+.61*r), bend=.12+(1-r)*.45;
        const blade=surface([-.02,0,0,.02,0,0,bend*.21,h*.58,.012,bend*.21+.031,h*.58,.012,
          bend*.62,h*.91,0,bend*.62+.021,h*.91,0,bend,h*(1-bend*.22),.016],
          new Array(14).fill(0),[0,1,2,1,3,2,2,3,4,3,5,4,4,5,6]);
        const tip = j%5 ? bladeTip : seedHead;
        trim.add(blade,p=>shade.copy(root).lerp(tip,p.y/h).getHex(),
          [x+(r-.5)*.34,-.042,z+.19*Math.sin(j)],[1,1,1],[0,j*2.4+u,0]);
      }
      if (height>.6) {
        trim.add(new THREE.CylinderGeometry(.006,.012,height,4),0x767338,[x,height/2,z]);
        trim.add(new THREE.CylinderGeometry(.018,.024,.166,6),0x714124,[x,height+.069,z]);
      }
      if (clump % 3 === 2) yield;
    }
  }
  leaf.dispose();
}
