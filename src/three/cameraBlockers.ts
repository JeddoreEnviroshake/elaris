import * as THREE from 'three';
import { geometryBox } from './geometryBounds';

/** Triangles that share one box. Models are made part by part, so neighbours in the list are mostly neighbours in space. */
const RUN = 16;
/** Room for rounding, in the mesh's own units. Too much only tests a few more triangles. */
const SLACK = 1e-4;

/** `boxes` holds min x, y, z, max x, y, z for each run; the first `done` of them are measured. */
interface Runs { position: object; version: number; index: THREE.BufferAttribute | null; indexVersion: number; boxes: Float32Array; done: number }
const knownRuns = new WeakMap<THREE.BufferGeometry, Runs>();

/** Measure up to `limit` more runs, starting over when the geometry was uploaded again. Returns the runs and how many were new. */
function measureRuns(geometry: THREE.BufferGeometry, version: number, limit = Infinity): { boxes: Float32Array; fresh: number } {
  const position = geometry.getAttribute('position'), index = geometry.index, indexVersion = index?.version ?? 0;
  const corners = (index ?? position).count, count = Math.ceil(corners / 3 / RUN);
  let runs = knownRuns.get(geometry);
  if (!runs || runs.position !== position || runs.version !== version || runs.index !== index || runs.indexVersion !== indexVersion) {
    runs = { position, version, index, indexVersion, boxes: new Float32Array(count * 6), done: 0 };
    knownRuns.set(geometry, runs);
  }
  const { boxes, done } = runs;
  if (done === count) return { boxes, fresh: 0 };
  runs.done = Math.min(count, done + limit);
  for (let run = done; run < runs.done; run++) {
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    for (let corner = run * RUN * 3, end = Math.min(corners, corner + RUN * 3); corner < end; corner++) {
      const vertex = index ? index.getX(corner) : corner;
      const x = position.getX(vertex), y = position.getY(vertex), z = position.getZ(vertex);
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      if (z < z0) z0 = z;
      if (z > z1) z1 = z;
    }
    boxes.set([x0, y0, z0, x1, y1, z1], run * 6);
  }
  return { boxes, fresh: runs.done - done };
}

/** Whether the line from `from`, `step` long, passes through a box before `limit` of its way (0 at the start, 1 at the end). */
function passes(from: THREE.Vector3, step: THREE.Vector3, limit: number, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): boolean {
  let enter = 0, leave = limit + SLACK;
  for (let axis = 0; axis < 3; axis++) {
    const at = axis === 0 ? from.x : axis === 1 ? from.y : from.z, by = axis === 0 ? step.x : axis === 1 ? step.y : step.z;
    const low = (axis === 0 ? x0 : axis === 1 ? y0 : z0) - SLACK - at, high = (axis === 0 ? x1 : axis === 1 ? y1 : z1) + SLACK - at;
    if (by === 0) { if (low > 0 || high < 0) return false; continue; }
    const one = low / by, other = high / by;
    enter = Math.max(enter, Math.min(one, other)); leave = Math.min(leave, Math.max(one, other));
    if (enter > leave) return false;
  }
  return true;
}

/**
 * Meshes a ray can stop at, each once: visible through every ancestor, and not
 * part of a label. Faded occluders still count: skipping them would let the
 * camera back in, unfade them and pull in again every few frames.
 */
function drawnMeshes(roots: readonly THREE.Object3D[]): Set<THREE.Mesh> {
  const found = new Set<THREE.Mesh>();
  const visit = (object: THREE.Object3D): void => {
    if (!object.visible || object.userData.worldLabel) return;
    if ((object as THREE.Mesh).isMesh) found.add(object as THREE.Mesh);
    for (const child of object.children) visit(child);
  };
  for (const root of new Set(roots)) {
    let above = root.parent;
    while (above?.visible && !above.userData.worldLabel) above = above.parent;
    if (!above) visit(root);
  }
  return found;
}

/** Whether every triangle stays where the geometry says. The rest are left to Three's own test. */
function isPlain(mesh: THREE.Mesh): boolean {
  const { geometry, material } = mesh, { start, count } = geometry.drawRange;
  return !(mesh as Partial<THREE.SkinnedMesh>).isSkinnedMesh && !(mesh as Partial<THREE.InstancedMesh>).isInstancedMesh
    && !(mesh as Partial<THREE.BatchedMesh>).isBatchedMesh && !geometry.morphAttributes.position
    && !Array.isArray(material) && start === 0 && count === Infinity;
}

