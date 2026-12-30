import { createProtectionChapters } from '../../src/content/elarisProtections';
import { createResidentChapters } from '../../src/content/residentRestoration';
import { describe, expect, it } from 'vitest';
import { CONTENT_VERSION, SAVE_SCHEMA_VERSION, WORLD_GEN_VERSION } from '../../src/config/versions';
import { createOpeningChapter } from '../../src/content/onboarding';
import { MARA_CHAPTER_STEPS, MARA_OLD_FORGE, MARA_REFUGE, MARA_STAGES } from '../../src/content/restoration';
import { RUINS_ARRIVAL_DONE } from '../../src/content/ruinsArrival';
import { townBuildingsInArea } from '../../src/content/townBuildings';
import { migrateToCurrent, SaveValidationError } from '../../src/persistence/migrations';
import { NpcDialogueController } from '../../src/presentation/npcDialogue';
import { enterWorldArea } from '../../src/simulation/areas';
import { canonicalizeGameState } from '../../src/simulation/determinism';
import { areaDisplayName, hasElarisFallen, isElarisSanctuary, isTownBuildingServing, ruinedTownBuildings, servingTownBuildings } from '../../src/simulation/elarisFall';
import { elarisPublicWorkbenchFacility } from '../../src/simulation/elarisWorkbench';
import { activeQuest, questViews, reconcileQuestProgress } from '../../src/simulation/progression';
import { maraChapterWaypoint, performMaraAction, reconcileRestoration } from '../../src/simulation/restoration';
import { createInitialState, type GameState } from '../../src/simulation/state';
import { isPlayerInsideTownBuilding, townBuildingAroundPlayer } from '../../src/simulation/town';
import { shellThreshold, townBuildingShell } from '../../src/content/interiors';
import { beginPlayerDefeat } from '../../src/simulation/survivalCycle';
import { layCivicPiece } from '../../src/simulation/civicBuild';
import { civicOneLayShort, completeCivic } from './civicHelpers';

function fallenState() {
  const state = createInitialState(415);
  state.onboarding = createOpeningChapter(state.seed, true); state.player.level = 8;
  reconcileRestoration(state);
  return state;
}

function travel(state: GameState, target: typeof MARA_REFUGE | typeof MARA_OLD_FORGE) {
  const [x, y] = target.areaKey.split(',').map(Number);
  expect(enterWorldArea(state, x!, y!)).toBe(true);
  state.player.x = (target.tileX + .5) * 16; state.player.y = (target.tileY + .5) * 16;
}

function portable(state: GameState, version = SAVE_SCHEMA_VERSION) {
  return { meta: { saveVersion: version, contentVersion: CONTENT_VERSION, worldGenVersion: WORLD_GEN_VERSION, appVersion: 'test', savedAt: 1 }, state };
}

function prepareHearth() {
  const state = fallenState(); travel(state, MARA_REFUGE);
  expect(performMaraAction(state, 'accept').ok).toBe(true);
  travel(state, MARA_OLD_FORGE); expect(performMaraAction(state, 'recover-tools').ok).toBe(true);
  travel(state, MARA_REFUGE); state.inventory['iron-ore'] = 3;
  expect(performMaraAction(state, 'forge-fittings').ok).toBe(true);
  // The fittings hand over the Elarium; the first lay clears the ash with fiber.
  expect(state.inventory.cornerstone).toBe(1);
  travel(state, MARA_OLD_FORGE); state.inventory.fiber = 30;
  expect(performMaraAction(state, 'repair-forge').ok).toBe(true);
  expect(state.inventory.fiber).toBe(0); expect(state.inventory.cornerstone).toBe(0);
  expect(state.civic.lays.weaponsmith).toBe(1);
  return state;
}

