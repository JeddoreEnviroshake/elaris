import * as THREE from 'three';
import type { SpeciesId } from '../simulation/state';
import { cycle, ease, envelope } from './animationMotion';
import { BakedModels, bakedBody, bakedTemplate, type BakedTemplate } from './bakedModel';
import type { CreatureMotion, CreatureRig } from './characterRigs';
import { registerRaiderDetail } from './hollowArt';
import { VisibleGroup } from './visibleGroup';

/**
 * Creatures modelled, baked and animated in Blender. The sculpted rig in
 * creatureModels.ts stays as the fallback until a file has loaded, and for
 * species not built yet. `glance` is how far it turns its head to the player.
 */
interface CreatureBodySpec { readonly path: string; readonly glance: number; readonly glow?: number }
export const CREATURE_BODIES: Partial<Record<SpeciesId, CreatureBodySpec>> = {
  snarlfox: { path: '/assets/3d/elaris-wildlife/snarlfox.glb', glance: 1 },
  'bulwark-boar': { path: '/assets/3d/elaris-wildlife/bulwark-boar.glb', glance: .55 },
  'glade-stag': { path: '/assets/3d/elaris-wildlife/glade-stag.glb', glance: .8 },
  craghopper: { path: '/assets/3d/elaris-wildlife/craghopper.glb', glance: .6 },
  masonmole: { path: '/assets/3d/elaris-wildlife/masonmole.glb', glance: .5 },
  slingtail: { path: '/assets/3d/elaris-wildlife/slingtail.glb', glance: .6 },
  tuftle: { path: '/assets/3d/elaris-wildlife/tuftle.glb', glance: .6 },
  quillfinch: { path: '/assets/3d/elaris-wildlife/quillfinch.glb', glance: .6 },
  mistmoth: { path: '/assets/3d/elaris-wildlife/mistmoth.glb', glance: .4 },
};

export type CreatureClip = 'idle' | 'walk' | 'run' | 'alert' | 'attack' | 'hit' | 'assist';
const CLIP: Record<CreatureMotion, CreatureClip> = {
  idle: 'idle', walk: 'walk', run: 'run', alert: 'alert', attack: 'attack', hit: 'hit', assist: 'assist',
  // A warned attack and the opening after it (creatureTells.ts).
  windup: 'attack', open: 'hit',
  // Left from the retired battle screen; nothing in the world plays them.
  dodge: 'hit', defeat: 'hit', capture: 'assist',
};
const BLEND_MS: Record<CreatureClip, number> = { idle: 260, walk: 180, run: 140, alert: 170, attack: 70, hit: 50, assist: 120 };
/** Used only where no distance was measured, as in the art review. */
const STRIDE_MS = 800;
const ACTION_MS = 900;
/**
 * An attack about to land: the eyes light up (the glow map covers little else)
 * and the whole body flushes a hot orange. A stand-in until the art has its own.
 */
const TELL_EYES = new THREE.Color(0xff5a26).multiplyScalar(3);
const TELL_FLUSH = new THREE.Color(3.4, 1.25, .7);

const models = new BakedModels<SpeciesId, CreatureClip>(CREATURE_BODIES, Object.values(CLIP));
export const creatureTemplate = (species: SpeciesId, gltf: { scene: THREE.Group; animations: THREE.AnimationClip[] }): BakedTemplate<CreatureClip> =>
  bakedTemplate(species, Object.values(CLIP), gltf);
export const loadCreatureBodies = (): Promise<void> => models.load();
export const disposeCreatureBodies = (): void => models.dispose();
/** Part of a drawn creature's identity: it is rebuilt when its model arrives. */
export const creatureBodyReady = (species: SpeciesId): boolean => models.templates.has(species);

export interface CreatureBodyRig extends CreatureRig { readonly near: THREE.SkinnedMesh; readonly far: THREE.SkinnedMesh }

const heights = new WeakMap<object, number>();

/** Null until the model has loaded. */
export function createCreatureBody(species: SpeciesId, source: BakedTemplate<CreatureClip> | undefined = models.templates.get(species)): CreatureBodyRig | null {
  if (!source) return null;
  let height = heights.get(source);
  if (height === undefined) {
    const { geometry } = source.scene.getObjectByName(species) as THREE.Mesh;
    geometry.computeBoundingBox();
    heights.set(source, height = geometry.boundingBox!.max.y);
  }
  const spec = CREATURE_BODIES[species]!;
  const root = new VisibleGroup();
  root.name = `${species}-rig`;
  root.userData.modelHeight = height;
  const { body, near, far, material, joints, hold, pose } = bakedBody(species, source, spec.glow ?? 0, Math.max(1.2, height));
  // Creatures face -z; every Blender model faces +z.
  body.rotation.y = Math.PI;
  root.add(body);
  registerRaiderDetail(root, [near], [far]);

  const head = joints.head!, eyes = joints.eyes, turn = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  const seed = species.length * .71;
  let playing: CreatureClip | null = null, startedAt = 0, glance = 0, glowing = 0;
  const restGlow = material.emissive.clone(), restColor = material.color.clone();
  return {
    root, speciesId: species, joints: joints as unknown as CreatureRig['joints'], near, far,
    animate(timeMs, motion, reducedMotion, frame) {
      root.userData.animationMotion = motion;
      root.position.y = root.rotation.x = root.rotation.z = 0;
      const tell = frame?.tell ?? 0;
      if (tell !== glowing) {
        glowing = tell;
        material.emissive.copy(restGlow).lerp(TELL_EYES, tell);
        material.color.copy(restColor).lerp(TELL_FLUSH, tell);
      }
      // Reduced motion keeps every creature in its resting pose, except to warn.
      const resting = reducedMotion && motion !== 'windup' && motion !== 'open';
      const name = resting ? 'idle' : CLIP[motion];
      if (name !== playing) {
        startedAt = playing === null ? -Infinity : timeMs;
        playing = name;
        hold();
      }
      const { duration } = source.clips[name], elapsed = Math.max(0, timeMs - startedAt);
      const share = name === 'walk' || name === 'run' ? frame?.phase ?? cycle(timeMs / STRIDE_MS)
        : name === 'idle' || name === 'alert' ? cycle(timeMs / 1000 / duration)
          : Math.min(1, Math.max(0, frame?.progress ?? cycle(elapsed / ACTION_MS)));
      pose(name, resting ? 0 : share * duration, reducedMotion || frame?.deltaSeconds === undefined ? 1 : ease(elapsed / BLEND_MS[name]));
      if (reducedMotion || (name !== 'idle' && name !== 'alert' && name !== 'walk')) glance = 0;
      else {
        glance += ((frame?.glance ?? 0) * spec.glance * (name === 'walk' ? .55 : 1) - glance) * (1 - Math.exp(-(frame?.deltaSeconds ?? 1 / 60) * 7));
        head.quaternion.premultiply(turn.setFromAxisAngle(up, glance));
      }
      if (eyes) eyes.scale.y = reducedMotion ? 1 : 1 - .92 * envelope(cycle((timeMs / 1000 + seed) / 5.1), .01, .023, .046);
    },
  };
}
