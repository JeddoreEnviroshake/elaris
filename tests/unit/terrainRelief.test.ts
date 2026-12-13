import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { TerrainRelief } from '../../src/three/terrainRelief';
import { createInitialState } from '../../src/simulation/state';
import { describeArea } from '../../src/simulation/areas';
import { terrainAt } from '../../src/simulation/landscape';
import { townPrecinctForArea } from '../../src/content/townBuildings';

describe('regional hills', () => {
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
