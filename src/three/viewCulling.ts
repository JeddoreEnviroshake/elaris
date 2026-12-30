import * as THREE from 'three';
import { geometryBox } from './geometryBounds';
import { HEIGHT_RANGE } from './terrainRelief';

/** Room on every side for wind and rounding, in tiles. Tall marsh grass underfoot leans furthest, about .75. */
const MARGIN = 1;
/** An instanced batch has to hold still this long before it is measured again. */
const SETTLE_MS = 250;

/**
 * Three skips a mesh only when a sphere around it misses the view, and
 * TerrainRelief grows that sphere by the tallest hill in every direction. Most
 * things it lets through are still off screen. A mesh that passes the sphere
 * is tested again with its own box, given the hill's height upward only.
 * `boxes` is switched off only to compare the two.
 */
export const viewCulling = { boxes: true };

interface BatchBox { geometry: THREE.BufferGeometry; geometryVersion: number; matrices: number; count: number; changedAt: number; box: THREE.Box3 | null }

const batchBoxes = new WeakMap<THREE.InstancedMesh, BatchBox>();

/**
 * A box around every instance, or null while the batch is moving. Three never
 * refreshes an instanced mesh's bounds, so this follows its matrix uploads: a
 * batch that moves every frame simply stays on the sphere.
 */
function batchBox(mesh: THREE.InstancedMesh, clock: () => number): THREE.Box3 | null {
  const source = geometryBox(mesh.geometry);
  if (!source) return null;
  const matrices = mesh.instanceMatrix.version, known = batchBoxes.get(mesh);
  if (known && known.geometry === mesh.geometry && known.geometryVersion === source.version && known.count === mesh.count) {
    if (known.matrices !== matrices) { known.matrices = matrices; known.changedAt = clock(); known.box = null; }
    if (known.box || clock() - known.changedAt < SETTLE_MS) return known.box;
  }
  const { min, max } = source.box, e = mesh.instanceMatrix.array;
  const cx = (min.x + max.x) / 2, cy = (min.y + max.y) / 2, cz = (min.z + max.z) / 2;
  const hx = (max.x - min.x) / 2, hy = (max.y - min.y) / 2, hz = (max.z - min.z) / 2;
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  // Written out in plain numbers: a new area measures thousands of instances in one frame.
  for (let i = 0, end = mesh.count * 16; i < end; i += 16) {
    const a = e[i]!, b = e[i + 1]!, c = e[i + 2]!, d = e[i + 4]!, f = e[i + 5]!, g = e[i + 6]!, h = e[i + 8]!, j = e[i + 9]!, k = e[i + 10]!;
    const x = a * cx + d * cy + h * cz + e[i + 12]!, rx = Math.abs(a) * hx + Math.abs(d) * hy + Math.abs(h) * hz;
    const y = b * cx + f * cy + j * cz + e[i + 13]!, ry = Math.abs(b) * hx + Math.abs(f) * hy + Math.abs(j) * hz;
    const z = c * cx + g * cy + k * cz + e[i + 14]!, rz = Math.abs(c) * hx + Math.abs(g) * hy + Math.abs(k) * hz;
    if (x - rx < x0) x0 = x - rx;
    if (x + rx > x1) x1 = x + rx;
    if (y - ry < y0) y0 = y - ry;
    if (y + ry > y1) y1 = y + ry;
    if (z - rz < z0) z0 = z - rz;
    if (z + rz > z1) z1 = z + rz;
  }
  const box = new THREE.Box3(new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y1, z1));
  batchBoxes.set(mesh, { geometry: mesh.geometry, geometryVersion: source.version, matrices, count: mesh.count, changedAt: 0, box });
  return box;
}

const realClock = (): number => performance.now();
const custom = (material: THREE.Material): boolean => !!(material as Partial<THREE.ShaderMaterial>).isShaderMaterial;

/** Whether a mesh is drawn where its own box says, apart from the hills and the margin. */
function keepsToItsBox(mesh: THREE.Mesh): boolean {
  return !(mesh as Partial<THREE.SkinnedMesh>).isSkinnedMesh && !(mesh as Partial<THREE.BatchedMesh>).isBatchedMesh
    && !mesh.geometry.morphAttributes.position
    // Bent limbs swing out of the box. Ground grids have a sunken skirt, and
    // TerrainVisibility already trims them.
    && !mesh.userData.softJoints && !mesh.userData.reliefGround
    && !(Array.isArray(mesh.material) ? mesh.material.some(custom) : custom(mesh.material));
}

/** False only when no part of the mesh, on any hill, can reach the view. */
export function boxInView(frustum: THREE.Frustum, mesh: THREE.Mesh, clock = realClock): boolean {
  if (!keepsToItsBox(mesh)) return true;
  const box = (mesh as Partial<THREE.InstancedMesh>).isInstancedMesh ? batchBox(mesh as THREE.InstancedMesh, clock) : geometryBox(mesh.geometry)?.box;
  if (!box || box.isEmpty()) return true;
  const { min, max } = box, e = mesh.matrixWorld.elements;
  const cx = (min.x + max.x) / 2, cy = (min.y + max.y) / 2, cz = (min.z + max.z) / 2;
  const hx = (max.x - min.x) / 2, hy = (max.y - min.y) / 2, hz = (max.z - min.z) / 2;
  // The hills only ever lift: centre the box in the space it can rise through.
  const rise = HEIGHT_RANGE / 2;
  const x = e[0]! * cx + e[4]! * cy + e[8]! * cz + e[12]!;
  const y = e[1]! * cx + e[5]! * cy + e[9]! * cz + e[13]! + rise;
  const z = e[2]! * cx + e[6]! * cy + e[10]! * cz + e[14]!;
  for (const { normal: n, constant } of frustum.planes) {
    const reach = Math.abs(n.x * e[0]! + n.y * e[1]! + n.z * e[2]!) * hx
      + Math.abs(n.x * e[4]! + n.y * e[5]! + n.z * e[6]!) * hy
      + Math.abs(n.x * e[8]! + n.y * e[9]! + n.z * e[10]!) * hz + Math.abs(n.y) * rise + MARGIN;
    if (n.x * x + n.y * y + n.z * z + constant < -reach) return false;
  }
  return true;
}

let installed = false;

/** Add the box test to Three's own, for the camera and for the sun's shadow view alike. */
export function installViewCulling(): void {
  if (installed) return;
  installed = true;
  const sphereInView = THREE.Frustum.prototype.intersectsObject;
  THREE.Frustum.prototype.intersectsObject = function (this: THREE.Frustum, object: THREE.Object3D): boolean {
    if (!sphereInView.call(this, object)) return false;
    return !viewCulling.boxes || !(object as Partial<THREE.Mesh>).isMesh || boxInView(this, object as THREE.Mesh);
  };
}
