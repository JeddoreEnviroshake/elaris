import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { RAIDER_BODY } from '../content/raiders';
import type { RaiderKindId } from '../simulation/state';
import type { RaiderMotion, RaiderRig } from './raiderRigs';
import { HEIGHT_RANGE } from './terrainRelief';

/**
 * Raiders modelled, baked and animated in Blender (assets-src/blender): one
 * skinned mesh each, so one draw plus one for its shadow. The code-built rig
 * in raiderRigs.ts stays as the fallback until a file has loaded, or when it
 * cannot. Each file holds meshes `<kind>` and `<kind>-far` and the six clips.
 */
interface RaiderModelSpec { readonly path: string; readonly glow: number }
const CONSTRUCT_BLUE = 0x8fd8ff;
export const RAIDER_MODELS: Partial<Record<RaiderKindId, RaiderModelSpec>> = {
  sentinel: { path: '/assets/3d/elaris-constructs/sentinel.glb', glow: CONSTRUCT_BLUE },
  watcher: { path: '/assets/3d/elaris-constructs/watcher.glb', glow: CONSTRUCT_BLUE },
  scavenger: { path: '/assets/3d/elaris-constructs/scavenger.glb', glow: 0xff3a1c },
  drifter: { path: '/assets/3d/elaris-constructs/drifter.glb', glow: 0xff3a1c },
  stalker: { path: '/assets/3d/elaris-constructs/stalker.glb', glow: 0x3a98ff },
  poacher: { path: '/assets/3d/elaris-constructs/poacher.glb', glow: 0xff8412 },
  breaker: { path: '/assets/3d/elaris-constructs/breaker.glb', glow: 0xff5a1c },
  spitter: { path: '/assets/3d/elaris-constructs/spitter.glb', glow: 0x1fdc8c },
};

type ClipName = 'idle' | 'walk' | 'windup' | 'open' | 'stagger' | 'attack';
interface Clip { readonly duration: number; readonly tracks: ReadonlyMap<string, THREE.KeyframeTrack> }
interface Template { readonly scene: THREE.Group; readonly clips: Readonly<Record<ClipName, Clip>> }

const CLIP: Record<RaiderMotion, ClipName> = {
  idle: 'idle', walk: 'walk', charge: 'walk', attack: 'attack', windup: 'windup', open: 'open', stagger: 'stagger',
};
const LOOPS: ReadonlySet<ClipName> = new Set(['idle', 'walk', 'attack']);
/** Blend into each clip. `open` starts on the frame `windup` ends, so it needs none. */
const BLEND_MS: Record<ClipName, number> = { idle: 320, walk: 220, attack: 220, windup: 110, open: 40, stagger: 70 };

/** A charge is the walk at a run: the Breaker covers three tiles in about half a second. */
const CHARGE_PACE = 2.2;

/** Glow at rest and at the instant of impact: the telegraph that survives reduced motion. */
const GLOW_REST = 1.1;
const GLOW_IMPACT = 4.5;

const templates = new Map<RaiderKindId, Template>();
const loading = new Map<RaiderKindId, Promise<void>>();

export function raiderTemplate(kindId: RaiderKindId, gltf: { scene: THREE.Group; animations: THREE.AnimationClip[] }): Template {
  const clips = {} as Record<ClipName, Clip>;
  for (const name of new Set(Object.values(CLIP))) {
    const clip = gltf.animations.find((candidate) => candidate.name === name);
    if (!clip) throw new Error(`${kindId} model has no ${name} clip`);
    clips[name] = { duration: clip.duration, tracks: new Map(clip.tracks.map((track) => [track.name, track])) };
  }
  for (const name of [kindId, `${kindId}-far`]) {
    if (!(gltf.scene.getObjectByName(name) as THREE.SkinnedMesh | undefined)?.isSkinnedMesh) throw new Error(`${kindId} model has no ${name} mesh`);
  }
  return { scene: gltf.scene, clips };
}

/** Never rejects: a raider whose file is missing keeps its code-built rig. */
export async function loadRaiderModels(): Promise<void> {
  await Promise.all((Object.entries(RAIDER_MODELS) as [RaiderKindId, RaiderModelSpec][]).map(([kindId, { path }]) => {
    let pending = loading.get(kindId);
    if (!pending) {
      pending = new GLTFLoader().loadAsync(path).then((gltf) => { templates.set(kindId, raiderTemplate(kindId, gltf)); }).catch((error: unknown) => {
        loading.delete(kindId);
        console.warn(`The ${kindId} model did not load; using the simple one.`, error);
      });
      loading.set(kindId, pending);
    }
    return pending;
  }));
}

