import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { TownBuildingDefinition, TownBuildingId } from '../content/townBuildings';

/**
 * Elaris buildings modelled in Blender (assets-src/blender/town_kit.py). A
 * whole building is one mesh on one material: its shade, paint and dirt are
 * baked into vertex colours over one sheet of oak, lime, stone, tile and
 * cloth that every shop shares, so another shop costs only its shape.
 * Keyed by place (`shopModelId`), since a region's armoury need not look like
 * Elaris's; an area's models load when something first builds that area.
 */
export const SHOP_MODELS = {
  'farm@1,0': { area: '1,0', url: '/assets/3d/elaris-town/farm.glb' },
  'verdant-stockyards': { area: '1,0', url: '/assets/3d/elaris-town/verdant-stockyards.glb' },
  'verdant-feed-barn': { area: '1,0', url: '/assets/3d/elaris-town/verdant-feed-barn.glb' },
  market: { area: '0,0', url: '/assets/3d/elaris-town/market.glb' },
  tavern: { area: '0,0', url: '/assets/3d/elaris-town/tavern.glb' },
  weaponsmith: { area: '0,0', url: '/assets/3d/elaris-town/weaponsmith.glb' },
  church: { area: '0,0', url: '/assets/3d/elaris-town/church.glb' },
  'magic-shop': { area: '0,0', url: '/assets/3d/elaris-town/magic-shop.glb' },
  armoury: { area: '0,0', url: '/assets/3d/elaris-town/armoury.glb' },
  arena: { area: '0,0', url: '/assets/3d/elaris-town/arena.glb' },
} as const;
export type ShopModelId = keyof typeof SHOP_MODELS;
export type ShopState = 'whole' | 'ruined' | 'rebuilt';
export const SHOP_PARTS = ['whole', 'far', 'ruin', 'ruin-far', 'mended'] as const;
type ShopPart = (typeof SHOP_PARTS)[number];

const SHEET = { map: '/assets/3d/elaris-town/sheet-colour.webp', normalMap: '/assets/3d/elaris-town/sheet-normal.webp' } as const;
/** Tiles from the building's middle at which its joinery stops being worth drawing. */
const FAR_TILES = 34;
/** Rows of the sheet holding lamp glass and leaded windows (town_kit.STRIPS), which shine by themselves. */
export const GLOW_ROWS = [994 / 1536, 1120 / 1536] as const;

/**
 * The homes, stalls and tables between the shops (street.py): two models, each holding every lot of a row where it
 * stands around `middle`, so a row is one draw. They stand or fall with one shop.
 */
export const STREET_SETS = {
  homes: { district: 'tavern', middle: { x: 82, z: 98 }, lots: [{ x: 82, z: 103 }, { x: 90, z: 102 }, { x: 74.5, z: 91 }] },
  stalls: { district: 'market', middle: { x: 95, z: 89 }, lots: [{ x: 90.5, z: 89 }, { x: 95.5, z: 89 }, { x: 99.5, z: 89 }] },
} as const satisfies Record<string, { district: TownBuildingId; middle: Spot; lots: readonly Spot[] }>;
export type StreetSetId = keyof typeof STREET_SETS;
export const STREET_URL = '/assets/3d/elaris-town/street.glb';
type Spot = { readonly x: number; readonly z: number };

type TownAsset = ShopModelId | 'street' | 'windmill';
const shapes = new Map<TownAsset, THREE.Group>();
let surface: THREE.MeshStandardMaterial | null = null;
let sheet: Promise<void> | null = null;
const loading = new Map<TownAsset, Promise<void>>();
const thinned = new Map<string, THREE.BufferGeometry>();

function loadSheet(): Promise<void> {
  sheet ??= (async () => {
    const images = new THREE.TextureLoader();
    const [map, normalMap] = await Promise.all([images.loadAsync(SHEET.map), images.loadAsync(SHEET.normalMap)]);
    map.colorSpace = THREE.SRGBColorSpace;
    for (const texture of [map, normalMap]) {
      texture.flipY = false; texture.wrapS = THREE.RepeatWrapping; texture.anisotropy = 4;
    }
    surface = new THREE.MeshStandardMaterial({ name: 'elaris-town', map, normalMap, vertexColors: true, roughness: .88, metalness: 0 });
  })();
  return sheet;
}

