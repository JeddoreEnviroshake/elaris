import { createProtectionChapters } from '../../src/content/elarisProtections';
import { interiorDefinitionById, nearestInteriorHotspot } from '../../src/content/interiors';
import { isTownPositionBlocked } from '../../src/simulation/town';
import { describe, expect, it } from 'vitest';
import { CONTENT_VERSION, SAVE_SCHEMA_VERSION, WORLD_GEN_VERSION } from '../../src/config/versions';
import { RESIDENT_CHAPTERS, createResidentChapters, type RestorationTarget } from '../../src/content/residentRestoration';
import { createOpeningChapter } from '../../src/content/onboarding';
import { townBuildingsInArea } from '../../src/content/townBuildings';
import { migrateToCurrent, SaveValidationError } from '../../src/persistence/migrations';
import { NpcDialogueController } from '../../src/presentation/npcDialogue';
import { enterWorldArea } from '../../src/simulation/areas';
import { isTownBuildingServing, isElarisSanctuary } from '../../src/simulation/elarisFall';
import { companionVictoryCount, nearbyRestorationWorksite, performResidentAction, reconcileRestoration, restorationWaypoints } from '../../src/simulation/restoration';
import { createInitialState, type GameState } from '../../src/simulation/state';
import { beginPlayerDefeat } from '../../src/simulation/survivalCycle';
import { reconcileQuestProgress } from '../../src/simulation/progression';
import { layCivicPiece } from '../../src/simulation/civicBuild';
import { civicOneLayShort, completeCivic } from './civicHelpers';

function travel(state: GameState, target: RestorationTarget) {
  const [x, y] = target.areaKey.split(',').map(Number); expect(enterWorldArea(state, x!, y!)).toBe(true);
  state.player.x = (target.tileX + .5) * 16; state.player.y = (target.tileY + .5) * 16;
}
function fallen() {
  const state = createInitialState(415); state.onboarding = createOpeningChapter(state.seed, true);
  state.player.level = 8; reconcileRestoration(state); return state;
}
function save(state: GameState, version = SAVE_SCHEMA_VERSION) {
  return { meta: { saveVersion: version, contentVersion: CONTENT_VERSION, worldGenVersion: WORLD_GEN_VERSION, appVersion: 'test', savedAt: 1 }, state };
}
function reload(state: GameState) { return migrateToCurrent(JSON.parse(JSON.stringify(save(state)))).save.state; }

