import * as THREE from 'three';
import type { TemplePartDefinitionOf, TemplePartKind, TemplePartStateOf } from '../../content/templeParts';

/**
 * GREY PLACEHOLDERS for the elemental temples (build order step 4).
 *
 * One file per puzzle-part type. Each draws plain coloured boxes from the
 * part's definition (position, size) and its saved state (the contract in
 * src/content/templeParts.ts and elemental-temples-plan.md) and nothing else.
 * ChatGPT replaces a file's body with real art: keep the exported name and the
 * create/update shape, read the same state fields, and add no rules.
 *
 * Three.js units: 1 unit = 1 tile, x = tile x, z = tile y, y = up.
 */
export interface PartPlaceholder<K extends TemplePartKind> {
  create(def: TemplePartDefinitionOf<K>): THREE.Group;
  update(group: THREE.Group, def: TemplePartDefinitionOf<K>, state: TemplePartStateOf<K>, tick: number, reducedMotion?: boolean): void;
}

const materials = new Map<string, THREE.MeshStandardMaterial>();
export function greyMaterial(color: number, opacity = 1, emissive = 0): THREE.MeshStandardMaterial {
  const key = `${color}:${opacity}:${emissive}`;
  let material = materials.get(key);
  if (!material) {
    material = new THREE.MeshStandardMaterial({ color, roughness: .9, emissive, emissiveIntensity: emissive ? .8 : 0,
      transparent: opacity < 1, opacity, depthWrite: opacity >= 1 });
    // Shared across rebuilds: the renderer's disposal pass must leave it alone.
    material.userData.sharedModelTextures = true;
    materials.set(key, material);
  }
  return material;
}
export function box(w: number, h: number, d: number, color: number, opacity = 1, emissive = 0): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), greyMaterial(color, opacity, emissive));
  mesh.castShadow = opacity >= 1; mesh.receiveShadow = true;
  return mesh;
}
/** A group centred on the part's tiles. */
export function partGroup(def: { id: string; kind: string; x: number; y: number; w?: number; h?: number }): THREE.Group {
  const group = new THREE.Group();
  group.name = `temple.part.${def.kind}.${def.id}`;
  group.position.set(def.x + (def.w ?? 1) / 2, 0, def.y + (def.h ?? 1) / 2);
  return group;
}
export function setColor(mesh: THREE.Object3D | undefined, color: number, emissive = 0, opacity = 1): void {
  if (mesh instanceof THREE.Mesh) mesh.material = greyMaterial(color, opacity, emissive);
}
export const GREY = { dark: 0x3d4140, mid: 0x6f7472, light: 0xa3a8a5, stone: 0x8a8d84 } as const;
