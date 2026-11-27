import { describe, expect, it } from 'vitest';
import { TILE_SIZE } from '../../src/config/platform';
import { raiderDefinition } from '../../src/content/raiders';
import { advanceRoamers, strikeRaiderMelee } from '../../src/simulation/raids';
import {
  COUNTER_DAMAGE_BPS,
  COUNTER_STAGGER_TICKS,
  WINDUP_DODGE_CLEAR_PX,
  raiderOpen,
  raiderStaggered,
  raiderWindupProgress,
} from '../../src/simulation/enemyWindup';
import { multipliedDamage } from '../../src/simulation/strike';
import { canonicalizeGameState } from '../../src/simulation/determinism';
import { createInitialState, type GameState, type RaiderKindId, type RaiderState } from '../../src/simulation/state';

const SEED = 5150;
const DRIFTER = raiderDefinition('drifter');
const WINDUP = DRIFTER.windupTicks!;
const OPEN = DRIFTER.openTicks!;

/** Outside Elaris, with no restocking so only the test's roamer acts. */
function inTheWild(): GameState {
  const state = createInitialState(SEED);
  state.currentArea = { ...state.currentArea, key: '1,0', theme: 'forest', x: 1, y: 0 };
  state.player.x = 40 * TILE_SIZE;
  state.player.y = 40 * TILE_SIZE;
  state.gameBalance.defense.roamersPerArea = 0;
  state.gameBalance.outlands.guardsPerSite = 0;
  return state;
}

function addRoamer(state: GameState, kindId: RaiderKindId = 'drifter', id = 'roamer-test'): RaiderState {
  const maxHp = raiderDefinition(kindId).maxHp;
  const roamer: RaiderState = {
    id,
    kindId,
    // In reach (a tile and a half) but not on top of the player.
    x: Math.round(state.player.x + TILE_SIZE),
    y: Math.round(state.player.y),
    hp: maxHp,
    maxHp,
    level: 1,
    targetBuildingId: null,
    nextAttackTick: 0,
    roaming: true,
    homeX: Math.round(state.player.x + TILE_SIZE),
    homeY: Math.round(state.player.y),
  };
  state.raiders.push(roamer);
  return roamer;
}

/** Advance roamers one tick at a time until `tick` (exclusive). */
function runUntil(state: GameState, tick: number, onTick?: () => void): void {
  while (state.tick < tick) {
    onTick?.();
    advanceRoamers(state);
    state.tick += 1;
  }
}

/** Start a wind-up and run to the tick of its impact (not yet resolved). */
function windUp(state: GameState, roamer: RaiderState): number {
  advanceRoamers(state);
  expect(roamer.impactTick).toBe(state.tick + WINDUP);
  const impact = roamer.impactTick!;
  state.tick += 1;
  runUntil(state, impact);
  return impact;
}

/** Dodge a swing by stepping clear of the mark sideways, then step back in. */
function dodge(state: GameState, roamer: RaiderState): void {
  windUp(state, roamer);
  const homeY = state.player.y;
  state.player.y = homeY + WINDUP_DODGE_CLEAR_PX + 2;
  advanceRoamers(state);
  state.player.y = homeY;
}

