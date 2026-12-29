import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { TerrainRelief } from '../../src/three/terrainRelief';
import { createInitialState } from '../../src/simulation/state';
import { describeArea } from '../../src/simulation/areas';
import { terrainAt } from '../../src/simulation/landscape';
import { townPrecinctForArea } from '../../src/content/townBuildings';
import { biomeHeight } from '../../src/three/biomeTerrain';
import { isRoadPosition } from '../../src/content/roads';
import { wildernessBluffs } from '../../src/content/wildernessLandforms';

describe('regional hills', () => {
  it('raises the Ironwatch climbs and rolls out beyond the rock footprint', () => {
    const state = createInitialState(731), relief = new TerrainRelief();
    state.currentArea = describeArea(state.seed, 0, -3);
    relief.rebuild(state);
    const bluffs = wildernessBluffs(state.seed, state.currentArea);
    expect(bluffs).toHaveLength(3);
    for (const b of bluffs) {
      const x = b.x + b.w / 2, z = b.y + b.h / 2;
      const shoulders = [relief.heightAt(b.x - 2, z), relief.heightAt(b.x + b.w + 2, z),
        relief.heightAt(x, b.y - 2), relief.heightAt(x, b.y + b.h + 2)];
      expect(relief.heightAt(x, z), b.id).toBeGreaterThan(4);
      expect(Math.max(...shoulders), b.id).toBeGreaterThan(1);
    }
    relief.dispose();
  });

  it('gives each lowland a distinct interior while retaining shared border heights',()=>{
    const samples = new Set<string>();
    for(const theme of ['forest','meadow','thicket','marsh'] as const){
      const row = [];
      for(let x=0;x<=160;x++){
        const h=biomeHeight(theme,1.25,x,80,.45);
        if(x<=4||x>=156) expect(h).toBe(1.25);
        if(x>=30&&x<=130&&theme==='marsh') expect(h).toBeLessThan(.55);
        if(x>0) expect(Math.abs(h-row[x-1]!)).toBeLessThan(.25);
        row.push(h);
      }
      samples.add(row.join(','));
    }
    expect(samples.size).toBe(4);
    expect(biomeHeight('mountain',2.8,60,50,.25)).toBe(2.8);
    expect(biomeHeight('elaris',.8,60,50,.25)).toBe(.8);
  });

  it('keeps saved clearings, roads and water level across the four lowland themes',()=>{
    const state=createInitialState(731), relief=new TerrainRelief();
    for(const [ax,az] of [[1,0],[2,0],[2,-2],[-2,-2]] as const){
      const area=describeArea(state.seed,ax,az);
      state.currentArea={...area,landClearingTiles:['41,52']};
      const before=JSON.stringify(state);
      relief.rebuild(state);
      expect(relief.heightAt(41.5,52.5)).toBe(0);
      let peak=0;
      for(let z=1;z<160;z+=3)for(let x=1;x<160;x+=3){
        const h=relief.heightAt(x,z);
        if(isRoadPosition(area.key,x,z)||terrainAt(state.seed,state.currentArea,x,z)!=='ground') expect(h).toBe(0);
        peak=Math.max(peak,h);
      }
      expect(peak).toBeGreaterThan(.1);
      expect(JSON.stringify(state)).toBe(before);
    }
    relief.dispose();
  }, 30_000); // Seconds locally; the shared CI runner exceeded the 5 s default.
  it('adds broad rolling country while keeping water and settlements level and slopes walkable', () => {
    const state = createInitialState(42);
    state.currentArea = describeArea(42, -3, 0);
    const before = JSON.stringify(state);
    const relief = new TerrainRelief(); relief.rebuild(state);
    let raised = 0, peak = 0, steepest = 0;
    const precinct = townPrecinctForArea('-3,0');
    for (let z = 0; z < 160; z++) for (let x = 0; x < 160; x++) {
      const height = relief.heightAt(x, z);
      if (height > .1) raised++;
      peak = Math.max(peak, height);
      steepest = Math.max(steepest, Math.abs(height - relief.heightAt(x + 1, z)), Math.abs(height - relief.heightAt(x, z + 1)));
      if (terrainAt(42, state.currentArea, x, z) !== 'ground') expect(height).toBe(0);
      if (x >= precinct.tileX && x <= precinct.tileX + precinct.tilesWide
        && z >= precinct.tileY && z <= precinct.tileY + precinct.tilesHigh) expect(height).toBe(0);
    }
    expect(peak).toBeGreaterThan(2);
    expect(raised).toBeGreaterThan(300);
    expect(raised / (160 * 160)).toBeGreaterThan(.2);
    expect(raised / (160 * 160)).toBeLessThan(.8);
    expect(steepest).toBeLessThan(.32);
    expect(JSON.stringify(state)).toBe(before);
    relief.dispose();
  });

  it('shows the same hills in neighboring scenery and keeps border crossings level', () => {
    const state = createInitialState(42), relief = new TerrainRelief();
    relief.rebuild(state);
    const preview = Array.from({ length: 65 }, (_, i) => relief.heightAt(165 + i, 40));
    state.currentArea = describeArea(42, 1, 0);
    relief.rebuild(state);
    preview.forEach((height, i) => expect(relief.heightAt(5 + i, 40)).toBe(height));
    for (let z = 0; z <= 160; z++) expect(relief.heightAt(0, z)).toBe(0);
    expect(Math.max(...preview)).toBeGreaterThan(.2);
    relief.dispose();
  });

  it('preserves temple geometry and supplies a correctly lit raised floor', () => {
    const state = createInitialState(42), relief = new TerrainRelief();
    state.currentArea = describeArea(42, 3, 3); relief.rebuild(state);
    for (let z = 0; z <= 160; z += 4) for (let x = 0; x <= 160; x += 4) expect(relief.heightAt(x, z)).toBe(0);
    state.currentArea = describeArea(42, -3, 0); relief.rebuild(state);
    const geometry = relief.groundGeometry(160, 160, 80, 80);
    const positions = geometry.getAttribute('position'), normals = geometry.getAttribute('normal');
    let slopingNormals = 0;
    for (let i = 0; i < positions.count; i++) {
      expect(positions.getY(i)).toBeCloseTo(relief.heightAt(positions.getX(i) + 80, positions.getZ(i) + 80), 5);
      if (normals.getY(i) < .999) slopingNormals++;
    }
    expect(slopingNormals).toBeGreaterThan(100);
    geometry.dispose(); relief.dispose();
  });

  it('reports the height of the drawn ground mesh between grid points, so planted props never float', () => {
    // Marsh (-2,1) on seed 42 has the sharpest ridges: a bilinear height sat ~12 cm above the mesh there.
    for (const [ax, az] of [[-2, 1], [-3, 0]] as const) {
      const state = createInitialState(42), relief = new TerrainRelief();
      state.currentArea = describeArea(42, ax, az); relief.rebuild(state);
      const raycaster = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0), material = new THREE.MeshBasicMaterial();
      let worst = 0;
      // A one-tile ground mesh per cell: the same triangulation the drawn ground uses, cheap to raycast.
      for (let z = 0; z < 160; z += 2) for (let x = 0; x < 160; x += 2) {
        const cell = new THREE.Mesh(relief.groundGeometry(1, 1, x + .5, z + .5), material);
        cell.position.set(x + .5, 0, z + .5); cell.updateMatrixWorld();
        for (const [fx, fz] of [[.5, .5], [.2, .7], [.8, .35], [.35, .2], [.9, .8]]) {
          raycaster.set(new THREE.Vector3(x + fx!, 10, z + fz!), down);
          const hit = raycaster.intersectObject(cell, false)[0]!;
          worst = Math.max(worst, Math.abs(hit.point.y - relief.heightAt(x + fx!, z + fz!)));
        }
        cell.geometry.dispose();
      }
      expect(worst).toBeLessThan(1e-4);
      material.dispose(); relief.dispose();
    }
  });
});
