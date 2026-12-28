import { expect, it } from 'vitest';
import { CONTENT_VERSION, SAVE_SCHEMA_VERSION, WORLD_GEN_VERSION } from '../../src/config/versions';
import { FIXED_STEP_MS, TILE_SIZE } from '../../src/config/platform';
import { dungeonFloorAt, SOUTHWATCH_BREAKER, SOUTHWATCH_VAULT } from '../../src/content/dungeons';
import { migrateToCurrent } from '../../src/persistence/migrations';
import { canTravelToWorldArea } from '../../src/content/world';
import { advanceWildCreatures } from '../../src/simulation/creatureCombat';
import { strikeCreatureMelee } from '../../src/simulation/creatureStrike';
import { nearbyDungeonInteraction, performDungeonInteraction } from '../../src/simulation/dungeons';
import { createGridMovementState, NO_MOVE, stepMovement } from '../../src/simulation/commands';
import { BREAKER_CHARGE_TRAVEL_TICKS, raiderOpen } from '../../src/simulation/enemyWindup';
import { advanceRoamers, strikeRaiderMelee } from '../../src/simulation/raids';
import { terrainAtWithBuildings } from '../../src/simulation/landscape';
import { createInitialState, type GameState } from '../../src/simulation/state';
import { openNearestContainer } from '../../src/simulation/worldContainers';

const vault = SOUTHWATCH_VAULT;

function pose(state: GameState, point: { x: number; y: number }) {
  state.player.x = (point.x + .5) * TILE_SIZE;
  state.player.y = (point.y + .5) * TILE_SIZE;
}

function enterVault() {
  const state = createInitialState(733);
  pose(state, vault.entrance);
  expect(performDungeonInteraction(state).ok).toBe(true);
  return state;
}

it('connects the south road to an isolated vault with a walkable route to every guard and the chest', () => {
  const surface = createInitialState(733);
  for (let x = 80; x <= vault.entrance.x; x++) {
    expect(terrainAtWithBuildings(surface.seed, surface.currentArea, surface.buildings, x, vault.entrance.y)).toBe('ground');
  }
  expect(canTravelToWorldArea(vault.instance.x, vault.instance.y, vault.instance.x + 1, vault.instance.y)).toBe(false);
  const reachable = new Set<string>();
  const pending = [vault.spawn];
  for (const { x, y } of pending) {
    const key = `${x},${y}`;
    if (reachable.has(key) || !dungeonFloorAt(vault, x, y)) continue;
    reachable.add(key);
    pending.push({ x: x + 1, y }, { x: x - 1, y }, { x, y: y + 1 }, { x, y: y - 1 });
  }
  for (const point of [vault.exit, vault.treasure!, SOUTHWATCH_BREAKER, ...vault.enemies!]) {
    expect(reachable.has(`${point.x},${point.y}`)).toBe(true);
  }
});

it('commits to the marked charge lane and gives a moving player a counter after a miss', () => {
  for (const sidestep of [false, true]) {
    const state = enterVault();
    const breaker = state.raiders.find(raider => raider.id === SOUTHWATCH_BREAKER.id)!;
    const movement = createGridMovementState();
    pose(state, { x: SOUTHWATCH_BREAKER.x - 2, y: SOUTHWATCH_BREAKER.y });
    const hp = state.player.hp;
    stepMovement(state, NO_MOVE, FIXED_STEP_MS, movement);
    const launchTick = breaker.impactTick!;
    expect(launchTick).toBeGreaterThan(state.tick);
    const end = breaker.strikeX!;
    const origin = breaker.x;
    while (state.tick < launchTick - 10) stepMovement(state, NO_MOVE, FIXED_STEP_MS, movement);
    while (state.tick < launchTick - 1) {
      stepMovement(state, sidestep ? { x: 0, y: 1, slow: false, continuous: true } : NO_MOVE, FIXED_STEP_MS, movement);
    }
    expect(breaker.x).toBe(origin);
    stepMovement(state, NO_MOVE, FIXED_STEP_MS, movement);
    expect(breaker.x).toBeLessThan(origin);
    expect(breaker.x).toBeGreaterThan(end);
    while (state.tick < launchTick + BREAKER_CHARGE_TRAVEL_TICKS) stepMovement(state, NO_MOVE, FIXED_STEP_MS, movement);
    expect(breaker.y).toBe(breaker.homeY);
    if (sidestep) {
      expect(breaker.x).toBe(end);
      expect(state.player.hp).toBe(hp);
      expect(raiderOpen(state, breaker)).toBe(true);
      expect(strikeRaiderMelee(state, breaker.id).countered).toBe(true);
    } else {
      expect(state.player.hp).toBe(hp - state.gameBalance.raiders.breaker.playerDamage);
      expect(raiderOpen(state, breaker)).toBe(false);
    }
  }
});

