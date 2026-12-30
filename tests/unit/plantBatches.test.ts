import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { PlantArt, PlantBatches, type PlantForm } from '../../src/three/plantBatches';

/** A model as the library hands it over: scaled and centred on a child, turned by whoever places it. */
function model(): THREE.Group {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 2, .5), new THREE.MeshStandardMaterial());
  mesh.name = 'leaves'; mesh.receiveShadow = true;
  const content = new THREE.Group().add(mesh);
  content.scale.setScalar(.44); content.position.set(.1, .44, -.2);
  return new THREE.Group().add(content);
}

function field(instantiate = vi.fn(async (..._asked: unknown[]) => model())) {
  const art = new PlantArt({ instantiate }), plants = new PlantBatches(art);
  const meshes = () => plants.root.children as THREE.InstancedMesh[];
  const drawn = (name: string) => meshes().filter(mesh => mesh.name === name).reduce((sum, mesh) => sum + mesh.count, 0);
  const grow = (id: string, form: PlantForm, x: number, z: number, turn = 0) => plants.add(id, form, { x, z, turn });
  const settle = async () => { plants.sync(); await new Promise(resolve => setTimeout(resolve)); };
  return { art, plants, meshes, drawn, grow, settle, instantiate };
}

/** The tilt as the shader works it out, in the plant's own space. */
function shaderTilt(instance: THREE.Matrix4, phase: number, reach: number): THREE.Matrix4 {
  const { elements: e } = instance, tilt = reach * Math.sin(phase + e[12]! * .7 + e[14]! * .4);
  const turn = new THREE.Matrix4().extractRotation(instance);
  return turn.clone().transpose().multiply(new THREE.Matrix4().makeRotationZ(tilt)).multiply(turn);
}

