import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { TownBuildingDefinition } from '../content/townBuildings';

/**
 * Elaris buildings modelled in Blender (assets-src/blender/town_kit.py). A
 * whole building is one mesh on one material: its shade, paint and dirt are
 * baked into vertex colours over one sheet of oak, lime, stone, tile and
 * cloth that every shop shares, so another shop costs only its shape.
 */
export const SHOP_MODELS = { market: '/assets/3d/elaris-town/market.glb' } as const;
export type ShopModelId = keyof typeof SHOP_MODELS;
export type ShopState = 'whole' | 'ruined' | 'rebuilt';
export const SHOP_PARTS = ['whole', 'far', 'ruin', 'ruin-far', 'mended'] as const;
type ShopPart = (typeof SHOP_PARTS)[number];

const SHEET = { map: '/assets/3d/elaris-town/sheet-colour.webp', normalMap: '/assets/3d/elaris-town/sheet-normal.webp' } as const;
/** Tiles from the building's middle at which its joinery stops being worth drawing. */
const FAR_TILES = 34;

const shapes = new Map<ShopModelId, THREE.Group>();
let surface: THREE.MeshStandardMaterial | null = null;
let loading: Promise<void> | null = null;

/** Never rejects: a shop whose files are missing keeps its kit-built walls. */
export function loadShopModels(): Promise<void> {
  loading ??= (async () => {
    try {
      const images = new THREE.TextureLoader(), models = new GLTFLoader();
      const [map, normalMap, ...scenes] = await Promise.all([images.loadAsync(SHEET.map), images.loadAsync(SHEET.normalMap),
        ...Object.values(SHOP_MODELS).map((url) => models.loadAsync(url))]);
      map.colorSpace = THREE.SRGBColorSpace;
      for (const texture of [map, normalMap]) {
        texture.flipY = false; texture.wrapS = THREE.RepeatWrapping; texture.anisotropy = 4;
      }
      surface = new THREE.MeshStandardMaterial({ name: 'elaris-town', map, normalMap, vertexColors: true, roughness: .88, metalness: 0 });
      (Object.keys(SHOP_MODELS) as ShopModelId[]).forEach((id, i) => shapes.set(id, scenes[i]!.scene));
    } catch (error) {
      console.warn('The Blender shops did not load; using the kit-built ones.', error);
      loading = null;
    }
  })();
  return loading;
}

/** Free the GPU copies; they upload again if a new renderer draws them. */
export function disposeShopModels(): void {
  for (const scene of shapes.values()) scene.traverse((child) => { if (child instanceof THREE.Mesh) child.geometry.dispose(); });
  surface?.map?.dispose(); surface?.normalMap?.dispose(); surface?.dispose();
}

/** Whether this building has a Blender model to wait for. */
export function hasShopModel(building: TownBuildingDefinition): boolean {
  return building.areaKey === '0,0' && building.id in SHOP_MODELS
    // `?shopModels=0` shows the kit-built shop, to compare them in a dev build.
    && !(import.meta.env.DEV && typeof location !== 'undefined' && location.search.includes('shopModels=0'));
}

export const isShopModelReady = (id: string): boolean => shapes.has(id as ShopModelId);

/** The shop in one state of its life, with its street front toward +z, or null before it has loaded. */
export function shopModel(id: ShopModelId, state: ShopState, source: THREE.Group | undefined = shapes.get(id),
  from: THREE.MeshStandardMaterial | null = surface): { root: THREE.Group; material: THREE.MeshStandardMaterial } | null {
  if (!source || !from) return null;
  // Its own copy: each building is cut open and faded by itself.
  const material = from.clone(), root = new THREE.Group();
  root.name = `shop-model.${id}.${state}`;
  const part = (name: ShopPart): THREE.Mesh => {
    const shape = source.getObjectByName(name) as THREE.Mesh | undefined;
    if (!shape) throw new Error(`${id} model has no ${name} part`);
    const mesh = new THREE.Mesh(shape.geometry, material);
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
