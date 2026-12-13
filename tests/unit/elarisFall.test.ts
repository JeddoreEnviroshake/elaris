import { describe, expect, it } from 'vitest';
import { TILE_SIZE } from '../../src/config/platform';
import { TOWN_BUILDINGS, townBuildingsInArea } from '../../src/content/townBuildings';
import { enterWorldArea } from '../../src/simulation/areas';
import {
  ELARIS_LAST_SAFE_LEVEL,
  areaDisplayName,
  hasElarisFallen,
  isElarisSanctuary,
  ruinedTownBuildings,
  servingTownBuildings,
} from '../../src/simulation/elarisFall';
import { createInitialState } from '../../src/simulation/state';
import {
  isElarisTownSafeZone,
  resolveTownMovement,
  townBuildingAroundPlayer,
} from '../../src/simulation/town';
import { shellThreshold, townBuildingShell } from '../../src/content/interiors';
import { isPlayerEnclosed, isPlayerSheltered, respawnDestinations } from '../../src/simulation/survivalCycle';
import type { GameState } from '../../src/simulation/state';

const center = (tile: number): number => (tile + 0.5) * TILE_SIZE;

/** Stand just inside a building's doorway, where a visitor who walked in arrives. */
function placeInside(state: GameState, areaKey: string, id: string): void {
  const building = townBuildingsInArea(areaKey).find((candidate) => candidate.id === id)!;
  const threshold = shellThreshold(townBuildingShell(building));
  state.player.x = Math.round((building.footprint.tileX + threshold.x) * TILE_SIZE);
  state.player.y = Math.round((building.footprint.tileY + threshold.y) * TILE_SIZE);
}

function stateAtLevel(level: number): GameState {
  const state = createInitialState(0xfa11);
  state.player.level = level;
  return state;
}

describe('the fall of Elaris', () => {
  it('stands through the last safe level and falls on the next', () => {
    expect(hasElarisFallen(stateAtLevel(ELARIS_LAST_SAFE_LEVEL))).toBe(false);
    expect(hasElarisFallen(stateAtLevel(ELARIS_LAST_SAFE_LEVEL + 1))).toBe(true);
    expect(isElarisSanctuary(stateAtLevel(ELARIS_LAST_SAFE_LEVEL))).toBe(true);
    expect(isElarisSanctuary(stateAtLevel(ELARIS_LAST_SAFE_LEVEL + 1))).toBe(false);
    expect(areaDisplayName(stateAtLevel(ELARIS_LAST_SAFE_LEVEL))).toBe('Elaris');
    expect(areaDisplayName(stateAtLevel(ELARIS_LAST_SAFE_LEVEL + 1))).toBe('Ruins of Elaris');
  });

  it('withdraws town protection once the town is gone', () => {
    const standing = stateAtLevel(ELARIS_LAST_SAFE_LEVEL);
    standing.player.x = center(80);
    standing.player.y = center(80);
    expect(isElarisTownSafeZone(standing)).toBe(true);
    expect(isPlayerSheltered(standing)).toBe(true);
    expect(isPlayerEnclosed(standing)).toBe(true);

    const fallen = stateAtLevel(ELARIS_LAST_SAFE_LEVEL + 1);
    fallen.player.x = center(80);
    fallen.player.y = center(80);
    expect(isElarisTownSafeZone(fallen)).toBe(false);
    expect(isPlayerSheltered(fallen)).toBe(false);
    expect(isPlayerEnclosed(fallen)).toBe(false);
  });

  it('breaches the perimeter fence', () => {
    // A step across the eastern fence run, clear of both its gate and every
    // building footprint (ruins stay solid).
    const from = { x: center(112), y: center(78) };
    const to = { x: center(108), y: center(78) };

    const standing = stateAtLevel(ELARIS_LAST_SAFE_LEVEL);
    expect(resolveTownMovement(standing, from.x, from.y, to.x, to.y).x).toBe(from.x);

    const fallen = stateAtLevel(ELARIS_LAST_SAFE_LEVEL + 1);
    expect(resolveTownMovement(fallen, from.x, from.y, to.x, to.y).x).toBe(to.x);
  });

  it('empties every Elaris building and leaves the field copies kept', () => {
    const standing = stateAtLevel(ELARIS_LAST_SAFE_LEVEL);
    placeInside(standing, '0,0', 'arena');
    expect(townBuildingAroundPlayer(standing)?.id).toBe('arena');
    expect(ruinedTownBuildings(standing)).toEqual([]);

    // A ruin's walls still stand around the visitor, but nobody keeps it.
    const fallen = stateAtLevel(ELARIS_LAST_SAFE_LEVEL + 1);
    placeInside(fallen, '0,0', 'arena');
    expect(townBuildingAroundPlayer(fallen)).toBeNull();
    expect(servingTownBuildings(fallen)).toEqual([]);
    expect(ruinedTownBuildings(fallen).map((building) => building.id).sort()).toEqual(
      ['arena', 'armoury', 'church', 'magic-shop', 'market', 'tavern', 'weaponsmith'],
    );

    // The arena the player must travel to instead.
    expect(enterWorldArea(fallen, -2, -2)).toBe(true);
    placeInside(fallen, '-2,-2', 'arena');
    expect(townBuildingAroundPlayer(fallen)?.id).toBe('arena');
    expect(servingTownBuildings(fallen).map((building) => building.id)).toEqual(['arena']);
  });

  it('keeps every Elaris service reachable in the field', () => {
    const fallen = stateAtLevel(ELARIS_LAST_SAFE_LEVEL + 1);
    for (const building of townBuildingsInArea('0,0')) {
      const copy = TOWN_BUILDINGS.find((other) =>
        other.service === building.service && !other.requiresElarisStanding)!;
      expect(copy).toBeDefined();
      expect(enterWorldArea(fallen, copy.areaKey.split(',').map(Number)[0]!, copy.areaKey.split(',').map(Number)[1]!)).toBe(true);
      expect(servingTownBuildings(fallen).map((serving) => serving.service)).toContain(building.service);
    }
  });

  it('stops advertising the sanctuary respawn as enclosed shelter', () => {
    const standing = respawnDestinations(stateAtLevel(ELARIS_LAST_SAFE_LEVEL))[0]!;
    expect(standing).toMatchObject({ id: 'elaris-sanctuary', sheltered: true, safe: true });

    // The ruins give no enclosure, so a raid night finds you in the open. The
    // air is the one thing the fall does not take: the permanent purifier next
    // to the waystone still runs, so the landing tile stays breathable.
    const fallen = respawnDestinations(stateAtLevel(ELARIS_LAST_SAFE_LEVEL + 1))[0]!;
    expect(fallen).toMatchObject({ id: 'elaris-sanctuary', sheltered: false, safe: true });
    expect(fallen.label).toBe('Elaris Ruins');
  });
});
