import * as THREE from 'three';
import { TILE_SIZE } from '../config/platform';
import { isRoadPosition } from '../content/roads';
import { millReserved } from '../content/verdantMill';
import { effectiveBuildingDimensions } from '../simulation/buildingGeometry';
import { terrainAt } from '../simulation/landscape';
import type { GameState } from '../simulation/state';
import { isInsideBufferedFootprint, type EnvironmentFootprint } from './environmentComposition';
import { artNoise } from './visualNoise';
import { HEIGHT_RANGE } from './terrainRelief';

// The old rail is down, leaving a walkable verge. All dimensions in tiles.
// Keep the same open approach even when a saved base displaces the mill.
export function pasturePlan(state: GameState, footprints: readonly EnvironmentFootprint[]) {
  const area = state.currentArea;
  if (area.key !== '1,0') return null;
  const occupied = [...footprints, ...state.buildings.map(b => ({
    tileX: b.tileX, tileY: b.tileY, ...effectiveBuildingDimensions(b),
  }))];
  const blocked = new Set<number>();
  for (const node of [...state.resourceNodes, ...state.containers]) {
    const x = Math.floor(node.x / TILE_SIZE), z = Math.floor(node.y / TILE_SIZE);
    if (x < 5 || x > 48 || z < 70 || z > 97) continue;
    for (let i = x-1; i <= x+1; i++) for (let j = z-1; j <= z+1; j++) blocked.add(i + j*160);
  }
  const free = new Map<number,boolean>();
  function clear(x: number, z: number, rx: number, rz: number) {
    for (let i = Math.floor(x-rx); i <= x+rx; i++) for (let j = Math.floor(z-rz); j <= z+rz; j++) {
      const id = i + j*160;
      if (!free.has(id)) free.set(id, !blocked.has(id) && !area.landClearingTiles?.includes(i+','+j)
        && !(area.verdantMill && millReserved(area.verdantMill,i,j))
        && !isRoadPosition(area.key,i+.5,j+.5,1.11)
        && !isInsideBufferedFootprint({x:i+.5,z:j+.5},occupied,.55)
        && terrainAt(state.seed,area,i,j) === 'ground');
      if (!free.get(id)) return false;
    }
    return true;
  }
  const side = area.verdantMill && area.verdantMill.tileY > 85 ? -1 : 1;
  const verge = (d: number) => 85 - side*d;
  const rail = [11,14,17,20].map((x,i) => ({ x, z:verge(4+.16*i), broken:false }))
    .filter(p => clear(p.x,p.z,1.64,.32));
  const split = rail.find(p => p.x === 17) ?? rail.at(-1);
  if (split) split.broken = true;
  function first(xs: number[], d: number, rx: number, rz: number) {
    const z = verge(d);
    const x = xs.find(x => clear(x,z,rx,rz));
    return x === undefined ? null : { x,z };
  }
  const stile = first([23,25,27,9],4.65,.86,.76);
  const trough = first([34,38,29,24,19],-4.7,1.35,.66);
  const grain = [], flowers = [], grass = [];
  const noise = (i: number,j: number) => artNoise(area.seed,i,j);
  for (const [start,end,d] of [[9,24,6],[13,27,9],[16,30,-7],[34,44,-8],[39,45,6]] as const) {
    for (let row=0; row<3; row++) for (let i=0; i<(end-start)*2; i++) {
      const n = noise(start*100+i,row+d);
      if (n < .11 || i < row || i > (end-start)*2-1-row) continue;
      const x = start+i*.5+n*.3;
      const z = verge(d+Math.sign(d)*(.51*row+.46*Math.sin(.48*x)+n*.34));
      if (clear(x,z,.32,.32)) grain.push({x,z,n});
    }
  }
  for (let i=0; i<40; i++) {
    const x = 9+i*.88, d = (i%3 ? 1 : -1)*(3.18+noise(i,77)*1.8);
    for (let j=0; j<3; j++) {
      const n = noise(i,j+888), fx=x+n*.94, z=verge(d+noise(j+13,i)*.65);
      if (clear(fx,z,.17,.17)) flowers.push({x:fx,z,n});
    }
  }
  // Low tufts take the place of six streamed grass batches. Leave gaps
  // between patches so the lines of young grain read from the road.
  for (let i=0;i<350;i++) {
    const x=12+noise(i,131)*36, z=72+noise(i,147)*24;
    if (clear(x,z,.21,.21)) grass.push({x,z,n:noise(i,156)});
  }
  return {rail,stile,trough,grain,flowers,grass};
}

type Point = [number,number,number];

// The road runs east-west. Group triangles into narrow strips along it.
// Bounds enclose whole triangles, including planks spanning strip edges.
// Clip only the prefix and suffix so the mesh still submits one draw.
class PastureMesh extends THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial> {
  private readonly strips: { start: number; end: number; box: THREE.Box3 }[] = [];

