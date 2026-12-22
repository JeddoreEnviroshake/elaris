import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { FIXED_STEP_MS, TILE_SIZE, WORLD_PX } from '../../src/config/platform';
import { CONTENT_VERSION, WORLD_GEN_VERSION } from '../../src/config/versions';
import { DANGER_PHASE_SECONDS, SAFE_PHASE_SECONDS } from '../../src/config/balance';
import { IndexedDbSaveRepository } from '../../src/persistence/IndexedDbSaveRepository';
import { migrateToCurrent, SaveValidationError } from '../../src/persistence/migrations';
import { SAVE_VERSION, type PortableSave } from '../../src/persistence/types';
import { describeArea, enterAdjacentArea, enterWorldArea, previewAreaActivation, saveCurrentArea } from '../../src/simulation/areas';
import { createGridMovementState, stepMovement } from '../../src/simulation/commands';
import { canonicalizeGameState, hashGameState } from '../../src/simulation/determinism';
import { advanceRaid, advanceRoamers } from '../../src/simulation/raids';
import { survivalSchedule } from '../../src/simulation/survivalCycle';
import type { GameState, RaiderState } from '../../src/simulation/state';
import { createOrdinaryState } from './helpers/ordinaryWorld';

const ROAD_Y = 85 * TILE_SIZE + TILE_SIZE / 2;
const RAID_TICK = (SAFE_PHASE_SECONDS + DANGER_PHASE_SECONDS + SAFE_PHASE_SECONDS) * 60;

function atEastBorder(): GameState {
  const state = createOrdinaryState(42);
  enterWorldArea(state, 1, 0);
  state.player.x = WORLD_PX - TILE_SIZE / 2 - 1;
  state.player.y = ROAD_Y;
  state.gameBalance.defense.roamersPerArea = 0;
  state.gameBalance.outlands.guardsPerSite = 0;
  state.gameBalance.outlands.vaultGuards = 0;
  return state;
}

function hostile(overrides: Partial<RaiderState> = {}): RaiderState {
  return {
    id: 'roamer-border', kindId: 'drifter', x: WORLD_PX - 2 * TILE_SIZE, y: ROAD_Y,
    hp: 24, maxHp: 24, level: 1, targetBuildingId: null, nextAttackTick: 100_000,
    roaming: true, homeX: WORLD_PX - 4 * TILE_SIZE, homeY: ROAD_Y, chasingPlayer: true,
    ...overrides,
  };
}

function wave(): RaiderState {
  const raider = hostile({ id: 'raider-border', kindId: 'scavenger' });
  delete raider.roaming;
  delete raider.homeX;
  delete raider.homeY;
  return raider;
}

function portable(state: GameState): PortableSave {
  return {
    meta: { saveVersion: SAVE_VERSION, worldGenVersion: WORLD_GEN_VERSION, contentVersion: CONTENT_VERSION, appVersion: 'test', savedAt: 1 },
    state,
  };
}

function walkEast(state: GameState): void {
  const movement = createGridMovementState();
  for (let tick = 0; tick < 5 && state.currentArea.key === '1,0'; tick++) {
    stepMovement(state, { x: 1, y: 0, slow: false, continuous: true }, FIXED_STEP_MS, movement);
  }
  expect(state.currentArea.key).toBe('2,0');
}

