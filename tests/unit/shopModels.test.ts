import { readFileSync, statSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { windmillModel } from '../../src/three/shopModels';
import { animateMill } from '../../src/three/verdantMillArt';
import { millYaw } from '../../src/content/verdantMill';
import { beforeAll, describe, expect, it } from 'vitest';
import { DOORWAY_HALF_WIDTH, townBuildingShell } from '../../src/content/interiors';
import { ELARIS_LOTS } from '../../src/content/elarisLots';
import { TOWN_BUILDINGS } from '../../src/content/townBuildings';
import { elarisEntranceFrame } from '../../src/three/elarisTownArt';
import { settlementWallHeight } from '../../src/three/quaterniusArt';
import { GLOW_ROWS, hasShopModel, publicBenchModel, SHOP_MODELS, SHOP_PARTS, shopModel, shopModelId, STREET_SETS, STREET_URL, streetModel, type ShopModelId, type ShopState, type StreetSetId } from '../../src/three/shopModels';

/** What each shop may cost. `kit` is what the kit-built one drew, whole: the model must never need more (but see the Arena). */
type ShopLimits = { [Id in ShopModelId]: {
  kit: number; triangles: Record<Id extends 'farm@1,0' | 'verdant-stockyards' | 'verdant-feed-barn' ? 'whole' : ShopState, number>; bytes: number;
} };
const LIMITS: ShopLimits = {
  'farm@1,0': { kit: 7_929, triangles: { whole: 5_500 }, bytes: 290_000 },
  'verdant-stockyards': { kit: 7_929, triangles: { whole: 5_650 }, bytes: 310_000 },
  'verdant-feed-barn': { kit: 7_929, triangles: { whole: 6_000 }, bytes: 330_000 },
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

it('keeps the axle fixed and every turning triangle rigid in both Blender levels', async () => {
  const source = await readModel('public/assets/3d/elaris-town/verdant-windmill.glb');
  const model = windmillModel(source,new THREE.MeshStandardMaterial())!;
  let seconds = 0;
  animateMill(model,()=>seconds);
  for (const level of model.levels.slice(0,2)) {
    const mesh = level.object as THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>;
    const pos = mesh.geometry.getAttribute('position'), idx = mesh.geometry.index!;
    const point = new THREE.Vector3();
    let moving = 0;
    for (let i=0;i<idx.count;i+=3) {
      let corners = 0;
      for (let j=i;j<i+3;j++) {
        point.fromBufferAttribute(pos,idx.getX(j)).multiply(mesh.scale);
        const radius = Math.hypot(point.x,point.y-8.2);
        if (point.z > 3.1 && !(Math.abs(point.z-3.48)<.002 && radius<.31)) {
          if (8.2-radius < 2.3) throw Error('Blade too low');
          corners++;
        }
      }
      if (corners===3) moving++;
      else if (corners) throw Error('Rotor mask split triangle '+i/3);
    }
    expect(moving).toBe(level.distance===0 ? 798 : 270);
    const shader = {uniforms:{},vertexShader:THREE.ShaderLib.standard.vertexShader,fragmentShader:THREE.ShaderLib.standard.fragmentShader};
    mesh.material.onBeforeCompile(shader as never,{} as never);
    const turn = (shader.uniforms as {uMill:{value:THREE.Vector3}}).uMill.value;
    const draw = () => mesh.onBeforeRender(null!,null!,null!,mesh.geometry,mesh.material,null!);
    seconds=0; draw();
    expect(turn.toArray()).toEqual([1,0,mesh.scale.x]);
    seconds=Math.PI/.92; draw();
    expect(turn.y).toBeCloseTo(1);
    expect(shader.vertexShader).toContain('rotor * hub.xy');
  }
});

it('draws the stopped Verdant mill once per distance and keeps blades above jump height', async () => {
  const path = 'public/assets/3d/elaris-town/verdant-windmill.glb';
  const source = await readModel(path);
  const sheet = new THREE.MeshStandardMaterial({ vertexColors: true });
  const model = windmillModel(source, sheet)!;
  expect(statSync(path).size).toBeLessThan(180_000);
  expect(model.levels.map(level => level.distance)).toEqual([0, 22, 65]);
  expect(model.levels[2]!.object.children).toHaveLength(0);
  const point = new THREE.Vector3();
  for (const [i, limit] of [3304, 548].entries()) {
    const mesh = model.levels[i]!.object as THREE.Mesh;
    expect(mesh.isMesh).toBe(true);
    expect(mesh.geometry.index!.count / 3).toBeLessThanOrEqual(limit);
    expect(mesh.material).toBe((model.levels[0]!.object as THREE.Mesh).material);
    expect(mesh.castShadow).toBe(false);
    const at = mesh.geometry.getAttribute('position');
    let lowest = Infinity, highest = -Infinity, blade = Infinity;
    const angle = millYaw({ x: 32.5, z: 76.5, facing: 1 });
    const axis = new THREE.Vector3(0, 1, 0);
    let width = 0, depth = 0;
    for (let j = 0; j < at.count; j++) {
      point.fromBufferAttribute(at, j).multiply(mesh.scale);
      lowest = Math.min(lowest, point.y);
      highest = Math.max(highest, point.y);
      if (point.z > 3.1) blade = Math.min(blade, point.y);
      point.applyAxisAngle(axis, angle);
      width = Math.max(width, Math.abs(point.x));
      depth = Math.max(depth, Math.abs(point.z));
    }
    expect(lowest).toBeLessThan(0);
    expect(highest).toBeGreaterThan(13);
    expect(blade).toBeGreaterThan(2.55);
    expect(blade).toBeLessThan(3.1);
    expect(width).toBeLessThan(6.5);
    expect(depth).toBeLessThan(5.5);
  }
  expect(windmillModel(new THREE.Group(), sheet)).toBeNull();
});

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
  const costs = Object.entries(limits.triangles) as [ShopState, number][];
  const states = costs.map(([state]) => state);
  let scene: THREE.Group;
  const levels = (state: ShopState) => (shopModel(id, state, scene, surface)!.root.children[0] as THREE.LOD).levels.map((level) => level.object);
  const meshes = (root: THREE.Object3D) => { const found: THREE.Mesh[] = []; root.traverse((child) => { if (child instanceof THREE.Mesh) found.push(child); }); return found; };
  const cost = (root: THREE.Object3D) => meshes(root).reduce((sum, mesh) => sum + mesh.geometry.index!.count / 3, 0);

  beforeAll(async () => {
    scene = await readModel(path);
  });

  it('has every part, painted, and no pictures of its own', () => {
    for (const name of states.length === 1 ? ['whole', 'far'] : SHOP_PARTS) expect(Object.keys((scene.getObjectByName(name) as THREE.Mesh).geometry.attributes).sort()).toEqual(['color', 'normal', 'position', 'uv']);
    if (id === 'weaponsmith') {
      for (const name of ['whole', 'ruin']) {
        const uv = (scene.getObjectByName(name) as THREE.Mesh).geometry.attributes.uv!;
        expect(uv.normalized).toBe(true);
        expect(uv.array.BYTES_PER_ELEMENT).toBe(2);
      }
    }
    expect(statSync(path).size).toBeLessThan(limits.bytes);
  });

  it.each(costs)('draws %s in one or two calls, cheaper far away', (state, limit) => {
    const { root, material } = shopModel(id, state, scene, surface)!;
    expect(new Set(meshes(root).map((mesh) => mesh.material))).toEqual(new Set([material]));
    expect(meshes(root).every((mesh) => mesh.userData.sharedModelGeometry && mesh.userData.sharedModelTextures)).toBe(true);
    const [near, far] = levels(state) as [THREE.Object3D, THREE.Object3D];
    expect(meshes(near)).toHaveLength(state === 'rebuilt' ? 2 : 1);
    expect(cost(near)).toBeLessThanOrEqual(limit);
    expect(limit).toBeLessThan(limits.kit);
    expect(cost(far)).toBeLessThan(700);
  });

  it('lights its lamps while it is open, and none in its ruin', () => {
    // Lamp glass and leaded windows sit on these rows of the sheet; the shader makes them shine.
    const glowing = (state: ShopState) => meshes(levels(state)[0]!).some((mesh) => {
      const uv = mesh.geometry.attributes.uv!;
      return Array.from({ length: uv.count }, (_, i) => uv.getY(i)).some((v) => v > GLOW_ROWS[0] && v < GLOW_ROWS[1]);
    });
    for (const state of states) expect(glowing(state)).toBe(state !== 'ruined');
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

  it.each(states)('fits its %s footprint and leaves the doorway clear', (state) => {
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
