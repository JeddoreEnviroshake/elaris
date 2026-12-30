import * as THREE from 'three';
import { Workshop, turn } from './globeMetalwork';
import { globeGroundRadiusTiles } from '../content/snowGlobe';

// Distance out from the snow, height, and row on the walnut painting.
// The recessed centre holds the gear train between two bevelled brass rails.
const section = [
  [0,-2.4,0], [.39,-1.72,9], [1.56,-1.72,66], [1.63,-1.63,73],
  [1.75,-1.63,82], [1.82,-2.32,92], [5.44,-2.32,310],
  [5.51,-1.96,317], [5.61,-1.85,324], [5.79,-1.85,337],
  [5.86,-1.91,342], [5.98,-1.55,367], [6.05,-1.47,374],
  [6.28,-.63,433], [6.37,-.53,441], [6.64,-.53,457],
  [6.72,-.42,464], [6.85,-.42,475], [6.97,-.7,484], [6.97,-6.1,510],
] as const;
const span = 64;
const gearCount = 14;
const stride = (section.length-1)*6;

function wheel() {
  const w = new Workshop();
  w.lathe([[.7,0],[.88,0],[.88,.15],[.84,.19],[.7,.19],[.7,0]],0xe5ad57,20);
  for (let j=0;j<16;j++) {
    w.box(.18,.15,.17,0xd69c50,0,.085,.91).rotateY(turn*j/16);
  }
  for (let j=0;j<6;j++) {
    w.box(.105,.11,.62,0xb57b39,0,.085,.45).rotateY(turn*j/6);
  }
  w.add(new THREE.CylinderGeometry(.24,.26,.25,12),0xe8b65e,0,.14);
  w.add(new THREE.CylinderGeometry(.13,.14,.16,8),0x63747a,0,.28);
  w.box(.17,.018,.034,0x342622,0,.36);
  return w.finish().children[0] as THREE.Mesh;
}

// Each station contains the outer edge of the snow and its horizontal normal.
// Share one strip across all areas and submit a window of its index buffer.
export class GlobeBase {
  private readonly deck = new THREE.BufferGeometry();
  private readonly finish = new THREE.MeshStandardMaterial({ color: 0xcebfae, roughness: .68 });
  private readonly wood = new THREE.Mesh(this.deck,this.finish);
  private readonly gears: THREE.InstancedMesh;
  private readonly transform = new THREE.Matrix4();
  private readonly scale = new THREE.Vector3();
  private readonly tint = new THREE.Color();
  private lastX = Infinity;
  private lastZ = Infinity;

  constructor(private readonly stations: Float32Array, group: THREE.Group) {
    const rows = stations.length/4;
    const positions = new THREE.BufferAttribute(new Float32Array((rows+1)*section.length*3),3);
    const uv = new THREE.BufferAttribute(new Float32Array((rows+1)*section.length*2),2);
    const indices = new Uint16Array((rows+span)*stride);
    const radius = globeGroundRadiusTiles();
    for (let i=0;i<=rows;i++) {
      const s = (i%rows)*4;
      const x = stations[s]!, z = stations[s+1]!;
      const nx = stations[s+2]!, nz = stations[s+3]!;
      // Fit the collar into the narrow gap at the diagonal corners.
      const scale = Math.min(1,(radius-Math.hypot(x,z))/7.6);
      for (let j=0;j<section.length;j++) {
        const [d,y,v] = section[j]!;
        const a = i*section.length+j, b = a+section.length;
        positions.setXYZ(a,x+nx*d*scale,y,z+nz*d*scale);
        uv.setXY(a,i/4,1-v/512);
        if (i===rows || j===section.length-1) continue;
        const at = i*stride + j*6;
        indices[at] = a;
        indices[at+1] = indices[at+4] = b;
        indices[at+2] = indices[at+3] = a+1;
        indices[at+5] = b+1;
      }
    }
    this.deck.setAttribute('position',positions);
    this.deck.setAttribute('uv',uv);
    this.deck.setIndex(new THREE.BufferAttribute(indices,1));
    this.deck.computeVertexNormals();
    indices.copyWithin(rows*stride,0,span*stride);
    const model = wheel();
    this.gears = new THREE.InstancedMesh(model.geometry,model.material,gearCount);
    this.gears.frustumCulled = false;
    this.wood.name = 'globe-rim.walnut';
    this.gears.name = 'globe-rim.clockwork';
    this.wood.visible = this.gears.visible = false;
    group.add(this.wood,this.gears);
  }

  update(x: number,z: number,near: boolean,performance: boolean) {
    this.wood.visible = this.gears.visible = near;
    const count = performance ? 10 : gearCount;
    if (!near || (this.gears.count === count && Math.abs(x-this.lastX)<5 && Math.abs(z-this.lastZ)<5)) return;
    this.gears.count = count;
    this.lastX = x;
    this.lastZ = z;
    if (!this.finish.map) {
      const map = new THREE.TextureLoader().load('/assets/sky/rim-walnut-v1.webp');
      map.wrapS = THREE.RepeatWrapping;
      map.colorSpace = THREE.SRGBColorSpace;
      this.finish.map = map;
      this.finish.needsUpdate = true;
    }
    const rows = this.stations.length/4;
    let best = Infinity, nearest = 0;
    for (let i=0;i<rows;i++) {
      const dx = this.stations[i*4]!-x, dz = this.stations[i*4+1]!-z;
      const distance = dx*dx + dz*dz;
      if (distance < best) { nearest = i; best = distance; }
    }
    const length = performance ? 40 : span;
    this.deck.setDrawRange(((nearest+rows-length/2)%rows)*stride,length*stride);
    const p = this.deck.getAttribute('position');
    for (let j=0;j<count;j++) {
      const i = (nearest+rows+j-count/2)%rows;
      const a = i*section.length+5;
      const cx = (p.getX(a)+p.getX(a+1))*.5;
      const cz = (p.getZ(a)+p.getZ(a+1))*.5;
      const radius = Math.min(i%2 ? 1.29 : 1.65,.46*Math.hypot(p.getX(a)-p.getX(a+1),p.getZ(a)-p.getZ(a+1)));
      const m = this.transform.makeRotationY(i*.73).scale(this.scale.set(radius,1.35,radius));
      m.setPosition(cx,-2.29+(i%2)*.09,cz);
      this.gears.setMatrixAt(j,m);
      this.gears.setColorAt(j,this.tint.setHex(i%2 ? 0x96a9b7 : 0xe7c48e));
    }
    this.gears.instanceMatrix.needsUpdate = true;
    this.gears.instanceColor!.needsUpdate = true;
  }

  dispose() {
    this.finish.map?.dispose();
    this.finish.dispose();
    this.gears.dispose();
    // The rim owns the child geometries. Workshop's metal material is shared.
  }
}