describe('the other Elaris residents', () => {
  it.each(RESIDENT_CHAPTERS)('$name can be approached at the journal’s refuge coordinates', chapter => {
    const state = fallen(); travel(state, chapter.refuge);
    expect(isTownPositionBlocked(state, state.player.x, state.player.y)).toBe(false);
    const building = townBuildingsInArea(chapter.refuge.areaKey).find(building => building.id === chapter.buildingId)!;
    const hotspot = nearestInteriorHotspot(interiorDefinitionById(building.interiorId), state.player.x / 16 - building.footprint.tileX, state.player.y / 16 - building.footprint.tileY);
    expect(hotspot?.kind).toBe('service');
  });

  it.each(RESIDENT_CHAPTERS)('$name has a complete, independent, durable chapter and returns exactly once', chapter => {
    let state = fallen(); state.inventory.wood = 100; state.inventory.stone = 100; state.inventory.fiber = 100; state.inventory['iron-ore'] = 100;
    for (const [index, step] of chapter.steps.entries()) {
      travel(state, step.target);
      reconcileQuestProgress(state); expect(state.restoration.residents[chapter.id].step).toBe(index);
      expect(restorationWaypoints(state)).toContainEqual(step.target);
      if (!step.conversation) expect(nearbyRestorationWorksite(state)).not.toBeNull();
      if (step.challenge) {
        expect(performResidentAction(state, { resident: chapter.id, step: index }).ok).toBe(false);
        state.questProgress.companionWins.tuftle++;
      }
      if (step.trial) {
        // A timed challenge stands in for the tap until it is won (questChallenges.test.ts plays it).
        expect(performResidentAction(state, { resident: chapter.id, step: index }).ok).toBe(false);
        state.questChallenges.won.push(step.trial);
      }
      if (step.id === 'return') {
        // The homecoming waits for the whole civic building; the town finishes it.
        expect(performResidentAction(state, { resident: chapter.id, step: index }).ok).toBe(false);
        completeCivic(state, chapter.buildingId);
      }
      if (step.conversation) {
        const dialogue = new NpcDialogueController(); expect(dialogue.start(state, chapter.npcId).nodeId).toBe(`restoration-${index}`);
        expect(dialogue.choose('resident-progress').kind).toBe('view');
      } else expect(performResidentAction(state, { resident: chapter.id, step: index }).ok).toBe(true);
      expect(state.restoration.residents[chapter.id].step).toBe(index + 1);
      const supplies = structuredClone(state.inventory);
      expect(performResidentAction(state, { resident: chapter.id, step: index }).ok).toBe(false);
      expect(state.inventory).toEqual(supplies);
      state = reload(state);
    }
    const home = townBuildingsInArea('0,0').find(b => b.id === chapter.buildingId)!;
    const refuge = townBuildingsInArea(chapter.refuge.areaKey).find(b => b.id === chapter.buildingId)!;
    expect(isTownBuildingServing(state, home)).toBe(true); expect(isTownBuildingServing(state, refuge)).toBe(false);
    expect(state.restoration.maraStage).toBe('unmet');
    for (const other of RESIDENT_CHAPTERS.filter(c => c.id !== chapter.id)) expect(state.restoration.residents[other.id].step).toBe(0);
    travel(state, chapter.home); expect(isElarisSanctuary(state)).toBe(false);
    // A resident teacher (Kael) opens with the spell they teach, then the homecoming line.
    const greeting = new NpcDialogueController().start(state, chapter.npcId).text;
    expect(greeting.endsWith(chapter.returnedText)).toBe(true);
    expect(greeting === chapter.returnedText).toBe(chapter.npcId !== 'kael-arena-master');
    reconcileQuestProgress(state);
    expect(chapter.steps.every(step => state.completedQuestIds.includes(`${chapter.id}-restoration-${step.id}`))).toBe(true);
    state.player.level = 1; expect(isTownBuildingServing(state, home)).toBe(true);
  });

  it.each(RESIDENT_CHAPTERS)('$name rejects remote work, missing supplies, and property collisions', chapter => {
    const state = fallen(); const action = { resident: chapter.id, step: 0 };
    expect(performResidentAction(state, action).ok).toBe(false);
    travel(state, chapter.refuge); expect(performResidentAction(state, { ...action, step: 1 }).ok).toBe(false);
    const repairIndex = chapter.steps.findIndex(step => step.id === 'rebuild');
    state.restoration.residents[chapter.id].step = repairIndex; travel(state, chapter.steps[repairIndex]!.target);
    state.inventory.wood = 0; state.inventory.stone = 0; state.inventory.fiber = 0;
    expect(performResidentAction(state, { ...action, step: repairIndex }).ok).toBe(false);
    expect(state.restoration.residents[chapter.id].step).toBe(repairIndex);
    state.restoration.residents[chapter.id].step = chapter.steps.length - 1; travel(state, chapter.home);
    const home = townBuildingsInArea('0,0').find(b => b.id === chapter.buildingId)!;
    expect(performResidentAction(state, { ...action, step: chapter.steps.length - 1 }).ok).toBe(false);
    civicOneLayShort(state, chapter.buildingId);
    state.inventory.wood = 30; state.inventory.fiber = 30; state.inventory.stone = 40; state.inventory['iron-ingot'] = 15; state.inventory.cornerstone = 1;
    state.buildings.push({ id: 'kept-cache', definitionId: 'field-cache', tileX: home.footprint.tileX + 1, tileY: home.footprint.tileY + 1, storage: { wood: 7, stone: 0, fiber: 0, 'iron-ore': 0, 'iron-ingot': 0 } });
    const property = structuredClone(state.buildings);
    expect(layCivicPiece(state, chapter.buildingId as Parameters<typeof layCivicPiece>[1]).ok).toBe(false);
    expect(state.buildings).toEqual(property); expect(state.inventory.cornerstone).toBe(1);
    state.buildings[0]!.tileX = 120;
    expect(layCivicPiece(state, chapter.buildingId as Parameters<typeof layCivicPiece>[1]).ok).toBe(true);
    expect(performResidentAction(state, { ...action, step: chapter.steps.length - 1 }).ok).toBe(true);
    expect(state.buildings[0]!.storage?.wood).toBe(7);
  });

  it('keeps personal records after defeat and does not let earlier victories finish Kael’s lesson', () => {
    let state = fallen(); const kael = RESIDENT_CHAPTERS.find(c => c.id === 'kael')!;
    state.questProgress.companionWins.tuftle = 5;
    state.questChallenges.won.push('kestrel-blade-drill');
    for (const index of [0, 1]) { travel(state, kael.steps[index]!.target); expect(performResidentAction(state, { resident: 'kael', step: index }).ok).toBe(true); }
    expect(companionVictoryCount(state)).toBe(5); state = reload(state);
    travel(state, kael.refuge); expect(performResidentAction(state, { resident: 'kael', step: 2 }).ok).toBe(false);
    const progress = structuredClone(state.restoration);
    beginPlayerDefeat(state, 'exposure'); expect(state.restoration).toEqual(progress);
    expect(performResidentAction(state, { resident: 'kael', step: 2 }).ok).toBe(false);
  });

  it('migrates schema 103 without changing Mara’s chapter, fall, or property', () => {
    const state = fallen(); state.restoration.maraStage = 'returned';
    const old = save(state, 103); delete (old.state.restoration as { residents?: unknown }).residents;
    const migrated = migrateToCurrent(old).save.state;
    expect(migrated.restoration).toEqual({ fallenAtTick: 0, maraStage: 'returned', residents: createResidentChapters(), protections: createProtectionChapters() });
    expect(migrated.buildings).toEqual(state.buildings);
  });

  it('rejects invalid chapter steps, premature returns, and missing challenge records', () => {
    for (const step of [-1, .5, 999]) {
      const state = fallen(); state.restoration.residents.tavi.step = step;
      expect(() => reload(state)).toThrow(SaveValidationError);
    }
    const premature = createInitialState(415); premature.restoration.residents.bram.step = 1;
    expect(() => reload(premature)).toThrow(SaveValidationError);
    const missing = fallen(); missing.restoration.residents.kael.step = 2;
    expect(() => reload(missing)).toThrow(SaveValidationError);
  });

  it('keeps all message-board objectives usable after other residents have returned', () => {
    const state = fallen();
    for (const chapter of RESIDENT_CHAPTERS) state.restoration.residents[chapter.id] = { step: chapter.steps.length, challengeWinsAtStart: chapter.id === 'kael' ? 0 : null };
    const bram = RESIDENT_CHAPTERS.find(chapter => chapter.id === 'bram')!;
    for (const index of [1, 2]) {
      state.restoration.residents.bram.step = index; travel(state, bram.steps[index]!.target);
      if (bram.steps[index]!.trial) state.questChallenges.won.push(bram.steps[index]!.trial!);
      expect(performResidentAction(state, { resident: 'bram', step: index }).ok).toBe(true);
    }
  });
});
