import { BuildingEffects, furnaceBurning } from './buildingEffects';
import * as THREE from 'three';
import { buildableById } from '../content/buildingParts';
import { boundaryCenterPx, buildingBoundarySpan, effectiveBoundaryEdge, effectiveDimensions } from '../simulation/buildingGeometry';
import { TILE_SIZE, WORLD_TILES } from '../config/platform';
import { WALL_BLOCK_HEIGHT } from '../simulation/wallStacking';
import type { BuildingDefinitionId, BuildingState } from '../simulation/state';
import { createConstructionModel } from './constructionModels';
import { isStairs, stairFacing } from '../simulation/verticalMovement';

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

interface Member { readonly wear:number; readonly key:string; readonly root:THREE.Group; readonly definitionId:BuildingDefinitionId; readonly span:number|undefined }
interface Batch { readonly meshes:THREE.InstancedMesh[]; capacity:number }

/** Immutable native geometry stays cached until renderer teardown. Repeated
 * floor/wall/fence/bridge surfaces instance by 12-tile cell, without merging
 * moving hinges or giving a distant homestead one world-sized culling bound. */
export class ConstructionArt {
  readonly root=new THREE.Group();
  readonly effects=new BuildingEffects();
  private readonly placed=new Map<string,{root:THREE.Group;building:BuildingState}>();

  private readonly templates=new Map<string,THREE.Group>();
  private readonly members=new Map<string,Member>();
  private readonly batches=new Map<string,Batch>();
  private dirty=false;

  constructor(){this.root.name='construction.batches';}

  finish(root:THREE.Group,building:BuildingState,wear:number):void {
    this.placed.set(building.id,{root,building});
    this.effects.register(root,building);
    if(buildableById(building.definitionId).layer==='ceiling')this.dirty=true;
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
    if(!(definition.layer==='surface'||definition.boundaryClass==='wall'||definition.boundaryClass==='fence'
      ||definition.landscapeKind==='bridge'))return false;
    const key=`${definition.id}${wear?`-wear${wear}`:""}${building.span?`/${building.span}`:''}:${Math.floor(root.position.x/12)},${Math.floor(root.position.z/12)}`;
    this.placed.set(building.id,{root,building});
    this.members.set(building.id,{key,root,wear,definitionId:definition.id,span:building.span});this.dirty=true;
    root.userData.craftedConstruction=true;root.userData.instancedConstruction=true;return true;
  }

  remove(id:string):void {
    const placed=this.placed.get(id);
    if(placed){
      this.effects.remove(placed.root,placed.building);
      if(buildableById(placed.building.definitionId).layer==='ceiling')this.dirty=true;
    }
    this.placed.delete(id);
    if(this.members.delete(id))this.dirty=true;
  }

  sync():void {
    if(!this.dirty)return;this.dirty=false;
    // Roof cover stays visible on the floor even on devices without shadow
    // maps. Recompute on edits only. A higher ceiling can still cover the tile.
    const covered=new Set<number>();
    for(const {building:b} of this.placed.values()){
      if(buildableById(b.definitionId).layer==='ceiling')covered.add(b.tileY*WORLD_TILES+b.tileX);
    }
    const indoor=new THREE.Color(.52,.58,.64),outdoor=new THREE.Color(1,1,1);
    const groups=new Map<string,Member[]>();
    for(const member of this.members.values()) {
      const group=groups.get(member.key)??[];group.push(member);groups.set(member.key,group);
    }
    for(const [key,batch] of this.batches)if(!groups.has(key)){this.releaseBatch(batch);this.batches.delete(key);}
    const transform=new THREE.Matrix4();
    for(const [key,members] of groups) {
      const sources:THREE.Mesh[]=[];this.template(members[0]!.definitionId,false,members[0]!.span).traverse(child=>{if(child instanceof THREE.Mesh)sources.push(child);});
      let batch=this.batches.get(key);
      if(!batch||batch.capacity<members.length) {
        if(batch)this.releaseBatch(batch);
        const capacity=2**Math.ceil(Math.log2(Math.max(1,members.length)));
        batch={capacity,meshes:sources.map(source=>{
          const mesh=new THREE.InstancedMesh(source.geometry,(source.material as THREE.Material).clone(),capacity);
          mesh.name=`construction.instances.${key}`;mesh.castShadow=!buildableById(members[0]!.definitionId).surfaceKind;
          mesh.receiveShadow=true;mesh.userData.sharedModelGeometry=true;mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
          this.effects.finishes.apply(mesh,members[0]!.definitionId,members[0]!.wear);
          this.root.add(mesh);return mesh;
        })};this.batches.set(key,batch);
      }
      const surface=buildableById(members[0]!.definitionId).layer==='surface';
      batch.meshes.forEach((mesh,index)=>{
        mesh.count=members.length;
        members.forEach((member,i)=>{
          member.root.updateWorldMatrix(true,false);transform.multiplyMatrices(member.root.matrixWorld,sources[index]!.matrixWorld);
          mesh.setMatrixAt(i,transform);
          if(surface){
            const x=Math.floor(member.root.position.x),z=Math.floor(member.root.position.z);
            mesh.setColorAt(i,covered.has(z*WORLD_TILES+x)?indoor:outdoor);
          }
        });
        if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
        mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();mesh.computeBoundingBox();
      });
    }
  }

  clear():void {
    this.effects.clear();this.placed.clear();this.members.clear();for(const batch of this.batches.values())this.releaseBatch(batch);
    this.batches.clear();this.dirty=false;
  }
  private releaseBatch(batch:Batch):void {
    for(const mesh of batch.meshes){mesh.removeFromParent();mesh.dispose();(mesh.material as THREE.Material).dispose();}
  }
  dispose():void {
    this.clear();this.effects.dispose();for(const template of this.templates.values())template.traverse(child=>{
      if(child instanceof THREE.Mesh){child.geometry.dispose();(child.material as THREE.Material).dispose();}
    });this.templates.clear();
  }
}