  constructor(geometry: THREE.BufferGeometry, bins: number[][]) {
    super(geometry,new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide}));
    const indices = new Uint16Array(geometry.getAttribute('position').count);
    let start = 0;
    for (const [i,part] of bins.entries()) {
      if (!part.length) continue;
      indices.set(part,start);
      // Three tiles is the longest rail. Allow for the end posts too.
      const box = new THREE.Box3(new THREE.Vector3(6*i-1.7,-1,71),
        new THREE.Vector3(6*i+7.7,HEIGHT_RANGE+1,97));
      this.strips.push({ start, end:start+part.length, box });
      start += part.length;
    }
    geometry.setIndex(new THREE.BufferAttribute(indices,1));
  }

  clipCover(frustum: THREE.Frustum, camera: THREE.Camera, origin: THREE.Vector2, performanceMode: boolean) {
    let first = 0, last = this.strips.length-1;
    // Performance streams only the player's own 12-tile grass cell.
    // Keep an extra cell ahead for the rail reveal. Work in slot space
    // so the range does not jump when moving across the western border.
    if (performanceMode) {
      const x = camera.matrixWorld.elements[12] - origin.x;
      const z = camera.matrixWorld.elements[14] - origin.y;
      if (z < 47 || z > 121) { this.visible = false; return; }
      while (first <= last && this.strips[first]!.box.max.x < x-24) first++;
      while (last >= first && this.strips[last]!.box.min.x > x+24) last--;
    }
    while (first <= last && !frustum.intersectsBox(this.strips[first]!.box)) first++;
    this.visible = first <= last;
    if (!this.visible) return;
    while (last > first && !frustum.intersectsBox(this.strips[last]!.box)) last--;
    const start = this.strips[first]!.start;
    this.geometry.setDrawRange(start,this.strips[last]!.end-start);
  }
}

