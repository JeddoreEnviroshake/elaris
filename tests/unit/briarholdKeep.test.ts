import { expect, it } from 'vitest';
import { CONTENT_VERSION, SAVE_SCHEMA_VERSION, WORLD_GEN_VERSION } from '../../src/config/versions';
import { TILE_SIZE } from '../../src/config/platform';
import { BRIARHOLD_KEEP as keep, dungeonBossId, dungeonFloorAt } from '../../src/content/dungeons';
import { migrateToCurrent } from '../../src/persistence/migrations';
import { enterWorldArea } from '../../src/simulation/areas';
import { advanceWildCreatures } from '../../src/simulation/creatureCombat';
import { strikeCreatureMelee } from '../../src/simulation/creatureStrike';
import { performDungeonInteraction } from '../../src/simulation/dungeons';
import { terrainAt } from '../../src/simulation/landscape';
import { createInitialState, type GameState } from '../../src/simulation/state';
import { damageWildCreature, offerBlockedReason } from '../../src/simulation/tameChance';
import { openNearestContainer } from '../../src/simulation/worldContainers';

function pose(state: GameState, x: number, y: number): void {
  state.player.x = (x + .5) * TILE_SIZE;
  state.player.y = (y + .5) * TILE_SIZE;
}

function roundTrip(state: GameState): GameState {
  return migrateToCurrent({ meta: { saveVersion: SAVE_SCHEMA_VERSION, contentVersion: CONTENT_VERSION,
    worldGenVersion: WORLD_GEN_VERSION, appVersion: 'test', savedAt: 1 }, state: structuredClone(state) }).save.state;
}

function enterKeep(): GameState {
  const state = createInitialState(733);
  expect(enterWorldArea(state, 1, 0)).toBe(true);
  for (let y = keep.entrance.y; y <= 85; y++) expect(terrainAt(state.seed, state.currentArea, keep.entrance.x, y)).toBe('ground');
  pose(state, keep.entrance.x, keep.entrance.y);
  expect(performDungeonInteraction(state).ok).toBe(true);
  return state;
}

it('links all chambers and spawns two level-three guards and the Ironback', () => {
  const state = enterKeep();
  expect(state.wildCreatures.map(creature => creature.level)).toEqual([3, 3, 4]);
  expect(state.wildCreatures[2]?.id).toBe(dungeonBossId(keep.instance.key));
  const hpAtEntry = state.player.hp;
  for (let ticksAtEntry = 0; ticksAtEntry < 240; ticksAtEntry++) {
    state.tick++;
    advanceWildCreatures(state);
  }
  expect(state.player.hp).toBe(hpAtEntry);
  const visited = new Set<string>();
  const queue = [keep.spawn];
  for (const { x, y } of queue) {
    const key = `${x},${y}`;
    if (visited.has(key) || !dungeonFloorAt(keep, x, y)) continue;
    visited.add(key);
    queue.push({ x: x + 1, y }, { x: x - 1, y }, { x, y: y + 1 }, { x, y: y - 1 });
  }
  for (const point of [...keep.enemies!, keep.boss!, keep.treasure!, keep.exit]) expect(visited.has(`${point.x},${point.y}`)).toBe(true);
});

it('warns before landing a slam, lets the player dodge, and quickens below half health', () => {
  let state = enterKeep();
  let boss = state.wildCreatures[2]!;
  expect(offerBlockedReason(state, boss.id)).toContain('ignores');
  pose(state, 42, 39);
  const bossHp = boss.hp;
  damageWildCreature(state, boss, 30);
  expect(boss.hp).toBe(bossHp);
  pose(state, 42, 36);
  const playerHp = state.player.hp;
  advanceWildCreatures(state);
  const mark = boss.bossSlam!;
  expect(mark).toMatchObject({ x: state.player.x, y: state.player.y, impactTick: state.tick + 53 });
  state = roundTrip(state);
  boss = state.wildCreatures[2]!;
  expect(boss.bossSlam).toEqual(mark);
  pose(state, 45, 36);
  state.tick = mark.impactTick;
  advanceWildCreatures(state);
  expect(state.player.hp).toBe(playerHp);
  boss.hp = Math.floor(boss.maxHp / 2);
  pose(state, 42, 36);
  state.tick = boss.nextAttackTick;
  advanceWildCreatures(state);
  expect(boss.bossSlam?.impactTick).toBe(state.tick + 39);
  state.tick += 39;
  advanceWildCreatures(state);
  expect(state.player.hp).toBeLessThan(playerHp);
});

it('keeps the chest locked while the boss lives and saves the opened state across a revisit', () => {
  let state = enterKeep();
  const boss = state.wildCreatures[2]!;
  state.wildCreatures = [boss];
  pose(state, 42, 26);
  expect(openNearestContainer(state).message).toContain('Ironback');
  pose(state, 42, 34);
  boss.hp = 1;
  expect(strikeCreatureMelee(state, boss.id)).toMatchObject({ killed: true, message: /Ironback/ });
  pose(state, 42, 26);
  const coins = state.coins;
  expect(performDungeonInteraction(state).ok).toBe(true);
  expect(state.coins - coins).toBeGreaterThanOrEqual(280);
  pose(state, keep.exit.x, keep.exit.y);
  expect(performDungeonInteraction(state).ok).toBe(true);
  state = roundTrip(state);
  pose(state, keep.entrance.x, keep.entrance.y);
  expect(performDungeonInteraction(state).ok).toBe(true);
  expect(state.wildCreatures).toEqual([]);
  pose(state, 42, 26);
  expect(openNearestContainer(state).ok).toBe(false);
});
