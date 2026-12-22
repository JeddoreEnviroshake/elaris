import { describe, expect, it } from 'vitest';
import { CONTENT_VERSION, SAVE_SCHEMA_VERSION, WORLD_GEN_VERSION } from '../../src/config/versions';
import { TICKS_PER_SECOND } from '../../src/config/balance';
import { GLOBE_KEY_SITE, KEEPER_DONE, KEEPER_KEY_STEP, KEEPER_STEPS } from '../../src/content/keeperChapter';
import type { RestorationTarget } from '../../src/content/residentRestoration';
import { createOpeningChapter } from '../../src/content/onboarding';
import { isWithinTownSafeZoneWorldPosition } from '../../src/content/townDefences';
import { townBuildingsInArea } from '../../src/content/townBuildings';
import { QUEST_DEFINITIONS } from '../../src/content/quests';
import { migrateToCurrent } from '../../src/persistence/migrations';
import { NpcDialogueController } from '../../src/presentation/npcDialogue';
import { PANE_WORDS, paneWordForDay, paneWritingNow } from '../../src/presentation/paneWriting';
import { restorationWalkUp } from '../../src/presentation/restorationWalkUp';
import { enterWorldArea } from '../../src/simulation/areas';
import { civicLayBlockedReason } from '../../src/simulation/civicBuild';
import { isCivicRebuilt } from '../../src/simulation/elarisFall';
import { globeKeyOpen, keeperStep, performKeeperAction } from '../../src/simulation/keeperChapter';
import { performRestorationAction, reconcileRestoration } from '../../src/simulation/restoration';
import { createInitialState, type GameState } from '../../src/simulation/state';
import { survivalSchedule } from '../../src/simulation/survivalCycle';
import { isTownPositionBlocked } from '../../src/simulation/town';
import { civicOneLayShort } from './civicHelpers';
import { LYRA_TEMPLE_STEPS } from '../../src/content/lyraTempleChapter';

function travel(state: GameState, target: RestorationTarget) {
  const [x, y] = target.areaKey.split(',').map(Number); expect(enterWorldArea(state, x!, y!)).toBe(true);
  state.player.x = (target.tileX + .5) * 16; state.player.y = (target.tileY + .5) * 16;
}
function fallen(): GameState {
  const state = createInitialState(415); state.onboarding = createOpeningChapter(state.seed, true);
  state.player.level = 8; reconcileRestoration(state);
  // Lyra is off at a temple, so Selene has time for her own letters.
  state.elementalTemples.lyraStep = LYRA_TEMPLE_STEPS.findIndex(step => step.id === 'earth-door');
  return state;
}
function stock(state: GameState) {
  for (const id of ['wood', 'stone', 'fiber', 'iron-ore', 'iron-ingot'] as const) state.inventory[id] = 200;
  state.inventory.cornerstone = 20;
}
function save(state: GameState, version = SAVE_SCHEMA_VERSION) {
  return { meta: { saveVersion: version, contentVersion: CONTENT_VERSION, worldGenVersion: WORLD_GEN_VERSION, appVersion: 'test', savedAt: 1 }, state };
}
/** Talk to Selene through her current conversation step. */
function talk(state: GameState): void {
  const step = keeperStep(state)!;
  travel(state, step.target);
  const dialogue = new NpcDialogueController();
  expect(dialogue.start(state, 'selene-arcanist').nodeId).toBe(`keeper-${state.keeper.step}`);
  expect(dialogue.choose('keeper-progress').kind).toBe('view');
}

