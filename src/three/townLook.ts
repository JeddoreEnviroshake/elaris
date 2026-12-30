import type * as THREE from 'three';
import { CIVIC_BUILDINGS, civicBuilding, type CivicBuildingId } from '../content/civicBuild';
import { civicStagesDone, hasElarisFallen, isCivicRebuilt, isMaraForgeLit } from '../simulation/elarisFall';
import type { GameState } from '../simulation/state';

// Both Verdant halls finish framing at the wall plate. Their roofs appear
// with the complete, unclipped model in the fourth stage.
export const VERDANT_HALL_RISE_HEIGHT = 4.1;
const CIVIC_RISE_FRACTIONS = [.04, .14, .42, .78, 1] as const;
export function civicRiseHeight(height: number, stagesDone: number): number {
  return height * CIVIC_RISE_FRACTIONS[Math.max(0, Math.min(CIVIC_RISE_FRACTIONS.length - 1, stagesDone))]!;
}

/** 'n' not civic or standing before the fall, 'u' ruin, 'r' rising, 'c' complete. */
export function civicPhase(state: GameState, id: CivicBuildingId): 'n' | 'u' | 'r' | 'c' {
  // A district building is an outline that rises from nothing; it never was a ruin.
  if (civicBuilding(id).district) return isCivicRebuilt(state, id) ? 'c' : 'r';
  if (!hasElarisFallen(state)) return 'n';
  if (isCivicRebuilt(state, id)) return 'c';
  return civicStagesDone(state, id) > 0 ? 'r' : 'u';
}

/**
 * What the town's built shape depends on; a change rebuilds the whole area, a
 * freeze of 0.3 s on a desktop and over a second on a slow phone. So it holds
 * only what the world draws, never the quest counters behind it: a resident
 * or protection step that changes nothing you can see must not appear here.
 *
 * Civic buildings contribute only their phase. The stages between are drawn
 * live, by `updateCivicRise` (the height) and `StagedProject` (the rest).
 */
export function townLookSignature(state: GameState): string {
  const civic = CIVIC_BUILDINGS.map((building) => civicPhase(state, building.id)).join('');
  return `${hasElarisFallen(state)}:${isMaraForgeLit(state)}:${civic}:${Object.keys(state.npcConsequences.deaths).sort()}`;
}

/** One object in the square that redraws itself, alone, when its look changes. */
export class StagedProject {
  private look: string | number;
  /**
   * The last look's parts, kept until the new ones have been drawn once.
   * Freeing them first would drop their shaders just before they are reused.
   */
  private replaced: THREE.Object3D[] = [];

  constructor(
    readonly root: THREE.Group,
    state: GameState,
    private readonly lookOf: (state: GameState) => string | number,
    private readonly draw: (root: THREE.Group, state: GameState) => void,
  ) {
    this.look = lookOf(state);
    draw(root, state);
  }

  /** Call once a frame, before drawing. */
  update(state: GameState, dispose: (object: THREE.Object3D) => void): void {
    this.release(dispose);
    const look = this.lookOf(state);
    if (look === this.look) return;
    this.look = look;
    this.replaced = [...this.root.children];
    this.root.remove(...this.replaced);
    this.draw(this.root, state);
  }

  /** Free parts already taken out of the world. The root belongs to its area. */
  release(dispose: (object: THREE.Object3D) => void): void {
    if (!this.replaced.length) return;
    for (const object of this.replaced) dispose(object);
    this.replaced = [];
  }
}
