import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { PerformanceScene } from '../../src/three/performanceScene';
import { RegionalTrees } from '../../src/three/regionalTrees';

function renderer(draw: (scene: THREE.Scene) => void): THREE.WebGLRenderer {
  return { render: draw } as unknown as THREE.WebGLRenderer;
}

/** A device whose every compile() links one program per material, finished by hand. */
function compiler(seen: () => THREE.Material): { device: THREE.WebGLRenderer; finishes: (() => void)[] } {
  const finishes: (() => void)[] = [], programs = new Map<string, { isReady(): boolean }>();
  const compile = vi.fn(() => {
    let ready = false;
    programs.set(`${finishes.length}`, { isReady: () => ready }); finishes.push(() => { ready = true; });
    return new Set([seen()]);
  });
  // Each compile waits on what its material had by then, so on its own program and those before it.
  return { device: { render: () => undefined, compile, properties: { get: () => ({ programs }) } } as unknown as THREE.WebGLRenderer, finishes };
}

describe('Performance scene rendering', () => {
  it('snapshots only active performance lights without moving them from the live world', () => {
    const scene=new THREE.Scene(), effects=new PerformanceScene();
    scene.fog=new THREE.Fog(0x778899,10,60);
    const sun=new THREE.DirectionalLight(), optional=new THREE.AmbientLight();
    sun.layers.set(2);
    optional.userData.performanceOptionalLight=true;
    const hidden=new THREE.Group();
    hidden.visible=false;
    hidden.add(new THREE.DirectionalLight());
    const essential=new THREE.PointLight();
    essential.userData.performanceEssential=true;
    scene.add(sun,optional,new THREE.PointLight(),essential,hidden,new THREE.Mesh());
    const snapshot=effects.compileLighting(scene);
    expect(snapshot.fog).toBe(scene.fog);
    expect(snapshot.children.map(child=>child.type)).toEqual(['DirectionalLight','PointLight']);
    expect(snapshot.children[0]!.layers.mask).toBe(sun.layers.mask);
    expect(sun.parent).toBe(scene);
    expect(essential.parent).toBe(scene);
    expect(optional.visible).toBe(true);
  });

  it('warms a detached neighbour with the active lights and restores both before linking', async () => {
    const scene = new THREE.Scene(), effects = new PerformanceScene(), group = new THREE.Group();
    const camera = new THREE.PerspectiveCamera(), light = new THREE.PointLight();
    const world = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
    const source = new THREE.MeshStandardMaterial(), next = new THREE.Mesh(new THREE.BoxGeometry(), source);
    const original = world.material;
    scene.add(world, light);
    group.add(next);
    const {device, finishes} = compiler(() => {
      expect(next.material).toBeInstanceOf(THREE.MeshLambertMaterial);
      expect(world.material).toBe(original);
      expect(light.visible).toBe(false);
      return next.material;
    });
    const ready = effects.prepare(device, scene, camera, group);
    expect(device.compile).toHaveBeenCalledWith(group, camera, scene);
    expect(light.visible).toBe(true);
    expect(next.material).toBe(source);
    finishes[0]!();
    await ready;
    effects.clear();
  });

  it('keeps a replaced proxy alive until every asynchronous compiler finishes polling it', async () => {
    const scene = new THREE.Scene(), effects = new PerformanceScene(), source = new THREE.MeshStandardMaterial();
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(), source); scene.add(mesh);
    let proxy!: THREE.Material;
    const { device, finishes } = compiler(() => proxy = mesh.material);
    const first = effects.prepare(device, scene, new THREE.PerspectiveCamera());
    const second = effects.prepare(device, scene, new THREE.PerspectiveCamera());
    const dispose = vi.fn(); proxy.addEventListener('dispose', dispose);
    source.needsUpdate = true;
    effects.render(renderer(() => { expect(mesh.material).not.toBe(proxy); }), scene, new THREE.PerspectiveCamera(), { x: 0, z: 0 });
    expect(dispose).not.toHaveBeenCalled();
    finishes[0]!(); await first; expect(dispose).not.toHaveBeenCalled();
    finishes[1]!(); await second; expect(dispose).toHaveBeenCalledOnce(); effects.clear();
  });
  it('warms hidden room materials without leaving proxies installed during the asynchronous wait', async () => {
    const scene = new THREE.Scene(), effects = new PerformanceScene(), source = new THREE.MeshStandardMaterial();
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(), source); mesh.visible = false; scene.add(mesh);
    const { device, finishes } = compiler(() => { expect(mesh.material).toBeInstanceOf(THREE.MeshLambertMaterial); return mesh.material; });
    const result = effects.prepare(device, scene, new THREE.PerspectiveCamera());
    expect(mesh.material).toBe(source); expect(mesh.visible).toBe(false);
    finishes[0]!(); await result; effects.clear();
  });
  it('uses simpler lighting while retaining live clipping, opacity and shader hooks', () => {
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(), effects = new PerformanceScene();
    const source = new THREE.MeshStandardMaterial({ color: 0xabcdef, transparent: true, opacity: .4, side: THREE.DoubleSide });
    source.forceSinglePass = true;
    const cut = new THREE.Plane(new THREE.Vector3(0, -1, 0), 2); source.clippingPlanes = [cut];
    source.onBeforeCompile = shader => { shader.vertexShader += '\n// retain authored wind and joints'; };
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(), source); scene.add(mesh);
    const sky = new THREE.Texture(); scene.environment = sky;
    const light = new THREE.PointLight(), essential = new THREE.PointLight(); essential.userData.performanceEssential = true;
    scene.add(light, essential);
    const draw = renderer(() => {
      const simple = mesh.material as unknown as THREE.MeshLambertMaterial;
      expect(simple).toBeInstanceOf(THREE.MeshLambertMaterial);
      expect(simple.forceSinglePass).toBe(true); expect(simple.opacity).toBe(source.opacity);
      expect(simple.clippingPlanes?.[0]).toBe(cut); expect(scene.environment).toBeNull();
      expect(light.visible).toBe(false); expect(essential.visible).toBe(true);
      const shader = { vertexShader: '', fragmentShader: '', uniforms: {} } as Parameters<THREE.Material['onBeforeCompile']>[0];
      simple.onBeforeCompile(shader, draw); expect(shader.vertexShader).toContain('authored wind and joints');
    });
    effects.render(draw, scene, camera, { x: 0, z: 0 });
    expect(mesh.material).toBe(source); expect(scene.environment).toBe(sky); expect(light.visible).toBe(true);
    source.opacity = .7; cut.constant = 4;
    effects.render(draw, scene, camera, { x: 0, z: 0 }); effects.clear();
  });

  it('keeps the other area’s batches when a walking neighbour unloads', () => {
    const effects = new PerformanceScene(), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
    const areas = [new THREE.Group(),new THREE.Group()];
    const roots = areas.map(area=>{
      const root=new THREE.Group(), material=new THREE.MeshStandardMaterial();
      root.userData.performanceBatch=true;
      root.add(new THREE.Mesh(new THREE.BoxGeometry(),material),new THREE.Mesh(new THREE.BoxGeometry(),material));
      area.add(root);
      scene.add(area);
      return root;
    });
    const batches=()=>roots.map(root=>(root.getObjectByName('performance.scenery-batch') as THREE.Mesh).geometry);
    let original: THREE.BufferGeometry[]=[];
    effects.render(renderer(()=>{original=batches();}),scene,camera,{x:0,z:0});
    const retired=vi.spyOn(original[0]!,'dispose'), retained=vi.spyOn(original[1]!,'dispose');
    effects.releaseScenery(areas[0]!);
    expect(retired).toHaveBeenCalledOnce();
    expect(retained).not.toHaveBeenCalled();
    effects.render(renderer(()=>{
      expect(batches()[0]).not.toBe(original[0]);
      expect(batches()[1]).toBe(original[1]);
    }),scene,camera,{x:0,z:0});
    effects.clear();
    expect(retained).toHaveBeenCalledOnce();
    expect(retired).toHaveBeenCalledOnce();
  });

  it('combines static scenery without combining doors or hidden container states', () => {
    const scene = new THREE.Scene(), root = new THREE.Group(), effects = new PerformanceScene();
    root.userData.performanceBatch = true; root.position.set(20, 0, 10); scene.add(root);
    const material = new THREE.MeshStandardMaterial();
    const a = new THREE.Mesh(new THREE.BoxGeometry(), material), b = new THREE.Mesh(new THREE.BoxGeometry(), material);
    b.position.x = 2; root.add(a, b);
    const hinge = new THREE.Group(), door = new THREE.Mesh(new THREE.BoxGeometry(), material);
    hinge.add(door); root.add(hinge);
    const hidden = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ color: 0xff0000 }));
    hidden.visible = false; root.add(hidden);
    effects.render(renderer(() => {
      expect(a.visible).toBe(false); expect(b.visible).toBe(false); expect(door.visible).toBe(true);
      const batch = root.getObjectByName('performance.scenery-batch') as THREE.Mesh;
      expect(batch).toBeDefined(); expect(batch.geometry.getAttribute('position').count).toBe(72);
      batch.geometry.computeBoundingBox(); expect(batch.geometry.boundingBox!.max.x).toBeCloseTo(2.5);
    }), scene, new THREE.PerspectiveCamera(), { x: 20, z: 10 });
    expect(a.visible).toBe(true); expect(hidden.visible).toBe(false); expect(root.children).toHaveLength(4);
    material.opacity = .3;
    effects.render(renderer(() => { expect(a.visible).toBe(true); expect(root.getObjectByName('performance.scenery-batch')).toBeUndefined(); }),
      scene, new THREE.PerspectiveCamera(), { x: 20, z: 10 });
    effects.clear();
  });

  it('uses low-detail trees and hides distant trim only during the draw, including failed draws', () => {
    const scene = new THREE.Scene(), effects = new PerformanceScene(), trees = new RegionalTrees();
    const tree = trees.create('forest', .4); tree.position.x = 40; scene.add(tree);
    const detail = new THREE.Group(); detail.userData.performanceDetail = true; detail.position.x = 40; scene.add(detail);
    const near = tree.getObjectByName('tree.detail.near')!, far = tree.getObjectByName('tree.detail.far')!;
    const triangles = (root: THREE.Object3D): number => { let total = 0; root.traverse(child => { if (child instanceof THREE.Mesh) total += (child.geometry.index?.count ?? child.geometry.getAttribute('position').count) / 3; }); return total; };
    expect(triangles(far)).toBeLessThan(triangles(near) / 10);
    const fail = renderer(() => { expect(near.visible).toBe(false); expect(far.visible).toBe(true); expect(detail.visible).toBe(false); throw new Error('draw failed'); });
    expect(() => effects.render(fail, scene, new THREE.PerspectiveCamera(), { x: 0, z: 0 })).toThrow('draw failed');
    expect(near.visible).toBe(true); expect(far.visible).toBe(false); expect(detail.visible).toBe(true);
    expect(scene.matrixWorldAutoUpdate).toBe(true);
    effects.render(renderer(() => { expect(near.visible).toBe(true); expect(far.visible).toBe(false); expect(detail.visible).toBe(true); }), scene, new THREE.PerspectiveCamera(), { x: 40, z: 0 });
    effects.clear(); trees.dispose();
  });

  it('keeps tree and trim detail stable while stepping back and forth on the threshold', () => {
    const scene = new THREE.Scene(), effects = new PerformanceScene(), trees = new RegionalTrees();
    const tree = trees.create('forest', .4), trim = new THREE.Group();
    trim.userData.performanceDetail = true;
    trim.position.x = 4;
    scene.add(tree, trim);
    const near = tree.getObjectByName('tree.detail.near')!;
    for (const [distance, detailed] of [[23.9, true], [24.1, false], [23.9, false], [23, true], [24, true]] as const) {
      effects.render(renderer(() => {
        expect(near.visible).toBe(detailed);
        expect(trim.visible).toBe(detailed);
      }), scene, new THREE.PerspectiveCamera(), { x: -distance, z: 0 });
    }
    effects.clear(); trees.dispose();
  });

  it('releases simplified materials when the original entity is disposed', () => {
    const effects = new PerformanceScene(), scene = new THREE.Scene(), source = new THREE.MeshStandardMaterial();
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(), source); scene.add(mesh);
    let dispose: ReturnType<typeof vi.spyOn> | undefined;
    effects.render(renderer(() => { dispose = vi.spyOn(mesh.material, 'dispose'); }), scene, new THREE.PerspectiveCamera(), { x: 0, z: 0 });
    source.dispose(); expect(dispose).toHaveBeenCalledOnce(); effects.clear();
  });
});
