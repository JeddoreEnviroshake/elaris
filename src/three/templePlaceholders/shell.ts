import { buildStormCrown, finishSkyStone } from '../stormArchitecture';
import { buildCathedral, glazeStone } from '../cathedralArchitecture';
import { buildLostCity } from '../lostCity';
import { buildFoundry } from '../forgeArchitecture';
import { EARTH_TEMPLE_LAYOUT } from '../../content/earthTemple';
import * as THREE from 'three';
import type { TempleLayout } from '../../content/temples';
import { AIR_TEMPLE_LAYOUT } from '../../content/airTemple';
import { FIRE_TEMPLE_LAYOUT } from '../../content/fireTemple';
import { WATER_TEMPLE_LAYOUT } from '../../content/waterTemple';
import { WORLD_TILES } from '../../config/platform';
import { templeLayoutTerrain } from '../../simulation/templeTerrain';
import { dressChokingDeep, tintDeepStone, undergroundVault } from '../undergroundVault';
import { CraftGeometry } from '../craftGeometry';
import { tintAirTempleTile } from '../airTempleArt';
import { createFireTempleLavaMap, tintFireTempleTile } from '../fireTempleArt';
import { tintWaterTempleTile } from '../waterTempleArt';

/** Uses the authoritative terrain mask verbatim. All masonry is presentation only. */
export function createTempleShell(layout:TempleLayout):THREE.Group {
  const group=new THREE.Group();group.name='temple.shell';
  const fire = layout === FIRE_TEMPLE_LAYOUT;
  const water = layout === WATER_TEMPLE_LAYOUT;
  const air = layout === AIR_TEMPLE_LAYOUT;
  const tint = fire ? tintFireTempleTile : water ? tintWaterTempleTile : air ? tintAirTempleTile : tintDeepStone;
  const floorTiles:THREE.Vector3[]=[],walls:THREE.Vector3[]=[];
  for(let z=0;z<WORLD_TILES;z++)for(let x=0;x<WORLD_TILES;x++) {
    const kind=templeLayoutTerrain(layout,x,z);
    if(kind==='ground')floorTiles.push(new THREE.Vector3(x+.5,0,z+.5));
    // Earth furniture has a solid collision footprint and its own mesh.
    else if(kind==='rock-wall' && !(layout===EARTH_TEMPLE_LAYOUT && layout.walls.some(r=>x>=r.x && x<r.x+r.w && z>=r.y && z<r.y+r.h)) && [[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dz])=>templeLayoutTerrain(layout,x+dx!,z+dz!)!=='rock-wall'))
      walls.push(new THREE.Vector3(x+.5,0,z+.5));
  }
  if (air) buildStormCrown(group); else {
    const vault = undergroundVault(fire ? 'fire' : water ? 'water' : 'earth', walls);
    if (!fire && !water) { dressChokingDeep(vault); dressBuriedKingdom(group); }
    if (layout===EARTH_TEMPLE_LAYOUT) buildLostCity(group,vault);
    if (fire) buildFoundry(vault);
    if (water) buildCathedral(vault);
    group.add(vault);
  }
  const floor=new CraftGeometry();
  const earth = layout === EARTH_TEMPLE_LAYOUT;
  const cutStone = earth || fire || water || air;
  // Detailed temples cut joints in the material. Keep the original walking surface
  // and wall silhouette without drawing the hidden sides of every block.
  if (cutStone) floor.add(new THREE.PlaneGeometry(),earth ? 0x999784 : 0x8b9277,[0,.0175,0],[1,1,1],[-Math.PI/2,0,0]);
  else {
    floor.box([0,-.045,0],[1,.08,1],0x475b4b);
    floor.box([0,0,0],[.965,.035,.965],0x8b9277);
  }

  batch(group,floor,floorTiles,'temple.shell.floor',false,0x8b9277,tint);
  const stone=new CraftGeometry();
  stone.box([0,1.5,0],[1,3,1],earth ? 0x95917e : cutStone ? 0x828b70 : 0x67765f);
  if (!cutStone) for(let row=0;row<6;row++) {
    const y=row*.5+.25;
    stone.box([0,y,0],[.984,.475,1.018],row%3?0x828b70:0x92977a);
    stone.box([0,y,0],[1.018,.475,.984],row%3?0x828b70:0x92977a);
  }
  if (cutStone) stone.box([0,.18,0],[1.055,.24,1.055],0xada58c);
  else for(const side of [-1,1]) {
    stone.box([side*.51,.18,0],[.035,.24,1.02],0x9b9c7d);
    stone.box([0,.18,side*.51],[1.02,.24,.035],0x9b9c7d);
  }
  batch(group,stone,walls,'temple.shell.walls',true,0x828b70,tint);
  const voidFloor=new THREE.Mesh(new THREE.PlaneGeometry(WORLD_TILES,WORLD_TILES),
    new THREE.MeshStandardMaterial({color:air ? 0x263245 : water ? 0x132a34 : 0x1a2a24,roughness:1}));
  voidFloor.rotation.x=-Math.PI/2;voidFloor.position.set(80,-.15,80);voidFloor.name='temple.shell.void';group.add(voidFloor);
  const lavaMaps = new Map<boolean, THREE.DataTexture>();
  for(const rect of layout.chasms) {
    if(layout.lava?.includes(rect)) {
      // Wide channels share a shallower texture so their seam pattern does not stretch.
      const channel = rect.w >= rect.h * 3;
      const sharedMap = lavaMaps.get(channel);
      const map = fire ? sharedMap ?? createFireTempleLavaMap(channel) : undefined;
      if (map && !sharedMap) lavaMaps.set(channel, map);
      const material = map ? new THREE.MeshBasicMaterial({ map })
        : new THREE.MeshStandardMaterial({color:0x5a1405,emissive:0xd9400a,emissiveIntensity:.55,roughness:.6});
      const lava=new THREE.Mesh(new THREE.PlaneGeometry(rect.w,rect.h),material);
      if (sharedMap) lava.userData.sharedModelTextures = true;
      lava.rotation.x=-Math.PI/2;lava.position.set(rect.x+rect.w/2,-.06,rect.y+rect.h/2);lava.name='temple.lava';group.add(lava);
      continue;
    }
    const pit=new CraftGeometry();
    pit.box([rect.x+rect.w/2,-.08,rect.y+rect.h/2],[rect.w,.06,rect.h],air ? 0x202b42 : water ? 0x102c3b : 0x0e1b19);
    // Edge cuts remain strictly inside the existing pit rectangle.
    for(const side of [-1,1])pit.box([rect.x+rect.w/2+side*(rect.w/2-.05),-.02,rect.y+rect.h/2],
      [.1,.04,rect.h],air ? 0x78879d : water ? 0x7697a1 : 0x495d4c);
    pit.finish(group,'temple.chasm');
  }
  return group;
}
/** Brass rails trace the step-free street. The two lift stops share a dial. */
function dressBuriedKingdom(group: THREE.Group): void {
  const metal = new CraftGeometry(), fire = new CraftGeometry();
  const brass = 0xe9b455, iron = 0x374441;
  for (const z of [77.5, 59.5]) {
    for (const r of [1.65, 1.85, 2.35]) metal.ring([80.5,.05,z],r,.045,brass);
    for (let i=0; i<16; i++) {
      const a = i*Math.PI/8;
      metal.box([80.5+Math.sin(a)*2.1,.042,z+Math.cos(a)*2.1],[.24,.04,.38],brass,[0,a,0]);
    }
    for (const side of [-1,1]) {
      const x = 80.5+side*2.65;
      metal.box([x,1.4,z],[.48,2.8,.55],iron);
      for (const y of [.18,2.5,2.74]) metal.box([x,y,z],[.65,.14,.72],brass);
      // Double-cheeked hoist sprocket, axle caps and vertical drive chains.
      for (const offset of [-.29,.29]) {
        metal.ring([x+offset,2.18,z],.64,.085,brass,[0,Math.PI/2,0]);
        for(let i=0;i<12;i++){
          const a=i*Math.PI/6;
          metal.box([x+offset,2.18+.68*Math.cos(a),z+.68*Math.sin(a)],[.16,.16,.12],iron,[a,0,0]);
          if(i%2===0) metal.box([x+offset,2.18+.34*Math.cos(a),z+.34*Math.sin(a)],[.09,.56,.09],brass,[a,0,0]);
        }
      }
      metal.add(new THREE.CylinderGeometry(.21,.21,.94,12),brass,[x,2.18,z],[1,1,1],[0,0,Math.PI/2]);
      for(const d of [-1,1]) {
        metal.box([x,1.27,z+d*.64],[.11,1.94,.12],iron);
        for(let i=0;i<8;i++) metal.box([x,.37+i*.24,z+d*.64],[.18,.074,.18],brass);
      }
    }
  }
  for (const side of [-1,1]) {
    metal.box([68,.04,96.5+side*.67],[25,.035,.085],brass);
    metal.box([55.5+side*.67,.04,94],[.085,.035,5],brass);
    metal.box([46,.04,91.5+side*.67],[8,.035,.085],brass);
    metal.box([80.5+side*.93,.04,91.5],[.085,.035,10],brass);
    for (const x of [40,43]) {
      const z = 91.5+side*1.6;
      metal.box([x,.32,z],[.64,.64,.64],iron);
      fire.add(new THREE.OctahedronGeometry(1),0xff9b35,[x,1.18,z],[.33,.87,.33]);
    }
  }
  for (const [x,z] of [[55.5,91.5],[80.5,86.5],[41.5,91.5]] as const) {
    fire.ring([x,.055,z],.81,.052,0xffb444);
    fire.box([x,.045,z],[.52,.025,.52],0xffb444,[0,Math.PI/4,0]);
  }
  metal.finish(group,'kingdom.lift-and-rails');
  for (const mesh of fire.finish(group,'kingdom.embers')) {
    const material = mesh.material as THREE.MeshStandardMaterial;
    material.emissive.setHex(0xff641a);
    material.emissiveIntensity = .65;
  }
}
function batch(parent:THREE.Group,craft:CraftGeometry,positions:THREE.Vector3[],name:string,
  wall:boolean, baseColor:number, tint?: typeof tintFireTempleTile):void {
  const temporary=new THREE.Group();const source=craft.finish(temporary,name)[0]!;temporary.remove(source);
  const mesh=new THREE.InstancedMesh(source.geometry,source.material,positions.length);mesh.name=name;
  const matrix=new THREE.Matrix4(),color=new THREE.Color();
  const base = new THREE.Color(baseColor);
  positions.forEach((position,index)=>{
    matrix.makeTranslation(position.x,0,position.z);mesh.setMatrixAt(index,matrix);
    const variation=.91+((Math.floor(position.x)*17+Math.floor(position.z)*31)%11)*.015;
    color.setRGB(variation,variation,variation);
    tint?.(color, Math.floor(position.x), Math.floor(position.z), wall, base);
    mesh.setColorAt(index,color);
  });
  if (tint === tintAirTempleTile) finishSkyStone(mesh);
  if (tint === tintWaterTempleTile) glazeStone(mesh);
  mesh.instanceMatrix.needsUpdate=true;mesh.receiveShadow=true;mesh.castShadow=false;parent.add(mesh);
}

/** Overhead cutaway changes the visible wall height, never the collision mask. */
export function updateTempleShell(group:THREE.Group,firstPerson:boolean,seconds=0):void {
  const sky=group.getObjectByName('storm-crown.skyline');
  if (sky) {
    sky.visible=firstPerson;
    for (const part of sky.children) if (part.name==='storm-crown.vanes') part.rotation.z=seconds*.36;
  }
  const vault=group.getObjectByName('underground.vault');if(vault)vault.visible=firstPerson;
  const walls=group.getObjectByName('temple.shell.walls');if(walls)walls.scale.y=firstPerson?1:.24;
}
