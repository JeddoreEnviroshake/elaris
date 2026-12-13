import { expect, it } from 'vitest';
import { leveledCreatureDefinition } from '../../src/config/balance';
import { CONTENT_VERSION, SAVE_SCHEMA_VERSION, WORLD_GEN_VERSION } from '../../src/config/versions';
import { TILE_SIZE } from '../../src/config/platform';
import { RIMEGATE_BASTION as bastion, dungeonBossId, dungeonFloorAt } from '../../src/content/dungeons';
import { migrateToCurrent } from '../../src/persistence/migrations';
import { enterWorldArea } from '../../src/simulation/areas';
import { advanceWildCreatures } from '../../src/simulation/creatureCombat';
import { strikeCreatureMelee } from '../../src/simulation/creatureStrike';
import { performDungeonInteraction } from '../../src/simulation/dungeons';
import { terrainAt } from '../../src/simulation/landscape';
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

function enterBastion(): GameState {
  const state = load(createInitialState(733), SAVE_SCHEMA_VERSION - 1);
  expect(enterWorldArea(state, 0, -1)).toBe(true);
  for (let x = 80; x <= bastion.entrance.x; x++) expect(terrainAt(state.seed, state.currentArea, x, bastion.entrance.y)).toBe('ground');
  pose(state, bastion.entrance.x, bastion.entrance.y);
  expect(performDungeonInteraction(state).ok).toBe(true);
  return state;
}

it('connects the Silverfall road and every bastion chamber to a safe entry', () => {
  const state = enterBastion();
  const boss = state.wildCreatures.find(creature => creature.id === dungeonBossId(bastion.instance.key))!;
  expect(state.wildCreatures.map(creature => creature.level)).toEqual([5, 5, 7]);
  expect(boss.hp).toBeGreaterThan(176);
  expect(boss.hp).toBe(leveledCreatureDefinition(state, boss).encounter.maxHp);
  const hp = state.player.hp;
  for (let i = 0; i < 240; i++) {
    state.tick++;
    advanceWildCreatures(state);
  }
  expect(state.player.hp).toBe(hp);
  const queue = [bastion.spawn];
  const visited = new Set<string>();
  for (const { x, y } of queue) {
    const key = `${x},${y}`;
    if (visited.has(key) || !dungeonFloorAt(bastion, x, y)) continue;
    visited.add(key);
    queue.push({ x: x - 1, y }, { x: x + 1, y }, { x, y: y - 1 }, { x, y: y + 1 });
  }
  for (const point of [...bastion.enemies!, bastion.boss!, bastion.treasure!, bastion.exit]) expect(visited.has(`${point.x},${point.y}`)).toBe(true);
});

it('centers the ring on the Rimehorn and adds a separately warned core blast below half health', () => {
  let state = enterBastion();
  let boss = state.wildCreatures.at(-1)!;
  state.wildCreatures = [boss];
  pose(state, 49, 34);
  advanceWildCreatures(state);
  expect(boss.bossSlam).toEqual({ x: boss.x, y: boss.y, impactTick: state.tick + 61 });
  const hp = state.player.hp;
  state.tick = boss.bossSlam!.impactTick;
  advanceWildCreatures(state);
  expect(state.player.hp).toBeLessThan(hp);
  expect(boss.bossSlam).toBeUndefined();

  boss.hp = Math.floor(boss.maxHp / 2);
  pose(state, 46, 34);
  const afterHit = state.player.hp;
  state.tick = boss.nextAttackTick;
  advanceWildCreatures(state);
  state.tick = boss.bossSlam!.impactTick;
  advanceWildCreatures(state);
  expect(state.player.hp).toBe(afterHit);
  const core = boss.bossSlam!;
  expect(core).toEqual({ x: boss.x, y: boss.y, core: true, impactTick: state.tick + 51 });
  state = load(state);
  boss = state.wildCreatures[0]!;
  expect(boss.bossSlam).toEqual(core);
  const stayed = structuredClone(state);
  stayed.tick = core.impactTick;
  advanceWildCreatures(stayed);
  expect(stayed.player.hp).toBeLessThan(afterHit);
  pose(state, 48, 34);
  state.tick = core.impactTick;
  advanceWildCreatures(state);
  expect(state.player.hp).toBe(afterHit);
  expect(boss.bossSlam).toBeUndefined();
});

it('opens the treasure only after clearing the bastion and keeps the chest empty after re-entry', () => {
  let state = enterBastion();
  const boss = state.wildCreatures.at(-1)!;
  pose(state, 45, 25);
  expect(openNearestContainer(state).message).toContain('Rimehorn');
  pose(state, 45, 34);
  boss.hp = 1;
  expect(strikeCreatureMelee(state, boss.id).killed).toBe(true);
  pose(state, 45, 25);
  expect(openNearestContainer(state).message).toContain('remaining guards');
  state.wildCreatures = [];
  const coins = state.coins;
  expect(performDungeonInteraction(state).ok).toBe(true);
  expect(state.coins - coins).toBeGreaterThanOrEqual(460);
  pose(state, bastion.exit.x, bastion.exit.y);
  expect(performDungeonInteraction(state).ok).toBe(true);
  state = load(state);
  pose(state, bastion.entrance.x, bastion.entrance.y);
  expect(performDungeonInteraction(state).ok).toBe(true);
  pose(state, 45, 25);
  expect(openNearestContainer(state).ok).toBe(false);
  expect(state.containers[0]?.opened).toBe(true);
});