describe('Mara’s restoration chapter', () => {
  it('keeps the chapter hidden until the fall and requires a real conversation', () => {
    const state = createInitialState(416);
    expect(questViews(state).some((quest) => quest.id.startsWith('mara-'))).toBe(false);
    expect(performMaraAction(state, 'accept').ok).toBe(false);
    state.player.level = 8;
    // The first walk through the ruins leads (ruinsArrival.test.ts); Mara follows it.
    expect(activeQuest(state)?.id).toBe('ruins-arrival-nell');
    state.ruinsArrival.step = RUINS_ARRIVAL_DONE;
    expect(activeQuest(state)?.id).toBe('mara-find');
    travel(state, MARA_REFUGE);
    reconcileQuestProgress(state);
    expect(state.restoration.maraStage).toBe('unmet');
    const dialogue = new NpcDialogueController();
    expect(dialogue.start(state, 'mara-smith').nodeId).toBe('mara-unmet');
    expect(dialogue.choose('mara-accept').kind).toBe('view');
    expect(state.restoration.maraStage).toBe('tools');
    expect(activeQuest(state)?.id).toBe('mara-tools');
  });

  it('refuses skipped objectives, remote actions, missing resources, and repeated charges', () => {
    const state = fallenState(); const before = canonicalizeGameState(state);
    expect(performMaraAction(state, 'light-forge').ok).toBe(false);
    expect(performMaraAction(state, 'accept').ok).toBe(false);
    expect(canonicalizeGameState(state)).toBe(before);
    travel(state, MARA_REFUGE); performMaraAction(state, 'accept');
    expect(performMaraAction(state, 'recover-tools').ok).toBe(false);
    travel(state, MARA_OLD_FORGE); performMaraAction(state, 'recover-tools');
    travel(state, MARA_REFUGE); state.inventory['iron-ore'] = 2;
    expect(performMaraAction(state, 'forge-fittings').ok).toBe(false);
    expect(state.inventory['iron-ore']).toBe(2);
    const dialogue = new NpcDialogueController(); dialogue.start(state, 'mara-smith');
    const refused = dialogue.choose('mara-forge-fittings');
    expect(refused.kind === 'view' && refused.view.text).toContain('Bring 3 iron ore');
    state.inventory['iron-ore'] = 5;
    expect(dialogue.choose('mara-forge-fittings').kind).toBe('view');
    expect(state.inventory['iron-ore']).toBe(2);
    expect(performMaraAction(state, 'forge-fittings').ok).toBe(false);
    expect(state.inventory['iron-ore']).toBe(2);
    travel(state, MARA_OLD_FORGE); state.inventory.fiber = 29;
    expect(performMaraAction(state, 'repair-forge').ok).toBe(false);
    expect(state.inventory.fiber).toBe(29); expect(state.inventory.cornerstone).toBe(1);
    expect(state.restoration.maraStage).toBe('rebuild');
  });

  it('the rebuilt forge brings Mara home and reopens the public workbench; the fittings finish her story', () => {
    const state = prepareHearth();
    expect(servingTownBuildings(state)).toEqual([]);
    expect(elarisPublicWorkbenchFacility(state)).toBeNull();
    // Her homecoming waits for every stage of the civic forge.
    expect(performMaraAction(state, 'light-forge').ok).toBe(false);
    completeCivic(state, 'weaponsmith');
    expect(servingTownBuildings(state).map((building) => building.id)).toEqual(['weaponsmith']);
    expect(performMaraAction(state, 'light-forge').ok).toBe(true);
    expect(state.inventory.cornerstone).toBe(3);
    expect(servingTownBuildings(state).map((building) => building.id)).toEqual(['weaponsmith']);
    expect(ruinedTownBuildings(state)).toHaveLength(6);
    expect(elarisPublicWorkbenchFacility(state)?.definitionId).toBe('workbench');
    const forge = townBuildingsInArea('0,0').find((building) => building.id === 'weaponsmith')!;
    const threshold = shellThreshold(townBuildingShell(forge));
    state.player.x = Math.round((forge.footprint.tileX + threshold.x) * 16);
    state.player.y = Math.round((forge.footprint.tileY + threshold.y) * 16);
    expect(townBuildingAroundPlayer(state)?.id).toBe('weaponsmith');
    expect(isPlayerInsideTownBuilding(state)).toBe(true);
    expect(isElarisSanctuary(state)).toBe(false);
    expect(areaDisplayName(state)).toBe('Ruins of Elaris');
    expect(new NpcDialogueController().start(state, 'mara-smith').nodeId).toBe('mara-returned');
    reconcileQuestProgress(state);
    expect(MARA_CHAPTER_STEPS.every((step) => state.completedQuestIds.includes(step.id))).toBe(true);
    state.player.level = 20; reconcileQuestProgress(state);
    expect(isTownBuildingServing(state, forge)).toBe(true);
    travel(state, MARA_REFUGE);
    expect(servingTownBuildings(state)).toEqual([]);
    expect(townBuildingAroundPlayer(state)).toBeNull();
    expect(performMaraAction(state, 'light-forge').ok).toBe(false);
  });

  it('preserves every stage through save validation and travel, without stray destination markers', () => {
    for (const stage of MARA_STAGES) {
      const state = fallenState(); state.restoration.maraStage = stage;
      const reloaded = migrateToCurrent(JSON.parse(JSON.stringify(portable(state)))).save.state;
      expect(reloaded.restoration).toEqual(state.restoration);
      travel(reloaded, MARA_REFUGE); travel(reloaded, MARA_OLD_FORGE);
      expect(reloaded.restoration.maraStage).toBe(stage);
      if (stage === 'unmet' || stage === 'fittings' || stage === 'returned') expect(maraChapterWaypoint(reloaded)).toBeNull();
    }
  });

  it('keeps recovered tools after defeat and does not require bag space', () => {
    const state = fallenState(); travel(state, MARA_REFUGE); performMaraAction(state, 'accept');
    state.inventory.stone = 1000;
    travel(state, MARA_OLD_FORGE); expect(performMaraAction(state, 'recover-tools').ok).toBe(true);
    beginPlayerDefeat(state, 'exposure');
    expect(state.restoration.maraStage).toBe('fittings');
    expect(performMaraAction(state, 'forge-fittings').ok).toBe(false);
  });

  it('preserves player property and refuses to build over an overlapping legacy structure', () => {
    const state = prepareHearth();
    civicOneLayShort(state, 'weaponsmith');
    state.inventory['iron-ingot'] = 15; state.inventory.cornerstone = 1;
    state.buildings.push({ id: 'legacy-cache', definitionId: 'field-cache', tileX: 75, tileY: 76, storage: { wood: 7, stone: 0, fiber: 0, 'iron-ore': 0, 'iron-ingot': 0 } });
    const property = structuredClone(state.buildings);
    expect(layCivicPiece(state, 'weaponsmith').ok).toBe(false);
    expect(state.buildings).toEqual(property); expect(state.inventory['iron-ingot']).toBe(15);
    state.buildings[0]!.tileX = 110;
    expect(layCivicPiece(state, 'weaponsmith').ok).toBe(true);
    expect(performMaraAction(state, 'light-forge').ok).toBe(true);
    expect(state.buildings[0]!.storage?.wood).toBe(7);
  });
});