describe('harvestable plants share batches', () => {
  it('draws an area of ferns in one call and its berry bushes by the 40-tile cell', async () => {
    const { plants, meshes, drawn, grow, settle } = field();
    for (let i = 0; i < 60; i++) grow(`fern-${i}`, 'plant', (i * 37) % 160 + .5, (i * 53) % 160 + .5);
    for (let i = 0; i < 40; i++) grow(`bush-${i}`, 'berry-bush', i * 4 + .5, 20.5);
    await settle();
    expect([meshes().filter(mesh => mesh.name === 'leaves').length, meshes().filter(mesh => mesh.name.startsWith('berries')).length]).toEqual([5, 4]);
    expect([drawn('leaves'), drawn('berries.fruit-and-calyxes')]).toEqual([100, 40]);
    expect(plants.models).toBe(100);
    for (const mesh of meshes()) expect([mesh.castShadow, mesh.receiveShadow]).toEqual([true, true]);
  });

  it('stands and tilts every plant exactly where its own model did', async () => {
    const { art, meshes, grow, settle } = field();
    const spots = [[12.5, 40.5, 6.48], [77.25, 3.5, .56], [150.5, 159.5, 25.52]] as const;
    spots.forEach(([x, z, turn], i) => grow(`p${i}`, 'plant', x, z, turn));
    await settle(); art.breathe(1_234_567);
    const { x: phase, y: reach } = art.sway.value, [mesh] = meshes(), instance = new THREE.Matrix4();
    spots.forEach(([x, z, turn], i) => {
      const root = new THREE.Group(), old = model(); old.rotation.y = turn; root.add(old);
      root.position.set(x, 0, z); root.rotation.z = Math.sin(1_234_567 * .00075 + x * .7 + z * .4) * .025; root.updateMatrixWorld(true);
      const leaves = old.children[0]!.children[0] as THREE.Mesh, source = leaves.geometry.getAttribute('position');
      const baked = mesh!.geometry.getAttribute('position');
      mesh!.getMatrixAt(i, instance); const now = instance.clone().multiply(shaderTilt(instance, phase, reach));
      for (let v = 0; v < source.count; v++) {
        const before = new THREE.Vector3().fromBufferAttribute(source, v).applyMatrix4(leaves.matrixWorld);
        expect(new THREE.Vector3().fromBufferAttribute(baked, v).applyMatrix4(now).distanceTo(before)).toBeLessThan(2e-5);
      }
    });
  });

  it('holds the swing where it was when motion is reduced', () => {
    const { art } = field();
    expect(art.sway.value.toArray()).toEqual([0, 0]);
    art.breathe(5000); const held = art.sway.value.toArray();
    expect(held).toEqual([3.75, .025]); expect(art.sway.value.toArray()).toEqual(held);
  });

  it('swaps a picked plant for a stub and back without touching the bushes', async () => {
    const { meshes, drawn, grow, plants, settle } = field();
    grow('a', 'plant', 10, 10); grow('b', 'plant', 11, 10); grow('c', 'berry-bush', 12, 10); await settle();
    const bush = () => meshes().filter(mesh => mesh.name.startsWith('berries'))[0]!.instanceMatrix.version, before = bush();
    grow('a', 'cut', 10, 10); plants.sync();
    expect([drawn('plant.stub'), drawn('leaves'), plants.models]).toEqual([1, 2, 2]);
    grow('a', 'plant', 10, 10); plants.sync();
    expect([drawn('plant.stub'), drawn('leaves')]).toEqual([0, 3]);
    expect(meshes().some(mesh => mesh.name === 'plant.stub')).toBe(false);
    expect(bush()).toBe(before);
    plants.remove('a'); plants.remove('b'); plants.remove('c'); plants.sync();
    expect(meshes()).toEqual([]);
  });

  it('has the stub and the berries ready for the shader warm-up before any model loads', () => {
    const { art, instantiate } = field();
    expect(art.warmup.children.map(child => child.name)).toEqual(['berries.fruit-and-calyxes', 'plant.stub']);
    expect(instantiate).not.toHaveBeenCalled();
  });

  it('warms up both growing plants behind the first loading cover', async () => {
    const { art, instantiate } = field();
    await art.ready(); await art.ready();
    expect(instantiate.mock.calls.map(([key]: unknown[]) => key)).toEqual(['entrance.fern', 'entrance.bush']);
    expect(art.warmup.children.map(child => child.name)).toEqual(['berries.fruit-and-calyxes', 'plant.stub', 'leaves', 'leaves']);
  });

  it('fetches a model once, draws what was waiting for it, and tries again after a failure', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const instantiate = vi.fn(async (..._asked: unknown[]) => model()).mockRejectedValueOnce(new Error('offline'));
    const { drawn, grow, settle } = field(instantiate);
    grow('a', 'plant', 10, 10); await settle();
    expect(drawn('leaves')).toBe(0); expect(warn).toHaveBeenCalledOnce();
    await settle(); expect(instantiate).toHaveBeenCalledTimes(1);
    grow('b', 'plant', 11, 10); await settle();
    expect(drawn('leaves')).toBe(2);
    grow('c', 'plant', 12, 10); await settle();
    expect(drawn('leaves')).toBe(3); expect(instantiate).toHaveBeenCalledTimes(2);
    warn.mockRestore();
  });

  it('shares its materials between areas, and frees them only with the art', async () => {
    const { art, plants, meshes, grow, settle } = field(), next = new PlantBatches(art);
    grow('a', 'plant', 10, 10); await settle();
    next.add('b', 'plant', { x: 5, z: 5, turn: 0 }); next.sync();
    const [mesh] = meshes(), other = next.root.children[0] as THREE.InstancedMesh;
    expect([other.material, other.customDepthMaterial]).toEqual([mesh!.material, mesh!.customDepthMaterial]);
    const freed = vi.fn(); (mesh!.material as THREE.Material).addEventListener('dispose', freed); mesh!.geometry.addEventListener('dispose', freed);
    plants.dispose(); (mesh!.material as THREE.Material).dispose();
    expect(freed).not.toHaveBeenCalled(); expect(next.root.children.length).toBe(1);
    art.dispose(); expect(freed).toHaveBeenCalledTimes(2);
  });

  it('leaves a dropped area alone when its model arrives late', async () => {
    const { plants, meshes, grow } = field();
    grow('a', 'plant', 10, 10); plants.sync(); plants.dispose();
    await new Promise(resolve => setTimeout(resolve));
    expect(meshes()).toEqual([]);
  });
});
