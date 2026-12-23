import * as THREE from 'three';

/** Clip counts to compile for, and the frame each renderer was last set up on. */
const primed = new WeakMap<THREE.WebGLRenderer, { frame: number; planes: number }>();
const nothing = new THREE.Scene(), nowhere = new THREE.Camera();

/**
 * The number of clipping planes is part of a shader program, but three only
 * works it out while drawing: compile() reuses whatever the last draw left
 * behind. Drawing nothing with that many planes leaves the right number.
 */
function primeClipping(renderer: THREE.WebGLRenderer, planes: number): void {
  const last = primed.get(renderer), frame = renderer.info?.render.frame;
  if (last && last.frame === frame && last.planes === planes) return;
  const { clippingPlanes, autoClear } = renderer;
  renderer.clippingPlanes = Array.from({ length: planes }, () => new THREE.Plane());
  renderer.autoClear = false;
  try { renderer.render(nothing, nowhere); }
  finally { renderer.clippingPlanes = clippingPlanes; renderer.autoClear = autoClear; }
  if (renderer.info) primed.set(renderer, { frame: renderer.info.render.frame, planes });
}

/**
 * compileAsync, once per clip count. Town buildings are cut by a plane so
 * they can rise; compiled in one go, either they or everything else got a
 * program nothing draws, and the first real frame built the right ones while
 * the game stood still. `shadows`: the shadow pass never clips.
 */
export function compileClipped(renderer: THREE.WebGLRenderer, root: THREE.Object3D, camera: THREE.Camera,
  targetScene: THREE.Scene | null = null, shadows = false): Promise<unknown> {
  const planesOf = (material: THREE.Material): number => shadows ? 0 : material.clippingPlanes?.length ?? 0;
  const owners: { object: THREE.Mesh; material: THREE.Material | THREE.Material[] }[] = [];
  const counts = new Set<number>();
  root.traverse((child) => {
    const object = child as THREE.Mesh, { material } = object;
    if (!material) return;
    owners.push({ object, material });
    for (const one of Array.isArray(material) ? material : [material]) counts.add(planesOf(one));
  });
  if (counts.size < 2) {
    primeClipping(renderer, [...counts][0] ?? 0);
    return renderer.compileAsync(root, camera, targetScene);
  }
  // compile() reads the materials before it returns, so hiding the other
  // group from it never outlives this call.
  const waits: Promise<unknown>[] = [];
  try {
    for (const planes of counts) {
      for (const { object, material } of owners) {
        const kept = (Array.isArray(material) ? material : [material]).filter((one) => planesOf(one) === planes);
        object.material = (Array.isArray(material) ? kept : kept[0]) as THREE.Material;
      }
      primeClipping(renderer, planes);
      waits.push(renderer.compileAsync(root, camera, targetScene));
    }
  } finally { for (const { object, material } of owners) object.material = material; }
  return Promise.all(waits);
}
