import { readFileSync, statSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { DOORWAY_HALF_WIDTH, townBuildingShell } from '../../src/content/interiors';
import { TOWN_BUILDINGS } from '../../src/content/townBuildings';
import { elarisEntranceFrame } from '../../src/three/elarisTownArt';
import { settlementWallHeight } from '../../src/three/quaterniusArt';
import { hasShopModel, SHOP_MODELS, SHOP_PARTS, shopModel, type ShopModelId, type ShopState } from '../../src/three/shopModels';

/** What each shop may cost. `kit` is what the kit-built one drew, whole: the model must never need more. */
const LIMITS: Record<ShopModelId, { kit: number; triangles: Record<ShopState, number>; bytes: number }> = {
  market: { kit: 10_757, triangles: { whole: 9_300, ruined: 3_900, rebuilt: 9_700 }, bytes: 1_100_000 },
};

describe.each(Object.keys(SHOP_MODELS) as ShopModelId[])('the Blender %s', (id) => {
  const building = TOWN_BUILDINGS.find((candidate) => candidate.id === id && candidate.areaKey === '0,0')!;
  const surface = new THREE.MeshStandardMaterial({ vertexColors: true });
  const limits = LIMITS[id], path = `public${SHOP_MODELS[id]}`;
  let scene: THREE.Group;
  const levels = (state: ShopState) => (shopModel(id, state, scene, surface)!.root.children[0] as THREE.LOD).levels.map((level) => level.object);
  const meshes = (root: THREE.Object3D) => { const found: THREE.Mesh[] = []; root.traverse((child) => { if (child instanceof THREE.Mesh) found.push(child); }); return found; };
  const cost = (root: THREE.Object3D) => meshes(root).reduce((sum, mesh) => sum + mesh.geometry.index!.count / 3, 0);

  beforeAll(async () => {
    const file = readFileSync(path), jsonLength = file.readUInt32LE(12), json = JSON.parse(file.subarray(20, 20 + jsonLength).toString());
    expect(json.images).toBeUndefined();
    json.buffers[0].uri = `data:application/octet-stream;base64,${file.subarray(28 + jsonLength).toString('base64')}`;
    ({ scene } = await new GLTFLoader().parseAsync(JSON.stringify(json), ''));
  });

  it('has every part, painted, and no pictures of its own', () => {
    for (const name of SHOP_PARTS) expect(Object.keys((scene.getObjectByName(name) as THREE.Mesh).geometry.attributes).sort()).toEqual(['color', 'normal', 'position', 'uv']);
    expect(statSync(path).size).toBeLessThan(limits.bytes);
  });

  it.each(['whole', 'ruined', 'rebuilt'] as const)('draws %s in one or two calls, cheaper far away', (state) => {
    const { root, material } = shopModel(id, state, scene, surface)!;
    expect(new Set(meshes(root).map((mesh) => mesh.material))).toEqual(new Set([material]));
    expect(meshes(root).every((mesh) => mesh.userData.sharedModelGeometry && mesh.userData.sharedModelTextures)).toBe(true);
    const [near, far] = levels(state) as [THREE.Object3D, THREE.Object3D];
    expect(meshes(near)).toHaveLength(state === 'rebuilt' ? 2 : 1);
    expect(cost(near)).toBeLessThanOrEqual(limits.triangles[state]);
    expect(limits.triangles[state]).toBeLessThan(limits.kit);
    expect(cost(far)).toBeLessThan(700);
  });

  it('is cut open and faded by itself', () => {
    expect(shopModel(id, 'whole', scene, surface)!.material).not.toBe(shopModel(id, 'whole', scene, surface)!.material);
  });

  it.each(['whole', 'ruined', 'rebuilt'] as const)('fits its %s footprint and leaves the doorway clear', (state) => {
    const shell = townBuildingShell(building), frame = elarisEntranceFrame(building), wall = settlementWallHeight(building);
    const along = frame.x * Math.cos(frame.rotation) - frame.z * Math.sin(frame.rotation);
    const width = shell.right - shell.left, depth = shell.bottom - shell.top, near = levels(state)[0]!, box = new THREE.Box3().setFromObject(near, true);
    expect(box.min.y).toBeGreaterThan(-.45);
    expect(box.max.y).toBeGreaterThan(state === 'ruined' ? wall : wall + 2);
    for (const [low, high, half] of [[box.min.x, box.max.x, width / 2], [box.min.z, box.max.z, depth / 2]] as const) {
      expect(-low).toBeLessThan(half + 1.6); expect(high).toBeLessThan(half + 1.6);
    }
    // A walk from the street to the middle of the room, at knee, chest and head height.
    const ray = new THREE.Raycaster();
    near.updateMatrixWorld(true);
    for (const side of [-1, 0, 1]) for (const y of [.35, 1.1, 1.9]) {
      ray.set(new THREE.Vector3(along + side * (DOORWAY_HALF_WIDTH - .12), y, depth / 2 + 1.5), new THREE.Vector3(0, 0, -1)); ray.far = depth / 2 + 1.5;
      expect(ray.intersectObject(near, true)).toEqual([]);
    }
  });

  it('keeps the kit-built shop until the files have loaded, and stays in Elaris', () => {
    expect(shopModel(id, 'whole')).toBeNull();
    expect(hasShopModel(building)).toBe(true);
    for (const other of TOWN_BUILDINGS) if (other.areaKey !== '0,0') expect(hasShopModel(other)).toBe(false);
  });
});
