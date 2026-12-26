import * as THREE from 'three';
import { HEIGHT_RANGE } from './terrainRelief';

/** Slot-local, rigid terrain only. The terrain planes run west to east in
 * rows from north to south. Clip whole rows without rebuilding any buffers
 * or changing the triangles, normals or border samples that remain. */
export class TerrainVisibility {
  private readonly grids: THREE.Mesh<THREE.PlaneGeometry>[] = [];
  private readonly overlays: { mesh: THREE.InstancedMesh; bounds: THREE.Box3 }[] = [];
  private readonly scenery: { root: THREE.Group; bounds: THREE.Box3 }[] = [];
  private readonly projection = new THREE.Matrix4();
  private readonly frustum = new THREE.Frustum();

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

  update(camera: THREE.Camera, origin: THREE.Vector2, performanceMode = false): void {
    this.projection.makeTranslation(origin.x, 0, origin.y)
      .premultiply(camera.matrixWorldInverse).premultiply(camera.projectionMatrix);
    this.frustum.setFromProjectionMatrix(this.projection);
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
