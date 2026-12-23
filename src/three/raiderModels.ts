import * as THREE from 'three';
import { BakedModels, bakedBody, bakedTemplate, type BakedTemplate } from './bakedModel';
import { RAIDER_BODY } from '../content/raiders';
import type { RaiderKindId } from '../simulation/state';
import type { RaiderMotion, RaiderRig } from './raiderRigs';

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
type Template = BakedTemplate<ClipName>;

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

const models = new BakedModels<RaiderKindId, ClipName>(RAIDER_MODELS, Object.values(CLIP));
export const raiderTemplate = (kindId: RaiderKindId, gltf: { scene: THREE.Group; animations: THREE.AnimationClip[] }): Template =>
  bakedTemplate(kindId, Object.values(CLIP), gltf);
/** Never rejects: a raider whose file is missing keeps its code-built rig. */
export const loadRaiderModels = (): Promise<void> => models.load();
export const disposeRaiderModels = (): void => models.dispose();

export interface RaiderModelRig extends RaiderRig { readonly near: THREE.Mesh; readonly far: THREE.Mesh }

/** Null until the model has loaded. */
export function createRaiderModel(kindId: RaiderKindId, source: Template | undefined = models.templates.get(kindId)): RaiderModelRig | null {
  if (!source) return null;
  const root = new THREE.Group();
  root.name = `${kindId}-rig`;
  const { body, near, far, material, joints, hold, pose } = bakedBody(kindId, source, RAIDER_MODELS[kindId]!.glow, RAIDER_BODY[kindId].top);
  root.add(body);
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
        hold();
      }
      const elapsed = Math.max(0, timeMs - startedAt);
      const { duration } = source.clips[name];
      const seconds = name === 'windup' ? draw * duration
        // Loops hold their first frame under reduced motion, and one-shots their last.
        : LOOPS.has(name) ? (reducedMotion ? 0 : (timeMs / 1000 * (motion === 'charge' ? CHARGE_PACE : 1)) % duration)
          : reducedMotion ? duration : Math.min(duration, elapsed / 1000);
      const mix = reducedMotion ? 1 : Math.min(1, elapsed / BLEND_MS[name]);
      pose(name, seconds, mix * mix * (3 - 2 * mix));
    },
  };
}
