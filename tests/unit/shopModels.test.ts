import { readFileSync, statSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { DOORWAY_HALF_WIDTH, townBuildingShell } from '../../src/content/interiors';
import { ELARIS_LOTS } from '../../src/content/elarisLots';
import { TOWN_BUILDINGS } from '../../src/content/townBuildings';
import { elarisEntranceFrame } from '../../src/three/elarisTownArt';
import { settlementWallHeight } from '../../src/three/quaterniusArt';
import { GLOW_ROWS, hasShopModel, publicBenchModel, SHOP_MODELS, SHOP_PARTS, shopModel, shopModelId, STREET_SETS, STREET_URL, streetModel, type ShopModelId, type ShopState, type StreetSetId } from '../../src/three/shopModels';

/** What each shop may cost. `kit` is what the kit-built one drew, whole: the model must never need more (but see the Arena). */
const LIMITS: Record<ShopModelId, { kit: number; triangles: Record<ShopState, number>; bytes: number }> = {
  market: { kit: 10_757, triangles: { whole: 9_034, ruined: 3_755, rebuilt: 9_416 }, bytes: 680_000 },
  tavern: { kit: 11_875, triangles: { whole: 9_100, ruined: 4_100, rebuilt: 9_500 }, bytes: 800_000 },
  weaponsmith: { kit: 11_000, triangles: { whole: 6_546, ruined: 3_949, rebuilt: 6_844 }, bytes: 580_000 },
  'magic-shop': { kit: 14_895, triangles: { whole: 9_350, ruined: 4_050, rebuilt: 9_800 }, bytes: 850_000 },
  armoury: { kit: 10_573, triangles: { whole: 8_100, ruined: 3_900, rebuilt: 8_400 }, bytes: 700_000 },
  // The open ring was only posts and sand: the plan lets it cost more, up to 6,000, if it measures no slower.
  arena: { kit: 6_000, triangles: { whole: 5_200, ruined: 2_800, rebuilt: 5_600 }, bytes: 600_000 },
  church: { kit: 14_461, triangles: { whole: 8_200, ruined: 4_000, rebuilt: 8_700 }, bytes: 800_000 },
};

async function readModel(path: string): Promise<THREE.Group> {
  const file = readFileSync(path), jsonLength = file.readUInt32LE(12), json = JSON.parse(file.subarray(20, 20 + jsonLength).toString());
  expect(json.images).toBeUndefined();
  json.buffers[0].uri = `data:application/octet-stream;base64,${file.subarray(28 + jsonLength).toString('base64')}`;
  return (await new GLTFLoader().parseAsync(JSON.stringify(json), '')).scene;
}

describe('the Blender street set', () => {
  const surface = new THREE.MeshStandardMaterial({ vertexColors: true }), ids = Object.keys(STREET_SETS) as StreetSetId[];
  const triangles = (mesh: THREE.Object3D) => (mesh as THREE.Mesh).geometry.index!.count / 3;
  let scene: THREE.Group;
  beforeAll(async () => { scene = await readModel(`public${STREET_URL}`); });
  const levels = (id: StreetSetId, ruined: boolean, gone?: number[]) => streetModel(id, ruined, gone, scene, surface)!.levels.map((level) => level.object as THREE.Mesh);

  it('costs no more than the plain homes and stalls did, and little from afar', () => {
    // The plain six drew 6,816 triangles and the first Blender set drew 6,789.
    expect(ids.reduce((sum, id) => sum + triangles(levels(id, false)[0]!), 0)).toBeLessThanOrEqual(6_789);
    expect(ids.reduce((sum, id) => sum + triangles(levels(id, true)[0]!), 0)).toBeLessThan(2_200);
    for (const id of ids) for (const ruined of [false, true]) expect(triangles(levels(id, ruined)[1]!)).toBeLessThan(700);
    expect(statSync(`public${STREET_URL}`).size).toBeLessThan(480_000);
    for (const id of ids) for (const ruined of [false, true]) for (const mesh of levels(id, ruined)) {
      const uv = mesh.geometry.attributes.uv!;
      expect(uv.normalized).toBe(true);
      expect(uv.array.BYTES_PER_ELEMENT).toBe(2);
    }
  });

  it('stands on lots the game keeps solid, and only eaves and awnings reach past them', () => {
    for (const id of ids) {
      const { lots, middle } = STREET_SETS[id], solid = lots.map((spot) => ELARIS_LOTS.find((lot) => lot.x === spot.x && lot.z === spot.z)!);
      expect(solid.every(Boolean)).toBe(true);
      for (const ruined of [false, true]) for (const mesh of levels(id, ruined)) {
        const at = mesh.geometry.attributes.position!;
        for (let i = 0; i < at.count; i++) {
          const [x, y, z] = [middle.x + at.getX(i) * mesh.scale.x, at.getY(i) * mesh.scale.y, middle.z + at.getZ(i) * mesh.scale.z];
          const past = Math.min(...solid.map((lot) => Math.max(Math.abs(x - lot.x) - lot.w / 2, Math.abs(z - lot.z) - lot.d / 2)));
          expect(past).toBeLessThan(y < 1.85 ? .42 : .75);
          expect(y).toBeGreaterThan(-.45);
        }
      }
    }
  });

  it('glows while its shop is open and is dark in ruins', () => {
    const glowing = (mesh: THREE.Mesh) => { const uv = mesh.geometry.attributes.uv!; return Array.from({ length: uv.count }, (_, i) => uv.getY(i)).some((v) => v > GLOW_ROWS[0] && v < GLOW_ROWS[1]); };
    for (const id of ids) expect([glowing(levels(id, false)[0]!), glowing(levels(id, true)[0]!)]).toEqual([true, false]);
  });

  it('leaves out a lot a player built on, and keeps the others', () => {
    for (const id of ids) {
      const all = triangles(levels(id, false)[0]!), without = STREET_SETS[id].lots.map((_, i) => triangles(levels(id, false, [i])[0]!));
      expect(without.every((count) => count > 0 && count < all)).toBe(true);
      expect(without.reduce((sum, count) => sum + all - count, 0)).toBe(all);
    }
  });

  it('waits for its file', () => expect(streetModel('homes', false)).toBeNull());
});

it('keeps the forge bench independent and within its two-tile space and original cost', async () => {
  const source = await readModel(`public${SHOP_MODELS.weaponsmith.url}`);
  const surface = new THREE.MeshStandardMaterial({ vertexColors: true });
  const bench = publicBenchModel(source, surface)!;
  expect(bench.geometry.index!.count / 3).toBeLessThanOrEqual(298);
  expect(bench.children).toHaveLength(0);
  expect(Array.isArray(bench.material)).toBe(false);
  expect(bench.userData.sharedModelGeometry && bench.userData.sharedModelTextures).toBe(true);
  const box = new THREE.Box3().setFromObject(bench);
  expect(box.min.y).toBeLessThan(0);
  expect(box.max.y).toBeCloseTo(1.05, 2);
  expect(new THREE.Box3(new THREE.Vector3(-1, -.1, -.5), new THREE.Vector3(1, 1.06, .5)).containsBox(box)).toBe(true);
  expect(publicBenchModel(new THREE.Group(), surface)).toBeNull();
  for (const state of ['whole', 'ruined', 'rebuilt'] as const) {
    const forge = shopModel('weaponsmith', state, source, surface)!;
    expect(forge.root.getObjectByName(bench.name)).toBeUndefined();
    expect(forge.material).not.toBe(bench.material);
  }
});

describe.each(Object.keys(SHOP_MODELS) as ShopModelId[])('the Blender %s', (id) => {
  const building = TOWN_BUILDINGS.find((candidate) => shopModelId(candidate) === id)!;
  const surface = new THREE.MeshStandardMaterial({ vertexColors: true });
  const limits = LIMITS[id], path = `public${SHOP_MODELS[id].url}`;
  let scene: THREE.Group;
  const levels = (state: ShopState) => (shopModel(id, state, scene, surface)!.root.children[0] as THREE.LOD).levels.map((level) => level.object);
  const meshes = (root: THREE.Object3D) => { const found: THREE.Mesh[] = []; root.traverse((child) => { if (child instanceof THREE.Mesh) found.push(child); }); return found; };
  const cost = (root: THREE.Object3D) => meshes(root).reduce((sum, mesh) => sum + mesh.geometry.index!.count / 3, 0);

  beforeAll(async () => {
    scene = await readModel(path);
  });

  it('has every part, painted, and no pictures of its own', () => {
    for (const name of SHOP_PARTS) expect(Object.keys((scene.getObjectByName(name) as THREE.Mesh).geometry.attributes).sort()).toEqual(['color', 'normal', 'position', 'uv']);
    if (id === 'weaponsmith') {
      for (const name of ['whole', 'ruin']) {
        const uv = (scene.getObjectByName(name) as THREE.Mesh).geometry.attributes.uv!;
        expect(uv.normalized).toBe(true);
        expect(uv.array.BYTES_PER_ELEMENT).toBe(2);
      }
    }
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

  it('lights its lamps while it is open, and none in its ruin', () => {
    // Lamp glass and leaded windows sit on these rows of the sheet; the shader makes them shine.
    const glowing = (state: ShopState) => meshes(levels(state)[0]!).some((mesh) => {
      const uv = mesh.geometry.attributes.uv!;
      return Array.from({ length: uv.count }, (_, i) => uv.getY(i)).some((v) => v > GLOW_ROWS[0] && v < GLOW_ROWS[1]);
    });
    expect([glowing('whole'), glowing('rebuilt'), glowing('ruined')]).toEqual([true, true, false]);
    const shader = { uniforms: {}, fragmentShader: THREE.ShaderLib.standard.fragmentShader } as THREE.WebGLProgramParametersWithUniforms;
    const { material } = shopModel(id, 'whole', scene, surface)!;
    material.onBeforeCompile(shader, undefined as never);
    expect(shader.fragmentShader).toContain('totalEmissiveRadiance += diffuseColor.rgb');
    // A forge nobody has lit yet puts its own lamps out, and no other shop's.
    material.userData.lampsLit.value = 0;
    expect(shader.uniforms.lampsLit!.value).toBe(0);
    expect(shopModel(id, 'whole', scene, surface)!.material.userData.lampsLit.value).toBe(1);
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

  it('keeps the kit-built shop until the files have loaded, and is only for its own place', () => {
    expect(shopModel(id, 'whole')).toBeNull();
    expect(hasShopModel(building)).toBe(true);
    expect(SHOP_MODELS[id].area).toBe(building.areaKey);
    for (const other of TOWN_BUILDINGS) if (other !== building && other.id === building.id) expect(shopModelId(other)).not.toBe(id);
  });
});
