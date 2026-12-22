import { describe, expect, it } from 'vitest';
import { CONTENT_VERSION, SAVE_SCHEMA_VERSION, WORLD_GEN_VERSION } from '../../src/config/versions';
import { CORE_CIVIC_BUILDINGS, civicBuildingsInDistrict, protectionCivicBuilding } from '../../src/content/civicBuild';
import { PROTECTION_CHAPTERS, type ProtectionChapter } from '../../src/content/elarisProtections';
import type { RestorationTarget } from '../../src/content/residentRestoration';
import { createOpeningChapter } from '../../src/content/onboarding';
import { TOWN_PERIMETER_SEGMENTS, isWithinTownSafeZoneWorldPosition } from '../../src/content/townDefences';
import { townBuildingsInArea } from '../../src/content/townBuildings';
import { migrateToCurrent } from '../../src/persistence/migrations';
import { restorationWalkUp } from '../../src/presentation/restorationWalkUp';
import { NpcDialogueController } from '../../src/presentation/npcDialogue';
import { enterWorldArea } from '../../src/simulation/areas';
import { civicLayBlockedReason, nearbyCivicWorksite } from '../../src/simulation/civicBuild';
import { elarisProtectionHolds, isDistrictOpen, isElarisCoreRebuilt, isElarisSanctuary } from '../../src/simulation/elarisFall';
import { raidPursuitPoint } from '../../src/simulation/raids';
import {
  performProtectionAction, performRestorationAction, protectionChapterStep, reconcileRestoration, restorationWaypoints,
} from '../../src/simulation/restoration';
import { createInitialState, type GameState, type RaiderState } from '../../src/simulation/state';
import { isPlayerEnclosed, isPlayerSheltered, isPlayerStormCovered } from '../../src/simulation/survivalCycle';
import { isTownPositionBlocked, resolveTownMovement } from '../../src/simulation/town';
import { completeCivic } from './civicHelpers';
import { ELARIS_SQUARE } from '../../src/content/roads';
import { RUINS_ARRIVAL_STEPS } from '../../src/content/ruinsArrival';

it('centres the Ward on the compass and keeps its southern approach open after the fall', () => {
  const site = protectionCivicBuilding('shield').site!;
  expect(site.tileX + site.tilesWide / 2).toBe(ELARIS_SQUARE.x);
  expect(site.tileY + site.tilesHigh / 2).toBe(ELARIS_SQUARE.y);
  const socket = RUINS_ARRIVAL_STEPS.find(step => step.id === 'ward')!.target;
  for (const state of [createInitialState(415), fallen(), reunited()]) {
    expect(isTownPositionBlocked(state, 82 * 16, 85 * 16)).toBe(true);
    expect(isTownPositionBlocked(state, 86 * 16, 89 * 16)).toBe(false);
    expect(isTownPositionBlocked(state, (socket.tileX + .5) * 16, (socket.tileY + .5) * 16)).toBe(false);
  }
});

function travel(state: GameState, target: RestorationTarget) {
  const [x, y] = target.areaKey.split(',').map(Number); expect(enterWorldArea(state, x!, y!)).toBe(true);
  state.player.x = (target.tileX + .5) * 16; state.player.y = (target.tileY + .5) * 16;
}
function fallen(): GameState {
  const state = createInitialState(415); state.onboarding = createOpeningChapter(state.seed, true);
  state.player.level = 8; reconcileRestoration(state); return state;
}
/** Every resident is home: the seven core shops stand. */
function reunited(): GameState {
  const state = fallen();
  for (const building of CORE_CIVIC_BUILDINGS) completeCivic(state, building.id);
  return state;
}
function stock(state: GameState) {
  for (const id of ['wood', 'stone', 'fiber', 'iron-ore', 'iron-ingot'] as const) state.inventory[id] = 200;
  state.inventory.cornerstone = 20;
}
/** The open middle of the Elaris square, away from every shop and the permanent purifier. */
function inTheSquare(state: GameState) { state.player.x = 81.5 * 16; state.player.y = 84.5 * 16; }
function save(state: GameState, version = SAVE_SCHEMA_VERSION) {
  return { meta: { saveVersion: version, contentVersion: CONTENT_VERSION, worldGenVersion: WORLD_GEN_VERSION, appVersion: 'test', savedAt: 1 }, state };
}

