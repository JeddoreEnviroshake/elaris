import type { TutorialEvent } from '../content/tutorial';
import { activeTutorialBeat } from '../simulation/tutorial';
import { castingMagic } from '../simulation/magicStatus';
import type { GameState } from '../simulation/state';

/**
 * Turns frame-to-frame state changes into tutorial events (tutorial-plan.md
 * Phase 1), the way stateSounds turns them into sounds: the sim never calls
 * the tutorial from combat or movement code.
 *
 * Only the current beat's signal is read, and only while a tutorial runs, so
 * an ordinary frame costs one null check. The tree beats sum the current
 * region's tree HP, a short loop that runs only during those beats.
 *
 * Look and lock come from input, not state: the scene passes the camera yaw,
 * and reports `lock-tree` from its tap-lock path itself.
 */

/** Degrees of camera turn that count as having looked around. */
export const LOOK_DEGREES = 60;
/** Source pixels walked that count as having walked (three tiles). */
export const WALK_PX = 48;
/** A single-frame move longer than this is a teleport, area swap or respawn. */
const TELEPORT_PX = 64;

export interface TutorialFrame {
  readonly beatId: string;
  readonly x: number;
  readonly y: number;
  readonly yawDegrees: number;
  readonly stamina: number;
  readonly mana: number;
  readonly boltReady: boolean;
  readonly axeHeld: boolean;
  /** Sum of live tree HP in the region, or -1 when the beat does not need it. */
  readonly treeHp: number;
  /** Felled trees in the region, or -1 when the beat does not need it. */
  readonly treesDown: number;
}

const TREE_BEATS = new Set(['hit-tree', 'fell-tree', 'axe-chop', 'cast-bolt']);

export function tutorialFrameFrom(state: GameState, yawDegrees: number): TutorialFrame | null {
  const beat = activeTutorialBeat(state);
  if (!beat || beat.done.kind !== 'event') return null;
  let treeHp = -1, treesDown = -1;
  if (TREE_BEATS.has(beat.id)) {
    treeHp = 0; treesDown = 0;
    for (const node of state.resourceNodes) {
      if (node.kind !== 'tree') continue;
      treeHp += node.hp;
      if (node.hp <= 0) treesDown += 1;
    }
  }
  const held = state.tools.find((tool) => tool.instanceId === state.equippedToolId);
  return {
    beatId: beat.id, x: state.player.x, y: state.player.y, yawDegrees,
    stamina: state.player.stamina, mana: state.player.mana,
    boltReady: castingMagic(state) === 'lightning',
    axeHeld: held?.definitionId === 'wooden-axe',
    treeHp, treesDown,
  };
}

/** Wrapped yaw change in degrees, in [-180, 180). */
function yawDelta(from: number, to: number): number {
  return ((to - from + 540) % 360) - 180;
}

export class TutorialWatcher {
  private previous: TutorialFrame | null = null;
  private walked = 0;
  private looked = 0;

  /** The event this frame produced, or null. Call once per frame. */
  observe(frame: TutorialFrame | null): TutorialEvent | null {
    const previous = this.previous;
    this.previous = frame;
    if (!frame || !previous || previous.beatId !== frame.beatId) {
      this.walked = 0; this.looked = 0;
      return null;
    }
    const moved = Math.hypot(frame.x - previous.x, frame.y - previous.y);
    if (moved > TELEPORT_PX) return null;
    switch (frame.beatId) {
      case 'look':
        this.looked += Math.abs(yawDelta(previous.yawDegrees, frame.yawDegrees));
        return this.looked >= LOOK_DEGREES ? 'look' : null;
      case 'walk':
        this.walked += moved;
        return this.walked >= WALK_PX ? 'walk' : null;
      case 'sprint':
        // Sprinting is the only thing that drains stamina while you travel.
        return moved > 0 && frame.stamina < previous.stamina ? 'sprint' : null;
      case 'hit-tree':
        return frame.treeHp < previous.treeHp ? 'hit-tree' : null;
      case 'cast-bolt':
        return frame.boltReady && frame.mana < previous.mana ? 'cast-bolt' : null;
      case 'fell-tree':
        return frame.treesDown > previous.treesDown ? 'fell-tree' : null;
      case 'axe-chop':
        return frame.axeHeld && frame.treeHp < previous.treeHp ? 'axe-chop' : null;
      default:
        return null;
    }
  }
}
