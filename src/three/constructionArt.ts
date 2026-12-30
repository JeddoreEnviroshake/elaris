import { BuildingEffects, furnaceBurning } from './buildingEffects';
import * as THREE from 'three';
import { buildableById } from '../content/buildingParts';
import { boundaryCenterPx, buildingBoundarySpan, effectiveBoundaryEdge, effectiveDimensions } from '../simulation/buildingGeometry';
import { TILE_SIZE, WORLD_TILES } from '../config/platform';
import { WALL_BLOCK_HEIGHT } from '../simulation/wallStacking';
import type { BuildingDefinitionId, BuildingState } from '../simulation/state';
import { createConstructionModel } from './constructionModels';
import { isStairs, stairFacing } from '../simulation/verticalMovement';
import { HEIGHT_RANGE } from './terrainRelief';

/** The same saved anchor and orientation as placement/collision. Rotated facilities
 * keep their canonical local model while its centre stays inside the saved footprint. */
export function placeConstruction(root:THREE.Group,building:BuildingState):void {
  const definition=buildableById(building.definitionId),rotated=building.rotated===true;
  if(definition.layer==='boundary') {
    const edge=effectiveBoundaryEdge(building),center=boundaryCenterPx(building.tileX,building.tileY,edge,buildingBoundarySpan(building));
    root.position.set(center.x/TILE_SIZE,(building.wallLevel??0)*WALL_BLOCK_HEIGHT,center.y/TILE_SIZE);
    root.rotation.y=edge==='north'||edge==='south'?0:Math.PI/2;
  } else if(isStairs(building.definitionId)) {
    const dimensions=effectiveDimensions(definition,rotated),facing=stairFacing(building);
    root.position.set(building.tileX+dimensions.tilesWide/2,(building.stairLevel??0)*WALL_BLOCK_HEIGHT,building.tileY+dimensions.tilesHigh/2);
    root.rotation.y=facing==='south'?0:facing==='north'?Math.PI:facing==='east'?Math.PI/2:-Math.PI/2;
  } else {
    const dimensions=effectiveDimensions(definition,rotated);
    const centered=definition.footprintKind==='landscape';
    const x=centered?0:(definition.tilesWide-1)/2,z=centered?0:(definition.tilesHigh-1)/2;
    root.position.set(building.tileX+dimensions.tilesWide/2-(rotated?z:x),0,
      building.tileY+dimensions.tilesHigh/2-(rotated?-x:z));
    if(definition.layer==='ceiling')root.position.y=(building.ceilingLevel??1)*WALL_BLOCK_HEIGHT;
    root.rotation.y=rotated?Math.PI/2:0;
  }
}

const CELL=12;
const INDOOR=new THREE.Color(.52,.58,.64),OUTDOOR=new THREE.Color(1,1,1),TRANSFORM=new THREE.Matrix4();

interface Member { readonly root:THREE.Group; visible:boolean }
/** One kind of part, at one stage of wear, in one 12-tile cell. */
interface Batch {
  readonly definitionId:BuildingDefinitionId; readonly span:number|undefined; readonly wear:number; readonly x:number; readonly z:number;
  readonly members:Map<string,Member>; meshes:THREE.InstancedMesh[]; capacity:number; changed:boolean;
}

/** Immutable native geometry stays cached until renderer teardown. Repeated
 * floor/ceiling/wall/fence/bridge surfaces instance by 12-tile cell, without merging
 * moving hinges or giving a distant homestead one world-sized culling bound. */
export class ConstructionArt {
  readonly root=new THREE.Group();
  readonly effects=new BuildingEffects();
  private readonly placed=new Map<string,{root:THREE.Group;building:BuildingState}>();

  private readonly templates=new Map<string,THREE.Group>();
  /** The batch each batched building is in. */
  private readonly members=new Map<string,Batch>();
  private readonly batches=new Map<string,Batch>();
  /** Tiles with a roof over them, and how many ceilings each has. */
  private readonly roofed=new Map<number,number>();
  private dirty=false;

  constructor(){this.root.name='construction.batches';}

  finish(root:THREE.Group,building:BuildingState,wear:number):void {
    this.placed.set(building.id,{root,building});
    this.effects.register(root,building);
    root.traverse(mesh=>{
      if(mesh instanceof THREE.Mesh)this.effects.finishes.apply(mesh,building.definitionId,wear);
    });
  }

  private template(id:BuildingDefinitionId,active=false,span?:number):THREE.Group {
    const key=`${id}:${active}:${span??''}`;let template=this.templates.get(key);
    if(!template){template=createConstructionModel(id,active,span);template.updateMatrixWorld(true);this.templates.set(key,template);}
    return template;
  }

  create(building:BuildingState):THREE.Group {
    const active=building.definitionId==='furnace'?furnaceBurning(building):
      building.definitionId==='small-pen'?(building.housing?.bin.fiber??0)>0:(building.turret?.ammo??0)>0;
    const root=this.template(building.definitionId,active,building.span).clone(true);
    root.traverse(child=>{
      if(!(child instanceof THREE.Mesh))return;
      child.material=(child.material as THREE.Material).clone();child.userData.sharedModelGeometry=true;
    });return root;
  }

