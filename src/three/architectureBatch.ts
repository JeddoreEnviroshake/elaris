import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { bakeMasonry } from './bakedMasonry';

/** Bake only rigid imported shell modules. Hinges, room furniture and actors
 * stay outside this group and keep their independent transforms/lifetimes. */
export function batchArchitecture(root: THREE.Group, eaves?: number): THREE.Material[] {
  root.updateWorldMatrix(true, true);
  const inverse = root.matrixWorld.clone().invert();
  const batches = new Map<string, { material: THREE.MeshStandardMaterial; parts: THREE.BufferGeometry[];
    castShadow: boolean; receiveShadow: boolean }>();
  const meshes: THREE.Mesh[] = [];
  root.traverse(object => {
    if (!(object instanceof THREE.Mesh) || !(object.material instanceof THREE.MeshStandardMaterial)
      || !object.userData.sharedModelGeometry) return;
    meshes.push(object);
    const material = object.material;
    const maps = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaMap'] as const;
    const key = JSON.stringify([material.name, material.color.toArray(), material.emissive.toArray(),
      material.emissiveIntensity, material.roughness, material.metalness, material.normalScale.toArray(),
      material.side, material.alphaTest, material.transparent, material.opacity, material.vertexColors,
      material.customProgramCacheKey(), maps.map(key => material[key]?.uuid),
      object.castShadow, object.receiveShadow, Object.keys(object.geometry.attributes).sort()]);
    let batch = batches.get(key);
    if (!batch) {
      batch = { material, parts: [], castShadow: object.castShadow, receiveShadow: object.receiveShadow };
      batches.set(key, batch);
    }
    const local = new THREE.Matrix4().multiplyMatrices(inverse, object.matrixWorld);
    const instances = object instanceof THREE.InstancedMesh ? object.count : 1;
    const instance = new THREE.Matrix4(), transform = new THREE.Matrix4();
    for (let i = 0; i < instances; i++) {
      if (object instanceof THREE.InstancedMesh) { object.getMatrixAt(i, instance); transform.multiplyMatrices(local, instance); }
      else transform.copy(local);
      const geometry = object.geometry.index ? object.geometry.toNonIndexed() : object.geometry.clone();
      geometry.applyMatrix4(transform);
      // A mirrored module must retain its outward-facing winding after baking.
      if (transform.determinant() < 0) for (const attribute of Object.values(geometry.attributes) as THREE.BufferAttribute[]) {
        for (let vertex = 0; vertex < attribute.count; vertex += 3) for (let component = 0; component < attribute.itemSize; component++) {
          const a = attribute.getComponent(vertex + 1, component);
          attribute.setComponent(vertex + 1, component, attribute.getComponent(vertex + 2, component));
          attribute.setComponent(vertex + 2, component, a);
        }
      }
      batch.parts.push(geometry);
    }
  });
  const retained = new Set<THREE.Material>();
  for (const { material, parts, castShadow, receiveShadow } of batches.values()) {
    const geometry = mergeGeometries(parts, false);
    for (const part of parts) part.dispose();
    if (!geometry) throw new Error('Incompatible architecture attributes');
    bakeMasonry(geometry, material, eaves);
    geometry.computeBoundingSphere(); geometry.computeBoundingBox();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = `architecture.batch.${material.name}`;
    mesh.userData.sharedModelTextures = true;
    mesh.castShadow = castShadow; mesh.receiveShadow = receiveShadow;
    mesh.updateMatrix(); mesh.matrixAutoUpdate = false;
    root.add(mesh); retained.add(material);
  }
  for (const mesh of meshes) {
    mesh.removeFromParent();
    if (mesh instanceof THREE.InstancedMesh) mesh.dispose();
    if (!retained.has(mesh.material as THREE.Material)) (mesh.material as THREE.Material).dispose();
  }
  return [...retained];
}
