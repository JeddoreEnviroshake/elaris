import { expect, it } from 'vitest';
import { CONTENT_VERSION, SAVE_SCHEMA_VERSION, WORLD_GEN_VERSION } from '../../src/config/versions';
import { TILE_SIZE } from '../../src/config/platform';
import { BRIARHOLD_KEEP, MOONGLASS_CRYPT as crypt, dungeonBossId, dungeonFloorAt } from '../../src/content/dungeons';
import { migrateToCurrent } from '../../src/persistence/migrations';
import { enterWorldArea } from '../../src/simulation/areas';
import { advanceWildCreatures } from '../../src/simulation/creatureCombat';
import { strikeCreatureMelee } from '../../src/simulation/creatureStrike';
import { performDungeonInteraction } from '../../src/simulation/dungeons';
import { terrainAt } from '../../src/simulation/landscape';
import { liveAreaSites } from '../../src/simulation/sites';
import { createInitialState, type GameState } from '../../src/simulation/state';
import { openNearestContainer } from '../../src/simulation/worldContainers';

function pose(state: GameState, x: number, y: number): void {
  state.player.x = (x + .5) * TILE_SIZE;
  state.player.y = (y + .5) * TILE_SIZE;
}

function load(state: GameState, version = SAVE_SCHEMA_VERSION): GameState {
  return migrateToCurrent({ meta: { saveVersion: version, contentVersion: version === SAVE_SCHEMA_VERSION ? CONTENT_VERSION : CONTENT_VERSION - 1,
    worldGenVersion: WORLD_GEN_VERSION, appVersion: 'test', savedAt: 1 }, state: structuredClone(state) }).save.state;
}

function enterCrypt(seed = 733): GameState {
  const state = load(createInitialState(seed), SAVE_SCHEMA_VERSION - 1);
  expect(enterWorldArea(state, 2, 0)).toBe(true);
  for (let y = crypt.entrance.y; y <= 85; y++) expect(terrainAt(state.seed, state.currentArea, crypt.entrance.x, y)).toBe('ground');
  pose(state, crypt.entrance.x, crypt.entrance.y);
  expect(performDungeonInteraction(state).ok).toBe(true);
  return state;
}

it('connects the entire crypt to a safe entry chamber with enemies above Briarhold’s levels', () => {
  const state = enterCrypt();
  expect(liveAreaSites(state)).toEqual([]);
  expect(state.wildCreatures.map(creature => creature.level)).toEqual([4, 4, 6]);
  expect(state.wildCreatures[2]!.level).toBeGreaterThan(BRIARHOLD_KEEP.boss!.level);
  const hp = state.player.hp;
  for (let i = 0; i < 240; i++) {
    state.tick++;
    advanceWildCreatures(state);
  }
  expect(state.player.hp).toBe(hp);
  const queue = [crypt.spawn];
  const visited = new Set<string>();
  for (const { x, y } of queue) {
    const key = `${x},${y}`;
    if (visited.has(key) || !dungeonFloorAt(crypt, x, y)) continue;
    visited.add(key);
    queue.push({ x: x - 1, y }, { x: x + 1, y }, { x, y: y - 1 }, { x, y: y + 1 });
  }
  for (const point of [...crypt.enemies!, crypt.boss!, crypt.treasure!, crypt.exit]) expect(visited.has(`${point.x},${point.y}`)).toBe(true);
});

it('distinguishes a sidestep along a marked lane from a diagonal dodge and saves the warning', () => {
  let state = enterCrypt();
  let boss = state.wildCreatures.find(creature => creature.id === dungeonBossId(crypt.instance.key))!;
  state.wildCreatures = [boss];
  pose(state, 43, 35);
  const hp = state.player.hp;
  advanceWildCreatures(state);
  const warning = boss.bossSlam!;
  expect(warning).toMatchObject({ x: state.player.x, y: state.player.y, impactTick: state.tick + 56 });
  state = load(state);
  boss = state.wildCreatures[0]!;
  expect(boss.bossSlam).toEqual(warning);
  pose(state, 45, 35);
  state.tick = warning.impactTick;
  advanceWildCreatures(state);
  expect(state.player.hp).toBeLessThan(hp);
  const reducedHp = state.player.hp;
  boss.hp = Math.floor(boss.maxHp / 2);
  pose(state, 43, 35);
  state.tick = boss.nextAttackTick;
  advanceWildCreatures(state);
  expect(boss.bossSlam?.impactTick).toBe(state.tick + 44);
  pose(state, 44, 36);
  state.tick += 44;
  advanceWildCreatures(state);
  expect(state.player.hp).toBe(reducedHp);
});

it('unlocks the chest only after the Glassback and its guards are gone and saves the payout', () => {
  let state = enterCrypt();
  const boss = state.wildCreatures[2]!;
  pose(state, 43, 23);
  expect(openNearestContainer(state).message).toContain('Glassback');
  pose(state, 43, 34);
  boss.hp = 1;
  expect(strikeCreatureMelee(state, boss.id).killed).toBe(true);
  pose(state, 43, 23);
  expect(openNearestContainer(state).message).toContain('remaining guards');
  state.wildCreatures = [];
  const coins = state.coins;
  expect(performDungeonInteraction(state).ok).toBe(true);
  expect(state.coins - coins).toBeGreaterThanOrEqual(370);
  pose(state, crypt.exit.x, crypt.exit.y);
  expect(performDungeonInteraction(state).ok).toBe(true);
  state = load(state);
  pose(state, crypt.entrance.x, crypt.entrance.y);
  expect(performDungeonInteraction(state).ok).toBe(true);
  expect(state.containers[0]?.opened).toBe(true);
  pose(state, 43, 23);
  expect(openNearestContainer(state).ok).toBe(false);
});
