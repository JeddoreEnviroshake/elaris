import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { checkPackedActor } from './packedActor';
import { RAIDER_BODY } from '../../src/content/raiders';
import { HOLLOW_SHARD_HEIGHT } from '../../src/simulation/hollowShards';
import type { RaiderKindId } from '../../src/simulation/state';
import { createRaiderRig } from '../../src/three/raiderRigs';
import { RAIDER_MODELS, createRaiderModel, raiderTemplate, type RaiderModelRig } from '../../src/three/raiderModels';

/** Triangles of the rig each model replaced, its distant copy's limit, and what strikes and stands. */
const LIMITS: Partial<Record<RaiderKindId, { near: number; far: number; bytes: number; feet: string[]; weapon: string; reach: number; spits?: boolean }>> = {
  sentinel: { near: 1252, far: 560, bytes: 500_000, feet: ['shinL', 'shinR'], weapon: 'foreL', reach: .12 },
  watcher: { near: 1592, far: 640, bytes: 320_000, feet: [], weapon: 'bladeL', reach: .12 },
  // The sculpted Scavenger drew 7,433.
  scavenger: { near: 3200, far: 800, bytes: 500_000, feet: ['footL', 'footR'], weapon: 'handL', reach: .05 },
  // The sculpted Drifter drew 7,693.
  drifter: { near: 3400, far: 840, bytes: 560_000, feet: ['footL', 'footR'], weapon: 'handL', reach: .12 },
  // The sculpted Stalker drew 7,429.
  stalker: { near: 3400, far: 840, bytes: 560_000, feet: ['footL', 'footR'], weapon: 'handL', reach: .1 },
  // The sculpted Poacher drew 7,429.
  poacher: { near: 3200, far: 840, bytes: 560_000, feet: ['footL', 'footR'], weapon: 'handL', reach: .3 },
  // The sculpted Breaker drew 9,213.
  breaker: { near: 3400, far: 840, bytes: 580_000, feet: ['footL', 'footR'], weapon: 'fist', reach: .15 },
  // The sculpted Spitter drew 5,545. It never strikes: the shard leaves its mouth.
  spitter: { near: 2700, far: 840, bytes: 480_000, feet: ['handL', 'handR', 'footL', 'footR'], weapon: 'jaw', reach: 0, spits: true },
};

const kinds = Object.keys(RAIDER_MODELS) as RaiderKindId[];
it('every Blender raider has limits', () => { expect(Object.keys(LIMITS)).toEqual(kinds); });