/** Free the GPU copies. The models stay in memory and upload again if a new renderer draws them. */
export function disposeRaiderModels(): void {
  for (const { scene } of templates.values()) scene.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    child.geometry.dispose();
    const material = child.material as THREE.MeshStandardMaterial;
    for (const map of [material.map, material.normalMap, material.emissiveMap]) map?.dispose();
    material.dispose();
  });
}

/** One bone property, sampled straight from the clips. */
interface Channel {
  readonly target: THREE.Quaternion | THREE.Vector3;
  readonly rest: number[];
  readonly from: number[];
  readonly samplers: Partial<Record<ClipName, THREE.Interpolant>>;
}

export interface RaiderModelRig extends RaiderRig { readonly near: THREE.Mesh; readonly far: THREE.Mesh }

/** Null until the model has loaded. */
export function createRaiderModel(kindId: RaiderKindId, source: Template | undefined = templates.get(kindId)): RaiderModelRig | null {
  if (!source) return null;
  const root = new THREE.Group();
  root.name = `${kindId}-rig`;
  const body = cloneSkinned(source.scene) as THREE.Group;
  root.add(body);
  const near = body.getObjectByName(kindId) as THREE.SkinnedMesh;
  const far = body.getObjectByName(`${kindId}-far`) as THREE.SkinnedMesh;
  far.bind(near.skeleton, near.bindMatrix);

  const material = (near.material as THREE.MeshStandardMaterial).clone();
  // The glow map is only a mask.
  material.emissive.setHex(RAIDER_MODELS[kindId]!.glow);
  const top = RAIDER_BODY[kindId].top;
  for (const mesh of [near, far]) {
    mesh.material = material;
    mesh.userData.sharedModelGeometry = true;
    mesh.userData.sharedModelTextures = true;
    // Three measures a skinned mesh once, in the pose it is first drawn in and
    // without the hills it is lifted onto. Cover every pose and height instead.
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, top / 2, 0), top + HEIGHT_RANGE);
  }
  near.castShadow = near.receiveShadow = far.receiveShadow = true;
  far.visible = false;

  const joints: Record<string, THREE.Object3D> = {};
  const channels: Channel[] = [];
  for (const bone of near.skeleton.bones) {
    joints[bone.name] = bone;
    for (const [property, target] of [['quaternion', bone.quaternion], ['position', bone.position], ['scale', bone.scale]] as const) {
      const samplers: Partial<Record<ClipName, THREE.Interpolant>> = {};
      for (const [name, clip] of Object.entries(source.clips) as [ClipName, Clip][]) {
        const track = clip.tracks.get(`${bone.name}.${property}`);
        // Only a swelling throat changes size; the exporter still writes a scale for every bone.
        if (track && !(property === 'scale' && track.values.every((value) => Math.abs(value - 1) < 1e-3))) samplers[name] = (track as unknown as { createInterpolant(): THREE.Interpolant }).createInterpolant();
      }
      if (Object.keys(samplers).length) channels.push({ target, rest: target.toArray(), from: target.toArray(), samplers });
    }
  }

  const quaternion = new THREE.Quaternion(), vector = new THREE.Vector3();
  let playing: ClipName | null = null;
  let startedAt = 0;

  return {
    root,
    kindId,
    joints,
    near,
    far,
    animate(timeMs, motion, reducedMotion, progress = 0) {
      const name = CLIP[motion];
      const draw = motion === 'windup' ? Math.min(1, Math.max(0, progress)) : 0;
      material.emissiveIntensity = GLOW_REST + (GLOW_IMPACT - GLOW_REST) * draw * draw;
      if (name !== playing) {
        // The first pose has nothing to blend from.
        startedAt = playing === null ? -Infinity : timeMs;
        playing = name;
        for (const channel of channels) channel.target.toArray(channel.from);
      }
      const elapsed = Math.max(0, timeMs - startedAt);
      const { duration } = source.clips[name];
      const seconds = name === 'windup' ? draw * duration
        // Loops hold their first frame under reduced motion, and one-shots their last.
        : LOOPS.has(name) ? (reducedMotion ? 0 : (timeMs / 1000 * (motion === 'charge' ? CHARGE_PACE : 1)) % duration)
          : reducedMotion ? duration : Math.min(duration, elapsed / 1000);
      const mix = reducedMotion ? 1 : Math.min(1, elapsed / BLEND_MS[name]);
      const blend = mix * mix * (3 - 2 * mix);
      for (const { target, rest, from, samplers } of channels) {
        const value = samplers[name]?.evaluate(seconds) ?? rest;
        if (target instanceof THREE.Quaternion) target.fromArray(from).slerp(quaternion.fromArray(value), blend);
        else target.fromArray(from).lerp(vector.fromArray(value), blend);
      }
    },
  };
}
