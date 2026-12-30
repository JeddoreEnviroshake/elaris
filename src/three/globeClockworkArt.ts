import * as THREE from 'three';
import { Workshop, brass, bronze, steel, turn } from './globeMetalwork';

const patina = 0x467369;
const quarter = Math.PI/2;

// Horizontal wheel. Radius includes tooth tips. Rotate about local Y.
export function createGear(radiusTiles: number, teeth: number): THREE.Group {
  const w = new Workshop();
  const count = Math.max(3, Math.round(teeth));
  const width = Math.min(0.24,2.65/count);
  const tip = Math.sqrt(1-width*width/4);
  const rim = tip - Math.min(0.15,3.8/count);
  const inner = rim-0.13;
  w.lathe([[inner,0],[rim,0],[rim,0.13],[rim-0.02,0.16],[inner,0.16],[inner,0]],bronze,48);
  w.lathe([[inner+0.03,0.16],[inner+0.05,0.174],[inner+0.09,0.16]],brass,48);
  w.lathe([[0.1,0],[0.26,0],[0.26,0.19],[0.22,0.24],[0.1,0.24],[0.1,0]],brass);
  w.lathe([[0.1,0.24],[0.16,0.24],[0.16,0.27],[0.1,0.27],[0.1,0.24]],steel);
  for (let i=0;i<count;i++) {
    w.box(width,0.126,tip-rim+0.04,i%11 ? brass : patina,0,0.075,(tip+rim)/2-0.02)
      .rotateY(turn*i/count);
  }
  for (let i=0;i<6;i++) {
    const a = i*turn/6;
    w.box(0.12,0.105,inner-0.18,brass,0,0.08,(inner+0.24)/2).rotateY(a);
    w.add(new THREE.CylinderGeometry(0.033,0.033,0.03,6),steel,0,0.17,inner+0.056).rotateY(a);
  }
  const root = w.finish();
  (root.children[0] as THREE.Mesh).geometry.scale(radiusTiles,radiusTiles,radiusTiles);
  return root;
}

export function createMusicBoxComb(lengthTiles: number): THREE.Group {
  const w = new Workshop();
  const unit = lengthTiles/24;
  w.box(lengthTiles,unit,2*unit,bronze,0,unit/2,-3*unit);
  w.box(lengthTiles,0.3*unit,1.7*unit,brass,0,1.15*unit,-3*unit);
  for (let i=0;i<24;i++) {
    const x = (i-11.5)*unit;
    const depth = (6-i*0.126)*unit;
    w.box(0.77*unit,0.25*unit,depth,steel,x,0.81*unit,depth/2-2*unit);
    w.box(0.75*unit,0.33*unit,0.45*unit,i%7 ? bronze : patina,x,0.79*unit,depth-2.24*unit);
    if (i%5===1) {
      w.add(new THREE.CylinderGeometry(unit*0.52,unit*0.52,unit*0.24,8),steel,x,unit*1.4,-3*unit);
      w.box(unit*0.84,unit*0.05,unit*0.12,bronze,x,unit*1.52,-3*unit);
    }
  }
  return w.finish();
}

// Axle runs along X through y = lengthTiles/5. Pins align with the comb pitch.
export function createMusicBoxCylinder(lengthTiles: number): THREE.Group {
  const w = new Workshop();
  const r = lengthTiles/5;
  function drum(radius: number, length: number, x: number, color: number) {
    w.add(new THREE.CylinderGeometry(radius,radius,length,32).rotateZ(quarter),color,x,r,0);
  }
  drum(r*0.86,lengthTiles*0.88,0,brass);
  drum(r*0.23,lengthTiles,0,steel);
  for (const sign of [-1,1]) {
    drum(r,r*0.17,sign*2.17*r,bronze);
    drum(r*0.74,r*0.12,sign*2.3*r,brass);
    drum(r*0.42,r*0.1,sign*2.38*r,patina);
    for (let i=0;i<8;i++) {
      const a = turn*i/8;
      w.add(new THREE.CylinderGeometry(r*0.065,r*0.065,r*0.08,6).rotateZ(quarter),
        steel,sign*2.37*r,r*(1+0.59*Math.cos(a)),r*0.59*Math.sin(a));
    }
  }
  for (let i=2;i<22;i++) for (let j=0;j<4;j++) {
    const angle = turn*(j/4 + ((i*i+3*j*i)%13)/52);
    w.box(r*0.066,r*0.15,r*0.066,steel,(i-11.5)*lengthTiles/24,r*0.912)
      .rotateX(angle).translate(0,r,0);
  }
  return w.finish();
}
