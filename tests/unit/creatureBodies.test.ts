import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { checkPackedActor } from './packedActor';
import type { SpeciesId } from '../../src/simulation/state';
import { createCreatureRig, createSaddle, mountSeatOffset, type CreatureMotion } from '../../src/three/characterRigs';
import { creatureStride } from '../../src/three/creatureAnimation';
import { CREATURE_BODIES, createCreatureBody, creatureTemplate, type CreatureBodyRig } from '../../src/three/creatureBodies';
import { createSculptedCreature } from '../../src/three/creatureModels';

const PAWS = ['handL', 'handR', 'footL', 'footR'];
/** Limits for each model. `feet` follow the ground; `ridden` species keep a back under the saddle. */
const LIMITS: Partial<Record<SpeciesId, { near: number; far: number; bytes: number; feet: string[]; ridden?: boolean }>> = {
  snarlfox: { near: 3100, far: 840, bytes: 580_000, feet: PAWS },
  'bulwark-boar': { near: 3600, far: 880, bytes: 640_000, feet: PAWS, ridden: true },
  'glade-stag': { near: 3900, far: 900, bytes: 640_000, feet: PAWS, ridden: true },
  craghopper: { near: 3000, far: 900, bytes: 660_000, feet: PAWS },
  masonmole: { near: 3700, far: 900, bytes: 660_000, feet: PAWS },
  slingtail: { near: 3700, far: 900, bytes: 660_000, feet: PAWS },
  tuftle: { near: 3900, far: 900, bytes: 660_000, feet: PAWS },
  quillfinch: { near: 3700, far: 900, bytes: 660_000, feet: ['footL', 'footR'] },
  mistmoth: { near: 3400, far: 900, bytes: 660_000, feet: [] },
};

const species = Object.keys(CREATURE_BODIES) as SpeciesId[];
it('every Blender creature has limits', () => { expect(Object.keys(LIMITS)).toEqual(species); });

