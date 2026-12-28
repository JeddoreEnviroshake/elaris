import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import type { BuildingDefinitionId, BuildingState } from '../../src/simulation/state';
import { ConstructionArt, placeConstruction } from '../../src/three/constructionArt';

const part = (definitionId: BuildingDefinitionId, tileX: number, tileY: number, extra: Partial<BuildingState> = {}): BuildingState =>
  ({ id: `${definitionId}-${tileX}-${tileY}`, definitionId, tileX, tileY, ...extra });

function base() {
  const art = new ConstructionArt();
  const place = (building: BuildingState, wear = 0) => {
    const root = new THREE.Group(); placeConstruction(root, building);
    expect(art.attachStatic(root, building, wear)).toBe(true);
  };
  const meshes = () => art.root.children as THREE.InstancedMesh[];
  const named = (text: string) => meshes().filter(mesh => mesh.name.includes(text));
  /** Panels drawn. A part's meshes share one name, so each batch counts once. */
  const drawn = (text: string) => [...new Map(named(text).map(mesh => [mesh.name, mesh.visible ? mesh.count : 0])).values()]
    .reduce((sum, count) => sum + count, 0);
  /** Matrix uploads so far, by batch: what a sync rewrote. */
  const writes = () => new Map(meshes().map(mesh => [mesh, mesh.instanceMatrix.version]));
  const rewritten = (before: Map<THREE.InstancedMesh, number>) =>
    [...new Set(meshes().filter(mesh => before.get(mesh) !== mesh.instanceMatrix.version).map(mesh => mesh.name))].sort();
  return { art, place, meshes, named, drawn, writes, rewritten };
}

