import { expect, it } from 'vitest';
import * as THREE from 'three';
import { createInitialState, type BuildingState } from '../../src/simulation/state';
import { damageStructure } from '../../src/simulation/gameplayCommands';
import { ConstructionArt, placeConstruction } from '../../src/three/constructionArt';
import { furnaceBurning } from '../../src/three/buildingEffects';

const camera = new THREE.PerspectiveCamera();
function furnace(i:number):BuildingState {
  return {id:'f'+i,definitionId:'furnace',rotated:true,tileX:12+i,tileY:5,furnace:{queue:[
    {recipe:'iron-ingot',remainingWorkMs:1000,reservedInputs:{'iron-ore':2,wood:1},completedOutput:0,blocked:false},
  ]}};
}

it('lights only live smelts and bounds the chimney pool even when many are visible',()=>{
  const art=new ConstructionArt(), b=furnace(1), job=b.furnace!.queue[0]!;
  job.blocked=true;expect(furnaceBurning(b)).toBe(false);
  job.blocked=false;job.completedOutput=1;expect(furnaceBurning(b)).toBe(false);
  job.completedOutput=0;expect(furnaceBurning(b)).toBe(true);
  for(let i=0;i<9;i++){
    const building=furnace(i),root=new THREE.Group();
    placeConstruction(root,building);art.finish(root,building,0);
  }
  const [smoke,glow]=art.effects.root.children as THREE.InstancedMesh[];
  art.effects.update(12,5,camera,1500,.016,false);
  expect(smoke!.count).toBe(24);expect(glow!.count).toBe(36);
  expect(art.effects.finishes.lamps[0]!.x).toBeCloseTo(13.51);
  art.effects.update(12,5,camera,1800,.016,true);
  expect(smoke!.count).toBe(0);expect(glow!.count).toBe(4);
  art.clear();art.effects.update(12,5,camera,1900,.016,false);
  expect(glow!.count).toBe(0);
  art.dispose();
});

it('keeps wear separate in a shared wall batch and emits rubble only on destruction',()=>{
  const art=new ConstructionArt(), state=createInitialState(42);
  const wall=(x:number):BuildingState=>({id:'w'+x,definitionId:'stone-wall',tileX:x,tileY:32,boundaryEdge:'north'});
  const a=wall(30),b=wall(31);
  state.buildings=[a,b];
  function put(building:BuildingState,wear:number){
    const root=new THREE.Group();placeConstruction(root,building);
    art.attachStatic(root,building,wear);art.sync();
  }
  put(a,0);put(b,0);
  expect(art.root.children).toHaveLength(1);
  damageStructure(state,a.id,1);art.remove(a.id);put(a,.44);
  expect(art.root.children).toHaveLength(2);
  const [first,second]=art.root.children as THREE.InstancedMesh[];
  expect(first!.geometry).toBe(second!.geometry);
  expect(first!.geometry.hasAttribute('finishId')).toBe(true);
  delete a.hp;art.remove(a.id);put(a,0);
  expect(art.root.children).toHaveLength(1);
  const debris=art.effects.root.children[2] as THREE.InstancedMesh;
  art.effects.update(30,32,camera,0,.016,false);expect(debris.count).toBe(0);
  damageStructure(state,a.id,99999);art.remove(a.id);art.sync();
  art.effects.update(30,32,camera,16,.016,false);expect(debris.count).toBe(16);
  expect((art.root.children[0] as THREE.InstancedMesh).count).toBe(1);
  art.effects.update(30,32,camera,32,.016,true);expect(debris.count).toBe(0);
  art.dispose();
});

it('keeps the floor shaded until the last stacked roof is removed',()=>{
  const art=new ConstructionArt();
  const floor:BuildingState={id:'tile',definitionId:'wood-floor',tileX:30,tileY:32};
  const root=new THREE.Group();placeConstruction(root,floor);art.attachStatic(root,floor);art.sync();
  const batch=art.root.children[0] as THREE.InstancedMesh;
  const colour=new THREE.Color();
  for(const level of [1,2]){
    const roof:BuildingState={...floor,id:'roof'+level,definitionId:'wood-ceiling',ceilingLevel:level};
    const above=new THREE.Group();placeConstruction(above,roof);expect(art.attachStatic(above,roof)).toBe(true);
  }
  art.sync();batch.getColorAt(0,colour);expect(colour.r).toBeLessThan(1);
  art.remove('roof1');art.sync();batch.getColorAt(0,colour);expect(colour.r).toBeLessThan(1);
  art.remove('roof2');art.sync();batch.getColorAt(0,colour);expect(colour.r).toBe(1);
  art.dispose();
});