describe('restoration save migration', () => {
  it.each([4, 8])('initializes level %i legacy saves without changing their property', (level) => {
    const state = createInitialState(417); state.player.level = level;
    state.buildings.push({ id: 'home', definitionId: 'thatch-floor', tileX: 120, tileY: 120 });
    const old = portable(state, 93);
    delete (old.state as Partial<GameState>).restoration;
    const migrated = migrateToCurrent(old).save.state;
    expect(migrated.restoration).toEqual({ fallenAtTick: level > 7 ? 0 : null, maraStage: 'unmet', residents: createResidentChapters(), protections: createProtectionChapters() });
    expect(migrated.buildings).toEqual(state.buildings);
    expect(hasElarisFallen(migrated)).toBe(level > 7);
  });

  it('rejects missing, unknown, premature, and future restoration records', () => {
    const state = fallenState();
    for (const restoration of [undefined, { fallenAtTick: 0, maraStage: 'invented' }, { fallenAtTick: null, maraStage: 'returned' }, { fallenAtTick: 1, maraStage: 'unmet' }]) {
      expect(() => migrateToCurrent({ ...portable(state), state: { ...state, restoration } })).toThrow(SaveValidationError);
    }
    state.player.level = 1;
    expect(hasElarisFallen(state)).toBe(true);
  });
});