// Bake the whole verge into a single opaque draw. No textures, shadow pass,
// animation callback or per-stem scene objects. Relief is applied per vertex.
export function pastureMesh(plan: NonNullable<ReturnType<typeof pasturePlan>>) {
  // Eight boxes per rail at most, ten for the stile and sixteen for the
  // trough. Fill the upload buffers directly instead of growing JS arrays
  // and then copying them into Three's geometry.
  const boxes = plan.rail.length*8 + (plan.stile ? 10 : 0) + (plan.trough ? 16 : 0);
  const size = 9*(boxes*12 + plan.grass.length*3 + plan.grain.length*6 + plan.flowers.length*8);
  if (!size) return null;
  const vertices = new Float32Array(size), colors = new Uint8Array(size), normals = new Int8Array(size);
  const bins = Array.from({length:8}, (): number[] => []);
  const palette = new Map<number,THREE.Color>();
  let cursor = 0, foliage = false, assemblyX = 0;
  function tri(a: Point,b: Point,c: Point,tint: number,shade=1) {
    let color = palette.get(tint);
    if (!color) { color = new THREE.Color(tint); palette.set(tint,color); }
    const r=Math.round(color.r*shade*255), g=Math.round(color.g*shade*255), blue=Math.round(color.b*shade*255);
    const u=b[0]-a[0], v=b[1]-a[1], w=b[2]-a[2], x=c[0]-a[0], y=c[1]-a[1], z=c[2]-a[2];
    const nx=v*z-w*y, ny=w*x-u*z, nz=u*y-v*x;
    // Sky-facing normals on thin blades, flat face normals on timber.
    const scale=(foliage ? 35.56 : 127)/Math.sqrt(nx*nx+ny*ny+nz*nz);
    const index=cursor/3;
    // Keep an entire prop or plant together across distance transitions.
    bins[Math.min(7,Math.floor(assemblyX/6))]!.push(index,index+1,index+2);
    for (let i=0;i<3;i++) {
      const p=i===0 ? a : i===1 ? b : c;
      vertices[cursor]=p[0]; vertices[cursor+1]=p[1]; vertices[cursor+2]=p[2];
      colors[cursor]=r; colors[cursor+1]=g; colors[cursor+2]=blue;
      normals[cursor]=Math.round(nx*scale);
      normals[cursor+1]=foliage ? 122 : Math.round(ny*scale);
      normals[cursor+2]=Math.round(nz*scale);
      cursor+=3;
    }
  }
  function plank(x:number,y:number,z:number,w:number,h:number,d:number,tint:number,rise=0) {
    const corner = (i:number):Point => [x+(i&1?w:-w)/2,y+(i&2?h:-h)/2+(i&1?rise:-rise)/2,z+(i&4?d:-d)/2];
    for (const [a,b,c,e,s] of [[2,6,7,3,1.22],[4,5,7,6,.91],[0,2,3,1,.84],[0,4,6,2,.75],[1,3,7,5,.80],[0,1,5,4,.55]] as const) {
      tri(corner(a),corner(b),corner(c),tint,s);
      tri(corner(a),corner(c),corner(e),tint,s);
    }
  }
  const oak=0xa56c3d, bark=0x69412a, honey=0xc89352;
  for (const {x,z,broken} of plan.rail) {
    assemblyX=x;
    for (const end of [-1,1]) {
      if (end===1 && plan.rail.some(p=>p.x===x+3)) continue;
      const px=x+end*1.5;
      plank(px,.25,z,.21,.76,.34,bark);
      plank(px,.62,z,.22,.06,.35,honey);
      plank(px,.49,z,.23,.055,.36,0x534941);
    }
    plank(x,.24,z,3,.135,.13,oak,broken?-.4:.06);
    plank(x-(broken ? .67 : 0),broken ? .29 : .48,z+.04,broken?1.7:3,.12,.15,honey,broken?-.42:-.05);
  }
  if (plan.stile) {
    const {x,z}=plan.stile;
    assemblyX=x;
    for(const s of [-1,1]) {
      plank(x+s*.62,.31,z,.19,.82,.18,bark);
      plank(x+s*.62,.68,z,.21,.1,.2,oak);
      plank(x+s*.4,.12,z,.16,.35,.91,bark);
      plank(x,.24,z+s*.48,1.1,.11,.32,oak);
    }
    plank(x,.41,z,1.56,.16,.52,honey);
    plank(x,.5,z,1.53,.035,.048,bark);
  }
  if (plan.trough) {
    const {x,z}=plan.trough;
    assemblyX=x;
    for(const s of [-1,1]) {
      plank(x+s*.82,.1,z,.24,.32,1.12,bark);
      plank(x+s*1.13,.34,z,.14,.45,.94,oak);
      plank(x,.32,z+s*.5,2.46,.4,.13,oak);
      plank(x,.54,z+s*.5,2.51,.08,.16,honey);
      for (const t of [-1,1]) plank(x+t*.91,.32,z+s*.5,.12,.49,.18,0x424542);
    }
    plank(x,.41,z,2.16,.05,.9,0x428889);
    plank(x-.28,.44,z+.08,1.16,.01,.045,0x9ad0c0);
  }
  foliage=true;
  for (const {x,z,n} of plan.grass) {
    assemblyX=x;
    const h=.15+.2*n;
    tri([x-.14,-.06,z],[x+.09,h,z+.15],[x+.06,-.06,z],0x9fb554);
    tri([x,-.06,z-.14],[x-.13,h*.86,z-.09],[x,-.06,z+.08],0x8a9c42);
    tri([x+.07,-.06,z+.09],[x+.18,h*.62,z-.12],[x-.04,-.06,z-.07],0xb6be63);
  }
  for (const {x,z,n} of plan.grain) {
    assemblyX=x;
    const h=.43+n*.28;
    for (let i=0;i<3;i++) {
      const a=i*2.09+n*4, dx=.19*Math.cos(a), dz=.19*Math.sin(a);
      tri([x-dz*.46,-.06,z+dx*.46],[x+dx,h-i*.09,z+dz],[x+dz*.46,-.06,z-dx*.46],i===1?0xb1c04b:0x799633,.88+n*.35);
    }
    const tip:Point=[x+.09,h+.14,z+.02];
    tri([x-.021,-.05,z],tip,[x+.025,-.05,z],0xc6b241);
    tri([x-.01,h-.09,z],tip,[x+.107,h-.09,z],0xe5be55);
    tri([x+.045,h-.09,z-.05],tip,[x+.045,h-.09,z+.07],0xf3d474);
  }
  for(const {x,z,n} of plan.flowers) {
    assemblyX=x;
    const h=.19+.2*n;
    tri([x-.016,-.05,z],[x,h,z],[x+.017,-.05,z+.009],0x759730);
    for(const s of [-1,1]) tri([x,-.04,z],[x+s*.16,.14,z+.04],[x,.012,z+.08],0x87a83b);
    for(let i=0;i<5;i++) {
      const a=i*1.257+n;
      tri([x,h-.042,z],[x+.093*Math.cos(a+1.1),h,z+.093*Math.sin(a+1.1)],
        [x+.093*Math.cos(a),h,z+.093*Math.sin(a)],i%2?0xffbb12:0xffdf36);
    }
  }
  if (cursor>size) throw Error('Pasture geometry exceeded its buffer');
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.BufferAttribute(vertices.subarray(0,cursor),3));
  geo.setAttribute('color',new THREE.BufferAttribute(colors.subarray(0,cursor),3,true));
  geo.setAttribute('normal',new THREE.BufferAttribute(normals.subarray(0,cursor),3,true));
  const mesh = new PastureMesh(geo,bins);
  // Both sides of a thin blade sample sky light. Flipping the painted
  // normals on its back face would make half the field appear black.
  mesh.material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>',
      THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''));
  };
  mesh.material.customProgramCacheKey = () => 'verdant-pasture-v1';
  mesh.name='verdant.pasture';
  mesh.receiveShadow=true;
  return mesh;
}
