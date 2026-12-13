import * as THREE from 'three';
import { buildableById } from '../content/buildingParts';
import { boundaryCenterPx, boundarySpan, effectiveBoundaryEdge, effectiveDimensions } from '../simulation/buildingGeometry';
import { TILE_SIZE } from '../config/platform';
import { WALL_BLOCK_HEIGHT } from '../simulation/wallStacking';
import type { BuildingDefinitionId, BuildingState } from '../simulation/state';
import { createConstructionModel } from './constructionModels';
import { isStairs, stairFacing } from '../simulation/verticalMovement';

/** The same saved anchor and orientation as placement/collision. Rotated facilities
 * keep their canonical local model while its centre stays inside the saved footprint. */
export function placeConstruction(root:THREE.Group,building:BuildingState):void {
  const definition=buildableById(building.definitionId),rotated=building.rotated===true;
  if(definition.layer==='boundary') {
    const edge=effectiveBoundaryEdge(building),center=boundaryCenterPx(building.tileX,building.tileY,edge,boundarySpan(definition));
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

interface Member { readonly key:string; readonly root:THREE.Group; readonly definitionId:BuildingDefinitionId }
interface Batch { readonly meshes:THREE.InstancedMesh[]; capacity:number }

/** Immutable native geometry stays cached until renderer teardown. Repeated
 * floor/wall/fence/bridge surfaces instance by 12-tile cell, without merging
 * moving hinges or giving a distant homestead one world-sized culling bound. */
export class ConstructionArt {
  readonly root=new THREE.Group();
  private readonly templates=new Map<string,THREE.Group>();
  private readonly members=new Map<string,Member>();
  private readonly batches=new Map<string,Batch>();
  private dirty=false;

  constructor(){this.root.name='construction.batches';}

  private template(id:BuildingDefinitionId,active=false):THREE.Group {
    const key=`${id}:${active}`;let template=this.templates.get(key);
    if(!template){template=createConstructionModel(id,active);template.updateMatrixWorld(true);this.templates.set(key,template);}
    return template;
  }

  create(building:BuildingState):THREE.Group {
    const active=building.definitionId==='furnace'?(building.furnace?.queue.length??0)>0:
      building.definitionId==='small-pen'?(building.housing?.bin.fiber??0)>0:(building.turret?.ammo??0)>0;
    const root=this.template(building.definitionId,active).clone(true);
    root.traverse(child=>{
      if(!(child instanceof THREE.Mesh))return;
      child.material=(child.material as THREE.Material).clone();child.userData.sharedModelGeometry=true;
    });return root;
  }

  attachStatic(root:THREE.Group,building:BuildingState):boolean {
    const definition=buildableById(building.definitionId);
    if(!(definition.layer==='surface'||definition.boundaryClass==='wall'||definition.boundaryClass==='fence'
      ||definition.landscapeKind==='bridge'))return false;
    const key=`${definition.id}:${Math.floor(root.position.x/12)},${Math.floor(root.position.z/12)}`;
    this.members.set(building.id,{key,root,definitionId:definition.id});this.dirty=true;
    root.userData.craftedConstruction=true;root.userData.instancedConstruction=true;return true;
  }

  remove(id:string):void {if(this.members.delete(id))this.dirty=true;}

  sync():void {
    if(!this.dirty)return;this.dirty=false;
    const groups=new Map<string,Member[]>();
    for(const member of this.members.values()) {
      const group=groups.get(member.key)??[];group.push(member);groups.set(member.key,group);
    }
    for(const [key,batch] of this.batches)if(!groups.has(key)){this.releaseBatch(batch);this.batches.delete(key);}
    const transform=new THREE.Matrix4();
    for(const [key,members] of groups) {
      const sources:THREE.Mesh[]=[];this.template(members[0]!.definitionId).traverse(child=>{if(child instanceof THREE.Mesh)sources.push(child);});
      let batch=this.batches.get(key);
      if(!batch||batch.capacity<members.length) {
        if(batch)this.releaseBatch(batch);
        const capacity=2**Math.ceil(Math.log2(Math.max(1,members.length)));
        batch={capacity,meshes:sources.map(source=>{
          const mesh=new THREE.InstancedMesh(source.geometry,(source.material as THREE.Material).clone(),capacity);
          mesh.name=`construction.instances.${key}`;mesh.castShadow=!buildableById(members[0]!.definitionId).surfaceKind;
          mesh.receiveShadow=true;mesh.userData.sharedModelGeometry=true;mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
          this.root.add(mesh);return mesh;
        })};this.batches.set(key,batch);
      }
      batch.meshes.forEach((mesh,index)=>{
        mesh.count=members.length;
        members.forEach((member,i)=>{
          member.root.updateWorldMatrix(true,false);transform.multiplyMatrices(member.root.matrixWorld,sources[index]!.matrixWorld);
          mesh.setMatrixAt(i,transform);
        });mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();mesh.computeBoundingBox();
      });
    }
  }

  clear():void {
    this.members.clear();for(const batch of this.batches.values())this.releaseBatch(batch);
    this.batches.clear();this.dirty=false;
  }
  private releaseBatch(batch:Batch):void {
    for(const mesh of batch.meshes){mesh.removeFromParent();mesh.dispose();(mesh.material as THREE.Material).dispose();}
  }
  dispose():void {
    this.clear();for(const template of this.templates.values())template.traverse(child=>{
      if(child instanceof THREE.Mesh){child.geometry.dispose();(child.material as THREE.Material).dispose();}
    });this.templates.clear();
  }
}
