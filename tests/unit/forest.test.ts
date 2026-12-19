import * as THREE from 'three';
import { afterEach, expect, it } from 'vitest';
import { disposeForest, forestModel } from '../../src/three/forest';
import { createGroveTree } from '../../src/three/groveTree';
import { addGroundedTreeWind } from '../../src/three/groundedTreeWind';
import { ModelLibrary } from '../../src/three/modelLibrary';
import { releaseArt } from '../../src/three/quaterniusArt';

afterEach(disposeForest);

it('keeps oak shadow cutouts matched to the wind-blown leaves and shares maps across trees', () => {
  const a=createGroveTree(.3), b=createGroveTree(.8);
  addGroundedTreeWind(a);
  const crown=(root:THREE.Group)=>root.getObjectByName('grove.oak-crown') as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  const leaves=crown(a).material;
  expect(leaves.map).toBeTruthy();
  expect(leaves.map).toBe(crown(b).material.map);
  expect(leaves.alphaTest).toBeGreaterThan(0);
  expect(crown(a).customDepthMaterial?.alphaTest).toBe(leaves.alphaTest);
  expect((crown(a).customDepthMaterial as THREE.MeshDepthMaterial).map).toBe(leaves.map);
  let disposed=false;
  leaves.map!.addEventListener('dispose',()=>{disposed=true;});
  releaseArt(a);
  releaseArt(b);
  expect(disposed).toBe(false);
  disposeForest();
  expect(disposed).toBe(true);
});

it('keeps ore tinted independently on shared geometry and respects resource heights',async()=>{
  const models=new ModelLibrary();
  const stone=await models.instantiate('entrance.rock',{targetHeight:1.15});
  const ore=await models.instantiate('entrance.rock',{targetHeight:1.2,tint:0xc17a49});
  const mesh=(root:THREE.Group)=>root.getObjectByName('forest.granite') as THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>;
  expect(mesh(stone).geometry).toBe(mesh(ore).geometry);
  expect(mesh(stone).material.color.equals(mesh(ore).material.color)).toBe(false);
  expect(new THREE.Box3().setFromObject(stone).getSize(new THREE.Vector3()).y).toBeCloseTo(1.15);
  expect(new THREE.Box3().setFromObject(ore).min.y).toBeCloseTo(0);
  releaseArt(stone); releaseArt(ore); models.dispose();
});

it('keeps grass and ferns in a single mesh each and leaves other models untouched',()=>{
  for (const key of ['entrance.grass','entrance.fern']){
    const plant=forestModel(key)!;
    expect(plant.children).toHaveLength(1);
    const geometry=(plant.children[0] as THREE.Mesh).geometry;
    expect(geometry.index!.count/3).toBeLessThanOrEqual(44);
    expect(geometry.getAttribute('uv').count).toBe(geometry.getAttribute('position').count);
    releaseArt(plant);
  }
  expect(forestModel('entrance.wall')).toBeUndefined();
});
