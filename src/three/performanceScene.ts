import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { compileClipped } from './clippedCompile';

interface SceneryBatch {
  children: number;
  groups: { originals: THREE.Mesh[]; mesh: THREE.Mesh }[];
}

/** Render-only simplifications. Original materials, visibility and transforms
 * are restored even if rendering fails; gameplay keeps its authored scene. */
export class PerformanceScene {
  enabled = true;
  private readonly materials = new Map<THREE.MeshStandardMaterial, { version: number; simple: THREE.MeshLambertMaterial; release: () => void }>();
  private readonly scenery = new Map<THREE.Object3D, SceneryBatch>();
  private readonly compiling = new Map<THREE.Material, number>();
  private readonly retired = new Set<THREE.Material>();
  private readonly position = new THREE.Vector3();
  private distant = new WeakSet<THREE.Object3D>();

  /** Shader linking needs the active fog and light types, not the whole
   * playable world. Snapshot once for a batch of detached neighbour pieces. */
  compileLighting(scene: THREE.Scene): THREE.Scene {
    const target = new THREE.Scene();
    target.fog = scene.fog;
    scene.traverseVisible(object => {
      if (!(object instanceof THREE.Light) || object.userData.performanceOptionalLight ||
        (object instanceof THREE.PointLight && !object.userData.performanceEssential)) return;
      // Copies keep their own layer masks without reparenting live lights.
      target.add(object.clone(false));
    });
    return target;
  }

