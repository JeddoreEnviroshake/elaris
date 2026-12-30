import * as THREE from 'three';
import { HEIGHT_RANGE } from './terrainRelief';
import { VisibleGroup } from './visibleGroup';

/** Visibility in slot-local coordinates. The terrain planes run west to east in
 * rows from north to south. Clip whole rows without rebuilding any buffers
 * or changing the triangles, normals or border samples that remain. */
export class TerrainVisibility {
  private readonly grids: THREE.Mesh<THREE.PlaneGeometry>[] = [];
  private readonly overlays: { mesh: THREE.InstancedMesh; bounds: THREE.Box3 }[] = [];
  private readonly scenery: { root: THREE.Group; bounds: THREE.Box3 }[] = [];
  private readonly projection = new THREE.Matrix4();
  private readonly frustum = new THREE.Frustum();
  private readonly wildlifeBounds = new THREE.Sphere();
  private readonly hiddenWildlife: THREE.Group[] = [];

  /** After update(), the frustum is in this slot's coordinates. Reject the
   * whole Blender rig before Three walks its bones. Only in Performance,
   * where a creature outside the view cannot cast a directional shadow. */
  hideOffscreenWildlife(rigs: Iterable<{ root: THREE.Group }>): void {
    const sphere = this.wildlifeBounds;
    for (const { root } of rigs) {
      if (!root.visible || !(root instanceof VisibleGroup)) continue;
      // Enclose both LOD spheres (bakedModel.ts), the nameplate and the
      // vertical offset applied in the shader. Allow for scaled bosses.
      const height = root.userData.modelHeight as number | undefined;
      if (height === undefined) continue;
      const scale = Math.max(1, Math.abs(root.scale.x), Math.abs(root.scale.y), Math.abs(root.scale.z));
      sphere.center.copy(root.position);
      sphere.radius = (HEIGHT_RANGE + Math.max(5, height * 1.5)) * scale;
      if (this.frustum.intersectsSphere(sphere)) continue;
      this.hiddenWildlife.push(root);
      root.visible = false;
    }
  }

  restoreWildlife(): void {
    for (const root of this.hiddenWildlife) root.visible = true;
    this.hiddenWildlife.length = 0;
  }

  register(root: THREE.Object3D): void {
    root.traverse(mesh => {
      if (mesh instanceof THREE.InstancedMesh) {
        mesh.computeBoundingBox();
        const bounds = mesh.boundingBox!.clone();
        // The relief shader offsets tiles vertically after instancing.
        bounds.max.y += HEIGHT_RANGE;
        this.overlays.push({ mesh, bounds });
      } else if (mesh instanceof THREE.Mesh && mesh.geometry instanceof THREE.PlaneGeometry) {
        this.grids.push(mesh);
      }
    });
  }

  /** These boxes include trees, eaves, fences and shader relief, in slot coordinates. */
  registerScenery(root: THREE.Group, bounds: THREE.Box3): void {
    this.scenery.push({ root, bounds });
  }

  update(camera: THREE.Camera, origin: THREE.Vector2, performanceMode = false, cover?: THREE.Group): void {
    this.projection.makeTranslation(origin.x, 0, origin.y)
      .premultiply(camera.matrixWorldInverse).premultiply(camera.projectionMatrix);
    this.frustum.setFromProjectionMatrix(this.projection);
    // Only visit attached cells. Detached cells can be recycled or retired
    // without the visibility index holding references to them.
    if (cover) for (const cell of cover.children) {
      const box = cell.userData.coverBounds;
      if (box) cell.visible = this.frustum.intersectsBox(box);
      else if ('clipCover' in cell && typeof cell.clipCover === 'function')
        cell.clipCover(this.frustum, camera, origin, performanceMode);
    }
    // Parent visibility is owned by the stand-in / real neighbour handoff.
    // In Quality the sun also needs casters outside the main camera.
    for (const { root, bounds } of this.scenery) root.visible = !performanceMode || this.frustum.intersectsBox(bounds);
    for (const { mesh, bounds } of this.overlays) mesh.visible = this.frustum.intersectsBox(bounds);
    for (const mesh of this.grids) {
      const geometry = mesh.geometry;
      const { width, height, widthSegments, heightSegments } = geometry.parameters;
      const { x, y, z } = mesh.position;
      const start = z - height / 2;
      let low = start, high = start + height;
      for (const plane of this.frustum.planes) {
        const n = plane.normal;
        // Maximum signed distance over x and all possible relief heights.
        // A row is outside only if even its most favourable corner is outside.
        const support = plane.constant + n.x * x + Math.abs(n.x) * width / 2
          + n.y * y + Math.max(0, n.y * HEIGHT_RANGE) + .01;
        if (n.z > 0) low = Math.max(low, -support / n.z);
        else if (n.z < 0) high = Math.min(high, -support / n.z);
        else if (support < 0) { low = Infinity; break; }
      }
      mesh.visible = low <= high;
      if (!mesh.visible) continue;
      const first = Math.floor((low - start) * heightSegments / height);
      const end = Math.ceil((high - start) * heightSegments / height);
      const stride = widthSegments * 6;
      geometry.setDrawRange(first * stride, (end - first) * stride);
    }
  }
}
