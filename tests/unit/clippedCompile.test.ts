import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { compileClipped } from '../../src/three/clippedCompile';

/** Like three: drawing sets the clip count, and compiling reads whatever is there. */
function device() {
  const made: [THREE.Material, number][] = [], info = { render: { frame: 0 } };
  let planes = 7;
  const gl = {
    info, clippingPlanes: [] as THREE.Plane[], autoClear: true,
    render() { info.render.frame++; planes = this.clippingPlanes.length; },
    compile(root: THREE.Object3D) {
      const materials = new Set<THREE.Material>();
      root.traverse((child) => {
        const { material } = child as THREE.Mesh;
        if (material) for (const one of Array.isArray(material) ? material : [material]) { made.push([one, planes]); materials.add(one); }
      });
      return materials;
    },
    properties: { get: () => ({}) },
  };
  return { gl: gl as unknown as THREE.WebGLRenderer, made, info };
}

/** Like three: disposing a material forgets it, and frees a program nothing else uses. */
function driver() {
  const programs = new Map<string, { uses: number; linked: boolean | null; isReady(): boolean | null }>(), freedEarly: string[] = [];
  let kept = new WeakMap<object, { programs?: Map<string, unknown> }>();
  const properties = { get(owner: object) {
    if (!kept.has(owner)) kept.set(owner, {});
    return kept.get(owner)!;
  } };
  const gl = {
    info: { render: { frame: 0 } }, clippingPlanes: [], autoClear: true, render: () => undefined, properties,
    compile(root: THREE.Object3D) {
      const materials = new Set<THREE.Material>();
      root.traverse((child) => {
        const material = (child as THREE.Mesh).material as THREE.Material | undefined;
        if (!material) return;
        materials.add(material);
        const mine = properties.get(material);
        if (mine.programs) return;
        const program = programs.get(material.name) ?? { uses: 0, linked: false as boolean | null, isReady() { return this.linked; } };
        program.uses++; programs.set(material.name, program);
        mine.programs = new Map([[material.name, program]]);
        const forget = (): void => {
          material.removeEventListener('dispose', forget); kept.delete(material);
          if (--program.uses) return;
          programs.delete(material.name);
          if (program.linked === false) freedEarly.push(material.name);
        };
        material.addEventListener('dispose', forget);
      });
      return materials;
    },
  };
  return { gl: gl as unknown as THREE.WebGLRenderer, programs, freedEarly, restoreContext: () => { kept = new WeakMap(); } };
}

/** True once `wait` has settled, given time for a few polls. */
const settles = (wait: Promise<unknown>): Promise<boolean> =>
  Promise.race([wait.then(() => true), new Promise<boolean>((resolve) => { setTimeout(resolve, 80, false); })]);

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

  const named = (name: string): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ name });

  it('still settles when a material is disposed mid-compile, and frees it only once linked', async () => {
    const { gl, programs, freedEarly } = driver(), dropped = named('dropped'), stays = named('stays'), root = new THREE.Group();
    root.add(new THREE.Mesh(box, dropped), new THREE.Mesh(box, stays));
    const freed = vi.fn(); dropped.addEventListener('dispose', freed);
    const done = compileClipped(gl, root, camera), link = programs.get('dropped')!;
    dropped.dispose();
    expect(await settles(done)).toBe(false);
    expect(freed).not.toHaveBeenCalled();
    link.linked = programs.get('stays')!.linked = true;
    expect(await settles(done)).toBe(true);
    expect(freed).toHaveBeenCalledOnce();
    expect(freedEarly).toEqual([]);
    expect([...programs.keys()]).toEqual(['stays']);
    stays.dispose(); // Back to normal: this one frees at once.
    expect(programs.size).toBe(0);
  });

  it('keeps a material through every compile that covers it, so a rebuilt area reuses the program', async () => {
    const { gl, programs, freedEarly } = driver(), first = named('wood'), again = named('wood');
    const one = compileClipped(gl, new THREE.Mesh(box, first), camera), program = programs.get('wood')!;
    const two = compileClipped(gl, new THREE.Mesh(box, first), camera);
    first.dispose();
    const rebuilt = compileClipped(gl, new THREE.Mesh(box, again), camera);
    expect(programs.get('wood')).toBe(program);
    program.linked = true;
    expect(await settles(Promise.all([one, two, rebuilt]))).toBe(true);
    expect(program.uses).toBe(1);
    expect(freedEarly).toEqual([]);
  });

  it('leaves a shared material undisposable, as it found it', async () => {
    const { gl, programs } = driver(), shared = named('shared'), never = (): void => {};
    shared.dispose = never;
    const done = compileClipped(gl, new THREE.Mesh(box, shared), camera);
    shared.dispose();
    programs.get('shared')!.linked = true;
    expect(await settles(done)).toBe(true);
    expect(shared.dispose).toBe(never);
    expect(programs.size).toBe(1);
  });

  it('settles when the context is lost and restored, which makes three forget every material', async () => {
    const { gl, programs, restoreContext } = driver();
    const done = compileClipped(gl, new THREE.Mesh(box, named('lost')), camera);
    restoreContext(); programs.get('lost')!.linked = null;
    expect(await settles(done)).toBe(true);
  });
});