describe.each(kinds)('the Blender %s', (kindId) => {
  const limits = LIMITS[kindId]!;
  const file = readFileSync(`public${RAIDER_MODELS[kindId]!.path}`);
  const jsonLength = file.readUInt32LE(12);
  const json = JSON.parse(file.subarray(20, 20 + jsonLength).toString());
  let template: ReturnType<typeof raiderTemplate>;

  beforeAll(async () => {
    // Node cannot decode the maps; everything else is read as the game reads it.
    const bare = structuredClone(json);
    delete bare.images; delete bare.textures; delete bare.samplers; delete bare.extensionsRequired; delete bare.extensionsUsed;
    bare.materials = [{ name: kindId }];
    bare.buffers[0].uri = `data:application/octet-stream;base64,${file.subarray(28 + jsonLength).toString('base64')}`;
    template = raiderTemplate(kindId, await new GLTFLoader().parseAsync(JSON.stringify(bare), '') as never);
  });

  const build = (): RaiderModelRig => createRaiderModel(kindId, template)!;
  /** Lowest skinned point among the vertices that follow `bone`. */
  function lowest(rig: RaiderModelRig, bone: string): number {
    const mesh = rig.near as THREE.SkinnedMesh, point = new THREE.Vector3();
    rig.root.updateMatrixWorld(true);
    const index = mesh.skeleton.bones.findIndex((candidate) => candidate.name === bone);
    let low = Infinity;
    for (let i = 0; i < mesh.geometry.attributes.position!.count; i++) {
      if (mesh.geometry.attributes.skinIndex!.getX(i) === index) low = Math.min(low, mesh.getVertexPosition(i, point).applyMatrix4(mesh.matrixWorld).y);
    }
    return low;
  }
  /** How far the most-turned joint differs between two rigs or moments. */
  const pose = (rig: RaiderModelRig) => Object.values(rig.joints).map((joint) => joint.quaternion.clone());
  const apart = (a: THREE.Quaternion[], b: THREE.Quaternion[]) => Math.max(...a.map((q, i) => q.angleTo(b[i]!)));

  it('stays inside the cost of the rig it replaced', () => {
    checkPackedActor(template.scene, kindId);
    const triangles = (name: string) => {
      const mesh = json.meshes[json.nodes.find((node: { name: string }) => node.name === name).mesh];
      expect(mesh.primitives).toHaveLength(1);
      return json.accessors[mesh.primitives[0].indices].count / 3;
    };
    expect(triangles(kindId)).toBeLessThanOrEqual(limits.near);
    expect(triangles(`${kindId}-far`)).toBeLessThanOrEqual(limits.far);
    expect(json.materials).toHaveLength(1);
    expect(json.images).toHaveLength(3);
    expect(file.length).toBeLessThan(limits.bytes);
  });

  it('falls back to the simple rig until the file has loaded', () => {
    expect(createRaiderModel(kindId)).toBeNull();
    expect(createRaiderRig(kindId).root.getObjectByName(kindId)).toBeUndefined();
  });

  it('fills the body the simulation aims at', () => {
    const rig = build(), box = new THREE.Box3(), { top } = RAIDER_BODY[kindId];
    rig.animate(0, 'idle', false);
    rig.root.updateMatrixWorld(true);
    box.setFromObject(rig.near, true);
    expect(box.min.y).toBeGreaterThan(-.05);
    if (limits.feet.length) expect(box.min.y).toBeCloseTo(0, 1);
    expect(box.max.y).toBeGreaterThan(top - .15);
    expect(box.max.y).toBeLessThanOrEqual(top + .05);
  });

  it('never sinks into the ground, and strikes as the hit lands', () => {
    const rig = build();
    if (limits.feet.length) for (let ms = 60; ms <= 900; ms += 60) {
      rig.animate(ms - 60 + 5_000, 'walk', false); rig.animate(ms + 5_000, 'walk', false);
      if (ms > 240) expect(Math.min(...limits.feet.map((foot) => lowest(rig, foot))), `walk ${ms}`).toBeGreaterThan(-.03);
    }
    rig.animate(9_000, 'windup', false, 0);
    rig.animate(9_600, 'windup', false, .8);
    const raised = lowest(rig, limits.weapon);
    rig.animate(9_900, 'windup', false, 1);
    const struck = lowest(rig, limits.weapon);
    if (limits.spits) {
      rig.root.updateMatrixWorld(true);
      const mouth = rig.joints.mouth!.getWorldPosition(new THREE.Vector3());
      expect(mouth.y).toBeCloseTo(HOLLOW_SHARD_HEIGHT, 1);
      expect(mouth.z).toBeGreaterThan(.5);
      // The throat fills, then empties with the shot.
      expect(rig.joints.throat!.scale.x).toBeLessThan(1);
      rig.animate(10_500, 'windup', false, .85); rig.animate(11_000, 'windup', false, .85);
      expect(rig.joints.throat!.scale.x).toBeGreaterThan(1.5);
      rig.animate(11_500, 'windup', false, 1);
    } else {
      expect(struck).toBeLessThan(limits.reach);
      expect(struck).toBeGreaterThan(-.05);
      expect(raised - struck).toBeGreaterThan(RAIDER_BODY[kindId].top * .3);
    }
    // The counter window opens from the pose the hit ended in.
    const before = pose(rig);
    rig.animate(limits.spits ? 11_516 : 9_916, 'open', false);
    expect(apart(before, pose(rig))).toBeLessThan(.05);
  });

  it('keeps the telegraph and drops the looping motion under reduced motion', () => {
    const rig = build(), glow = rig.near.material as THREE.MeshStandardMaterial;
    rig.animate(0, 'walk', true);
    const still = pose(rig);
    rig.animate(450, 'walk', true);
    expect(apart(still, pose(rig))).toBeCloseTo(0);
    const rest = glow.emissiveIntensity;
    rig.animate(500, 'windup', true, 1);
    expect(glow.emissiveIntensity).toBeGreaterThan(rest * 3);
  });

  it('poses each one on its own, sharing one geometry', () => {
    const a = build(), b = build();
    a.animate(0, 'idle', false); b.animate(0, 'windup', false, 1);
    expect(a.near.geometry).toBe(b.near.geometry);
    expect(a.near.material).not.toBe(b.near.material);
    expect(apart(pose(a), pose(b))).toBeGreaterThan(.5);
    expect((a.far as THREE.SkinnedMesh).skeleton).toBe((a.near as THREE.SkinnedMesh).skeleton);
  });
});