describe('raiders across area borders', () => {
  it.each([false, true])('carries a chasing roamer across in the walking tick (site guard: %s)', (guard) => {
    const state = atEastBorder();
    const roamer = hostile({
      ...(guard ? { siteId: 'border-site' } : {}),
      raidWaypoint: { x: WORLD_PX - TILE_SIZE, y: ROAD_Y + 1, untilTick: 100 },
    });
    state.raiders = [roamer];

    walkEast(state);

    expect(state.raiders).toEqual([{
      ...roamer, x: roamer.x - WORLD_PX, homeX: roamer.homeX! - WORLD_PX,
      raidWaypoint: { ...roamer.raidWaypoint!, x: roamer.raidWaypoint!.x - WORLD_PX },
    }]);
    expect(state.raiders[0]!.chasingPlayer).toBe(true);
    expect(state.visitedAreas['1,0']!.raiders).toEqual([]);
    expect(() => canonicalizeGameState(state)).not.toThrow();
  });

  it('carries a danger-minute wave without settling the destination or carrying its warnings', () => {
    const state = atEastBorder();
    state.tick = RAID_TICK + state.gameBalance.raid.spawnDelaySeconds * 60;
    state.raidCycleIndex = survivalSchedule(state).cycleIndex;
    state.raidSettledAreaKeys = ['1,0'];
    const settled = state.raidSettledAreaKeys;
    const raider = wave();
    state.raiders = [raider];
    state.raidEmergences = [{
      id: 'pending-border', areaKey: '1,0', cycleIndex: state.raidCycleIndex, kindId: 'scavenger',
      x: WORLD_PX - TILE_SIZE, y: ROAD_Y, level: 1,
      warningAtTick: state.tick, emergesAtTick: state.tick + 120,
    }];

    walkEast(state);

    expect(state.raiders).toEqual([{ ...raider, x: raider.x - WORLD_PX }]);
    expect(state.raiders[0]!.chasingPlayer).toBe(true);
    expect(state.raidSettledAreaKeys).toBe(settled);
    expect(state.raidSettledAreaKeys).toEqual(['1,0']);
    expect(state.raidEmergences).toEqual([]);
    expect(state.visitedAreas['1,0']!.raiders).toEqual([]);
    const before = state.raiders[0]!.x;
    advanceRaid(state);
    expect(state.raiders.find(({ id }) => id === raider.id)!.x).toBeGreaterThan(before);
    expect(state.raidSettledAreaKeys).toEqual(['1,0', '2,0']);
    expect(state.raidEmergences!.length).toBeGreaterThan(0);
  });

  it.each([
    ['left', -1, 0], ['right', 1, 0], ['up', 0, -1], ['down', 0, 1],
  ] as const)('shifts all carried coordinates across the %s border', (direction, dx, dy) => {
    const state = atEastBorder();
    const raider = hostile({ raidWaypoint: { x: 17, y: 23, untilTick: 100 } });
    state.raiders = [raider];
    enterAdjacentArea(state, direction);
    expect(state.raiders).toEqual([{
      ...raider, x: raider.x - dx * WORLD_PX, y: raider.y - dy * WORLD_PX,
      homeX: raider.homeX! - dx * WORLD_PX, homeY: raider.homeY! - dy * WORLD_PX,
      raidWaypoint: { x: 17 - dx * WORLD_PX, y: 23 - dy * WORLD_PX, untilTick: 100 },
    }]);
    expect(() => canonicalizeGameState(state)).not.toThrow();
  });

  it('leaves all hostiles untouched when travel is refused at the world edge', () => {
    const state = atEastBorder();
    enterWorldArea(state, 3, 0);
    state.raiders = [hostile()];
    const before = canonicalizeGameState(state);
    expect(enterAdjacentArea(state, 'right')).toBe(false);
    expect(canonicalizeGameState(state)).toBe(before);
  });

  it.each([false, true])('returns a carried roamer home and removes it beyond the border (guard: %s)', (guard) => {
    const state = atEastBorder();
    state.raiders = [hostile({ homeX: WORLD_PX - 1, ...(guard ? { siteId: 'border-site' } : {}) })];
    enterAdjacentArea(state, 'right');
    state.player.x = 6 * TILE_SIZE;
    const carried = state.raiders[0]!;
    for (let tick = 0; tick < 100 && carried.x < TILE_SIZE; tick++) advanceRoamers(state);
    expect(carried.x).toBeGreaterThanOrEqual(TILE_SIZE);
    expect(carried.chasingPlayer).toBe(true);

    state.player.x = 80 * TILE_SIZE;
    advanceRoamers(state);
    expect(carried.chasingPlayer).toBe(false);
    expect(state.raiders).toContain(carried);
    saveCurrentArea(state);
    expect(state.visitedAreas['2,0']!.raiders).toEqual([]);
    for (let tick = 0; tick < 100 && state.raiders.includes(carried); tick++) advanceRoamers(state);
    expect(carried.x).toBeLessThan(0);
    expect(state.raiders).not.toContain(carried);
    expect(() => canonicalizeGameState(state)).not.toThrow();
  });

  it('removes an already off-map carried roamer when the player escapes', () => {
    const state = atEastBorder();
    state.raiders = [hostile()];
    enterAdjacentArea(state, 'right');
    state.player.x = WORLD_PX / 2;
    advanceRoamers(state);
    expect(state.raiders).toEqual([]);
  });

  it.each(['raid', 'sanctuary'] as const)('keeps a carried roamer moving during a %s', (destination) => {
    const state = atEastBorder();
    state.raiders = [hostile()];
    if (destination === 'raid') {
      state.tick = RAID_TICK;
      enterAdjacentArea(state, 'right');
      state.player.x = 4 * TILE_SIZE;
    } else {
      // Enter Elaris from the east; this chaser is still east of the border.
      state.raiders[0]!.x = 2 * TILE_SIZE;
      state.raiders[0]!.homeX = 4 * TILE_SIZE;
      enterAdjacentArea(state, 'left');
      state.player.x = WORLD_PX - 4 * TILE_SIZE;
    }
    const raider = state.raiders[0]!;
    const before = Math.abs(raider.x - state.player.x);
    advanceRoamers(state);
    expect(Math.abs(raider.x - state.player.x)).toBeLessThan(before);
    expect(raider.chasingPlayer).toBe(true);
  });

  it('does not clamp crowded off-map chasers to the border', () => {
    const state = atEastBorder();
    state.raiders = [hostile(), hostile({ id: 'roamer-border-2' })];
    enterAdjacentArea(state, 'right');
    state.player.x = 4 * TILE_SIZE;
    advanceRoamers(state);
    expect(state.raiders.every(({ x }) => x < -TILE_SIZE)).toBe(true);
  });

  it('restores the same resting roamers and guards alongside returning chasers', () => {
    const state = atEastBorder();
    const resting = [
      hostile({ id: 'resting-roamer', x: 40 * TILE_SIZE, homeX: 40 * TILE_SIZE, chasingPlayer: false }),
      hostile({ id: 'resting-guard', x: 45 * TILE_SIZE, homeX: 45 * TILE_SIZE, chasingPlayer: false, siteId: 'saved-site' }),
    ];
    const pursuer = hostile();
    state.raiders = [...resting, pursuer, { ...wave(), chasingPlayer: false }];
    const east = describeArea(state.seed, 2, 0);
    expect(previewAreaActivation(state, east).raiders).toEqual([]);
    walkEast(state);
    expect(state.visitedAreas['1,0']!.raiders).toEqual(resting);
    const before = canonicalizeGameState(state);
    const preview = previewAreaActivation(state, describeArea(state.seed, 1, 0));
    expect(preview.raiders).toBe(state.visitedAreas['1,0']!.raiders);
    expect(canonicalizeGameState(state)).toBe(before);

    // Walk back across the western edge.
    const movement = createGridMovementState();
    for (let tick = 0; tick < 5 && state.currentArea.key === '2,0'; tick++) {
      stepMovement(state, { x: -1, y: 0, slow: false, continuous: true }, FIXED_STEP_MS, movement);
    }
    expect(state.currentArea.key).toBe('1,0');
    expect(state.raiders.filter(({ chasingPlayer }) => !chasingPlayer)).toEqual(resting);
    expect(state.raiders.find(({ id }) => id === pursuer.id)).toMatchObject({ homeX: pursuer.homeX, chasingPlayer: true });
    expect(state.raiders.map(({ id }) => id)).toEqual(['resting-roamer', 'resting-guard', pursuer.id]);
  });

  it('preserves the state hash through a real mid-chase save and fresh load', async () => {
    const state = atEastBorder();
    state.tick = RAID_TICK;
    state.raidCycleIndex = survivalSchedule(state).cycleIndex;
    state.raiders = [
      hostile({ raidWaypoint: { x: WORLD_PX - 16, y: ROAD_Y, untilTick: state.tick + 100 } }),
      wave(),
      hostile({ id: 'saved-guard', x: 40 * TILE_SIZE, chasingPlayer: false, siteId: 'saved-site' }),
    ];
    enterAdjacentArea(state, 'right');
    const expectedHash = await hashGameState(state);
    const options = { profileId: 'raiders-mid-chase' };
    const writer = new IndexedDbSaveRepository(options);
    try {
      await writer.open();
      await writer.acquireWriter();
      await writer.save(portable(state), 'critical');
    } finally { writer.close(); }
    const reader = new IndexedDbSaveRepository(options);
    try {
      await reader.open();
      const loaded = await reader.load();
      expect(loaded?.source).toBe('current');
      expect(loaded!.migrated).toBe(false);
      expect(await hashGameState(loaded!.save.state)).toBe(expectedHash);
      for (let tick = 0; tick < 10; tick++) {
        state.tick++;
        loaded!.save.state.tick++;
        advanceRaid(state); advanceRoamers(state);
        advanceRaid(loaded!.save.state); advanceRoamers(loaded!.save.state);
      }
      expect(await hashGameState(loaded!.save.state)).toBe(await hashGameState(state));
    } finally { reader.close(); }
  });

  it('loads populated roamer snapshots and keeps the active roster independent', () => {
    const state = atEastBorder();
    state.raiders = [hostile({ chasingPlayer: false, siteId: 'saved-site' })];
    enterAdjacentArea(state, 'right');
    const { save, migrated } = migrateToCurrent(JSON.parse(JSON.stringify(portable(state))));
    expect(migrated).toBe(false);
    expect(save.state.visitedAreas['1,0']!.raiders).toEqual(state.visitedAreas['1,0']!.raiders);
    enterAdjacentArea(save.state, 'left');
    save.state.raiders[0]!.x++;
    expect(save.state.visitedAreas['1,0']!.raiders[0]!.x).toBe(WORLD_PX - 2 * TILE_SIZE);
  });

  it.each(['live', 'snapshot'] as const)('rejects malformed roamer fields in a %s roster', (roster) => {
    const state = atEastBorder();
    state.raiders = [hostile({ chasingPlayer: false })];
    if (roster === 'snapshot') enterAdjacentArea(state, 'right');
    const save = portable(state);
    for (const [field, value] of [['homeX', 0.5], ['homeY', '10'], ['roaming', 'true'], ['siteId', 12], ['x', -0.5]] as const) {
      const corrupt = structuredClone(save);
      const target = roster === 'live' ? corrupt.state.raiders[0]! : corrupt.state.visitedAreas['1,0']!.raiders[0]!;
      Object.assign(target, { [field]: value });
      expect(() => migrateToCurrent(corrupt)).toThrow(SaveValidationError);
    }
  });
});
