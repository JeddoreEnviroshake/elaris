import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { PROP_MODELS, propParts, type PropModelId } from '../../src/three/propModels';

/** What each prop may cost and where it must stand; `height` and `reach` come from its contract. */
const LIMITS: Partial<Record<PropModelId, { parts: string[]; triangles: number; bytes: number; height: number; reach: [number, number] }>> = {
  'supply-cart': { parts: ['cart', 'cargo'], triangles: 3400, bytes: 420_000, height: 1.3, reach: [1.3, 1.1] },
  'globe-key': { parts: ['shaft', 'ice', 'collar', 'stem', 'bow'], triangles: 6500, bytes: 620_000, height: 4.2, reach: [1.05, 1.05] },
};

describe.each(Object.keys(PROP_MODELS) as PropModelId[])('the Blender %s', (id) => {
  const limits = LIMITS[id]!;
  const file = readFileSync(`public${PROP_MODELS[id]}`);
  const jsonLength = file.readUInt32LE(12);
  const json = JSON.parse(file.subarray(20, 20 + jsonLength).toString());
  let scene: THREE.Group;

  beforeAll(async () => {
    const bare = structuredClone(json);
    delete bare.images; delete bare.textures; delete bare.samplers; delete bare.extensionsRequired; delete bare.extensionsUsed;
    bare.materials = [{ name: id }];
    bare.buffers[0].uri = `data:application/octet-stream;base64,${file.subarray(28 + jsonLength).toString('base64')}`;
    ({ scene } = await new GLTFLoader().parseAsync(JSON.stringify(bare), ''));
  });

  it('has its parts on one material, inside its cost', () => {
    const meshes = propParts(id, limits.parts, scene)!;
    expect(meshes).toHaveLength(limits.parts.length);
    expect(new Set(meshes.map((mesh) => mesh.material)).size).toBe(1);
    expect(meshes.reduce((sum, mesh) => sum + mesh.geometry.index!.count / 3, 0)).toBeLessThanOrEqual(limits.triangles);
    expect(json.materials).toHaveLength(1);
    expect(file.length).toBeLessThan(limits.bytes);
    expect(meshes[0]!.userData.sharedModelGeometry).toBe(true);
  });

  it('stands on the ground within its site', () => {
    const box = new THREE.Box3();
    for (const mesh of propParts(id, limits.parts, scene)!) box.expandByObject(mesh, true);
    expect(box.min.y).toBeGreaterThan(-.12);
    expect(box.min.y).toBeLessThan(.03);
    expect(box.max.y).toBeLessThanOrEqual(limits.height);
    expect(Math.max(-box.min.x, box.max.x)).toBeLessThanOrEqual(limits.reach[0]);
    expect(Math.max(-box.min.z, box.max.z)).toBeLessThanOrEqual(limits.reach[1]);
  });

  it('keeps the simple one until the file has loaded', () => { expect(propParts(id, limits.parts)).toBeNull(); });
});
