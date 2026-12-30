import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { clearFraction, measureAhead } from '../../src/three/cameraBlockers';
import { TerrainRelief } from '../../src/three/terrainRelief';

const NEAR = 0.2;
let seed = 1;
const random = (from: number, to: number): number => { seed = (seed * 48271) % 2147483647; return from + seed / 2147483647 * (to - from); };
const somewhere = (reach: number): THREE.Vector3 => new THREE.Vector3(random(-reach, reach), random(-reach, reach), random(-reach, reach));

/** The check as it was: Three tests every triangle, and the nearest drawn mesh counts. */
function everyTriangle(origin: THREE.Vector3, targets: readonly THREE.Vector3[], roots: THREE.Object3D[]): number {
  const drawn = (object: THREE.Object3D): boolean => {
    for (let node: THREE.Object3D | null = object; node; node = node.parent) if (!node.visible || node.userData.worldLabel) return false;
    return true;
  };
  let clear = 1;
  for (const target of targets) {
    const span = target.clone().sub(origin), length = span.length();
    const hit = new THREE.Raycaster(origin, span.normalize(), NEAR, length).intersectObjects(roots, true)
      .find(({ object }) => (object as THREE.Mesh).isMesh && drawn(object));
    if (hit) clear = Math.min(clear, hit.distance / length);
  }
  return clear;
}

const material = (side: THREE.Side = THREE.FrontSide): THREE.Material => new THREE.MeshBasicMaterial({ side });
/** Two tiles off, straight behind. */
const wall = (z = 2): THREE.Mesh => { const mesh = new THREE.Mesh(new THREE.BoxGeometry(4, 4, .2), material()); mesh.position.z = z; mesh.updateMatrixWorld(); return mesh; };
const eye = new THREE.Vector3(), behind = [new THREE.Vector3(0, 0, 4)];

describe('how far the camera can back away', () => {
  it('stops where testing every triangle does, whatever the blocker', () => {
    const relief = new TerrainRelief();
    const shapes = [new THREE.TorusKnotGeometry(1, .3, 60, 8), new THREE.SphereGeometry(1, 20, 14), new THREE.BoxGeometry(2, 1, .1), new THREE.PlaneGeometry(3, 2),
      new THREE.IcosahedronGeometry(1, 2)]; // the last has no index
    let stopped = 0;
    for (let round = 0; round < 60; round++) {
      const roots = shapes.map((shape, i) => {
        const group = new THREE.Group();
        const side = [THREE.FrontSide, THREE.BackSide, THREE.DoubleSide][Math.floor(random(0, 3))]!;
        const mesh = i === 1 && round % 3 === 0 ? new THREE.InstancedMesh(shape, material(side), 3)
          : new THREE.Mesh(shape, i === 2 && round % 2 ? Array.from({ length: 6 }, () => material(side)) : material(side));
        if (mesh instanceof THREE.InstancedMesh) for (let n = 0; n < 3; n++) mesh.setMatrixAt(n, new THREE.Matrix4().setPosition(somewhere(2)));
        group.position.copy(somewhere(4)); group.rotation.set(random(0, 6), random(0, 6), random(0, 6));
        mesh.scale.set(random(.3, 2), random(.3, 2), random(-2, 2) || 1);
        group.visible = random(0, 1) > .1; mesh.userData.worldLabel = random(0, 1) < .1;
        group.add(mesh); group.updateMatrixWorld(true);
        // Hills grow the bounding sphere by ten tiles, as in the game.
        relief.dress(group);
        return group;
      });
      for (let i = 0; i < 20; i++) {
        const origin = somewhere(4), targets = Array.from({ length: 5 }, () => somewhere(6));
        const clear = clearFraction(origin, targets, NEAR, [...roots, roots[0]!]);
        expect(clear).toBe(everyTriangle(origin, targets, roots));
        if (clear < 1) stopped++;
      }
    }
    expect(stopped).toBeGreaterThan(300);
  });

  it('ignores what is hidden, a label, or closer than the near distance', () => {
    const mesh = wall(), group = new THREE.Group().add(mesh);
    expect(clearFraction(eye, behind, NEAR, [group])).toBeCloseTo(1.9 / 4);
    expect(clearFraction(eye, behind, 3, [group])).toBe(1);
    group.visible = false;
    expect(clearFraction(eye, behind, NEAR, [mesh])).toBe(1);
    group.visible = true; group.userData.worldLabel = true;
    expect(clearFraction(eye, behind, NEAR, [mesh])).toBe(1);
  });

  it('follows a wall that moves and a model that is redrawn', () => {
    const mesh = wall();
    expect(clearFraction(eye, behind, NEAR, [mesh])).toBeCloseTo(1.9 / 4);
    mesh.position.z = 3; mesh.updateMatrixWorld();
    expect(clearFraction(eye, behind, NEAR, [mesh])).toBeCloseTo(2.9 / 4);
    mesh.geometry.translate(0, 0, -2); // uploads its points again
    expect(clearFraction(eye, behind, NEAR, [mesh])).toBeCloseTo(.9 / 4);
  });

  it('measures a big model a few triangles at a time before it is needed', () => {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 60, 40), material()), position = mesh.geometry.getAttribute('position');
    mesh.position.z = 3; mesh.updateMatrixWorld();
    measureAhead([mesh], 16); // the outer box reads every point once
    const reads = vi.spyOn(position, 'getX');
    const perFrame: number[] = [];
    for (let frame = 0; frame < 20; frame++) { measureAhead([mesh], 512); perFrame.push(reads.mock.calls.length); reads.mockClear(); }
    expect(Math.max(...perFrame)).toBe(512 * 3);
    expect(perFrame.at(-1)).toBe(0);
    expect(clearFraction(eye, behind, NEAR, [mesh])).toBe(everyTriangle(eye, behind, [mesh]));
  });
});