/** One area's shops. Never rejects: a shop whose files are missing keeps its kit-built walls. */
export async function loadShopModels(area = '0,0'): Promise<void> {
  const files: (readonly [TownAsset, string])[] = (Object.keys(SHOP_MODELS) as ShopModelId[])
    .filter((id) => SHOP_MODELS[id].area === area).map((id) => [id, SHOP_MODELS[id].url]);
  if (area === '0,0') files.push(['street', STREET_URL]);
  await Promise.all(files.map(([id, url]) => loadTownAsset(id, url)));
}

function loadTownAsset(id: TownAsset, url: string): Promise<void> {
  let job = loading.get(id);
  if (!job) {
    job = Promise.all([new GLTFLoader().loadAsync(url), loadSheet()])
      .then(([model]) => { shapes.set(id, model.scene); })
      .catch((error: unknown) => {
        console.warn(`The Blender ${id} did not load; using the kit-built one.`, error);
        loading.delete(id); if (!surface) sheet = null;
      });
    loading.set(id, job);
  }
  return job;
}

export const loadWindmill = () => loadTownAsset('windmill', '/assets/3d/elaris-town/verdant-windmill.glb');

/** Both levels include the sails. The repair animates them in the same draw. */
export function windmillModel(source = shapes.get('windmill'), from = surface): THREE.LOD | null {
  if (!source || !from) return null;
  const near = source.getObjectByName('mill'), far = source.getObjectByName('mill-far');
  if (!(near instanceof THREE.Mesh) || !(far instanceof THREE.Mesh)) return null;
  const material = shine(from.clone()), lod = new THREE.LOD();
  material.clippingPlanes = [new THREE.Plane(new THREE.Vector3(0, -1, 0), 1e4)];
  for (const shape of [near, far]) {
    const mesh = sharedMesh(shape.name, shape, material);
    mesh.castShadow = false;
    lod.addLevel(mesh, shape === near ? 0 : 22, shape === near ? 0 : .08);
  }
  lod.addLevel(new THREE.Group(), 65, .04);
  return lod;
}

/**
 * Lamp and window glass keep their own light after dark: no lights, no extra texture. Clones drop this hook, so
 * every copy asks for it. `lampsLit` puts one building's glass out without another shader.
 */
function shine(material: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  const lampsLit = { value: 1 };
  material.userData.lampsLit = lampsLit;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.lampsLit = lampsLit;
    shader.fragmentShader = `uniform float lampsLit;\n${shader.fragmentShader}`.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      #ifdef USE_MAP
        totalEmissiveRadiance += diffuseColor.rgb * (step(${GLOW_ROWS[0].toFixed(5)}, vMapUv.y) * step(vMapUv.y, ${GLOW_ROWS[1].toFixed(5)}) * .85 * lampsLit);
      #endif`);
  };
  material.customProgramCacheKey = () => 'elaris-town-shine';
  return material;
}

/** Free the GPU copies; they upload again if a new renderer draws them. */
export function disposeShopModels(): void {
  for (const scene of shapes.values()) scene.traverse((child) => { if (child instanceof THREE.Mesh) child.geometry.dispose(); });
  for (const geometry of thinned.values()) geometry.dispose();
  thinned.clear();
  surface?.map?.dispose(); surface?.normalMap?.dispose(); surface?.dispose();
}

/** The model a building uses: two halls of one trade in one region are still two places. */
export function shopModelId(building: TownBuildingDefinition): ShopModelId {
  return (building.civicId ?? `${building.id}@${building.areaKey}`) as ShopModelId;
}

/** Whether this building has a Blender model to wait for. */
export function hasShopModel(building: TownBuildingDefinition): boolean {
  const id = shopModelId(building);
  // Compare one hall while keeping the other buildings in its region identical.
  return id in SHOP_MODELS && shopModelsShown() &&
    !(import.meta.env.DEV && typeof location !== 'undefined' && new URLSearchParams(location.search).get('kitShop') === id);
}

export const isShopModelReady = (building: TownBuildingDefinition): boolean => shapes.has(shopModelId(building));
export const isStreetModelReady = (): boolean => shapes.has('street');

const shopModelsShown = (): boolean =>
  // `?shopModels=0` shows the kit-built town, to compare them in a dev build.
  !(import.meta.env.DEV && typeof location !== 'undefined' && location.search.includes('shopModels=0'));

function sharedMesh(name: string, shape: THREE.Mesh, material: THREE.Material, geometry = shape.geometry): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.scale.copy(shape.scale); // positions are stored as fractions of the model's size
  mesh.name = name; mesh.castShadow = mesh.receiveShadow = true;
  mesh.userData.sharedModelGeometry = mesh.userData.sharedModelTextures = true;
  return mesh;
}