describe('ceilings share their base\'s batches', () => {
  it('draws a 168-panel roof in at most eight calls, each panel where its own model stood', () => {
    const { art, place, named, drawn } = base();
    const roof: BuildingState[] = [];
    for (let x = 0; x < 14; x++) for (let z = 0; z < 12; z++) roof.push(part('wood-ceiling', 60 + x, 96 + z, { ceilingLevel: 1 + x % 2, rotated: z % 3 === 0 }));
    roof.forEach(panel => place(panel)); art.sync();
    expect(named('wood-ceiling').length).toBeLessThanOrEqual(8);
    expect(drawn('wood-ceiling')).toBe(168);
    const stood = (mesh: THREE.Object3D) => mesh.matrixWorld.elements.map(value => value.toFixed(4)).join();
    const old = new Set<string>(), now = new Set<string>();
    for (const panel of roof) {
      const root = new THREE.Group(); placeConstruction(root, panel); root.add(art.create(panel)); root.updateMatrixWorld(true);
      root.traverse(child => { if (child instanceof THREE.Mesh) old.add(stood(child)); });
    }
    const matrix = new THREE.Object3D();
    for (const mesh of named('wood-ceiling')) for (let i = 0; i < mesh.count; i++) { mesh.getMatrixAt(i, matrix.matrixWorld); now.add(stood(matrix)); }
    expect(now).toEqual(old);
    for (const mesh of named('wood-ceiling')) expect([mesh.castShadow, mesh.receiveShadow]).toEqual([true, true]);
    art.dispose();
  });

  it('hides and returns one panel without touching any other batch', () => {
    const { art, place, drawn, writes, rewritten } = base();
    for (let x = 0; x < 4; x++) { place(part('wood-ceiling', 60 + x, 96)); place(part('wood-floor', 60 + x, 96)); }
    place(part('wood-ceiling', 72, 96)); art.sync();
    let before = writes();
    art.show('wood-ceiling-61-96', false); art.sync();
    expect(drawn('wood-ceiling:5,8')).toBe(3);
    expect(rewritten(before)).toEqual(['construction.instances.wood-ceiling:5,8']);
    before = writes();
    art.show('wood-ceiling-61-96', false); art.sync();
    expect(rewritten(before)).toEqual([]);
    art.show('wood-ceiling-61-96', true); art.sync();
    expect(drawn('wood-ceiling:5,8')).toBe(4);
    art.dispose();
  });

  it('draws nothing for a batch whose panels are all hidden, and brings it back', () => {
    const { art, place, named } = base();
    place(part('wood-ceiling', 60, 96)); art.sync();
    art.show('wood-ceiling-60-96', false); art.sync();
    expect(named('wood-ceiling').every(mesh => !mesh.visible)).toBe(true);
    art.show('wood-ceiling-60-96', true); art.sync();
    expect(named('wood-ceiling').every(mesh => mesh.visible && mesh.count === 1)).toBe(true);
    art.dispose();
  });

  it('takes a broken panel out at once and lights the floor it covered', () => {
    const { art, place, named, drawn, writes, rewritten } = base();
    for (let x = 0; x < 3; x++) { place(part('wood-ceiling', 60 + x, 96)); place(part('wood-floor', 60 + x, 96)); }
    place(part('wood-floor', 72, 96)); place(part('wood-wall', 60, 96, { boundaryEdge: 'west' })); art.sync();
    const shade = () => { const colour = new THREE.Color(); return [0, 1, 2].map(i => { named('wood-floor:5,8')[0]!.getColorAt(i, colour); return colour.r; }); };
    expect(shade().every(red => red < 1)).toBe(true);
    const before = writes();
    art.remove('wood-ceiling-61-96'); art.sync();
    expect(drawn('wood-ceiling')).toBe(2);
    expect(shade().map(red => red === 1)).toEqual([false, true, false]);
    // The wall beside it and the floor in the next cell were left alone.
    expect(rewritten(before)).toEqual(['construction.instances.wood-ceiling:5,8', 'construction.instances.wood-floor:5,8']);
    art.dispose();
  });

  it('moves a damaged or upgraded panel to a batch that looks the part', () => {
    const { art, place, drawn } = base();
    for (let x = 0; x < 3; x++) place(part('wood-ceiling', 60 + x, 96));
    art.sync();
    const panel = part('wood-ceiling', 61, 96);
    art.remove(panel.id); place(panel, .73); art.sync();
    expect([drawn('wood-ceiling:'), drawn('wood-ceiling-wear0.73:')]).toEqual([2, 1]);
    art.remove(panel.id); place({ ...panel, definitionId: 'stone-ceiling' }); art.sync();
    expect([drawn('wood-ceiling:'), drawn('wood-ceiling-wear0.73:'), drawn('stone-ceiling:')]).toEqual([2, 0, 1]);
    art.dispose();
  });

  it('keeps the even grain on ceilings and the shifted grain on every other batch', () => {
    const { art, place, named } = base();
    place(part('wood-ceiling', 60, 96)); place(part('wood-floor', 60, 96)); art.sync();
    const drift = (text: string) => {
      const shader = { uniforms: {} as Record<string, THREE.IUniform>, vertexShader: '', fragmentShader: '' };
      (named(text)[0]!.material as THREE.Material).onBeforeCompile(shader as never, null as never);
      return shader.uniforms['drift']!.value as number;
    };
    expect([drift('wood-ceiling'), drift('wood-floor')]).toEqual([0, 1]);
    art.dispose();
  });

  it('gives the third-person camera the roofs in reach, without the hidden panels', () => {
    const { art, place } = base();
    for (let x = 0; x < 3; x++) place(part('wood-ceiling', 60 + x, 96, { ceilingLevel: 1 }));
    place(part('wood-ceiling', 100, 96)); place(part('wood-floor', 60, 96)); art.sync(); art.root.updateMatrixWorld(true);
    expect(new Set(art.ceilingsNear(61, 97, 6).map(mesh => mesh.name))).toEqual(new Set(['construction.instances.wood-ceiling:5,8']));
    const ray = new THREE.Raycaster(new THREE.Vector3(61.5, .5, 96.5), new THREE.Vector3(0, 1, 0), 0, 5);
    expect(ray.intersectObjects(art.ceilingsNear(61, 97, 6), true).length).toBeGreaterThan(0);
    art.show('wood-ceiling-61-96', false); art.sync();
    expect(ray.intersectObjects(art.ceilingsNear(61, 97, 6), true)).toEqual([]);
    art.dispose();
  });

  it('frees every batch once', () => {
    const { art, place, meshes } = base();
    place(part('wood-ceiling', 60, 96)); art.sync();
    const freed = meshes().map(mesh => vi.spyOn(mesh.material as THREE.Material, 'dispose'));
    art.remove('wood-ceiling-60-96'); art.sync();
    expect(meshes()).toEqual([]);
    art.dispose();
    for (const spy of freed) expect(spy).toHaveBeenCalledOnce();
  });
});
