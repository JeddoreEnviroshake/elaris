import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { HEIGHT_RANGE } from './terrainRelief';

/**
 * What raiders and creatures built in Blender (assets-src/blender) share: one
 * skinned mesh each, so one draw plus one for its shadow. Each file holds
 * meshes `<name>` and `<name>-far` on one skeleton, and named clips.
 */
export interface BakedClip { readonly duration: number; readonly tracks: ReadonlyMap<string, THREE.KeyframeTrack> }
export interface BakedTemplate<C extends string> { readonly scene: THREE.Group; readonly clips: Readonly<Record<C, BakedClip>> }

export function bakedTemplate<C extends string>(
  name: string, clipNames: Iterable<C>, gltf: { scene: THREE.Group; animations: THREE.AnimationClip[] },
): BakedTemplate<C> {
  const clips = {} as Record<C, BakedClip>;
  for (const clipName of new Set(clipNames)) {
    const clip = gltf.animations.find((candidate) => candidate.name === clipName);
    if (!clip) throw new Error(`${name} model has no ${clipName} clip`);
    clips[clipName] = { duration: clip.duration, tracks: new Map(clip.tracks.map((track) => [track.name, track])) };
  }
  for (const mesh of [name, `${name}-far`]) {
    if (!(gltf.scene.getObjectByName(mesh) as THREE.SkinnedMesh | undefined)?.isSkinnedMesh) throw new Error(`${name} model has no ${mesh} mesh`);
  }
  return { scene: gltf.scene, clips };
}

/** Loads each file once. Never rejects: a missing one keeps its code-built rig. */
export class BakedModels<K extends string, C extends string> {
  readonly templates = new Map<K, BakedTemplate<C>>();
  private readonly loading = new Map<K, Promise<void>>();
  constructor(private readonly specs: Partial<Record<K, { readonly path: string }>>, private readonly clipNames: Iterable<C>) {}

  async load(): Promise<void> {
    await Promise.all((Object.entries(this.specs) as [K, { path: string }][]).map(([name, { path }]) => {
      let pending = this.loading.get(name);
      if (!pending) {
        pending = new GLTFLoader().loadAsync(path).then((gltf) => { this.templates.set(name, bakedTemplate(name, this.clipNames, gltf)); }).catch((error: unknown) => {
          this.loading.delete(name);
          console.warn(`The ${name} model did not load; using the simple one.`, error);
        });
        this.loading.set(name, pending);
      }
      return pending;
    }));
  }

  /** Free the GPU copies. The models stay in memory and upload again if a new renderer draws them. */
  dispose(): void {
    for (const { scene } of this.templates.values()) scene.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      child.geometry.dispose();
      const material = child.material as THREE.MeshStandardMaterial;
      for (const map of [material.map, material.normalMap, material.emissiveMap]) map?.dispose();
      material.dispose();
    });
  }
}

/** One bone property, sampled straight from the clips. */
interface Channel<C extends string> {
  readonly target: THREE.Quaternion | THREE.Vector3;
  readonly rest: number[];
  readonly from: number[];
  readonly samplers: Partial<Record<C, THREE.Interpolant>>;
}

export interface BakedBody<C extends string> {
  readonly body: THREE.Group;
  readonly near: THREE.SkinnedMesh;
  readonly far: THREE.SkinnedMesh;
  readonly material: THREE.MeshStandardMaterial;
  readonly joints: Record<string, THREE.Bone>;
  /** Remember the drawn pose, to blend the next clip from. */
  hold(): void;
  /** Put the clip's pose at `seconds` on the bones, `blend` of the way from the held one. */
  pose(clip: C, seconds: number, blend: number): void;
}

/** One copy: shared geometry and maps, its own skeleton and material. */
export function bakedBody<C extends string>(name: string, source: BakedTemplate<C>, glow: number, top: number): BakedBody<C> {
  const body = cloneSkinned(source.scene) as THREE.Group;
  const near = body.getObjectByName(name) as THREE.SkinnedMesh;
  const far = body.getObjectByName(`${name}-far`) as THREE.SkinnedMesh;
  far.bind(near.skeleton, near.bindMatrix);

  const material = (near.material as THREE.MeshStandardMaterial).clone();
  // The glow map is only a mask.
  material.emissive.setHex(glow);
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

  const joints: Record<string, THREE.Bone> = {};
  const channels: Channel<C>[] = [];
  for (const bone of near.skeleton.bones) {
    joints[bone.name] = bone;
    for (const [property, target] of [['quaternion', bone.quaternion], ['position', bone.position], ['scale', bone.scale]] as const) {
      const samplers: Partial<Record<C, THREE.Interpolant>> = {};
      for (const [clipName, clip] of Object.entries(source.clips) as [C, BakedClip][]) {
        const track = clip.tracks.get(`${bone.name}.${property}`);
        // Few bones change size; the exporter still writes a scale for every one.
        if (track && !(property === 'scale' && track.values.every((value) => Math.abs(value - 1) < 1e-3))) samplers[clipName] = (track as unknown as { createInterpolant(): THREE.Interpolant }).createInterpolant();
      }
      if (Object.keys(samplers).length) channels.push({ target, rest: target.toArray(), from: target.toArray(), samplers });
    }
  }

  const quaternion = new THREE.Quaternion(), vector = new THREE.Vector3();
  return {
    body, near, far, material, joints,
    hold() { for (const channel of channels) channel.target.toArray(channel.from); },
    pose(clip, seconds, blend) {
      for (const { target, rest, from, samplers } of channels) {
        const value = samplers[clip]?.evaluate(seconds) ?? rest;
        if (target instanceof THREE.Quaternion) target.fromArray(from).slerp(quaternion.fromArray(value), blend);
        else target.fromArray(from).lerp(vector.fromArray(value), blend);
      }
    },
  };
}