describe('Elaris reunion quests', () => {
  it('stay locked until every core shop stands, and never count as core shops', () => {
    const state = fallen();
    expect(isElarisCoreRebuilt(state)).toBe(false);
    for (const chapter of PROTECTION_CHAPTERS) {
      expect(protectionChapterStep(state, chapter.id)).toBeNull();
      expect(civicLayBlockedReason(state, chapter.civicId)).toMatch(/every Elaris resident is home/);
    }
    for (const building of CORE_CIVIC_BUILDINGS.slice(0, -1)) completeCivic(state, building.id);
    expect(isElarisCoreRebuilt(state)).toBe(false);
    completeCivic(state, CORE_CIVIC_BUILDINGS.at(-1)!.id);
    expect(isElarisCoreRebuilt(state)).toBe(true);
    for (const chapter of PROTECTION_CHAPTERS) expect(protectionChapterStep(state, chapter.id)?.id).toBe('find');
    // Cinderpost still opens on the seven shops alone.
    expect(civicBuildingsInDistrict(null).map(building => building.id)).not.toContain('elaris-walls');
    expect(isDistrictOpen(state, 'cinderpost')).toBe(true);
  });

  it.each(PROTECTION_CHAPTERS)('$title worksite lies inside the walls, clear of every shop', (chapter: ProtectionChapter) => {
    const site = chapter.site;
    for (let y = site.tileY; y < site.tileY + site.tilesHigh; y++) for (let x = site.tileX; x < site.tileX + site.tilesWide; x++)
      expect(isWithinTownSafeZoneWorldPosition((x + .5) * 16, (y + .5) * 16)).toBe(true);
    for (const building of townBuildingsInArea('0,0')) {
      const f = building.footprint;
      const overlaps = site.tileX < f.tileX + f.tilesWide && site.tileX + site.tilesWide > f.tileX
        && site.tileY < f.tileY + f.tilesHigh && site.tileY + site.tilesHigh > f.tileY;
      expect(overlaps, `${chapter.id} overlaps ${building.id}`).toBe(false);
    }
    const state = reunited();
    for (const step of chapter.steps.filter(step => !step.conversation)) {
      travel(state, step.target);
      expect(isTownPositionBlocked(state, state.player.x, state.player.y), `${chapter.id}/${step.id}`).toBe(false);
    }
  });

  it.each(PROTECTION_CHAPTERS)('$title plays start to finish and pays out exactly once', (chapter: ProtectionChapter) => {
    const state = reunited(); stock(state);
    let cornerstones = state.inventory.cornerstone;
    for (const [index, step] of chapter.steps.entries()) {
      expect(state.restoration.protections[chapter.id].step).toBe(index);
      if (step.conversation) {
        travel(state, protectionChapterStep(state, chapter.id)!.target);
        const dialogue = new NpcDialogueController();
        expect(dialogue.start(state, chapter.npcId).nodeId).toBe(`protection-${index}`);
        expect(dialogue.choose('protection-progress').kind).toBe('view');
      } else {
        travel(state, step.target);
        expect(restorationWaypoints(state)).toContainEqual(step.target);
        // Field steps are done at their marker, never from a conversation.
        expect(performProtectionAction(state, { protection: chapter.id, step: index }, true).ok).toBe(false);
        if (step.id === 'return') {
          expect(performRestorationAction(state, { protection: chapter.id, step: index }).ok).toBe(false);
          completeCivic(state, chapter.civicId);
        }
        expect(restorationWalkUp(state)?.action).toEqual({ protection: chapter.id, step: index });
        const result = performRestorationAction(state, { protection: chapter.id, step: index });
        expect(result.ok, result.message).toBe(true);
      }
      if (step.id === 'report') { expect(state.inventory.cornerstone).toBe(cornerstones + 1); cornerstones += 1; }
      if (step.id === 'rebuild') { expect(state.civic.lays[chapter.civicId]).toBe(1); cornerstones -= 1; }
    }
    expect(state.restoration.protections[chapter.id].step).toBe(chapter.steps.length);
    expect(state.inventory.cornerstone).toBe(cornerstones + 3);
    expect(protectionChapterStep(state, chapter.id)).toBeNull();
    expect(performRestorationAction(state, { protection: chapter.id, step: chapter.steps.length - 1 }).ok).toBe(false);
  });

  it('opens a project for anyone once the reunion happens, without the quest', () => {
    const state = reunited(); stock(state);
    const building = protectionCivicBuilding('purifier');
    state.player.x = (building.site!.tileX + 1) * 16; state.player.y = (building.site!.tileY + building.site!.tilesHigh + .5) * 16;
    expect(nearbyCivicWorksite(state)?.id).toBe('elaris-purifier');
    expect(performRestorationAction(state, { civic: 'elaris-purifier' }).ok).toBe(true);
  });
});

