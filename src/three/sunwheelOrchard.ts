import * as THREE from 'three';
import { TILE_SIZE } from '../config/platform';
import { regionalIdentityForArea } from '../content/regions';
import { effectiveBuildingDimensions } from '../simulation/buildingGeometry';
import { terrainAt } from '../simulation/landscape';
import type { GameState } from '../simulation/state';
import { Sculpt } from './characterSculpt';
import { isInsideBufferedFootprint, type EnvironmentFootprint } from './environmentComposition';
import { artNoise } from './visualNoise';

export const sunwheelEnabled = () => !(import.meta.env.DEV &&
  (globalThis as typeof globalThis & { __verdantV5?: boolean }).__verdantV5);
const landmark = regionalIdentityForArea('1,0')!.landmark;
const cx = landmark.tileX+.5, cz = landmark.tileY+.5;
export const orchardClearing = {tileX:landmark.tileX-3,tileY:landmark.tileY-3,tilesWide:7,tilesHigh:7};

// Low, non-colliding clues. Reuse the existing town and site exclusions.
// A missing clue never blocks discovery or takes a resource out of play.
export function orchardPlan(state:GameState, footprints:readonly EnvironmentFootprint[]) {
  const occupied = [...footprints,...state.buildings.map(b=>({
    tileX:b.tileX,tileY:b.tileY,...effectiveBuildingDimensions(b),
  }))].filter(p=>p.tileX<111 && p.tileX+p.tilesWide>77 && p.tileY<86 && p.tileY+p.tilesHigh>61);
  const points = [...state.resourceNodes,...state.containers].filter(p =>
    p.x/TILE_SIZE > 77 && p.x/TILE_SIZE < 111 && p.y/TILE_SIZE > 61 && p.y/TILE_SIZE < 86);
  function clear(x:number,z:number,r:number) {
    if (isInsideBufferedFootprint({x,z},occupied,r) ||
      points.some(p=>(p.x/TILE_SIZE-x)**2+(p.y/TILE_SIZE-z)**2 < (r+.48)**2)) return false;
    for(let i=Math.floor(x-r);i<=x+r;i++) for(let j=Math.floor(z-r);j<=z+r;j++)
      if (state.currentArea.landClearingTiles?.includes(i+','+j) || terrainAt(state.seed,state.currentArea,i,j)!=='ground') return false;
    return true;
  }
  const trees = [];
  // Leave the west sightline and the southern approach open.
  for (const [dx,dz] of [[-2.5,1.65],[-2.45,-1.9],[0,-3],[2.5,-1.55],[2.55,1.7]] as const) {
    if (clear(cx+dx,cz+dz,.94)) trees.push({x:cx+dx,z:cz+dz});
  }
  const spills = [];
  if (state.currentArea.verdantMill) {
    for (let i=0;i<=19;i++) {
      const bend = Math.max(0,i-10);
      const x = 80.8+Math.min(i,10)*1.47+bend*.88-1.55*Math.sin(bend*Math.PI/9);
      const z = 82.76-bend*1.34+.18*Math.sin(i*1.81);
      const offset = [0,-.64,.64,-1.18,1.18].find(dx=>clear(x+dx,z,.46));
      if (offset !== undefined) spills.push({x:x+offset,z});
    }
  }
  return {trees,spills, belt:state.currentArea.verdantMill && clear(cx-1.34,cz+.55,.55),
    wheel:clear(cx,cz,.7)};
}

// Cache the standard clearing, belt and last trail on the CPU. Each area owns its
// disposable buffers. Recompute exclusions and grain placement for every save.
let standardTrees: THREE.BufferGeometry | undefined;
let driveBelt: THREE.BufferGeometry | undefined;
let lastTrail: {spills: ReturnType<typeof orchardPlan>['spills'], geometry: THREE.BufferGeometry} | undefined;

