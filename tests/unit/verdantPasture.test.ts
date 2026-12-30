import { expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { DEFAULT_WORLD_SEED, TILE_SIZE } from '../../src/config/platform';
import { isRoadPosition } from '../../src/content/roads';
import { millReserved } from '../../src/content/verdantMill';
import { enterWorldArea } from '../../src/simulation/areas';
import { terrainAt } from '../../src/simulation/landscape';
import { createInitialState } from '../../src/simulation/state';
import { pastureMesh, pasturePlan } from '../../src/three/verdantPasture';
import { VegetationStream, releaseArt } from '../../src/three/quaterniusArt';
import { TerrainVisibility } from '../../src/three/terrainVisibility';
import { HEIGHT_RANGE } from '../../src/three/terrainRelief';
import type { ModelLibrary } from '../../src/three/modelLibrary';

function reach(seed = DEFAULT_WORLD_SEED) {
  const state = createInitialState(seed);
  enterWorldArea(state,1,0);
  return state;
}

it('keeps every potentially visible triangle through turns and slot changes in one draw', () => {
  const mesh = pastureMesh(pasturePlan(reach(),[])!)!;
  const cover = new THREE.Group().add(mesh);
  const visibility = new TerrainVisibility();
  const geo = mesh.geometry, pos = geo.getAttribute('position'), index = geo.index!;
  expect(geo.groups).toHaveLength(0);
  expect(index.count).toBe(pos.count);
  expect(new Set(index.array).size).toBe(pos.count);
  expect(geo.getAttribute('color').normalized).toBe(true);
  const box = new THREE.Box3(), p = new THREE.Vector3();
  const boxes: THREE.Box3[] = [];
  for (let i=0; i<index.count; i+=3) {
    const a=index.getX(i);
    if (a%3 || index.getX(i+1)!==a+1 || index.getX(i+2)!==a+2) throw Error('Split triangle');
    box.makeEmpty();
    for (let j=0;j<3;j++) box.expandByPoint(p.fromBufferAttribute(pos,a+j));
    box.max.y += HEIGHT_RANGE;
    boxes.push(box.clone());
  }
  let partial = 0, hidden = 0;
  for (const origin of [new THREE.Vector2(), new THREE.Vector2(160,-160)]) {
    const camera = new THREE.PerspectiveCamera(65,.55,.1,110);
    for (let i=0;i<32;i++) {
      camera.position.set(origin.x + (i < 16 ? 26 : 58),3,origin.y+85);
      camera.rotation.set(-.1, i*Math.PI/8, 0, 'YXZ');
      camera.updateMatrixWorld();
      visibility.update(camera, origin, false, cover);
      const projection = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
      const frustum = new THREE.Frustum().setFromProjectionMatrix(
        projection.multiply(new THREE.Matrix4().makeTranslation(origin.x,0,origin.y)));
      const { start,count } = geo.drawRange;
      if (!mesh.visible) hidden++;
      else if (count < index.count) partial++;
      boxes.forEach((bounds,j) => {
        if ((!mesh.visible || j*3 < start || j*3 >= start+count) && frustum.intersectsBox(bounds))
          throw Error('Clipped visible pasture on turn ' + i);
      });
    }
  }
  expect(hidden).toBeGreaterThan(0);
  expect(partial).toBeGreaterThan(0);
  const camera = new THREE.PerspectiveCamera(75,1,.1,150);
  const origin = new THREE.Vector2(160,0);
  camera.position.set(240,3,85);
  camera.lookAt(160,3,85);
  camera.updateMatrixWorld();
  visibility.update(camera,origin,true,cover);
  expect(mesh.visible).toBe(false);
  visibility.update(camera,origin,false,cover);
  expect(mesh.visible).toBe(true);
  camera.position.set(182,3,85);
  camera.updateMatrixWorld();
  visibility.update(camera,origin,true,cover);
  expect(mesh.visible).toBe(true);
  expect(geo.drawRange.count).toBeGreaterThan(0);
  expect(geo.drawRange.count).toBeLessThan(index.count);
  releaseArt(mesh);
});

it('keeps overlapping cells attached and leaves outside cells unallocated', () => {
  const models = { instantiateBatch: async () => new THREE.Group() } as unknown as ModelLibrary;
  const stream = new VegetationStream(models,reach(),[]);
  stream.update(1,85,2);
  expect(stream.residentCellCount).toBe(11);
  const retained = stream.root.getObjectByName('vegetation:0,7')!;
  const removed = vi.fn();
  retained.addEventListener('removed',removed);
  stream.update(13,85,2);
  expect(removed).not.toHaveBeenCalled();
  stream.update(60,85,2);
  expect(removed).toHaveBeenCalledOnce();
  stream.retire();
  releaseArt(stream.root);
});

it('keeps the pasture local and deterministic, including southern and absent mill sites', () => {
  expect(pasturePlan(createInitialState(42),[])).toBeNull();
  for (const seed of [DEFAULT_WORLD_SEED,731,42]) {
    const state = reach(seed);
    for (const site of [state.currentArea.verdantMill ?? null,{tileX:29,tileY:94},null]) {
      state.currentArea.verdantMill = site;
      const before = JSON.stringify(state);
      const plan = pasturePlan(state,[])!;
      expect(pasturePlan(state,[])).toEqual(plan);
      expect(JSON.stringify(state) === before).toBe(true);
      expect(plan.grain.length).toBeGreaterThan(40);
      expect(plan.flowers.length).toBeGreaterThan(20);
      if (site?.tileY === 94) expect(plan.rail.every(p => p.z > 85)).toBe(true);
      const mesh = pastureMesh(plan)!;
      expect(mesh.material.transparent).toBe(false);
      expect(mesh.material.map).toBeNull();
      expect(mesh.castShadow).toBe(false);
      const pos = mesh.geometry.getAttribute('position');
      expect(pos.count / 3).toBeLessThan(4000);
      const tiles = new Set<number>();
      for (let i=0;i<pos.count;i++) {
        const x=pos.getX(i), z=pos.getZ(i);
        if (isRoadPosition('1,0',x,z,.4)) throw Error('Pasture crosses the road');
        tiles.add(Math.floor(z)*160+Math.floor(x));
      }
      for (const tile of tiles) {
        const x=tile%160, z=Math.floor(tile/160);
        expect(terrainAt(seed,state.currentArea,x,z)).toBe('ground');
        if (site) expect(millReserved(site,x,z)).toBe(false);
      }
      for(const p of [...state.resourceNodes,...state.containers]) {
        expect(tiles.has(Math.floor(p.x/TILE_SIZE)+160*Math.floor(p.y/TILE_SIZE))).toBe(false);
      }
      releaseArt(mesh);
    }
  }
});

it('suppresses every prop on occupied pasture and respects saved clearings', () => {
  const state=reach();
  const plan=pasturePlan(state,[])!;
  expect(plan.rail.some(p=>p.broken)).toBe(true);
  expect(plan.stile).toBeTruthy();
  expect(plan.trough).toBeTruthy();
  const blocked=pasturePlan(state,[{tileX:6,tileY:70,tilesWide:42,tilesHigh:30}])!;
  expect(pastureMesh(blocked)).toBeNull();
  state.currentArea.landClearingTiles = [Math.floor(plan.stile!.x)+','+Math.floor(plan.stile!.z)];
  expect(pasturePlan(state,[])!.stile).not.toEqual(plan.stile);
});

it('reuses the batch on travel and releases it when a player builds on the verge', () => {
  const state=reach();
  const models = { instantiateBatch: async () => new THREE.Group() } as unknown as ModelLibrary;
  const stream=new VegetationStream(models,state,[]);
  const original=stream.root.getObjectByName('verdant.pasture') as THREE.Mesh;
  const disposed=vi.spyOn(original.geometry,'dispose');
  stream.update(12,85,0);
  stream.update(36,85,0);
  stream.syncStructures();
  expect(stream.root.getObjectByName('verdant.pasture')).toBe(original);
  const old=pasturePlan(state,[])!.trough!;
  state.buildings.push({id:'pasture-cache',definitionId:'field-cache',tileX:old.x,tileY:Math.floor(old.z)});
  stream.syncStructures();
  expect(disposed).toHaveBeenCalledOnce();
  expect(pasturePlan(state,[])!.trough).not.toEqual(old);
  expect(stream.root.getObjectByName('verdant.pasture')).not.toBe(original);
  stream.retire();
  releaseArt(stream.root);
});