/** One part without the lots a player built over in an old save: the same points, fewer triangles. */
function withoutLots(set: StreetSetId, shape: THREE.Mesh, gone: readonly number[]): THREE.BufferGeometry {
  const key = `${shape.name}:${gone.join()}`, made = thinned.get(key);
  if (made) return made;
  const { lots, middle } = STREET_SETS[set], from = shape.geometry, index = from.index!, at = from.attributes.position!, kept: number[] = [];
  for (let i = 0; i < index.count; i += 3) {
    const corners = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    const x = middle.x + corners.reduce((sum, c) => sum + at.getX(c), 0) / 3 * shape.scale.x;
    const z = middle.z + corners.reduce((sum, c) => sum + at.getZ(c), 0) / 3 * shape.scale.z;
    const far = lots.map((lot) => (lot.x - x) ** 2 + (lot.z - z) ** 2);
    if (!gone.includes(far.indexOf(Math.min(...far)))) kept.push(...corners);
  }
  const geometry = new THREE.BufferGeometry();
  for (const [name, attribute] of Object.entries(from.attributes)) geometry.setAttribute(name, attribute);
  geometry.setIndex(kept);
  thinned.set(key, geometry);
  return geometry;
}

function streetSurface(from: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  const material = shine(from.clone());
  // Share the shop shader without clipping the independent street props.
  material.clippingPlanes = [new THREE.Plane(new THREE.Vector3(0, -1, 0), 1e4)];
  material.transparent = true; material.forceSinglePass = true;
  return material;
}

/** Packed alongside the smithy, independent of its damage and restoration. */
export function publicBenchModel(source: THREE.Group | undefined = shapes.get('weaponsmith'),
  from: THREE.MeshStandardMaterial | null = surface): THREE.Mesh | null {
  const shape = source?.getObjectByName('bench');
  if (!(shape instanceof THREE.Mesh) || !from || !shopModelsShown()) return null;
  return sharedMesh('weaponsmith.bench', shape, streetSurface(from));
}

/** One row of street things in place, leaving out the lots at `gone`, or null before it has loaded. */
export function streetModel(set: StreetSetId, ruined: boolean, gone: readonly number[] = [], source: THREE.Group | undefined = shapes.get('street'),
  from: THREE.MeshStandardMaterial | null = surface): THREE.LOD | null {
  if (!source || !from || !shopModelsShown()) return null;
  const material = streetSurface(from), root = new THREE.LOD(), { middle } = STREET_SETS[set];
  for (const [name, distance] of [[ruined ? `${set}-ruin` : set, 0], [ruined ? `${set}-ruin-far` : `${set}-far`, FAR_TILES]] as const) {
    const shape = source.getObjectByName(name) as THREE.Mesh;
    root.addLevel(sharedMesh(`street.${name}`, shape, material, gone.length ? withoutLots(set, shape, gone) : shape.geometry), distance, distance ? .06 : 0);
  }
  root.name = `elaris.street.${set}`;
  root.position.set(middle.x, 0, middle.z);
  return root;
}

/** The shop in one state of its life, with its street front toward +z, or null before it has loaded. */
export function shopModel(id: ShopModelId, state: ShopState, source: THREE.Group | undefined = shapes.get(id),
  from: THREE.MeshStandardMaterial | null = surface): { root: THREE.Group; material: THREE.MeshStandardMaterial } | null {
  if (!source || !from) return null;
  // Its own copy: each building is cut open and faded by itself.
  const material = shine(from.clone()), root = new THREE.Group();
  root.name = `shop-model.${id}.${state}`;
  const part = (name: ShopPart): THREE.Mesh => {
    const shape = source.getObjectByName(name) as THREE.Mesh | undefined;
    if (!shape) throw new Error(`${id} model has no ${name} part`);
    return sharedMesh(`${id}.${name}`, shape, material);
  };
  const detail = new THREE.LOD(), near = new THREE.Group();
  near.add(part(state === 'ruined' ? 'ruin' : 'whole'));
  if (state === 'rebuilt') { const mended = part('mended'); mended.castShadow = false; near.add(mended); }
  detail.addLevel(near, 0);
  detail.addLevel(part(state === 'ruined' ? 'ruin-far' : 'far'), FAR_TILES, .06);
  root.add(detail);
  return { root, material };
}