function treeGeometry(plan: ReturnType<typeof orchardPlan>) {
  const standard = plan.wheel && plan.trees.length===5;
  if (standard && standardTrees) return standardTrees.clone();
  const art = new Sculpt('distant');
  const crown = new THREE.IcosahedronGeometry(1), apple = new THREE.OctahedronGeometry(.142);
  if (plan.wheel) {
    art.add(new THREE.TorusGeometry(.48,.085,5,20),0xf7c654,[cx,.14,cz],[1,1,1],[Math.PI/2,0,0]);
    art.add(new THREE.CylinderGeometry(.18,.21,.13,8),0xc58b39,[cx,.15,cz]);
  }
  for (const [i,{x,z}] of plan.trees.entries()) {
    const lean = i%2 ? -.34 : .34, h = 1.32+.12*(i%3);
    art.add(new THREE.CylinderGeometry(.08,.17,h+.15,6),0x754526,[x,h*.5-.06,z],[1,1,1],[0,0,lean*.28]);
    art.add(new THREE.CylinderGeometry(.05,.09,.86,5),0x965932,[x+lean*.55,h-.25,z],[1,1,1],[0,0,-lean*2]);
    for(const [dx,dy,dz,r,tint] of [[-.4,0,0,.68,0x699331],[.37,.14,.1,.7,0x97af32],
      [-.05,.52,-.15,.76,0xb2c542]] as const)
      art.add(new THREE.BufferGeometry().copy(crown),tint,[x+dx,h+dy,z+dz],[r,.72*r,r],[.3,i+dx,.15]);
    for(let j=0;j<9;j++) {
      const a=j*2.4+i;
      art.add(new THREE.BufferGeometry().copy(apple),j%3 ? 0xf74b24 : 0xffb42c,
        [x+.89*Math.cos(a),h-.17+.16*(j%4),z+.67*Math.sin(a)]);
    }
  }
  if (art.empty) return;
  const geo = art.finishGeometry();
  if (standard) standardTrees = geo.clone();
  return geo;
}

function beltGeometry() {
  if (driveBelt) return driveBelt.clone();
  const leather = new Sculpt('compact');
  for (let i=0;i<2;i++)
    leather.add(new THREE.TorusGeometry(.36,.06,5,18),i ? 0x9e4826 : 0x5e3221,
      [cx-1.34,.11+i*.09,cz+.55],[1.19,.8,1],[Math.PI/2,0,.12]);
  leather.add(new THREE.BoxGeometry(.27,.11,.17),0xffc54c,[cx-1.3,.23,cz+.82]);
  driveBelt = leather.finishGeometry();
  return driveBelt.clone();
}

export function buildOrchard(state: GameState, footprints:readonly EnvironmentFootprint[]) {
  const plan = orchardPlan(state,footprints);
  const root = new THREE.Group();
  root.name='sunwheel.harvest';
  function add(geometry:THREE.BufferGeometry,name:string) {
    const mesh=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({
      vertexColors:true,roughness:.88,side:THREE.DoubleSide,
    }));
    mesh.name=name;
    mesh.receiveShadow=true;
    root.add(mesh);
    return mesh;
  }
  const trees=treeGeometry(plan);
  if(trees) add(trees,'sunwheel.apple-trees').castShadow=true;
  if (plan.spills.length) {
    const grain = new THREE.Mesh(grainGeometry(plan.spills),new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide}));
    grain.name='sunwheel.grain';
    root.add(grain);
  }
  let belt: THREE.Mesh | undefined;
  if (plan.belt) {
    belt=add(beltGeometry(),'sunwheel.drive-belt');
    belt.visible=state.regionalProgress.windmill==='searching';
  }
  const path = plan.spills.filter(p=>p.z<82).map(p=>({
    tileX:p.x-.32,tileY:p.z-.32,tilesWide:.64,tilesHigh:.64,
  }));
  return {root,belt,path};
}

function grainGeometry(spills: ReturnType<typeof orchardPlan>['spills']) {
  const cached=lastTrail;
  if (cached && spills.length===cached.spills.length &&
    spills.every(({x,z},i)=>cached.spills[i]!.x===x && cached.spills[i]!.z===z)) return cached.geometry.clone();
  // Bake clusters into one buffer instead of allocating a geometry per seed.
  const vertices:number[]=[], colors:number[]=[];
  const gold = new THREE.Color(0xffc044), wheat = new THREE.Color(0xffe496);
  for (const [i,{x,z}] of spills.entries()) {
    for(let j=0;j<8;j++) {
      const n=artNoise(453,i,j);
      const px=x+(n-.5)*.66, pz=z+(artNoise(94,j,i)-.5)*.58;
      const u=Math.cos(n*6)*.125, v=Math.sin(n*6)*.125;
      const tint=j%3 ? gold : wheat;
      for(const sign of [-1,1]) {
        vertices.push(px-u,.038,pz-v,px+u,.038,pz+v,px+sign*v*.55,.082,pz-sign*u*.55);
        for(let k=0;k<3;k++) colors.push(tint.r,tint.g,tint.b);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geo.computeVertexNormals();
  lastTrail={spills,geometry:geo.clone()};
  return geo;
}