  attachStatic(root:THREE.Group,building:BuildingState,wear=0):boolean {
    const definition=buildableById(building.definitionId);
    if(!(definition.layer==='surface'||definition.layer==='ceiling'||definition.boundaryClass==='wall'||definition.boundaryClass==='fence'
      ||definition.landscapeKind==='bridge'))return false;
    this.remove(building.id);
    const x=Math.floor(root.position.x/CELL),z=Math.floor(root.position.z/CELL);
    const key=`${definition.id}${wear?`-wear${wear}`:""}${building.span?`/${building.span}`:''}:${x},${z}`;
    let batch=this.batches.get(key);
    if(!batch){
      batch={definitionId:definition.id,span:building.span,wear,x,z,members:new Map(),meshes:[],capacity:0,changed:true};
      this.batches.set(key,batch);
    }
    batch.members.set(building.id,{root,visible:true});this.members.set(building.id,batch);this.touch(batch);
    this.placed.set(building.id,{root,building});
    if(definition.layer==='ceiling')this.roof(building,1);
    root.userData.craftedConstruction=true;root.userData.instancedConstruction=true;return true;
  }

  private touch(batch:Batch):void {batch.changed=this.dirty=true;}

  /** Roof cover darkens the floor even on devices without shadow maps, and a
   * higher ceiling can still cover the tile. Only that cell's floors follow. */
  private roof(ceiling:BuildingState,change:1|-1):void {
    const tile=ceiling.tileY*WORLD_TILES+ceiling.tileX,count=(this.roofed.get(tile)??0)+change;
    if(count>0)this.roofed.set(tile,count);else this.roofed.delete(tile);
    if(count!==(change>0?1:0))return;
    const x=Math.floor(ceiling.tileX/CELL),z=Math.floor(ceiling.tileY/CELL);
    for(const batch of this.batches.values())
      if(batch.x===x&&batch.z===z&&buildableById(batch.definitionId).layer==='surface')this.touch(batch);
  }

  remove(id:string):void {
    const placed=this.placed.get(id);
    if(placed)this.effects.remove(placed.root,placed.building);
    this.placed.delete(id);
    const batch=this.members.get(id);if(!batch)return;
    this.members.delete(id);batch.members.delete(id);this.touch(batch);
    if(placed&&buildableById(placed.building.definitionId).layer==='ceiling')this.roof(placed.building,-1);
  }

  /** Leave one part out of its batch, shadow and all, or put it back. Shows on the next sync. */
  show(id:string,visible:boolean):void {
    const batch=this.members.get(id),member=batch?.members.get(id);
    if(!batch||!member||member.visible===visible)return;
    member.visible=visible;this.touch(batch);
  }

  /** The drawn ceilings that may be within reach: a camera behind the player must not back through a roof. */
  ceilingsNear(x:number,z:number,reach:number):THREE.InstancedMesh[] {
    const near:THREE.InstancedMesh[]=[];
    for(const batch of this.batches.values()) {
      if(buildableById(batch.definitionId).layer!=='ceiling')continue;
      const dx=Math.max(batch.x*CELL-x,0,x-(batch.x+1)*CELL),dz=Math.max(batch.z*CELL-z,0,z-(batch.z+1)*CELL);
      if(Math.hypot(dx,dz)<reach)near.push(...batch.meshes);
    }
    return near;
  }

  /** Write the batches whose parts changed, and only those: a raid on a large base breaks one panel at a time. */
  sync():void {
    if(!this.dirty)return;this.dirty=false;
    for(const [key,batch] of this.batches) {
      if(!batch.changed)continue;batch.changed=false;
      if(batch.members.size)this.write(key,batch);
      else{this.releaseBatch(batch);this.batches.delete(key);}
    }
  }

  private write(key:string,batch:Batch):void {
    const {definitionId,span,wear}=batch,definition=buildableById(definitionId),surface=definition.layer==='surface';
    const sources:THREE.Mesh[]=[];this.template(definitionId,false,span).traverse(child=>{if(child instanceof THREE.Mesh)sources.push(child);});
    if(batch.capacity<batch.members.size) {
      this.releaseBatch(batch);
      batch.capacity=2**Math.ceil(Math.log2(batch.members.size));
      batch.meshes=sources.map(source=>{
        const mesh=new THREE.InstancedMesh(source.geometry,(source.material as THREE.Material).clone(),batch.capacity);
        mesh.name=`construction.instances.${key}`;mesh.castShadow=!definition.surfaceKind;
        mesh.receiveShadow=true;mesh.userData.sharedModelGeometry=true;mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.effects.finishes.apply(mesh,definitionId,wear);
        this.root.add(mesh);return mesh;
      });
    }
    const shown=[...batch.members.values()].filter(member=>member.visible);
    batch.meshes.forEach((mesh,index)=>{
      mesh.count=shown.length;mesh.visible=shown.length>0;
      if(!mesh.visible)return;
      shown.forEach(({root},i)=>{
        // Relative to the area, which moves as a whole when it is a neighbour.
        root.updateMatrix();mesh.setMatrixAt(i,TRANSFORM.multiplyMatrices(root.matrix,sources[index]!.matrixWorld));
        if(surface)mesh.setColorAt(i,this.roofed.has(Math.floor(root.position.z)*WORLD_TILES+Math.floor(root.position.x))?INDOOR:OUTDOOR);
      });
      if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
      mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();mesh.computeBoundingBox();
      // The hills lift instances after this sphere is measured.
      mesh.boundingSphere!.radius+=HEIGHT_RANGE;
    });
  }

  clear():void {
    this.effects.clear();this.placed.clear();this.members.clear();for(const batch of this.batches.values())this.releaseBatch(batch);
    this.batches.clear();this.roofed.clear();this.dirty=false;
  }
  private releaseBatch(batch:Batch):void {
    for(const mesh of batch.meshes){mesh.removeFromParent();mesh.dispose();(mesh.material as THREE.Material).dispose();}
    batch.meshes=[];batch.capacity=0;
  }
  dispose():void {
    this.clear();this.effects.dispose();for(const template of this.templates.values())template.traverse(child=>{
      if(child instanceof THREE.Mesh){child.geometry.dispose();(child.material as THREE.Material).dispose();}
    });this.templates.clear();
  }
}
