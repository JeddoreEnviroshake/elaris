import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { BUILDABLES } from '../../src/content/buildingParts';
import { INTERIOR_PROP_FOOTPRINTS, type InteriorPropPrefab } from '../../src/content/interiors';
import { buildingCenterPx } from '../../src/simulation/buildingGeometry';
import type { BuildingState } from '../../src/simulation/state';
import { buildCraftedFurniture } from '../../src/three/craftedFurniture';
import { ConstructionArt, placeConstruction } from '../../src/three/constructionArt';
import { createConstructionLeaf, createConstructionModel } from '../../src/three/constructionModels';
import { releaseArt } from '../../src/three/quaterniusArt';
import { DOOR_HEIGHT } from '../../src/simulation/wallStacking';

describe('crafted furniture and saved construction',()=>{
  it('fits every door leaf beneath its two-block frame',()=>{
    for(const material of ['thatch','wood','stone','metal'] as const) {
      const leaf=createConstructionLeaf(material,false);
      const bounds=new THREE.Box3().setFromObject(leaf);
      expect(bounds.min.y).toBeGreaterThanOrEqual(0);
      expect(bounds.max.y).toBeGreaterThan(DOOR_HEIGHT-.25);
      expect(bounds.max.y).toBeLessThanOrEqual(DOOR_HEIGHT-.16);
      releaseArt(leaf);
    }
  });
  it('keeps every furniture silhouette inside its original floor collider and bounded surface budget',()=>{
    for(const prefab of Object.keys(INTERIOR_PROP_FOOTPRINTS) as InteriorPropPrefab[]) {
      const root=new THREE.Group();buildCraftedFurniture(root,prefab,{accent:0x557d70,glow:0xa5c9b3});
      const box=new THREE.Box3().setFromObject(root),size=INTERIOR_PROP_FOOTPRINTS[prefab];
      let triangles=0,draws=0,lights=0;
      root.traverse(child=>{
        if(child instanceof THREE.Light)lights++;
        if(child instanceof THREE.Mesh){draws++;triangles+=(child.geometry.index?.count??child.geometry.getAttribute('position').count)/3;}
      });
      expect(lights).toBe(0);expect(draws,prefab).toBeLessThanOrEqual(5);expect(triangles,prefab).toBeLessThan(5000);
      // A hanging banner's original collider is its post, not the cloth above it.
      if(size&&prefab!=='banner') {
        // Hardware, handles and robe-shaped backs may protrude within the existing
        // 0.2-tile body clearance; nobody should meet a new invisible obstacle.
        expect.soft(Math.max(Math.abs(box.min.x),Math.abs(box.max.x)),`${prefab} width`).toBeLessThanOrEqual(size.width/2+.10);
        expect.soft(Math.max(Math.abs(box.min.z),Math.abs(box.max.z)),`${prefab} depth`).toBeLessThanOrEqual(size.depth/2+.10);
      }
      releaseArt(root);
    }
  });

  it('centres all rotated facilities and boundary edges on the authoritative saved footprint without mutating it',()=>{
    for(const definition of BUILDABLES)for(const rotated of [false,true])for(const edge of ['north','east','south','west'] as const) {
      const building:BuildingState={id:'preserved',definitionId:definition.id,tileX:30,tileY:40,rotated,boundaryEdge:edge};
      const before=JSON.stringify(building),root=new THREE.Group();placeConstruction(root,building);
      // Landscape tiles and stairs are modelled around their own centre.
      const landscape=definition.footprintKind==='landscape'||definition.footprintKind==='structure';
      const center=new THREE.Vector3(landscape||definition.layer==='boundary'?0:(definition.tilesWide-1)/2,0,
        landscape||definition.layer==='boundary'?0:(definition.tilesHigh-1)/2);
      root.localToWorld(center);const expected=buildingCenterPx(building);
      expect(center.x).toBeCloseTo(expected.x/16);expect(center.z).toBeCloseTo(expected.y/16);
      expect(JSON.stringify(building)).toBe(before);
    }
  });

  it('instances a dense homestead in bounded spatial cells and removes only the changed member',()=>{
    const art=new ConstructionArt(),roots:THREE.Group[]=[];
    for(let y=0;y<10;y++)for(let x=0;x<12;x++) {
      const building:BuildingState={id:`floor-${x}-${y}`,definitionId:'wood-floor',tileX:75+x,tileY:111+y};
      const root=new THREE.Group();placeConstruction(root,building);roots.push(root);expect(art.attachStatic(root,building)).toBe(true);
    }
    art.sync();const batches=art.root.children as THREE.InstancedMesh[];
    expect(batches.length).toBeLessThanOrEqual(4);expect(batches.reduce((sum,m)=>sum+m.count,0)).toBe(120);
    const identities=batches.map(m=>m.uuid);art.remove('floor-0-0');art.sync();
    expect((art.root.children as THREE.InstancedMesh[]).reduce((sum,m)=>sum+m.count,0)).toBe(119);
    expect(art.root.children.map(m=>m.uuid)).toEqual(identities);
    art.clear();expect(art.root.children.length).toBe(0);art.dispose();
  });

  it('retains shared facility geometry until teardown and isolates instance materials',()=>{
    const art=new ConstructionArt(),building:BuildingState={id:'preserved-workbench',definitionId:'workbench',tileX:40,tileY:40};
    const a=art.create(building),b=art.create(building),first=a.children[0] as THREE.Mesh,second=b.children[0] as THREE.Mesh;
    const disposed=vi.spyOn(first.geometry,'dispose');
    expect(first.geometry).toBe(second.geometry);expect(first.material).not.toBe(second.material);
    releaseArt(a);expect(disposed).not.toHaveBeenCalled();releaseArt(b);expect(disposed).not.toHaveBeenCalled();
    art.dispose();expect(disposed).toHaveBeenCalledOnce();
  });

  it('keeps production signals light-free and the gate pair exactly two tiles wide',()=>{
    for(const id of ['furnace','small-pen','turret','logistics-hub','air-purifier'] as const) {
      const root=createConstructionModel(id,true);let lights=0;
      root.traverse(child=>{if(child instanceof THREE.Light)lights++;});expect(lights).toBe(0);releaseArt(root);
    }
    for(const material of ['thatch','wood','stone','metal'] as const) {
      const root=new THREE.Group(),left=createConstructionLeaf(material,true),right=createConstructionLeaf(material,true);
      left.position.x=-1;right.position.x=1;right.rotation.y=Math.PI;root.add(left,right);
      expect(new THREE.Box3().setFromObject(root).getSize(new THREE.Vector3()).x).toBeCloseTo(2,5);
      left.rotation.y=-Math.PI/2;right.rotation.y=Math.PI*1.5;
      const leftBounds=new THREE.Box3().setFromObject(left),rightBounds=new THREE.Box3().setFromObject(right);
      expect(rightBounds.min.x-leftBounds.max.x).toBeGreaterThan(1.9);
      expect(leftBounds.min.z).toBeGreaterThanOrEqual(-.001);expect(rightBounds.min.z).toBeGreaterThanOrEqual(-.001);
      releaseArt(root);
    }
  });
});
