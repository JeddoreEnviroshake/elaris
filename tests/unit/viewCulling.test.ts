import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { geometryBox, measureBounds } from '../../src/three/geometryBounds';
import { SoftJoints } from '../../src/three/softJoints';
import { TerrainRelief } from '../../src/three/terrainRelief';
import { boxInView, installViewCulling, viewCulling } from '../../src/three/viewCulling';

/** Eye height, looking north, as the game's first person does. */
function view(x = 0, y = 1.6, z = 0, yaw = 0, pitch = 0): THREE.Frustum {
  const camera = new THREE.PerspectiveCamera(70, 16 / 9, .05, 200);
  camera.rotation.set(pitch, yaw, 0, 'YXZ'); camera.position.set(x, y, z); camera.updateMatrixWorld();
  return new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
}
const at = <T extends THREE.Object3D>(object: T, x: number, y: number, z: number): T => {
  object.position.set(x, y, z); object.updateMatrixWorld(true); return object;
};
const crate = (material: THREE.Material = new THREE.MeshStandardMaterial()): THREE.Mesh => new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), material);

describe('box test for what is in view', () => {
  it('skips what the hill-padded sphere lets through behind the player', () => {
    installViewCulling();
    const mesh = at(crate(), 0, .5, 6);
    new TerrainRelief().dress(mesh);
    viewCulling.boxes = false;
    expect(view().intersectsObject(mesh)).toBe(true);
    viewCulling.boxes = true;
    expect(view().intersectsObject(mesh)).toBe(false);
    expect(view().intersectsObject(at(mesh, 0, .5, -6))).toBe(true);
  });

  it('never loses a mesh whose drawn corner is on screen, at any angle or hill height', () => {
    const random = (seed: number): number => { const v = Math.sin(seed * 127.1) * 43758.5453; return v - Math.floor(v); };
    let hidden = 0;
    for (let i = 0; i < 4000; i++) {
      const n = (k: number): number => random(i * 13 + k);
      const mesh = crate();
      mesh.scale.set(.2 + n(1) * 4, .2 + n(2) * 4, (n(3) < .5 ? -1 : 1) * (.2 + n(3) * 4));
      mesh.rotation.set(n(4) * 6, n(5) * 6, n(6) * 6);
      at(mesh, (n(7) - .5) * 60, n(8) * 5, (n(9) - .5) * 60);
      const frustum = view(0, 1.6 + n(10) * 8, 0, n(11) * 6.28, (n(12) - .5) * 2.6), inView = boxInView(frustum, mesh);
      if (!inView) hidden++;
      const lift = n(0) * 10, corner = new THREE.Vector3();
      for (let c = 0; c < 8 && !inView; c++) {
        corner.set(c & 1 ? .5 : -.5, c & 2 ? .5 : -.5, c & 4 ? .5 : -.5).applyMatrix4(mesh.matrixWorld);
        corner.y += lift;
        expect(frustum.containsPoint(corner)).toBe(false);
      }
    }
    expect(hidden).toBeGreaterThan(1500);
  });

  it('allows for hills above a mesh and not below it', () => {
    const up = view(0, 1.6, 0, 0, 1.2), down = view(0, 14, 0, 0, 1.2);
    expect(boxInView(up, at(crate(), 0, .5, -2))).toBe(true);
    expect(boxInView(down, at(crate(), 0, .5, -2))).toBe(false);
  });

  it('leaves anything that is drawn away from its own box to the sphere', () => {
    const behind = (mesh: THREE.Mesh): boolean => boxInView(view(), at(mesh, 0, .5, 6));
    expect(behind(crate())).toBe(false);
    expect(behind(crate(new THREE.ShaderMaterial()))).toBe(true);
    expect(behind(new THREE.SkinnedMesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial()))).toBe(true);
    const limb = crate(); new SoftJoints(limb, 0);
    expect(behind(limb)).toBe(true);
    const ground = crate(); ground.userData.reliefGround = true;
    expect(behind(ground)).toBe(true);
    const morphing = crate(); morphing.geometry.morphAttributes.position = [new THREE.Float32BufferAttribute(72, 3)];
    expect(behind(morphing)).toBe(true);
  });

  it('measures the same sphere as Three, and keeps the box it found on the way', () => {
    for (const geometry of [new THREE.TorusKnotGeometry(2, .3).translate(3, 1, -2), new THREE.ConeGeometry(1, 4), new THREE.PlaneGeometry(5, 2)]) {
      const three = geometry.clone(); three.computeBoundingSphere();
      measureBounds(geometry);
      expect(geometry.boundingSphere).toEqual(three.boundingSphere);
      const found = geometryBox(geometry);
      expect(geometryBox(geometry)).toBe(found);
      geometry.computeBoundingBox();
      expect(found!.box).toEqual(geometry.boundingBox);
    }
  });

  it('measures points again after they are uploaded again', () => {
    const mesh = at(crate(), 0, .5, 6);
    expect(boxInView(view(), mesh)).toBe(false);
    const position = mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
    position.setZ(0, -12); position.needsUpdate = true;
    expect(boxInView(view(), mesh)).toBe(true);
  });

  it('hides a batch only when every instance is out of view', () => {
    let hidden = 0;
    for (let i = 0; i < 300; i++) {
      const n = (k: number): number => { const v = Math.sin((i * 41 + k) * 127.1) * 43758.5453; return v - Math.floor(v); };
      const batch = new THREE.InstancedMesh(new THREE.ConeGeometry(.4, 2, 5).translate(.3, 1, 0), new THREE.MeshStandardMaterial(), 6), part = new THREE.Object3D();
      for (let k = 0; k < 6; k++) {
        part.position.set(n(k) * 6, n(k + 6) * 2, n(k + 12) * 6); part.rotation.set(n(k + 18) * 6, n(k + 24) * 6, 0);
        part.scale.set(.5 + n(k + 30), 1 + n(k), k % 2 ? -1 : 1); part.updateMatrix(); batch.setMatrixAt(k, part.matrix);
      }
      at(batch, (n(36) - .5) * 40, 0, (n(37) - .5) * 40);
      const frustum = view(0, 1.6, 0, n(38) * 6.28, (n(39) - .5) * 2);
      if (boxInView(frustum, batch)) continue;
      hidden++;
      const points = batch.geometry.getAttribute('position'), matrix = new THREE.Matrix4(), point = new THREE.Vector3();
      for (let k = 0; k < 6; k++) for (let p = 0; p < points.count; p++) {
        batch.getMatrixAt(k, matrix);
        expect(frustum.containsPoint(point.fromBufferAttribute(points, p).applyMatrix4(matrix).applyMatrix4(batch.matrixWorld))).toBe(false);
      }
    }
    expect(hidden).toBeGreaterThan(80);
  });

  it('waits for a moving batch to settle, then measures it again', () => {
    const batch = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial(), 2), frustum = view();
    const place = (z: number): void => {
      for (let i = 0; i < 2; i++) batch.setMatrixAt(i, new THREE.Matrix4().makeTranslation(i, .5, z));
      batch.instanceMatrix.needsUpdate = true;
    };
    place(6);
    expect(boxInView(frustum, batch, () => 0)).toBe(false);
    place(-6);
    expect(boxInView(frustum, batch, () => 10)).toBe(true);
    // Moving every frame: never hidden by a box that is already out of date.
    for (let now = 20; now < 600; now += 16) { place(6); expect(boxInView(frustum, batch, () => now)).toBe(true); }
    expect(boxInView(frustum, batch, () => 700)).toBe(true);
    expect(boxInView(frustum, batch, () => 900)).toBe(false);
    place(-6); batch.count = 0;
    expect(boxInView(frustum, batch, () => 901)).toBe(true);
  });
});

describe('terrain relief fit', () => {
  it('is settled by one dress, whatever material a frame draws with', () => {
    const relief = new TerrainRelief(), mesh = crate(), shared = new THREE.Mesh(new THREE.BoxGeometry(), mesh.material);
    expect(relief.fits(mesh)).toBe(false);
    relief.dress(mesh);
    expect(relief.fits(mesh)).toBe(true);
    // Its material already bends, but its bounds still need room for the hills.
    expect(relief.fits(shared)).toBe(false);
    mesh.material = [new THREE.MeshStandardMaterial(), new THREE.MeshStandardMaterial()];
    expect(relief.fits(mesh)).toBe(false);
    relief.dress(mesh);
    expect(relief.fits(mesh)).toBe(true);
  });
});
