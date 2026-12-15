import { describe, expect, it } from 'vitest';
import { CONTENT_VERSION, WORLD_GEN_VERSION } from '../../src/config/versions';
import { createOpeningChapter } from '../../src/content/onboarding';
import { RUINS_ARRIVAL_DONE, RUINS_ARRIVAL_STEPS } from '../../src/content/ruinsArrival';
import { RESIDENT_CHAPTERS, type RestorationTarget } from '../../src/content/residentRestoration';
import { migrateToCurrent, SaveValidationError } from '../../src/persistence/migrations';
import { restorationWalkUp } from '../../src/presentation/restorationWalkUp';
import { survivorBoardEntries, survivorBoardView } from '../../src/presentation/ruinsArrival';
import { enterWorldArea } from '../../src/simulation/areas';
import { activeQuest, questViews, reconcileQuestProgress } from '../../src/simulation/progression';
import { nearbyRestorationWorksite, performRestorationAction, reconcileRestoration } from '../../src/simulation/restoration';
import { ruinsArrivalStep } from '../../src/simulation/ruinsArrival';
import { createInitialState, type GameState } from '../../src/simulation/state';
import { isTownPositionBlocked } from '../../src/simulation/town';
import { TOWN_BUILDINGS } from '../../src/content/townBuildings';
import { damageNpc } from '../../src/simulation/npcCombat';
import { npcTownInterior } from '../../src/simulation/npcPresence';

function travel(state: GameState, target: RestorationTarget) {
  const [x, y] = target.areaKey.split(',').map(Number); expect(enterWorldArea(state, x!, y!)).toBe(true);
  state.player.x = (target.tileX + .5) * 16; state.player.y = (target.tileY + .5) * 16;
}
function fallen() {
  const state = createInitialState(415); state.onboarding = createOpeningChapter(state.seed, true);
  state.player.level = 8; reconcileRestoration(state); return state;
}
function save(state: unknown, version: number) {
  return { meta: { saveVersion: version, contentVersion: CONTENT_VERSION, worldGenVersion: WORLD_GEN_VERSION, appVersion: 'test', savedAt: 1 }, state };
}
function asVersion147(state: GameState) {
  const raw = JSON.parse(JSON.stringify(state)) as Record<string, unknown>;
  delete raw['ruinsArrival'];
  return save(raw, 147);
}

describe('the first return to the Ruins of Elaris', () => {
  it('waits for the fall, then leads the journey from Nell', () => {
    const before = createInitialState(415);
    before.onboarding = createOpeningChapter(before.seed, true);
    expect(ruinsArrivalStep(before)).toBeNull();
    const state = fallen();
    expect(ruinsArrivalStep(state)?.id).toBe('nell');
    expect(activeQuest(state)?.id).toBe('ruins-arrival-nell');
  });

  it.each(RUINS_ARRIVAL_STEPS)('$id stands on open ground in the ruins', step => {
    const state = fallen(); travel(state, step.target);
    expect(isTownPositionBlocked(state, state.player.x, state.player.y)).toBe(false);
  });

  it('walks Nell, the gate, the purifier, the Ward and the board in order, then pays once', () => {
    const state = fallen();
    // Out of order is refused and changes nothing.
    travel(state, RUINS_ARRIVAL_STEPS[2]!.target);
    expect(restorationWalkUp(state)?.action).not.toHaveProperty('ruins');
    expect(performRestorationAction(state, { ruins: 2 }).ok).toBe(false);
    for (const [index, step] of RUINS_ARRIVAL_STEPS.entries()) {
      travel(state, step.target);
      expect(nearbyRestorationWorksite(state)).toEqual(step.target);
      expect(restorationWalkUp(state)).toMatchObject({ action: { ruins: index }, label: step.action, ready: true });
      const result = performRestorationAction(state, { ruins: index });
      expect(result).toEqual({ ok: true, message: step.result });
      expect(performRestorationAction(state, { ruins: index }).ok).toBe(false);
    }
    expect(state.ruinsArrival.step).toBe(RUINS_ARRIVAL_DONE);
    expect(ruinsArrivalStep(state)).toBeNull();
    reconcileQuestProgress(state);
    const quests = questViews(state).filter(quest => quest.id.startsWith('ruins-arrival-'));
    expect(quests).toHaveLength(RUINS_ARRIVAL_STEPS.length);
    expect(quests.every(quest => quest.complete)).toBe(true);
    expect(quests.find(quest => quest.id === 'ruins-arrival-board')?.reward).toBe('15 coins + 15 XP');
    expect(activeQuest(state)?.id).not.toMatch(/^ruins-arrival-/);
  });

  it('lists every resident with an open chapter, ghosts included', () => {
    const state = fallen();
    const entries = survivorBoardEntries(state);
    expect(entries).toHaveLength(RESIDENT_CHAPTERS.length + 1);
    expect(entries.map(entry => entry.questId)).toContain(`tavi-restoration-${RESIDENT_CHAPTERS.find(c => c.id === 'tavi')!.steps[0]!.id}`);
    const ids = new Set(questViews(state).map(quest => quest.id));
    for (const entry of entries) expect(ids.has(entry.questId)).toBe(true);
    const haunted = createInitialState(415); haunted.onboarding = createOpeningChapter(haunted.seed, true);
    const building = TOWN_BUILDINGS.find(b => b.areaKey === '0,0' && b.npcId === 'bram-innkeeper')!;
    const hotspot = npcTownInterior(haunted, building)!.hotspots.find(p => p.kind === 'service' && p.npcId === 'bram-innkeeper')!;
    haunted.player.x = Math.round((building.footprint.tileX + hotspot.x) * 16); haunted.player.y = Math.round((building.footprint.tileY + hotspot.y) * 16);
    expect(damageNpc(haunted, 'bram-innkeeper', 1000, 'hands').killed).toBe(true);
    haunted.player.level = 8; reconcileRestoration(haunted);
    expect(survivorBoardEntries(haunted).some(entry => entry.label === 'Bram’s ghost: Elaris')).toBe(true);
    expect(survivorBoardView(state).choices).toHaveLength(entries.length);
  });

  it('migrates: a fresh fall starts at Nell, a save already rebuilding skips the walk', () => {
    const fresh = migrateToCurrent(asVersion147(fallen())).save.state;
    expect(fresh.ruinsArrival).toEqual({ step: 0 });
    const begun = fallen(); begun.restoration.residents.tavi.step = 1;
    expect(migrateToCurrent(asVersion147(begun)).save.state.ruinsArrival).toEqual({ step: RUINS_ARRIVAL_DONE });
    const bad = fallen(); bad.ruinsArrival.step = RUINS_ARRIVAL_DONE + 1;
    expect(() => migrateToCurrent(JSON.parse(JSON.stringify(save(bad, 148))))).toThrow(SaveValidationError);
  });
});