  /** compileAsync submits compilation synchronously, then waits for readiness.
   * Restore immediately so simulation never observes proxy materials while the
   * asynchronous driver work completes, including for initially hidden rooms. */
  prepare(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, root: THREE.Object3D = scene): Promise<void> {
    const originals: { mesh: THREE.Mesh; material: THREE.Material | THREE.Material[] }[] = [];
    const lights: THREE.Object3D[] = [];
    const environment = scene.environment;
    const held = new Set<THREE.Material>();
    const release = (): void => {
      for (const material of held) {
        const count = this.compiling.get(material)! - 1;
        if (count) this.compiling.set(material, count);
        else {
          this.compiling.delete(material);
          if (this.retired.delete(material)) material.dispose();
        }
      }
    };
    try {
      scene.environment = null;
      const hideLight = (object: THREE.Object3D) => {
        if (object.visible && ((object instanceof THREE.PointLight && !object.userData.performanceEssential)
          || object.userData.performanceOptionalLight)) { object.visible = false; lights.push(object); }
      };
      if (root !== scene) scene.traverseVisible(hideLight);
      root.traverse(object => {
        hideLight(object);
        if (!(object instanceof THREE.Mesh)) return;
        const material = object.material; originals.push({ mesh: object, material });
        object.material = Array.isArray(material) ? material.map(m => this.simple(m)) : this.simple(material);
        for (const proxy of Array.isArray(object.material) ? object.material : [object.material]) {
          if (!(proxy instanceof THREE.MeshLambertMaterial) || held.has(proxy)) continue;
          held.add(proxy); this.compiling.set(proxy, (this.compiling.get(proxy) ?? 0) + 1);
        }
      });
      return compileClipped(renderer, root, camera, root === scene ? null : scene).then(() => undefined).finally(release);
    } catch (error) {
      release(); throw error;
    } finally {
      for (const { mesh, material } of originals) mesh.material = material;
      for (const light of lights) light.visible = true;
      scene.environment = environment;
    }
  }

  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, focus: { x: number; z: number }): void {
    if (!this.enabled) { renderer.render(scene, camera); return; }
    const hidden: THREE.Object3D[] = [], shown: THREE.Object3D[] = [];
    // Parallel stacks avoid allocating a record for every visible mesh.
    const changed: THREE.Mesh[] = [], originals: THREE.Mesh['material'][] = [];
    const attached: THREE.Mesh[] = [];
    const environment = scene.environment;
    const automaticMatrices = scene.matrixWorldAutoUpdate;
    scene.updateMatrixWorld();
    scene.matrixWorldAutoUpdate = false;
    scene.environment = null;
    const hide = (object: THREE.Object3D): void => { if (object.visible) { hidden.push(object); object.visible = false; } };
    try {
      scene.traverseVisible(object => {
        if (object.userData.performanceDetail || object.userData.performanceTree) {
          this.position.setFromMatrixPosition(object.matrixWorld);
          const distanceSquared = (this.position.x - focus.x) ** 2 + (this.position.z - focus.z) ** 2;
          // Keep the existing outward budget. On return, move one tile inside
          // the boundary before upgrading so short steps cannot flicker.
          const wasDistant = this.distant.has(object);
          const limit = (object.userData.performanceTree ? 24 : 28) - (wasDistant ? 1 : 0);
          const distant = distanceSquared > limit * limit;
          if (distant !== wasDistant) {
            if (distant) this.distant.add(object);
            else this.distant.delete(object);
          }
          if (distant && object.userData.performanceDetail) { hide(object); return; }
          if (distant && object.userData.performanceTree) {
            for (const child of object.children) {
              if (child.name === 'tree.detail.near') hide(child);
              if (child.name === 'tree.detail.far' && !child.visible) { child.visible = true; shown.push(child); }
            }
          }
        }
        if ((object instanceof THREE.PointLight && !object.userData.performanceEssential)
          || object.userData.performanceOptionalLight) { hide(object); return; }
        if (object.userData.performanceBatch) {
          const batch = this.batch(object);
          for (const group of batch.groups) {
            // Fading/cutaway parts and stateful containers must retain their
            // individual render ordering and independent visibility.
            if (group.originals.some(mesh => !mesh.visible || (mesh.material as THREE.Material).opacity < .999)) continue;
            for (const mesh of group.originals) hide(mesh);
            object.add(group.mesh); group.mesh.updateMatrixWorld(true); attached.push(group.mesh);
          }
        }
        if (!(object instanceof THREE.Mesh)) return;
        const original = object.material;
        const simple = Array.isArray(original) ? original.map(material => this.simple(material)) : this.simple(original);
        if (simple === original) return;
        changed.push(object);
        originals.push(original);
        object.material = simple;
      });
      renderer.render(scene, camera);
    } finally {
      for (let i = 0; i < changed.length; i++) changed[i]!.material = originals[i]!;
      for (const object of hidden) object.visible = true;
      for (const object of shown) object.visible = false;
      for (const mesh of attached) mesh.removeFromParent();
      scene.environment = environment;
      scene.matrixWorldAutoUpdate = automaticMatrices;
    }
  }

  private simple(source: THREE.Material): THREE.Material {
    if (!(source instanceof THREE.MeshStandardMaterial)) return source;
    let cached = this.materials.get(source);
    if (!cached || cached.version !== source.version) {
      if (cached) { source.removeEventListener('dispose', cached.release); this.retire(cached.simple); }
      const simple = new THREE.MeshLambertMaterial();
      // Keep authored atlas, ground-mask, wind and soft-joint shader hooks.
      simple.onBeforeCompile = (shader, renderer) => source.onBeforeCompile(shader, renderer);
      simple.customProgramCacheKey = () => `performance-lambert:${source.customProgramCacheKey()}`;
      simple.map = source.map; simple.alphaMap = source.alphaMap;
      simple.emissiveMap = source.emissiveMap;
      simple.vertexColors = source.vertexColors; simple.side = source.side;
      simple.alphaTest = source.alphaTest; simple.flatShading = source.flatShading;
      simple.alphaHash = source.alphaHash; simple.forceSinglePass = source.forceSinglePass;
      simple.wireframe = source.wireframe; simple.wireframeLinewidth = source.wireframeLinewidth;
      simple.fog = source.fog; simple.toneMapped = source.toneMapped;
      simple.blending = source.blending; simple.polygonOffset = source.polygonOffset;
      simple.polygonOffsetFactor = source.polygonOffsetFactor; simple.polygonOffsetUnits = source.polygonOffsetUnits;
      const release = (): void => { source.removeEventListener('dispose', release); this.retire(simple); this.materials.delete(source); };
      source.addEventListener('dispose', release);
      cached = { version: source.version, simple, release }; this.materials.set(source, cached);
    }
    const simple = cached.simple;
    // These values are animated by doors, interiors, damage and weather.
    simple.color.copy(source.color); simple.emissive.copy(source.emissive);
    simple.emissiveIntensity = source.emissiveIntensity;
    simple.opacity = source.opacity; simple.transparent = source.transparent;
    simple.depthWrite = source.depthWrite; simple.depthTest = source.depthTest;
    simple.colorWrite = source.colorWrite;
    simple.visible = source.visible; simple.forceSinglePass = source.forceSinglePass;
    simple.clippingPlanes = source.clippingPlanes;
    simple.clipIntersection = source.clipIntersection; simple.clipShadows = source.clipShadows;
    return simple;
  }

  /** Three's async compiler polls the material's program later. Retiring a
   * proxy while that poll runs deletes its program and can strand Loading. */
  private retire(material: THREE.Material): void {
    if (this.compiling.has(material)) this.retired.add(material);
    else material.dispose();
  }

  private batch(root: THREE.Object3D): SceneryBatch {
    const cached = this.scenery.get(root);
    if (cached?.children === root.children.length) return cached;
    for (const group of cached?.groups ?? []) group.mesh.geometry.dispose();
    const candidates = new Map<string, THREE.Mesh[]>();
    for (const child of root.children) {
      if (!(child instanceof THREE.Mesh) || child instanceof THREE.InstancedMesh || child instanceof THREE.SkinnedMesh
        || !(child.material instanceof THREE.MeshStandardMaterial) || !child.material.visible || child.geometry.morphAttributes.position
        || child.material.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile) continue;
      const m = child.material;
      const key = JSON.stringify([m.color.toArray(), m.emissive.toArray(), m.emissiveIntensity, m.map?.uuid,
        m.alphaMap?.uuid, m.emissiveMap?.uuid, m.vertexColors, m.side, m.flatShading, m.alphaTest,
        m.transparent, m.opacity, m.depthWrite, m.depthTest, m.blending, m.forceSinglePass,
        m.polygonOffset, m.polygonOffsetFactor, m.polygonOffsetUnits, m.fog, m.toneMapped, m.colorWrite,
        child.renderOrder, child.layers.mask,
        m.clippingPlanes?.map(p => [p.normal.toArray(), p.constant]), m.clipIntersection,
        Object.keys(child.geometry.attributes).sort().map(name => {
          const attr = child.geometry.getAttribute(name); return [name, attr.itemSize, attr.normalized];
        })]);
      const list = candidates.get(key) ?? []; list.push(child); candidates.set(key, list);
    }
    const groups: SceneryBatch['groups'] = [];
    for (const originals of candidates.values()) {
      if (originals.length < 2) continue;
      const parts = originals.map(mesh => {
        mesh.updateMatrix();
        const geometry = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
        geometry.applyMatrix4(mesh.matrix);
        if (mesh.matrix.determinant() < 0) for (const attr of Object.values(geometry.attributes) as THREE.BufferAttribute[]) {
          for (let i = 0; i < attr.count; i += 3) for (let c = 0; c < attr.itemSize; c++) {
            const value = attr.getComponent(i + 1, c); attr.setComponent(i + 1, c, attr.getComponent(i + 2, c)); attr.setComponent(i + 2, c, value);
          }
        }
        return geometry;
      });
      const geometry = mergeGeometries(parts, false);
      for (const part of parts) part.dispose();
      if (!geometry) continue;
      geometry.computeBoundingSphere();
      const mesh = new THREE.Mesh(geometry, originals[0]!.material);
      mesh.name = 'performance.scenery-batch'; mesh.renderOrder = originals[0]!.renderOrder;
      mesh.layers.mask = originals[0]!.layers.mask;
      groups.push({ originals, mesh });
    }
    const result = { children: root.children.length, groups }; this.scenery.set(root, result); return result;
  }

  // Walking across the seam keeps both worlds alive. Retire only batches
  // from the world that actually unloads. Materials track source disposal.
  releaseScenery(root: THREE.Object3D): void {
    for (const [object, batch] of this.scenery) {
      let parent: THREE.Object3D | null = object;
      while (parent && parent !== root) parent = parent.parent;
      if (!parent) continue;
      for (const group of batch.groups) group.mesh.geometry.dispose();
      this.scenery.delete(object);
    }
  }

  clear(): void {
    this.distant = new WeakSet();
    for (const [source, { simple, release }] of this.materials) { source.removeEventListener('dispose', release); this.retire(simple); }
    this.materials.clear();
    for (const batch of this.scenery.values()) for (const group of batch.groups) group.mesh.geometry.dispose();
    this.scenery.clear();
  }
}
