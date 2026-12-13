import { describe, expect, it } from 'vitest';
import { TILE_SIZE } from '../../src/config/platform';
import { createHollowRaidPlaytest } from '../../src/simulation/hollowRaidPlaytest';
import { advanceRaid } from '../../src/simulation/raids';
import type { GameState } from '../../src/simulation/state';
import { survivalSchedule } from '../../src/simulation/survivalCycle';
import { canonicalizeGameState } from '../../src/simulation/determinism';

function advance(state: GameState, ticks: number): void {
  for (let tick = 0; tick < ticks; tick++) {
    state.tick++;
    advanceRaid(state);
  }
}

function isolateSpitter(): GameState {
  const state = createHollowRaidPlaytest();
  state.buildings = [];
  const spitter = state.raidEmergences!.find(entry => entry.kindId === 'spitter')!;
  state.raiders = [{ id: spitter.id, kindId: 'spitter', x: state.player.x,
    y: state.player.y - 5 * TILE_SIZE, level: 1, hp: 38, maxHp: 38, targetBuildingId: null, nextAttackTick: 0 }];
  state.raidEmergences = [];
  return state;
}

function fire(state: GameState): void {
  advance(state, 1);
  expect(state.raiders[0]?.windupStartTick).toBe(state.tick);
  advance(state, 48);
  expect(state.hollowShards).toHaveLength(1);
  expect(() => canonicalizeGameState(state)).not.toThrow();
}

describe('Hollow raid playtest', () => {
  it('brings up all four kinds in the same night, including a Spitter in an open firing lane', () => {
    const state = createHollowRaidPlaytest();
    expect(survivalSchedule(state)).toMatchObject({ phase: 'danger', threat: 'raid' });
    advance(state, 6 * 60 + 42);
    expect(state.raiders.map(raider => raider.kindId)).toEqual(['scavenger', 'breaker', 'stalker', 'spitter']);
    let sawShard = false;
    for (let tick = 0; tick < 5 * 60; tick++) {
      advance(state, 1);
      if (state.hollowShards?.length) sawShard = true;
    }
    expect(sawShard).toBe(true);
  });

  it('hits a stationary player after flight and misses when they sidestep after release', () => {
    const standing = isolateSpitter();
    fire(standing);
    expect(standing.player.hp).toBe(180);
    advance(standing, 18);
    expect(standing.player.hp).toBe(171);

    const dodging = isolateSpitter();
    fire(dodging);
    dodging.player.x += TILE_SIZE;
    advance(dodging, 32);
    expect(dodging.player.hp).toBe(180);
    expect(dodging.hollowShards).toHaveLength(0);
  });

  it('stops a released shot at a wall on the path without damaging the player or the wall', () => {
    const state = isolateSpitter();
    fire(state);
    const wall = { id: 'stone-cover', definitionId: 'stone-wall', tileX: Math.floor(state.player.x / TILE_SIZE),
      tileY: Math.floor(state.player.y / TILE_SIZE) - 2, boundaryEdge: 'north' } as const;
    state.buildings.push(wall);
    advance(state, 25);
    expect(state.hollowShards).toHaveLength(0);
    expect(state.player.hp).toBe(180);
    expect(state.buildings).toEqual([wall]);
  });
});