describe('telegraphed raider attacks', () => {
  it('Scavenger and Drifter wind up; the other kinds keep instant hits for now', () => {
    expect(raiderDefinition('scavenger').windupTicks).toBeGreaterThan(0);
    expect(DRIFTER.windupTicks).toBeGreaterThan(0);
    for (const kindId of ['breaker', 'stalker', 'poacher'] as const) {
      expect(raiderDefinition(kindId).windupTicks ?? 0).toBe(0);
    }
  });

  it('marks the spot, stands still, and deals nothing before impact', () => {
    const state = inTheWild();
    const roamer = addRoamer(state);
    const hp = state.player.hp;
    const at = { x: roamer.x, y: roamer.y };
    advanceRoamers(state);
    expect(roamer.strikeX).toBe(state.player.x);
    expect(roamer.strikeY).toBe(state.player.y);
    expect(raiderWindupProgress(state, roamer)).toBe(0);
    state.tick += 1;
    runUntil(state, roamer.impactTick!);
    expect(state.player.hp).toBe(hp);
    expect({ x: roamer.x, y: roamer.y }).toEqual(at);
    expect(raiderWindupProgress(state, roamer)).toBe(1);
  });

  it('lands at impact on a player who stayed on the mark', () => {
    const state = inTheWild();
    const roamer = addRoamer(state);
    const hp = state.player.hp;
    windUp(state, roamer);
    advanceRoamers(state);
    expect(state.player.hp).toBe(hp - DRIFTER.playerDamage);
    expect(roamer.impactTick).toBeUndefined();
    expect(raiderOpen(state, roamer)).toBe(false);
    expect(roamer.nextAttackTick).toBe(state.tick + DRIFTER.attackCooldownTicks);
  });

  it('misses a player who stepped sideways off the mark, and opens up', () => {
    const state = inTheWild();
    const roamer = addRoamer(state);
    const hp = state.player.hp;
    dodge(state, roamer);
    expect(state.player.hp).toBe(hp);
    expect(roamer.openUntilTick).toBe(state.tick + OPEN);
    expect(raiderOpen(state, roamer)).toBe(true);
    // No counter-swing while it is open.
    expect(roamer.nextAttackTick).toBeGreaterThan(roamer.openUntilTick!);
  });

  it('still hits a player who shuffled within the mark', () => {
    const state = inTheWild();
    const roamer = addRoamer(state);
    const hp = state.player.hp;
    windUp(state, roamer);
    state.player.y += WINDUP_DODGE_CLEAR_PX - 2;
    advanceRoamers(state);
    expect(state.player.hp).toBeLessThan(hp);
  });

  it('a hit in the opening is a counter: bonus damage, stagger, one per opening', () => {
    const plain = inTheWild();
    const control = addRoamer(plain);
    strikeRaiderMelee(plain, control.id);
    const normal = control.maxHp - control.hp;
    expect(normal).toBeGreaterThan(0);

    const state = inTheWild();
    const roamer = addRoamer(state);
    dodge(state, roamer);
    state.tick += 1;
    const before = roamer.hp;
    const result = strikeRaiderMelee(state, roamer.id);
    expect(result.countered).toBe(true);
    expect(result.message.startsWith('Counter!')).toBe(true);
    expect(before - roamer.hp).toBe(multipliedDamage(normal, COUNTER_DAMAGE_BPS));
    expect(raiderOpen(state, roamer)).toBe(false);
    expect(roamer.staggerUntilTick).toBe(state.tick + COUNTER_STAGGER_TICKS);

    state.tick = state.actionCooldownUntilTick;
    const second = strikeRaiderMelee(state, roamer.id);
    expect(second.countered).toBeUndefined();
  });

  it('a staggered raider neither moves nor winds up', () => {
    const state = inTheWild();
    const roamer = addRoamer(state);
    roamer.x += 4 * TILE_SIZE;
    roamer.staggerUntilTick = state.tick + COUNTER_STAGGER_TICKS;
    roamer.chasingPlayer = true;
    const x = roamer.x;
    runUntil(state, roamer.staggerUntilTick);
    expect(raiderStaggered(state, roamer)).toBe(false);
    expect(roamer.x).toBe(x);
    expect(roamer.impactTick).toBeUndefined();
  });

  it('a hit after the opening closes is plain', () => {
    const state = inTheWild();
    const roamer = addRoamer(state);
    dodge(state, roamer);
    state.tick = roamer.openUntilTick!;
    expect(strikeRaiderMelee(state, roamer.id).countered).toBeUndefined();
  });

  it('kinds without a wind-up still hit on contact', () => {
    const state = inTheWild();
    const roamer = addRoamer(state, 'poacher');
    const hp = state.player.hp;
    advanceRoamers(state);
    expect(roamer.impactTick).toBeUndefined();
    expect(state.player.hp).toBeLessThan(hp);
  });

  it('keeps every new field a whole number, as the state hash requires', () => {
    const state = inTheWild();
    state.player.x += 0.4;
    const roamer = addRoamer(state);
    advanceRoamers(state);
    expect(Number.isInteger(roamer.strikeX)).toBe(true);
    // The player's own fractional walk position is out of scope here.
    state.player.x = Math.round(state.player.x);
    expect(() => canonicalizeGameState(state)).not.toThrow();
    state.player.y += WINDUP_DODGE_CLEAR_PX + 2;
    state.tick = roamer.impactTick!;
    advanceRoamers(state);
    expect(raiderOpen(state, roamer)).toBe(true);
    expect(() => canonicalizeGameState(state)).not.toThrow();
  });
});
