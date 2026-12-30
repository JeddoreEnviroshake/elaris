import * as THREE from 'three';

/**
 * Scenery batches that look alike share one material for the session, so the
 * renderer sets each material up once per frame rather than once per batch.
 * On 2026-12-19 only 75 of the 269 materials drawn on a road were distinct,
 * and per-draw material setup was 40% of the main render.
 *
 * A shared material outlives every mesh that uses it: releasing a batch must
 * not dispose it (that would also throw away its compiled program), so its
 * `dispose` does nothing. Never share a material that some code changes for
 * one object only (fades, clipping, per-building tints).
 */
export function shareMaterial<T extends THREE.Material>(material: T): T {
  material.userData.sharedMaterial = true;
  material.dispose = () => {};
  return material;
}

/** Really dispose a shared material, when its owner is torn down for good. */
export function disposeSharedMaterial(material: THREE.Material): void {
  THREE.Material.prototype.dispose.call(material);
}
