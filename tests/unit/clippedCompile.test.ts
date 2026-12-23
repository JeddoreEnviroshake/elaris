import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { compileClipped } from '../../src/three/clippedCompile';

/** Like three: drawing sets the clip count, and compiling reads whatever is there. */
function device() {
  const made: [THREE.Material, number][] = [], info = { render: { frame: 0 } };
  let planes = 7;
  const gl = {
    info, clippingPlanes: [] as THREE.Plane[], autoClear: true,
    render() { info.render.frame++; planes = this.clippingPlanes.length; },
    compileAsync(root: THREE.Object3D) {
      root.traverse((child) => {
        const { material } = child as THREE.Mesh;
        if (material) for (const one of Array.isArray(material) ? material : [material]) made.push([one, planes]);
      });
      return Promise.resolve();
    },
  };
  return { gl: gl as unknown as THREE.WebGLRenderer, made, info };
}

describe('Compiling clipped materials ahead', () => {
  const plain = new THREE.MeshStandardMaterial(), cut = new THREE.MeshStandardMaterial({ clippingPlanes: [new THREE.Plane()] });
  const box = new THREE.BoxGeometry(), camera = new THREE.PerspectiveCamera();

  it('compiles each material once, for its own clip count, and leaves the scene as it was', async () => {
    const { gl, made } = device(), root = new THREE.Group(), both = [plain, cut];
    const meshes = [new THREE.Mesh(box, plain), new THREE.Mesh(box, cut), new THREE.Mesh(box, both)];
    root.add(...meshes);
    const done = compileClipped(gl, root, camera);
    expect(meshes.map((mesh) => mesh.material)).toEqual([plain, cut, both]);
    expect(meshes[2]!.material).toBe(both);
    await done;
    expect(made.filter(([one]) => one === plain).map(([, planes]) => planes)).toEqual([0, 0]);
    expect(made.filter(([one]) => one === cut).map(([, planes]) => planes)).toEqual([1, 1]);
    expect(gl.clippingPlanes).toEqual([]);
    expect(gl.autoClear).toBe(true);
  });

  it('never clips the shadow pass, and sets up only when something was drawn since', async () => {
    const { gl, made, info } = device(), mesh = new THREE.Mesh(box, cut);
    await compileClipped(gl, mesh, camera, null, true);
    await compileClipped(gl, mesh, camera, null, true);
    expect(info.render.frame).toBe(1);
    gl.render(new THREE.Scene(), camera);
    await compileClipped(gl, mesh, camera);
    expect(info.render.frame).toBe(3);
    expect(made.map(([, planes]) => planes)).toEqual([0, 0, 1]);
  });
});
