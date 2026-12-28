import * as THREE from 'three';

interface Measured { position: object; version: number; box: THREE.Box3 }
const boxes = new WeakMap<THREE.BufferGeometry, Measured>();
const point = new THREE.Vector3();

/** A geometry's own box, measured again whenever its points are uploaded again. `version` follows those uploads. */
export function geometryBox(geometry: THREE.BufferGeometry): Measured | null {
  const position = geometry.getAttribute('position') as THREE.BufferAttribute | THREE.InterleavedBufferAttribute | undefined;
  if (!position) return null;
  const version = 'data' in position ? position.data.version : position.version;
  const known = boxes.get(geometry);
  if (known && known.position === position && known.version === version) return known;
  const measured = { position, version, box: new THREE.Box3().setFromBufferAttribute(position as THREE.BufferAttribute) };
  boxes.set(geometry, measured);
  return measured;
}

/**
 * The same sphere as `computeBoundingSphere`, for the same work. Three measures
 * a box on the way and throws it away; the view test needs it, and measuring
 * it later would stall the first frame that looks at a new area.
 */
export function measureBounds(geometry: THREE.BufferGeometry): void {
  const measured = geometry.morphAttributes.position ? null : geometryBox(geometry);
  if (!measured) { geometry.computeBoundingSphere(); return; }
  const position = geometry.getAttribute('position'), sphere = geometry.boundingSphere ??= new THREE.Sphere();
  measured.box.getCenter(sphere.center);
  let farthest = 0;
  for (let i = 0; i < position.count; i++) farthest = Math.max(farthest, sphere.center.distanceToSquared(point.fromBufferAttribute(position as THREE.BufferAttribute, i)));
  sphere.radius = Math.sqrt(farthest);
}
