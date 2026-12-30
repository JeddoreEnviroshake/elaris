import { expect, it } from 'vitest';
import * as THREE from 'three';
import { TerrainVisibility } from '../../src/three/terrainVisibility';
import { VisibleGroup } from '../../src/three/visibleGroup';

it('culls only bounded cover in slot coordinates and restores cells on a turn', () => {
  const visibility = new TerrainVisibility(), origin = new THREE.Vector2(160, 0);
  const camera = new THREE.PerspectiveCamera(60, 1, .1, 120);
  const root = new THREE.Group(), ahead = new VisibleGroup(), behind = new VisibleGroup(), other = new THREE.Group();
  root.add(ahead, behind, other);
  other.visible = false;
  ahead.userData.coverBounds = new THREE.Box3(new THREE.Vector3(20, -2, 30), new THREE.Vector3(36, 13, 46));
  behind.userData.coverBounds = new THREE.Box3(new THREE.Vector3(20, -2, 90), new THREE.Vector3(36, 13, 106));
  camera.position.set(188, 2, 60);
  for (const turned of [false, true, false]) {
    camera.rotation.y = turned ? Math.PI : 0;
    camera.updateMatrixWorld();
    visibility.update(camera, origin, false, root);
    expect([ahead.visible, behind.visible, other.visible]).toEqual([!turned, turned, false]);
  }
});

it('skips offscreen bones for one draw, preserving hidden rigs and refreshing on camera turns', () => {
  const visibility = new TerrainVisibility();
  const camera = new THREE.PerspectiveCamera(60, 1, .1, 120);
  const origin = new THREE.Vector2(160, 0);
  camera.position.set(160, 2, 0);
  camera.updateMatrixWorld();
  const root = new VisibleGroup(), bone = new THREE.Bone(), hidden = new VisibleGroup();
  root.add(bone);
  root.userData.modelHeight = 2.7;
  root.position.z = 30;
  hidden.visible = false;
  const rigs = [{ root }, { root: hidden }];
  visibility.update(camera, origin, true);
  visibility.hideOffscreenWildlife(rigs);
  root.updateMatrixWorld();
  expect(root.visible).toBe(false);
  expect(bone.matrixWorld.elements[14]).toBe(0);
  visibility.restoreWildlife();
  expect(root.visible).toBe(true);
  expect(hidden.visible).toBe(false);

  root.position.z = 38;
  camera.lookAt(160, 2, 50);
  camera.updateMatrixWorld();
  visibility.update(camera, origin, true);
  visibility.hideOffscreenWildlife(rigs);
  root.updateMatrixWorld();
  expect(root.visible).toBe(true);
  expect(bone.matrixWorld.elements[14]).toBe(38);
  visibility.restoreWildlife();
});

it('culls only off-screen scenery and preserves area handoff and shadow casters', () => {
  const visibility = new TerrainVisibility();
  const side = new VisibleGroup(), trees = new VisibleGroup();
  side.add(trees);
  const box = new THREE.Box3(new THREE.Vector3(161, -10, -5), new THREE.Vector3(220, 20, 5));
  visibility.registerScenery(trees, box);
  const origin = new THREE.Vector2(0, 0);
  const camera = new THREE.PerspectiveCamera(60, 1, .1, 120);
  camera.position.set(125, 2, 0);
  camera.lookAt(0, 2, 0);
  camera.updateMatrixWorld();
  visibility.update(camera, origin, true);
  expect(trees.visible).toBe(false);
  visibility.update(camera, origin, false);
  expect(trees.visible).toBe(true);
  side.visible = false;
  camera.lookAt(180, 2, 0);
  camera.updateMatrixWorld();
  visibility.update(camera, origin, true);
  expect(trees.visible).toBe(true);
  expect(side.visible).toBe(false);
  side.visible = true;
  visibility.update(camera, origin.set(160, 0), true);
  expect(trees.visible).toBe(false);
  expect(side.visible).toBe(true);
  visibility.update(camera, origin.set(0, 0), true);
  expect(trees.visible).toBe(true);
});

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
