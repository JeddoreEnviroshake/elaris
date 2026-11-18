import * as THREE from 'three';
import type { TempleLayout } from '../../content/temples';
import { WORLD_TILES } from '../../config/platform';
import { templeLayoutTerrain } from '../../simulation/templeTerrain';
import { CraftGeometry } from '../craftGeometry';

/** Uses the authoritative terrain mask verbatim. All masonry is presentation only. */
export function createTempleShell(layout:TempleLayout):THREE.Group {
  const group=new THREE.Group();group.name='temple.shell';
  const floorTiles:THREE.Vector3[]=[],walls:THREE.Vector3[]=[];
  for(let z=0;z<WORLD_TILES;z++)for(let x=0;x<WORLD_TILES;x++) {
    const kind=templeLayoutTerrain(layout,x,z);
    if(kind==='ground')floorTiles.push(new THREE.Vector3(x+.5,0,z+.5));
    else if(kind==='rock-wall' && [[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dz])=>templeLayoutTerrain(layout,x+dx!,z+dz!)!=='rock-wall'))
      walls.push(new THREE.Vector3(x+.5,0,z+.5));
  }
  const floor=new CraftGeometry();
  floor.box([0,-.045,0],[1,.08,1],0x475b4b);
  floor.box([0,0,0],[.965,.035,.965],0x8b9277);
  floor.box([-.24,.02,-.36],[.4,.004,.015],0xa0a487);
  batch(group,floor,floorTiles,'temple.shell.floor');
  const stone=new CraftGeometry();
  stone.box([0,1.5,0],[1,3,1],0x67765f);
  for(let row=0;row<6;row++) {
    const y=row*.5+.25;
    stone.box([0,y,0],[.984,.475,1.018],row%3?0x828b70:0x92977a);
    stone.box([0,y,0],[1.018,.475,.984],row%3?0x828b70:0x92977a);
  }
  for(const side of [-1,1]) {
    stone.box([side*.51,.18,0],[.035,.24,1.02],0x9b9c7d);
    stone.box([0,.18,side*.51],[1.02,.24,.035],0x9b9c7d);
  }
  batch(group,stone,walls,'temple.shell.walls');
  const voidFloor=new THREE.Mesh(new THREE.PlaneGeometry(WORLD_TILES,WORLD_TILES),
    new THREE.MeshStandardMaterial({color:0x1a2a24,roughness:1}));
  voidFloor.rotation.x=-Math.PI/2;voidFloor.position.set(80,-.15,80);voidFloor.name='temple.shell.void';group.add(voidFloor);
  for(const rect of layout.chasms) {
    const pit=new CraftGeometry();
    pit.box([rect.x+rect.w/2,-.08,rect.y+rect.h/2],[rect.w,.06,rect.h],0x0e1b19);
    // Edge cuts remain strictly inside the existing pit rectangle.
    for(const side of [-1,1])pit.box([rect.x+rect.w/2+side*(rect.w/2-.05),-.02,rect.y+rect.h/2],
      [.1,.04,rect.h],0x495d4c);
    pit.finish(group,'temple.chasm');
  }
  return group;
}
function batch(parent:THREE.Group,craft:CraftGeometry,positions:THREE.Vector3[],name:string):void {
  const temporary=new THREE.Group();const source=craft.finish(temporary,name)[0]!;temporary.remove(source);
  const mesh=new THREE.InstancedMesh(source.geometry,source.material,positions.length);mesh.name=name;
  const matrix=new THREE.Matrix4(),color=new THREE.Color();
  positions.forEach((position,index)=>{
    matrix.makeTranslation(position.x,0,position.z);mesh.setMatrixAt(index,matrix);
    const variation=.91+((Math.floor(position.x)*17+Math.floor(position.z)*31)%11)*.015;
    color.setRGB(variation,variation,variation);mesh.setColorAt(index,color);
  });
  mesh.instanceMatrix.needsUpdate=true;mesh.receiveShadow=true;mesh.castShadow=false;parent.add(mesh);
}

/** Overhead cutaway changes the visible wall height, never the collision mask. */
export function updateTempleShell(group:THREE.Group,firstPerson:boolean):void {
  const walls=group.getObjectByName('temple.shell.walls');if(walls)walls.scale.y=firstPerson?1:.24;
}