describe('Elaris protections after the fall', () => {
  it('hold before the fall and fall with the town', () => {
    const intact = createInitialState(415); inTheSquare(intact);
    expect(isElarisSanctuary(intact)).toBe(true);
    expect(isPlayerSheltered(intact) && isPlayerEnclosed(intact) && isPlayerStormCovered(intact)).toBe(true);
    const ruins = reunited(); inTheSquare(ruins);
    expect(isElarisSanctuary(ruins)).toBe(false);
    expect([isPlayerSheltered(ruins), isPlayerEnclosed(ruins), isPlayerStormCovered(ruins)]).toEqual([false, false, false]);
  });

  it.each([
    ['walls', [false, true, false]],
    ['purifier', [true, false, false]],
    ['shield', [false, false, true]],
  ] as const)('rebuilding the %s restores only its own threat', (id, expected) => {
    const state = reunited(); inTheSquare(state);
    completeCivic(state, protectionCivicBuilding(id).id);
    expect(elarisProtectionHolds(state, id)).toBe(true);
    expect([isPlayerSheltered(state), isPlayerEnclosed(state), isPlayerStormCovered(state)]).toEqual(expected);
    // Only inside the walls: the field next door is as exposed as before.
    state.player.x = 40 * 16; state.player.y = 40 * 16;
    expect([isPlayerSheltered(state), isPlayerEnclosed(state), isPlayerStormCovered(state)]).toEqual([false, false, false]);
  });

  it('all three together make Elaris a sanctuary again', () => {
    const state = reunited(); inTheSquare(state);
    for (const chapter of PROTECTION_CHAPTERS) completeCivic(state, chapter.civicId);
    expect(isElarisSanctuary(state)).toBe(true);
  });

  it('rebuilt walls stop the player at the fence again and keep raiders outside', () => {
    const state = reunited();
    const fence = TOWN_PERIMETER_SEGMENTS.find(segment => segment.kind === 'fence' && segment.start.y === 64 && segment.end.y === 64)!;
    const x = ((fence.start.x + fence.end.x) / 2) * 16;
    const crossed = () => resolveTownMovement(state, x, 64.5 * 16, x, 63.5 * 16).y;
    expect(crossed()).toBe(63.5 * 16);
    completeCivic(state, 'elaris-walls');
    expect(crossed()).toBe(64.5 * 16);
    inTheSquare(state);
    const raider = { x: 40 * 16, y: 84 * 16 } as RaiderState;
    expect(raidPursuitPoint(state, raider)).not.toEqual({ x: state.player.x, y: state.player.y });
  });
});

describe('reunion quest saves', () => {
  it('migrates schema 127 by adding unbuilt projects and unstarted quests', () => {
    const state = reunited();
    const raw = JSON.parse(JSON.stringify(save(state, 127)));
    delete raw.state.restoration.protections;
    for (const record of ['lays', 'yourLays', 'filledOnDay']) for (const chapter of PROTECTION_CHAPTERS) delete raw.state.civic[record][chapter.civicId];
    const migrated = migrateToCurrent(raw).save.state;
    for (const chapter of PROTECTION_CHAPTERS) {
      expect(migrated.restoration.protections[chapter.id]).toEqual({ step: 0 });
      expect(migrated.civic.lays[chapter.civicId]).toBe(0);
      expect(migrated.civic.filledOnDay[chapter.civicId]).toBeNull();
    }
    expect(isElarisCoreRebuilt(migrated)).toBe(true);
  });

  it('keeps quest progress and project pieces through a reload', () => {
    const state = reunited(); stock(state);
    state.restoration.protections.shield.step = 4;
    state.civic.lays['elaris-walls'] = 2; state.civic.yourLays['elaris-walls'] = 2;
    const reloaded = migrateToCurrent(JSON.parse(JSON.stringify(save(state)))).save.state;
    expect(reloaded.restoration.protections.shield.step).toBe(4);
    expect(reloaded.civic.lays['elaris-walls']).toBe(2);
  });
});