it('clips a charge at the archive wall and preserves its marked lane on reload', () => {
  const state = enterVault();
  const breaker = state.raiders[0]!;
  breaker.y = 50.5 * TILE_SIZE;
  pose(state, { x: SOUTHWATCH_BREAKER.x, y: 51 });
  advanceRoamers(state);
  expect(breaker.strikeY).toBeGreaterThan(state.player.y);
  expect(breaker.strikeY).toBeLessThan(52 * TILE_SIZE);

  const loaded = migrateToCurrent({
    meta: { saveVersion: SAVE_SCHEMA_VERSION, contentVersion: CONTENT_VERSION, worldGenVersion: WORLD_GEN_VERSION, appVersion: 'test', savedAt: 1 },
    state: structuredClone(state),
  }).save.state;
  const position = loaded.raiders[0]!;
  expect(position).toMatchObject({ chargeOriginY: breaker.y, strikeY: breaker.strikeY, impactTick: breaker.impactTick });
  loaded.player.x += TILE_SIZE;
  for (let tick = position.impactTick!; tick < position.impactTick! + BREAKER_CHARGE_TRAVEL_TICKS; tick++) {
    loaded.tick = tick;
    advanceRoamers(loaded);
    if (raiderOpen(loaded, position)) break;
  }
  expect(position.y).toBe(breaker.strikeY);
  expect(raiderOpen(loaded, position)).toBe(true);
});

it('adds the Breaker to older saves and keeps its health or defeat when leaving the vault', () => {
  const old = enterVault();
  old.raiders = [];
  old.gameBalance.raiders.drifter.windupTicks = 30;
  old.gameBalance.raiders.drifter.openTicks = 45;
  const state = migrateToCurrent({
    meta: { saveVersion: 136, contentVersion: 106, worldGenVersion: WORLD_GEN_VERSION, appVersion: 'test', savedAt: 1 },
    state: old,
  }).save.state;
  expect(state.gameBalance.raiders.drifter).toMatchObject({ windupTicks: 45, openTicks: 75 });
  const breaker = state.raiders[0]!;
  expect(breaker.id).toBe(SOUTHWATCH_BREAKER.id);
  breaker.hp = 1;
  breaker.chasingPlayer = true;
  pose(state, vault.exit);
  expect(performDungeonInteraction(state).ok).toBe(true);
  pose(state, vault.entrance);
  expect(performDungeonInteraction(state).ok).toBe(true);
  expect(state.raiders).toMatchObject([{ id: breaker.id, hp: 1, chasingPlayer: false }]);
  pose(state, SOUTHWATCH_BREAKER);
  expect(strikeRaiderMelee(state, breaker.id).killed).toBe(true);
  pose(state, vault.exit);
  expect(performDungeonInteraction(state).ok).toBe(true);
  pose(state, vault.entrance);
  expect(performDungeonInteraction(state).ok).toBe(true);
  expect(state.raiders).toEqual([]);
});

it('has active guards, blocks attacks through pillars, and preserves the one-shot treasure through travel and loading', () => {
  let state = enterVault();
  expect(state.currentArea.key).toBe(vault.instance.key);
  expect(state.wildCreatures.map(creature => creature.level)).toEqual([1, 2, 2]);

  const snarlfox = state.wildCreatures[0]!;
  pose(state, { x: 40, y: 46 });
  const before = state.player.hp;
  expect(advanceWildCreatures(state).changed).toBe(true);
  expect(snarlfox.aggroUntilTick).toBeGreaterThan(state.tick);
  state.tick = snarlfox.impactTick!;
  advanceWildCreatures(state);
  expect(state.player.hp).toBeLessThan(before);

  const pillarGuard = state.wildCreatures[1]!;
  pillarGuard.x = (33 + .5) * TILE_SIZE;
  pillarGuard.y = (34 + .5) * TILE_SIZE;
  pose(state, { x: 35, y: 34 });
  expect(strikeCreatureMelee(state, pillarGuard.id).message).toBe('A wall blocks the creature');

  pose(state, vault.treasure!);
  expect(openNearestContainer(state)).toMatchObject({ ok: false, message: /remaining guards/ });
  for (const guard of [...state.wildCreatures]) {
    guard.hp = 1;
    state.player.x = guard.x;
    state.player.y = guard.y;
    state.tick = state.actionCooldownUntilTick;
    expect(strikeCreatureMelee(state, guard.id).killed).toBe(true);
  }
  pose(state, vault.treasure!);
  const coins = state.coins;
  expect(nearbyDungeonInteraction(state)?.label).toBe('Open Chest');
  expect(performDungeonInteraction(state).ok).toBe(true);
  expect(state.coins - coins).toBeGreaterThanOrEqual(180);

  pose(state, vault.exit);
  expect(performDungeonInteraction(state).ok).toBe(true);
  expect(state.currentArea.key).toBe(vault.entrance.areaKey);
  state = migrateToCurrent({
    meta: { saveVersion: SAVE_SCHEMA_VERSION, contentVersion: CONTENT_VERSION, worldGenVersion: WORLD_GEN_VERSION, appVersion: 'test', savedAt: 1 },
    state: structuredClone(state),
  }).save.state;
  pose(state, vault.entrance);
  expect(performDungeonInteraction(state).ok).toBe(true);
  expect(state.wildCreatures).toEqual([]);
  expect(state.containers).toMatchObject([{ opened: true }]);
  pose(state, vault.treasure!);
  expect(openNearestContainer(state).ok).toBe(false);
});
