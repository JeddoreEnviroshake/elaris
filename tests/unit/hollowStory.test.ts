import { describe, expect, it } from 'vitest';
import { CONTENT_VERSION, SAVE_SCHEMA_VERSION, WORLD_GEN_VERSION } from '../../src/config/versions';
import { TILE_SIZE } from '../../src/config/platform';
import { GLOWSTONE_CAVE, RIMEGATE_BASTION, SOUTHWATCH_VAULT, dungeonBossId, dungeonFloorAt, type DungeonDefinition } from '../../src/content/dungeons';
import { PROTECTION_CHAPTERS, protectionChapter } from '../../src/content/elarisProtections';
import { migrateToCurrent } from '../../src/persistence/migrations';
import { enterWorldArea } from '../../src/simulation/areas';
import { strikeCreatureMelee } from '../../src/simulation/creatureStrike';
import { nearbyDungeonInteraction, performDungeonInteraction } from '../../src/simulation/dungeons';
import { questViews, reconcileQuestProgress } from '../../src/simulation/progression';
import { createInitialState, type GameState } from '../../src/simulation/state';
import { completeCivic } from './civicHelpers';

function standAt(state: GameState, point: { x: number; y: number }): void {
  state.player.x = (point.x + .5) * TILE_SIZE;
  state.player.y = (point.y + .5) * TILE_SIZE;
}

function visit(state: GameState, dungeon: DungeonDefinition): void {
  const [x, y] = dungeon.entrance.areaKey.split(',').map(Number);
  expect(enterWorldArea(state, x!, y!)).toBe(true);
  standAt(state, dungeon.entrance);
  expect(performDungeonInteraction(state).ok).toBe(true);
  const evidence = dungeon.evidence!;
  expect(dungeonFloorAt(dungeon, evidence.x, evidence.y)).toBe(true);
  expect(nearbyDungeonInteraction(state)?.kind).not.toBe('evidence');
  standAt(state, evidence);
}

function readClue(state: GameState, dungeon: DungeonDefinition): void {
  const evidence = dungeon.evidence!;
  expect(nearbyDungeonInteraction(state)).toMatchObject({ kind: 'evidence', label: evidence.action });
  expect(performDungeonInteraction(state)).toEqual({ ok: true, message: evidence.clue });
  expect(questViews(state).find(quest => quest.id === evidence.questId)).toMatchObject({ complete: true, objective: evidence.clue });
}

describe('the Hollow investigation', () => {
  it('follows Tavi’s ledger through the caves and keeps clues readable after reloading', () => {
    const state = createInitialState(733);
    state.restoration.fallenAtTick = state.tick;
    state.restoration.residents.tavi.step = 2;
    expect(questViews(state).find(quest => quest.id === GLOWSTONE_CAVE.evidence!.questId)).toMatchObject({ complete: false, mapAreaKey: '0,0' });

    visit(state, GLOWSTONE_CAVE);
    readClue(state, GLOWSTONE_CAVE);
    expect(questViews(state).find(quest => quest.id === SOUTHWATCH_VAULT.evidence!.questId)).toMatchObject({ complete: false });
    visit(state, SOUTHWATCH_VAULT);
    readClue(state, SOUTHWATCH_VAULT);
    const reloaded = migrateToCurrent({ state, meta: { saveVersion: SAVE_SCHEMA_VERSION,
      contentVersion: CONTENT_VERSION, worldGenVersion: WORLD_GEN_VERSION, appVersion: 'test', savedAt: 0 } }).save.state;
    expect(nearbyDungeonInteraction(reloaded)?.label).toBe('Review the evidence');
    expect(performDungeonInteraction(reloaded).ok).toBe(true);
    expect(reloaded.completedQuestIds.filter(id => id === SOUTHWATCH_VAULT.evidence!.questId)).toHaveLength(1);
    expect(questViews(reloaded).find(quest => quest.id === RIMEGATE_BASTION.evidence!.questId)).toMatchObject({ mapAreaKey: '0,-1' });
  });

  it('gates the keystone on the Fall and the Rimehorn, then follows the rebuilt ward to Cinderpost', () => {
    const state = createInitialState(733);
    visit(state, RIMEGATE_BASTION);
    expect(nearbyDungeonInteraction(state)).toBeNull();
    state.restoration.fallenAtTick = state.tick;
    state.restoration.protections.shield.step = 2;
    expect(performDungeonInteraction(state)).toEqual({ ok: false, message: 'The Rimehorn guards this chamber' });
    const boss = state.wildCreatures.find(creature => creature.id === dungeonBossId(RIMEGATE_BASTION.instance.key))!;
    boss.hp = 1;
    standAt(state, RIMEGATE_BASTION.boss!);
    expect(strikeCreatureMelee(state, boss.id).killed).toBe(true);
    standAt(state, RIMEGATE_BASTION.evidence!);
    readClue(state, RIMEGATE_BASTION);

    const waystoneId = 'hollow-waystone-reply';
    expect(questViews(state).some(quest => quest.id === waystoneId)).toBe(false);
    for (const chapter of PROTECTION_CHAPTERS) completeCivic(state, chapter.civicId);
    state.restoration.protections.shield.step = protectionChapter('shield').steps.length;
    expect(questViews(state).find(quest => quest.id === waystoneId)).toMatchObject({ complete: false, mapAreaKey: '-3,0' });
    completeCivic(state, 'cinderpost-waystone');
    reconcileQuestProgress(state);
    expect(questViews(state).find(quest => quest.id === waystoneId)).toMatchObject({
      complete: true, objective: expect.stringContaining('beyond the charted roads'),
    });
  });
});
