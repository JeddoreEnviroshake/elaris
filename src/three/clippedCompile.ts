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

/** Three's record of one shader program; its published types leave out isReady. */
type Program = THREE.WebGLProgram & { isReady(): boolean | null };

/** Materials whose programs are still linking, and whether they were disposed meanwhile. */
const linking = new Map<THREE.Material, { waits: number; disposed: boolean; own: (() => void) | undefined }>();

/** Put off `material`'s disposal until every compile that covers it has linked. */
function hold(material: THREE.Material): void {
  const held = linking.get(material);
  if (held) { held.waits++; return; }
  // Shared materials already have a dispose of their own, which does nothing.
  const entry = { waits: 1, disposed: false, own: Object.hasOwn(material, 'dispose') ? material.dispose : undefined };
  linking.set(material, entry);
  material.dispose = () => { entry.disposed = true; };
}

function release(material: THREE.Material): void {
  const entry = linking.get(material)!;
  if (--entry.waits) return;
  linking.delete(material);
  if (entry.own) material.dispose = entry.own;
  else delete (material as Partial<THREE.Material>).dispose; // Uncovers the class's.
  if (entry.disposed) material.dispose();
}

/**
 * Three's compileAsync, for a world that drops things while they compile: a
 * neighbour built ahead when the player turns to another border, dust that
 * settles, a creature that leaves. Three asks each material for its program
 * at every poll. A disposed one has none, so the poll threw inside its timer
 * and the wait never ended. This waits on the programs themselves. Disposal
 * waits too: freeing a program mid-link is a GL error (1281), and the next
 * area often wants that very program.
 */
function compileLinked(renderer: THREE.WebGLRenderer, root: THREE.Object3D, camera: THREE.Camera,
  targetScene: THREE.Scene | null): Promise<void> {
  const materials = renderer.compile(root, camera, targetScene), waiting = new Set<Program>();
  for (const material of materials) {
    // Every variant: a see-through two-sided material draws its back, then its front.
    const { programs } = renderer.properties.get(material) as { programs?: Map<string, Program> };
    if (programs) for (const program of programs.values()) waiting.add(program);
    hold(material);
  }
  return new Promise((resolve) => {
    const poll = (): void => {
      // Null once the context is lost: that link will never finish.
      for (const program of waiting) if (program.isReady() !== false) waiting.delete(program);
      if (waiting.size) { setTimeout(poll, 10); return; }
      resolve();
      materials.forEach(release);
    };
    poll();
  });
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
    return compileLinked(renderer, root, camera, targetScene);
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
      waits.push(compileLinked(renderer, root, camera, targetScene));
    }
  } finally { for (const { object, material } of owners) object.material = material; }
  return Promise.all(waits);
}
