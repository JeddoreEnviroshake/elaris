import { describe, expect, it } from 'vitest';
import { TILE_SIZE } from '../../src/config/platform';
import { createInitialState, type GameState, type RaiderState } from '../../src/simulation/state';
import { newWildCreature } from '../../src/simulation/worldGeneration';
import { canonicalizeGameState } from '../../src/simulation/determinism';
import { playerShotRangePx } from '../../src/simulation/raids';
import { advancePlayerArrows, fireDirectionalArrow, playerArrows, takePlayerArrowHits } from '../../src/simulation/playerArrows';
import { migrateToCurrent } from '../../src/persistence/migrations';
import { APP_VERSION, CONTENT_VERSION, SAVE_SCHEMA_VERSION, WORLD_GEN_VERSION } from '../../src/config/versions';

function world(): GameState {
  const state = createInitialState(77);
  state.player.x = 600; state.player.y = 600;
  state.wildCreatures = []; state.raiders = [];
  state.tools = [{ instanceId: 'bow-test', definitionId: 'bow', durability: 120, maxDurability: 120, powerRank: 0, speedRank: 0, durabilityRank: 0 }];
  state.equippedToolId = 'bow-test'; state.inventory.arrow = 10;
  return state;
}
function raider(state: GameState, offsetX: number, offsetY = 0): RaiderState {
  const enemy: RaiderState = { id: `raider-${state.raiders.length}`, kindId: 'scavenger', x: 600 + offsetX, y: 600 + offsetY, hp: 100, maxHp: 100, level: 1, targetBuildingId: null, nextAttackTick: 0 };
  state.raiders.push(enemy);
  return enemy;
}
function run(state: GameState, ticks: number): void {
  for (let tick = 0; tick < ticks; tick++) { state.tick++; advancePlayerArrows(state); }
}
function portable(state: GameState, version = SAVE_SCHEMA_VERSION) {
  return { meta: { saveVersion: version, worldGenVersion: WORLD_GEN_VERSION, contentVersion: CONTENT_VERSION, appVersion: APP_VERSION, savedAt: 0 }, state };
}

describe('directional bow arrows', () => {
  it('spends ammunition, wear and cooldown even when firing at empty ground', () => {
    const state = world();
    expect(fireDirectionalArrow(state, { x: 1, y: 0 }).ok).toBe(true);
    expect(state.inventory.arrow).toBe(9);
    expect(state.tools[0]!.durability).toBe(119);
    expect(fireDirectionalArrow(state, { x: 1, y: 0 }).ok).toBe(false);
    expect(state.inventory.arrow).toBe(9);
    run(state, 60);
    expect(playerArrows(state)).toHaveLength(0);
  });

  it('hits during flight, rather than at release, and never steers toward a moving raider', () => {
    const state = world(); const target = raider(state, 64);
    fireDirectionalArrow(state, { x: 1, y: 0 });
    expect(target.hp).toBe(100);
    run(state, 3);
    target.y += TILE_SIZE * 2;
    run(state, 30);
    expect(target.hp).toBe(100);
    expect(takePlayerArrowHits(state)).toHaveLength(0);
  });

  it('hits the first body in its path across creatures and raiders', () => {
    const state = world(); const target = raider(state, 64);
    const creature = newWildCreature('interceptor', 'snarlfox', 632, 600);
    state.wildCreatures = [creature]; const before = creature.hp;
    fireDirectionalArrow(state, { x: 1, y: 0 }); run(state, 30);
    expect(creature.hp).toBeLessThan(before);
    expect(target.hp).toBe(100);
    expect(takePlayerArrowHits(state)).toEqual([expect.objectContaining({ kind: 'creature', id: creature.id })]);
  });

  it('can hit a raider that walks into the shot after release', () => {
    const state = world(); const target = raider(state, 64, 40);
    fireDirectionalArrow(state, { x: 1, y: 0 }); run(state, 3);
    target.y = 600; run(state, 20);
    expect(target.hp).toBeLessThan(100);
    expect(takePlayerArrowHits(state)).toHaveLength(1);
  });

  it('flies level for roughly twenty feet and drops, with range increased by tempering', () => {
    const state = world(); fireDirectionalArrow(state, { x: 1, y: 0 });
    run(state, 20);
    expect(playerArrows(state)[0]!.distance).toBeCloseTo(6 * TILE_SIZE);
    expect(playerArrows(state)[0]!.height).toBe(1.05);
    run(state, 1); expect(playerArrows(state)[0]!.height).toBeLessThan(1.05);
    run(state, 5); expect(playerArrows(state)).toHaveLength(0);
    state.tools[0]!.powerRank = 2;
    expect(playerShotRangePx(state)).toBe(Math.round(6 * TILE_SIZE * 1.4));
    fireDirectionalArrow(state, { x: 1, y: 0 }); run(state, 21);
    expect(playerArrows(state)[0]!.height).toBe(1.05);
  });

  it('uses the view pitch without snapping a shot onto a body below it', () => {
    const state = world(); const target = raider(state, 64);
    fireDirectionalArrow(state, { x: 1, y: 0 }, 45); run(state, 30);
    expect(target.hp).toBe(100);
  });

  it('does not switch to melee or spend anything with an empty quiver', () => {
    const state = world(); state.inventory.arrow = 0; const target = raider(state, 8);
    expect(fireDirectionalArrow(state, { x: 1, y: 0 }).ok).toBe(false);
    expect(target.hp).toBe(100); expect(state.tools[0]!.durability).toBe(120);
    expect(playerArrows(state)).toHaveLength(0);
  });

  it('discards arrows on travel and protects the opening Tuftle', () => {
    const state = world(); fireDirectionalArrow(state, { x: 1, y: 0 });
    state.currentArea.key = '1,0'; run(state, 1);
    expect(playerArrows(state)).toHaveLength(0);
    const opening = createInitialState(77);
    const tuftle = opening.wildCreatures.find((creature) => creature.id.includes('opening'));
    expect(tuftle).toBeDefined();
    state.currentArea.key = '0,0'; state.tick = state.actionCooldownUntilTick;
    state.onboarding = opening.onboarding;
    state.wildCreatures = [{ ...tuftle!, x: 632, y: 600 }];
    const hp = state.wildCreatures[0]!.hp;
    fireDirectionalArrow(state, { x: 1, y: 0 }); run(state, 30);
    expect(state.wildCreatures[0]!.hp).toBe(hp);
  });

  it('preserves integer-only deterministic flight through save and reload', () => {
    const state = world(); raider(state, 64);
    fireDirectionalArrow(state, { x: 5, y: 0 }); run(state, 4);
    expect(() => canonicalizeGameState(state)).not.toThrow();
    const loaded = migrateToCurrent(JSON.parse(JSON.stringify(portable(state)))).save.state;
    run(state, 20); run(loaded, 20);
    expect(canonicalizeGameState(loaded)).toBe(canonicalizeGameState(state));
    const old = world();
    delete (old as Partial<GameState>).playerArrowFlight;
    expect(migrateToCurrent(portable(old, 94)).save.state.playerArrowFlight).toBeNull();
  });
});
