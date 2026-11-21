import * as THREE from 'three';

/**
 * three.js bakes the number of point lights into every shader program, so
 * any change in how many are in the scene recompiles every material. Area
 * changes did exactly that (Elaris has 9, Verdant Reach 3, Sylvaren 4), and
 * the recompiles cost 1–3 s of blocked frames on every first visit.
 *
 * Scenery therefore never adds real lights. It creates a `worldLight()`: a
 * PointLight that stays hidden and only describes a light. Each frame the
 * pool copies the nearest visible descriptions onto a fixed set of real
 * lights; spare pool lights sit dark at intensity 0. The scene's light count
 * never changes, so no light ever triggers a recompile.
 */
const descriptors = new Set<THREE.PointLight>();

/** A light for scenery: lights the world through the pool, never on its own. */
export function worldLight(color: THREE.ColorRepresentation, intensity: number, distance: number, decay = 2): THREE.PointLight {
  const light = new THREE.PointLight(color, intensity, distance, decay);
  light.visible = false;
  light.userData.pooledLight = true;
  descriptors.add(light);
  return light;
}

/** Hidden descriptors detached this long are forgotten (their scenery was disposed). */
const DETACHED_FRAMES_BEFORE_FORGET = 600;

export class PointLightPool {
  readonly lights: THREE.PointLight[] = [];
  private readonly detachedFrames = new Map<THREE.PointLight, number>();
  private readonly position = new THREE.Vector3();
  private readonly candidates: { light: THREE.PointLight; distance: number; x: number; y: number; z: number }[] = [];

  constructor(scene: THREE.Scene, size: number) {
    for (let index = 0; index < size; index++) {
      const light = new THREE.PointLight(0xffffff, 0, 1, 2);
      light.name = `point-light-pool.${index}`;
      // Pool lights stand in for scenery lights, which performance mode drops.
      this.lights.push(light);
      scene.add(light);
    }
  }

  /** Assign the nearest live descriptions to the pool. Call once per frame, before rendering. */
  update(scene: THREE.Scene, focus: { x: number; z: number }): void {
    this.candidates.length = 0;
    for (const light of descriptors) {
      if (!attachedAndShown(light, scene)) {
        const frames = (this.detachedFrames.get(light) ?? 0) + 1;
        if (frames > DETACHED_FRAMES_BEFORE_FORGET) { descriptors.delete(light); this.detachedFrames.delete(light); }
        else this.detachedFrames.set(light, frames);
        continue;
      }
      this.detachedFrames.delete(light);
      // Toggle a descriptor with intensity or `userData.lit`, never `visible`.
      if (light.intensity <= 0 || light.userData.lit === false) continue;
      light.getWorldPosition(this.position);
      const distance = (this.position.x - focus.x) ** 2 + (this.position.z - focus.z) ** 2;
      this.candidates.push({ light, distance, x: this.position.x, y: this.position.y, z: this.position.z });
    }
    this.candidates.sort((a, b) => a.distance - b.distance);
    this.lights.forEach((target, index) => {
      const source = this.candidates[index];
      if (!source) { target.intensity = 0; return; }
      target.position.set(source.x, source.y, source.z);
      target.color.copy(source.light.color);
      target.intensity = source.light.intensity;
      target.distance = source.light.distance;
      target.decay = source.light.decay;
    });
  }

  /** How many descriptions are currently competing for the pool (diagnostics). */
  get liveDescriptors(): number { return this.candidates.length; }
}

function attachedAndShown(light: THREE.Object3D, scene: THREE.Scene): boolean {
  // The descriptor itself is always hidden; its ancestors decide whether it shines.
  let node = light.parent;
  while (node) {
    if (node === scene) return true;
    if (!node.visible) return false;
    node = node.parent;
  }
  return false;
}
