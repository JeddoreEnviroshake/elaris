import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

/**
 * Still props modelled and baked in Blender (assets-src/blender/prop_kit.py).
 * One material and map set per file; each named part is one mesh, one draw.
 */
export const PROP_MODELS = {
  'supply-cart': '/assets/3d/elaris-props/supply-cart.glb',
  'globe-key': '/assets/3d/elaris-props/globe-key.glb',
} as const;
export type PropModelId = keyof typeof PROP_MODELS;

const templates = new Map<PropModelId, THREE.Group>();

/** Never rejects: a prop whose file is missing keeps its code-built stand-in. */
export async function loadPropModels(): Promise<void> {
  await Promise.all((Object.keys(PROP_MODELS) as PropModelId[]).map(async (id) => {
    if (templates.has(id)) return;
    try { templates.set(id, (await new GLTFLoader().loadAsync(PROP_MODELS[id])).scene); }
    catch (error) { console.warn(`The ${id} model did not load; using the simple one.`, error); }
  }));
}

/** Free the GPU copies; they upload again if a new renderer draws them. */
export function disposePropModels(): void {
  for (const scene of templates.values()) scene.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    child.geometry.dispose();
    const material = child.material as THREE.MeshStandardMaterial;
    for (const map of [material.map, material.normalMap, material.emissiveMap]) map?.dispose();
    material.dispose();
  });
}

/** The named parts as fresh meshes that share the model's geometry and maps, or null before it has loaded. */
export function propParts(id: PropModelId, parts: readonly string[], source: THREE.Group | undefined = templates.get(id)): THREE.Mesh[] | null {
  // `?propModels=0` shows the stand-ins, to compare them in a dev build.
  if (!source || (import.meta.env.DEV && typeof location !== 'undefined' && location.search.includes('propModels=0'))) return null;
  const material = ((source.children.find((child) => child instanceof THREE.Mesh) as THREE.Mesh).material as THREE.MeshStandardMaterial).clone();
  return parts.map((part) => {
    const from = source.getObjectByName(part) as THREE.Mesh | undefined;
    if (!from) throw new Error(`${id} model has no ${part} part`);
    const mesh = new THREE.Mesh(from.geometry, material);
    mesh.name = `${id}.${part}`;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.userData.sharedModelGeometry = mesh.userData.sharedModelTextures = true;
    return mesh;
  });
}
