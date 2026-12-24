import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { TownBuildingDefinition } from '../content/townBuildings';

/**
 * Elaris buildings modelled in Blender (assets-src/blender/town_kit.py). A
 * whole building is one mesh on one material: its shade, paint and dirt are
 * baked into vertex colours over one sheet of oak, lime, stone, tile and
 * cloth that every shop shares, so another shop costs only its shape.
 * Keyed by place (`shopModelId`), since a region's armoury need not look like
 * Elaris's; an area's models load when something first builds that area.
 */
export const SHOP_MODELS = {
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

const shapes = new Map<ShopModelId, THREE.Group>();
let surface: THREE.MeshStandardMaterial | null = null;
let sheet: Promise<void> | null = null;
const loading = new Map<ShopModelId, Promise<void>>();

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
  await Promise.all((Object.keys(SHOP_MODELS) as ShopModelId[]).filter((id) => SHOP_MODELS[id].area === area).map((id) => {
    let job = loading.get(id);
    if (!job) {
      job = Promise.all([new GLTFLoader().loadAsync(SHOP_MODELS[id].url), loadSheet()])
        .then(([model]) => { shapes.set(id, model.scene); })
        .catch((error: unknown) => {
          console.warn(`The Blender ${id} did not load; using the kit-built one.`, error);
          loading.delete(id); if (!surface) sheet = null;
        });
      loading.set(id, job);
    }
    return job;
  }));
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
  surface?.map?.dispose(); surface?.normalMap?.dispose(); surface?.dispose();
}

/** The model a building uses: two halls of one trade in one region are still two places. */
export function shopModelId(building: TownBuildingDefinition): ShopModelId {
  return (building.civicId ?? `${building.id}@${building.areaKey}`) as ShopModelId;
}

/** Whether this building has a Blender model to wait for. */
export function hasShopModel(building: TownBuildingDefinition): boolean {
  return shopModelId(building) in SHOP_MODELS
    // `?shopModels=0` shows the kit-built shop, to compare them in a dev build.
    && !(import.meta.env.DEV && typeof location !== 'undefined' && location.search.includes('shopModels=0'));
}

export const isShopModelReady = (building: TownBuildingDefinition): boolean => shapes.has(shopModelId(building));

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
    const mesh = new THREE.Mesh(shape.geometry, material);
    mesh.scale.copy(shape.scale); // positions are stored as fractions of the model's size
    mesh.name = `${id}.${name}`; mesh.castShadow = mesh.receiveShadow = true;
    mesh.userData.sharedModelGeometry = mesh.userData.sharedModelTextures = true;
    return mesh;
  };
  const detail = new THREE.LOD(), near = new THREE.Group();
  near.add(part(state === 'ruined' ? 'ruin' : 'whole'));
  if (state === 'rebuilt') { const mended = part('mended'); mended.castShadow = false; near.add(mended); }
  detail.addLevel(near, 0);
  detail.addLevel(part(state === 'ruined' ? 'ruin-far' : 'far'), FAR_TILES, .06);
  root.add(detail);
  return { root, material };
}
