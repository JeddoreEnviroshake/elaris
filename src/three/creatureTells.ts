import * as THREE from 'three';
import { TILE_SIZE } from '../config/platform';
import { raiderOpen, windupProgress } from '../simulation/enemyWindup';
import type { GameState, WildCreatureState } from '../simulation/state';
import type { CreatureMotion } from './characterRigs';

/**
 * How a wild creature shows the attack the simulation is winding up
 * (simulation/enemyWindup): it draws back, holds with a warm glow building over
 * it, and strikes on the impact tick. A ranged one lets go a moment earlier, so
 * its shot reaches the marked spot on that tick. After a miss it slumps for as
 * long as it is open to a counter. This only reads state.
 *
 * Contract for the final art: the "attack" clip is drawn back at COIL and
 * strikes at STRIKE, and the "hit" clip is most bowed at SLUMP. The glow
 * (creatureBodies.ts) and the shot are plain stand-ins.
 */
const COIL = .18;
const STRIKE = .41;
/** Shares of the wind-up spent drawing back, and before the strike starts. */
const DRAWN = .35;
const RELEASE = .82;
/** A ranged creature's follow-through while its shot is in the air. */
const RECOVER = .6;
export const CREATURE_SHOT_TICKS = 12;
/** The slumped part of the "hit" clip, and the last ticks spent standing up. */
const SLUMP = .2;
const RISE_TICKS = 14;

export interface CreatureTell { readonly motion: CreatureMotion; readonly progress: number; readonly tell: number }

const lerp = (from: number, to: number, share: number): number => from + (to - from) * Math.min(1, Math.max(0, share));

/** Null when the creature is neither winding up nor open. */
export function creatureTell(state: GameState, creature: WildCreatureState, ranged: boolean, reducedMotion: boolean): CreatureTell | null {
  const windup = windupProgress(state, creature);
  if (windup !== null) {
    // Reduced motion still needs the warning: one held pose and the glow.
    if (reducedMotion) return { motion: 'windup', progress: COIL, tell: windup };
    const span = creature.impactTick! - creature.windupStartTick!;
    const strikeAt = ranged ? Math.max(DRAWN, 1 - CREATURE_SHOT_TICKS / span) : 1;
    const release = strikeAt * RELEASE;
    const progress = windup >= strikeAt ? lerp(STRIKE, RECOVER, (windup - strikeAt) / Math.max(.01, 1 - strikeAt))
      : windup >= release ? lerp(COIL, STRIKE, (windup - release) / (strikeAt - release))
        : lerp(0, COIL, windup / DRAWN);
    return { motion: 'windup', progress, tell: windup };
  }
  if (!raiderOpen(state, creature)) return null;
  const left = creature.openUntilTick! - state.tick;
  return { motion: 'open', progress: reducedMotion ? SLUMP : lerp(1, SLUMP, left / RISE_TICKS), tell: 0 };
}

/** Where the "attack" clip carries on from once the hit has landed or missed. */
export const strikeFollowThrough = (ranged: boolean): number => ranged ? RECOVER : STRIKE;

/** Shots drawn at once; more ranged creatures than this never attack together. */
const SHOT_POOL = 8;
const SHOT_FROM = .5;
const SHOT_TO = .9;

/** Every ranged creature's shot in one draw call. Built once, so nothing compiles mid-fight. */
export class CreatureShots {
  readonly mesh = new THREE.InstancedMesh(
    new THREE.OctahedronGeometry(.08).scale(1, 1, 2.4), new THREE.MeshBasicMaterial({ color: 0xffd9a0 }), SHOT_POOL);
  private readonly pose = new THREE.Object3D();

  constructor() {
    this.mesh.name = 'creature-shots';
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
  }

  begin(): void { this.mesh.count = 0; }

  /** Draw this creature's shot if one is in the air. */
  add(state: GameState, creature: WildCreatureState): void {
    const left = (creature.impactTick ?? -1) - state.tick;
    if (left < 0 || left >= CREATURE_SHOT_TICKS || this.mesh.count >= SHOT_POOL) return;
    const share = 1 - left / CREATURE_SHOT_TICKS;
    const dx = creature.strikeX! - creature.x, dy = creature.strikeY! - creature.y;
    this.pose.position.set((creature.x + dx * share) / TILE_SIZE, lerp(SHOT_FROM, SHOT_TO, share), (creature.y + dy * share) / TILE_SIZE);
    this.pose.rotation.y = Math.atan2(dx, dy);
    this.pose.updateMatrix();
    this.mesh.setMatrixAt(this.mesh.count++, this.pose.matrix);
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
  }
}