describe.each(species)('the Blender %s', (id) => {
  const limits = LIMITS[id]!;
  const file = readFileSync(`public${CREATURE_BODIES[id]!.path}`);
  const jsonLength = file.readUInt32LE(12);
  const json = JSON.parse(file.subarray(20, 20 + jsonLength).toString());
  let template: ReturnType<typeof creatureTemplate>;

  beforeAll(async () => {
    // Node cannot decode the maps; everything else is read as the game reads it.
    const bare = structuredClone(json);
    delete bare.images; delete bare.textures; delete bare.samplers; delete bare.extensionsRequired; delete bare.extensionsUsed;
    bare.materials = [{ name: id }];
    bare.buffers[0].uri = `data:application/octet-stream;base64,${file.subarray(28 + jsonLength).toString('base64')}`;
    template = creatureTemplate(id, await new GLTFLoader().parseAsync(JSON.stringify(bare), '') as never);
  });

  const build = (): CreatureBodyRig => createCreatureBody(id, template)!;
  /** The drawn points that follow `bone`, in the world. */
  function points(rig: CreatureBodyRig, bone: string): THREE.Vector3[] {
    rig.root.updateMatrixWorld(true);
    const index = rig.near.skeleton.bones.findIndex((candidate) => candidate.name === bone), found: THREE.Vector3[] = [];
    const { skinIndex, position } = rig.near.geometry.attributes;
    for (let i = 0; i < position!.count; i++) if (skinIndex!.getX(i) === index) found.push(rig.near.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(rig.near.matrixWorld));
    return found;
  }
  const lowest = (rig: CreatureBodyRig, bone: string) => Math.min(...points(rig, bone).map((point) => point.y));
  const pose = (rig: CreatureBodyRig) => Object.values(rig.joints).map((joint) => joint.quaternion.clone());
  const apart = (a: THREE.Quaternion[], b: THREE.Quaternion[]) => Math.max(...a.map((q, i) => q.angleTo(b[i]!)));

  it('costs less than the sculpt it replaced', () => {
    checkPackedActor(template.scene, id);
    const triangles = (name: string) => {
      const mesh = json.meshes[json.nodes.find((node: { name: string }) => node.name === name).mesh];
      expect(mesh.primitives).toHaveLength(1);
      return json.accessors[mesh.primitives[0].indices].count / 3;
    };
    let old = 0;
    createSculptedCreature(id).root.traverse((part) => { if (part instanceof THREE.Mesh) old += (part.geometry.index?.count ?? part.geometry.attributes.position!.count) / 3; });
    expect(triangles(id)).toBeLessThan(old);
    expect(triangles(id)).toBeLessThanOrEqual(limits.near);
    expect(triangles(`${id}-far`)).toBeLessThanOrEqual(limits.far);
    expect(json.materials).toHaveLength(1);
    expect(json.images).toHaveLength(3);
    expect(file.length).toBeLessThan(limits.bytes);
  });

  it('falls back to the sculpt until the file has loaded', () => {
    expect(createCreatureBody(id)).toBeNull();
    expect(createCreatureRig(id).root.getObjectByName(id)).toBeUndefined();
  });

  it('stands on the ground, faces -z and is about the size of the sculpt', () => {
    const rig = build(), old = new THREE.Box3().setFromObject(createSculptedCreature(id).root), box = new THREE.Box3();
    rig.animate(0, 'idle', false); rig.root.updateMatrixWorld(true); box.setFromObject(rig.near, true);
    expect(box.min.y).toBeGreaterThan(-.03);
    if (limits.feet.length) expect(box.min.y).toBeLessThan(.03);
    expect(Math.abs(box.max.y / old.max.y - 1)).toBeLessThan(.2);
    expect(rig.root.userData.modelHeight).toBeCloseTo(box.max.y, 1);
    expect(rig.joints.head!.getWorldPosition(new THREE.Vector3()).z).toBeLessThan(-.1);
    // A rider's height is read from the body joint.
    expect(rig.joints.body!.position.y).toBeCloseTo(.5, 2);
  });

  it('keeps its feet out of the ground, and planted while they carry it', () => {
    const rig = build(), steps = 40;
    for (const [motion, stride] of [['walk', creatureStride(id, 1)], ['run', creatureStride(id, 5)]] as [CreatureMotion, number][]) {
      for (const foot of limits.feet) {
        const slips: number[] = []; let before: number | null = null;
        for (let i = 0; i <= steps; i++) {
          rig.animate(5_000, motion, false, { phase: i / steps });
          const low = lowest(rig, foot), z = points(rig, foot).reduce((sum, point) => sum + point.z, 0) / points(rig, foot).length;
          expect(low, `${motion} ${foot} at ${i}`).toBeGreaterThan(-.035);
          // On the ground the foot travels back exactly as fast as the body travels on.
          if (low < .02 && before !== null) slips.push(Math.abs(z - before - stride / steps));
          before = low < .02 ? z : null;
        }
        expect(slips.length, `${motion} ${foot} touches down`).toBeGreaterThan(3);
        slips.sort((a, b) => a - b);
        expect(slips[Math.floor(slips.length / 2)]! / (stride / steps), `${motion} ${foot} slips`).toBeLessThan(.35);
      }
    }
  });

  it('follows distance, not the clock, and holds still under reduced motion', () => {
    const rig = build();
    rig.animate(100, 'run', false, { phase: .2 }); const early = pose(rig);
    rig.animate(1_800, 'run', false, { phase: .2 });
    expect(apart(early.slice(1), pose(rig).slice(1))).toBeCloseTo(0, 2);
    rig.animate(3_000, 'idle', true); const still = pose(rig);
    rig.animate(7_000, 'attack', true, { progress: .5, glance: .5 });
    expect(apart(still, pose(rig))).toBeCloseTo(0, 2);
  });

  it('lunges, flinches, and turns its head to the player only while calm', () => {
    const rig = build(); rig.root.position.set(7, 0, 11);
    rig.animate(0, 'idle', false); const rest = pose(rig);
    for (const [motion, progress] of [['attack', .4], ['hit', .2], ['assist', .3]] as [CreatureMotion, number][]) {
      rig.animate(1_000, motion, false, { progress });
      expect(apart(rest, pose(rig)), motion).toBeGreaterThan(.15);
    }
    expect(rig.root.position.toArray()).toEqual([7, 0, 11]);
    const facing = () => { rig.root.updateMatrixWorld(true); return new THREE.Vector3(0, 0, 1).transformDirection(rig.joints.head!.matrixWorld).x; };
    for (let i = 1; i <= 60; i++) rig.animate(210_000 + i, 'idle', false, { glance: 0, deltaSeconds: 1 / 60 });
    const ahead = facing();
    for (let i = 1; i <= 60; i++) rig.animate(210_060 + i, 'idle', false, { glance: .5, deltaSeconds: 1 / 60 });
    // Creatures face -z, where a left turn (positive yaw) looks toward -x.
    expect(ahead - facing()).toBeGreaterThan(.12);
  });

  it('flushes as a warned attack nears, holds its pose under reduced motion, and cools after', () => {
    const rig = build(), other = build(), { color, emissive } = rig.near.material as THREE.MeshStandardMaterial;
    rig.animate(0, 'idle', true); other.animate(0, 'idle', true);
    const cool = [color.getHex(), emissive.getHex()], rest = pose(rig);
    rig.animate(100, 'windup', true, { progress: .18, tell: .5 }); const half = color.r;
    expect(apart(rest, pose(rig))).toBeGreaterThan(.02);
    rig.animate(200, 'windup', true, { progress: .18, tell: 1 });
    expect(color.r).toBeGreaterThan(half);
    expect(emissive.r).toBeGreaterThan(emissive.b);
    expect((other.near.material as THREE.MeshStandardMaterial).color.getHex()).toBe(cool[0]);
    rig.animate(300, 'idle', true);
    expect([color.getHex(), emissive.getHex()]).toEqual(cool);
  });

  it('poses each one on its own, sharing one geometry', () => {
    const a = build(), b = build();
    a.animate(0, 'idle', false); b.animate(0, 'attack', false, { progress: .35 });
    expect(a.near.geometry).toBe(b.near.geometry);
    expect(a.near.material).not.toBe(b.near.material);
    expect(apart(pose(a), pose(b))).toBeGreaterThan(.1);
  });

  if (limits.ridden) it('keeps its back just under the saddle', () => {
    const rig = build(), seat = mountSeatOffset(id), saddle = createSaddle(id);
    rig.animate(0, 'idle', true); rig.root.add(saddle); rig.root.updateMatrixWorld(true);
    const back = Math.max(...['body', 'chest'].flatMap((bone) => points(rig, bone)).filter((p) => Math.abs(p.x) < .1 && Math.abs(p.z - seat.z) < .15).map((p) => p.y));
    expect(back).toBeLessThan(seat.y + .02);
    expect(back).toBeGreaterThan(new THREE.Box3().setFromObject(saddle).min.y);
  });
});
