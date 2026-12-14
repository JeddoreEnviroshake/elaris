import { expect, it } from 'vitest';
import * as THREE from 'three';
import { TerrainVisibility } from '../../src/three/terrainVisibility';

it('retains every potentially visible terrain row across camera turns, pitches and slot translations', () => {
  const grid = new THREE.Mesh(new THREE.PlaneGeometry(80, 160, 80, 160).rotateX(-Math.PI / 2));
  grid.position.set(40, -.08, 80);
  const visibility = new TerrainVisibility();
  visibility.register(grid);
  const origin = new THREE.Vector2(160, -160);
  const row = new THREE.Box3();
  let saved = 0;
  for (const camera of [new THREE.PerspectiveCamera(64, .5, .1, 120),
    new THREE.PerspectiveCamera(72, 2, .1, 120), new THREE.OrthographicCamera(-16, 16, 12, -12, .1, 120)]) {
    camera.position.set(195, 6, -75);
    for (let i = 0; i < 24; i++) {
      camera.rotation.set(-.04 * i, i * Math.PI / 6, 0, 'YXZ');
      camera.updateMatrixWorld();
      visibility.update(camera, origin);
      const frustum = new THREE.Frustum().setFromProjectionMatrix(
        new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      const { start, count } = grid.geometry.drawRange;
      const stride = 80 * 6;
      saved += 160 - (grid.visible ? count / stride : 0);
      for (let z = 0; z < 160; z++) {
        row.min.set(160, -.08, z - 160);
        row.max.set(240, 3.92, z - 159);
        if (frustum.intersectsBox(row) && (!grid.visible || z * stride < start || z * stride >= start + count))
          throw new Error(`Lost visible row ${z} on turn ${i}`);
      }
    }
  }
  expect(saved).toBeGreaterThan(3000);
});

it('restores tiles on return without changing the neighbour handoff', () => {
  const root = new THREE.Group();
  root.visible = false;
  const water = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 1);
  water.setMatrixAt(0, new THREE.Matrix4().makeTranslation(0, 0, -10));
  root.add(water);
  const visibility = new TerrainVisibility();
  visibility.register(root);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 20);
  camera.position.y = 4;
  camera.updateMatrixWorld();
  const offset = new THREE.Vector2(160, 0);
  visibility.update(camera, offset);
  expect(water.visible).toBe(false);
  visibility.update(camera, offset.set(0, 0));
  expect(water.visible).toBe(true);
  expect(root.visible).toBe(false);
});