describe('Letters on the Pane (Selene)', () => {
  it('waits while Lyra has something to tell you at Sylvaren', () => {
    const state = fallen();
    state.elementalTemples.lyraStep = LYRA_TEMPLE_STEPS.findIndex(step => step.id === 'earth-report');
    travel(state, keeperStep(state)!.target);
    expect(new NpcDialogueController().start(state, 'selene-arcanist').nodeId).toMatch(/^lyra-temple-/);
  });


  it('opens only after the fall, at Selene’s counter in Sylvaren', () => {
    const fresh = createInitialState(415);
    expect(keeperStep(fresh)).toBeNull();
    expect(QUEST_DEFINITIONS.filter(quest => quest.id.startsWith('keeper-')).some(quest => quest.available?.(fresh))).toBe(false);
    const state = fallen();
    const step = keeperStep(state)!;
    expect(step.id).toBe('find');
    expect(step.target.areaKey).toBe('2,0');
    expect(QUEST_DEFINITIONS.find(quest => quest.id === 'keeper-find')!.available!(state)).toBe(true);
  });

  it('walks Selene → north frost → west frost → Selene → Globe Key, keeping the mystery', () => {
    const state = fallen(); stock(state);
    talk(state);
    expect(state.keeper.step).toBe(1);
    for (const index of [1, 2]) {
      const step = keeperStep(state)!;
      expect(performKeeperAction(state, { keeper: index }).ok).toBe(false); // not there yet
      travel(state, step.target);
      expect(isTownPositionBlocked(state, state.player.x, state.player.y)).toBe(false);
      const offer = restorationWalkUp(state)!;
      expect(offer.ready).toBe(true);
      expect(performRestorationAction(state, offer.action).ok).toBe(true);
    }
    expect(globeKeyOpen(state)).toBe(false);
    expect(civicLayBlockedReason(state, 'globe-key')).toMatch(/Selene/);
    talk(state);
    expect(state.keeper.step).toBe(KEEPER_KEY_STEP);
    expect(globeKeyOpen(state)).toBe(true);
    // Nobody ever says who writes the words.
    for (const step of KEEPER_STEPS) expect(`${step.text} ${step.result}`).not.toMatch(/the Keeper is|Keeper wrote|I am the Keeper/i);
  });

  it('lays the Globe Key through the quest, then waits for it to be wound', () => {
    const state = fallen(); stock(state);
    state.keeper.step = KEEPER_KEY_STEP;
    const step = keeperStep(state)!;
    travel(state, step.target);
    const offer = restorationWalkUp(state)!;
    expect(offer.label).toBe(step.action);
    expect(performRestorationAction(state, offer.action).ok).toBe(true);
    expect(state.keeper.step).toBe(KEEPER_KEY_STEP + 1);
    // The return step waits until every stage stands.
    expect(performKeeperAction(state, { keeper: state.keeper.step }).ok).toBe(false);
    civicOneLayShort(state, 'globe-key');
    state.civic.lays['globe-key'] += 1;
    expect(isCivicRebuilt(state, 'globe-key')).toBe(true);
    const before = state.inventory.cornerstone;
    expect(performKeeperAction(state, { keeper: state.keeper.step }).ok).toBe(true);
    expect(state.keeper.step).toBe(KEEPER_DONE);
    expect(state.inventory.cornerstone).toBeGreaterThan(before);
    expect(keeperStep(state)).toBeNull();
  });

  it('puts the Globe Key inside the walls, clear of every shop', () => {
    const site = GLOBE_KEY_SITE;
    for (let y = site.tileY; y < site.tileY + site.tilesHigh; y++) for (let x = site.tileX; x < site.tileX + site.tilesWide; x++)
      expect(isWithinTownSafeZoneWorldPosition((x + .5) * 16, (y + .5) * 16)).toBe(true);
    for (const building of townBuildingsInArea('0,0')) {
      const f = building.footprint;
      expect(site.tileX < f.tileX + f.tilesWide && site.tileX + site.tilesWide > f.tileX
        && site.tileY < f.tileY + f.tilesHigh && site.tileY + site.tilesHigh > f.tileY, building.id).toBe(false);
    }
  });
});

describe('Letters on the Pane saves', () => {
  it('migrates schema 157 by adding an unstarted questline and an unbuilt Globe Key', () => {
    const state = fallen();
    const raw = JSON.parse(JSON.stringify(save(state, 157)));
    delete raw.state.keeper;
    for (const record of ['lays', 'yourLays', 'filledOnDay']) delete raw.state.civic[record]['globe-key'];
    const migrated = migrateToCurrent(raw).save.state;
    expect(migrated.keeper).toEqual({ step: 0 });
    expect(migrated.civic.lays['globe-key']).toBe(0);
    expect(migrated.civic.filledOnDay['globe-key']).toBeNull();
  });

  it('keeps progress through a reload and rejects a step past the end', () => {
    const state = fallen(); state.keeper.step = 3;
    expect(migrateToCurrent(JSON.parse(JSON.stringify(save(state)))).save.state.keeper.step).toBe(3);
    state.keeper.step = KEEPER_DONE + 1;
    expect(() => migrateToCurrent(JSON.parse(JSON.stringify(save(state))))).toThrow();
  });
});

describe('writing on the Pane', () => {
  it('picks the same word for the same day, on about one day in three', () => {
    let days = 0;
    for (let day = 1; day <= 600; day++) {
      const word = paneWordForDay(day);
      expect(word).toBe(paneWordForDay(day));
      if (word) { days++; expect(PANE_WORDS).toContain(word); }
    }
    expect(days).toBeGreaterThan(150);
    expect(days).toBeLessThan(250);
    expect(paneWordForDay(0)).toBeNull();
  });

  it('fades in after dawn, holds, fades out, and never shows in a danger phase', () => {
    const state = createInitialState(415);
    state.onboarding = createOpeningChapter(state.seed, true);
    const day = Array.from({ length: 50 }, (_, index) => index + 1).find(index => paneWordForDay(index))!;
    // Walk the clock forward until that day's safe phase.
    while (survivalSchedule(state).cycleIndex < day) state.tick += TICKS_PER_SECOND * 30;
    while (survivalSchedule(state).phase !== 'safe') state.tick += TICKS_PER_SECOND;
    const dawn = state.tick - (state.gameBalance.raid.safePhaseSeconds * TICKS_PER_SECOND - survivalSchedule(state).safeRemainingTicks);
    const at = (seconds: number) => { state.tick = dawn + seconds * TICKS_PER_SECOND; return paneWritingNow(state); };
    expect(at(60)).toBeNull();
    expect(at(105)!.strength).toBeCloseTo(.5, 1);
    expect(at(200)).toEqual({ word: paneWordForDay(day), strength: 1 });
    expect(at(315)!.strength).toBeCloseTo(.5, 1);
    expect(at(400)).toBeNull();
    while (survivalSchedule(state).phase === 'safe') state.tick += TICKS_PER_SECOND * 10;
    expect(paneWritingNow(state)).toBeNull();
  });
});