let turn = 0;
/**
 * Measure a few more triangles of what the camera is about to come near, so
 * that no single frame has to measure a whole building. Call it every frame:
 * it looks at one root at a time and moves on when that one is done.
 */
export function measureAhead(roots: readonly THREE.Object3D[], triangles = 512): void {
  if (!roots.length) return;
  let left = triangles / RUN;
  for (const mesh of drawnMeshes([roots[turn % roots.length]!])) {
    const measured = isPlain(mesh) ? geometryBox(mesh.geometry) : null;
    if (measured) left -= measureRuns(mesh.geometry, measured.version, left).fresh;
    if (left <= 0) return;
  }
  turn++;
}

const raycaster = new THREE.Raycaster(), hits: THREE.Intersection[] = [];
const inverse = new THREE.Matrix4(), local = new THREE.Ray(), step = new THREE.Vector3(), point = new THREE.Vector3();
const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();

/**
 * How much of the way from `origin` to the targets is free of drawn surfaces:
 * the smallest fraction any of the lines gets, or 1. Surfaces closer than
 * `near` do not count. The answer is the one `Raycaster.intersectObjects`
 * gives, but that tests every triangle here, because TerrainRelief grows each
 * bounding sphere by the tallest hill. This skips whole meshes and then runs
 * of triangles by their own boxes, and tests what is left with Three's maths.
 */
export function clearFraction(origin: THREE.Vector3, targets: readonly THREE.Vector3[], near: number, roots: readonly THREE.Object3D[]): number {
  const lines = targets.map(target => {
    const direction = target.clone().sub(origin), length = direction.length();
    return { target, length, direction: direction.normalize() };
  });
  let clear = 1;
  for (const mesh of drawnMeshes(roots)) {
    if (!isPlain(mesh)) {
      for (const { direction, length } of lines) {
        raycaster.set(origin, direction); raycaster.near = near; raycaster.far = length; hits.length = 0;
        mesh.raycast(raycaster, hits);
        for (const hit of hits) clear = Math.min(clear, hit.distance / length);
      }
      continue;
    }
    const measured = geometryBox(mesh.geometry);
    if (!measured || measured.box.isEmpty()) continue;
    const { min, max } = measured.box, side = (mesh.material as THREE.Material).side;
    inverse.copy(mesh.matrixWorld).invert();
    local.origin.copy(origin).applyMatrix4(inverse);
    for (const { target, length, direction } of lines) {
      step.copy(target).applyMatrix4(inverse).sub(local.origin);
      if (!passes(local.origin, step, clear, min.x, min.y, min.z, max.x, max.y, max.z)) continue;
      local.direction.copy(direction).transformDirection(inverse);
      const position = mesh.geometry.getAttribute('position') as THREE.BufferAttribute, index = mesh.geometry.index;
      const { boxes } = measureRuns(mesh.geometry, measured.version), corners = (index ?? position).count;
      for (let run = 0; run < boxes.length; run += 6) {
        if (!passes(local.origin, step, clear, boxes[run]!, boxes[run + 1]!, boxes[run + 2]!, boxes[run + 3]!, boxes[run + 4]!, boxes[run + 5]!)) continue;
        const first = run / 6 * RUN * 3;
        for (let corner = first, last = Math.min(corners, first + RUN * 3); corner < last; corner += 3) {
          a.fromBufferAttribute(position, index ? index.getX(corner) : corner);
          b.fromBufferAttribute(position, index ? index.getX(corner + 1) : corner + 1);
          c.fromBufferAttribute(position, index ? index.getX(corner + 2) : corner + 2);
          const hit = side === THREE.BackSide ? local.intersectTriangle(c, b, a, true, point) : local.intersectTriangle(a, b, c, side === THREE.FrontSide, point);
          if (!hit) continue;
          const distance = origin.distanceTo(point.applyMatrix4(mesh.matrixWorld));
          if (distance >= near && distance <= length) clear = Math.min(clear, distance / length);
        }
      }
    }
  }
  return clear;
}
