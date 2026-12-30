import * as THREE from 'three';

/** Three's record of one shader program; `usedTimes` counts the materials that hold it. */
type CountedProgram = THREE.WebGLProgram & { usedTimes: number };

/** More than the whole game needs; a guard so a runaway key can't hold memory forever. */
const MAX_KEPT_PROGRAMS = 500;
const kept = new WeakMap<object, WeakSet<object>>();

/**
 * Hold every shader program the renderer has, so none is freed with the area
 * that used it. Three drops a program with its last material: leaving Elaris
 * freed the town's, and flying back linked all of them again.
 */
export function keepPrograms(renderer: THREE.WebGLRenderer): void {
  const programs = renderer.info?.programs as CountedProgram[] | null | undefined;
  if (!programs || programs.length > MAX_KEPT_PROGRAMS) return;
  // A lost and restored context starts a new list, whose programs are held afresh.
  let held = kept.get(programs);
  if (!held) kept.set(programs, held = new WeakSet());
  for (const program of programs) {
    if (held.has(program)) continue;
    held.add(program);
    program.usedTimes++;
  }
}

/** Bytes a texture's top level takes on the graphics card. */
export function textureBytes(texture: THREE.Texture): number {
  const image = texture.image as { width?: number; height?: number } | null | undefined;
  return (image?.width ?? 0) * (image?.height ?? 0) * 4;
}

export function geometryBytes(geometry: THREE.BufferGeometry): number {
  let bytes = geometry.index?.array.byteLength ?? 0;
  for (const attribute of Object.values(geometry.attributes)) bytes += attribute.array.byteLength;
  return bytes;
}

/**
 * Sends geometry to the graphics card without showing it. Three uploads a
 * shape the first time it is drawn, so a neighbour appearing whole sent
 * hundreds at once and froze a phone. Each is drawn into a single pixel that
 * nothing reads instead, a few per frame.
 */
export class GeometryUploader {
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.Camera();
  private readonly material = new THREE.MeshBasicMaterial();
  private readonly target = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
  private readonly noInstances = new THREE.InstancedBufferAttribute(new Float32Array(0), 16);
  private readonly sent = new WeakSet<THREE.BufferGeometry>();

  /** The visible shapes under `root` not sent yet, instanced ones included. */
  pending(root: THREE.Object3D): THREE.Mesh[] {
    const found: THREE.Mesh[] = [];
    root.traverseVisible((child) => {
      if (!(child instanceof THREE.Mesh) || !child.geometry.attributes.position) return;
      if (child instanceof THREE.InstancedMesh || !this.sent.has(child.geometry)) found.push(child);
    });
    return found;
  }

  upload(renderer: THREE.WebGLRenderer, meshes: readonly THREE.Mesh[]): void {
    if (!meshes.length) return;
    for (const mesh of meshes) {
      this.sent.add(mesh.geometry);
      let proxy: THREE.Mesh;
      if (mesh instanceof THREE.InstancedMesh) {
        // No instances to draw, but its own buffers still go up.
        const copy = new THREE.InstancedMesh(mesh.geometry, this.material, 0);
        copy.instanceMatrix = mesh.instanceMatrix; copy.instanceColor = mesh.instanceColor;
        proxy = copy;
      } else proxy = new THREE.Mesh(mesh.geometry, this.material);
      proxy.frustumCulled = false;
      this.scene.add(proxy);
    }
    const previous = renderer.getRenderTarget();
    renderer.setRenderTarget(this.target);
    try { renderer.render(this.scene, this.camera); }
    finally {
      renderer.setRenderTarget(previous);
      // Three keeps a drawing record per instanced mesh on its geometry, and plant
      // geometry is shared and never disposed: free the stand-in's record here.
      // Its buffers belong to the real mesh, so hand them back first.
      for (const proxy of this.scene.children) {
        if (!(proxy instanceof THREE.InstancedMesh)) continue;
        proxy.instanceMatrix = this.noInstances; proxy.instanceColor = null;
        proxy.dispose();
      }
      this.scene.clear();
    }
  }

  dispose(): void { this.material.dispose(); this.target.dispose(); }
}
