import { TILE_SIZE } from '../config/platform';
import { townBuildingsInArea } from '../content/townBuildings';
import { buildingCenterPx } from './buildingGeometry';
import { npcTownInterior } from './npcPresence';
import type { GameState } from './state';

/**
 * Practice dummies (spell-modifiers-plan.md): somewhere to try a build
 * before a real fight. Two kinds, both derived, never stored:
 *
 * - the training posts in an arena that stands (Elaris before the fall, the
 *   Hollowmarch Arena), so a town visit can always test a combination;
 * - a Practice Dummy the player builds at home, like any other facility.
 *
 * A dummy takes every spell, arrow and status and shows the numbers, but it
 * never falls, never moves, never fights back, and never counts toward a
 * spell's rank, a quest or a bounty — practice teaches, it does not pay.
 */

export const PRACTICE_DUMMY_ID = 'practice-dummy';
/** The body a projectile must cross: a post a little wider than it looks, as tall as a raider. */
export const PRACTICE_DUMMY_RADIUS_PX = Math.round(TILE_SIZE * 0.3);
export const PRACTICE_DUMMY_TOP_TILES = 1.9;

export interface PracticeDummy {
  /** `building:<id>` for a built one; `arena:<area>:<post>` for an arena post. */
  readonly id: string;
  readonly x: number;
  readonly y: number;
}

/** Every dummy in the area the player is in, in a stable order. */
export function practiceDummies(state: GameState): PracticeDummy[] {
  const dummies: PracticeDummy[] = [];
  for (const building of state.buildings) {
    if (building.definitionId !== PRACTICE_DUMMY_ID) continue;
    const center = buildingCenterPx(building);
    dummies.push({ id: `building:${building.id}`, x: Math.round(center.x), y: Math.round(center.y) });
  }
  const area = state.currentArea.key;
  for (const site of townBuildingsInArea(area)) {
    if (site.id !== 'arena') continue;
    // The same room the renderer draws: a ruined arena has no posts.
    for (const prop of npcTownInterior(state, site)?.props ?? []) {
      if (prop.prefab !== 'training-post') continue;
      dummies.push({ id: `arena:${area}:${prop.id}`,
        x: Math.round((site.footprint.tileX + prop.x) * TILE_SIZE), y: Math.round((site.footprint.tileY + prop.y) * TILE_SIZE) });
    }
  }
  return dummies;
}

export function practiceDummy(state: GameState, id: string): PracticeDummy | undefined {
  return practiceDummies(state).find(dummy => dummy.id === id);
}
