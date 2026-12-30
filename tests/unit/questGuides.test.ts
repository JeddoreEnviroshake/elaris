import { afterEach, describe, expect, it } from 'vitest';
import { CORE_CIVIC_BUILDINGS } from '../../src/content/civicBuild';
import { createOpeningChapter } from '../../src/content/onboarding';
import { guideSpot, trackedProgressNote, trackedCounter, trackedQuestSpot } from '../../src/presentation/questCompass';
import { openingQuestViews, questViews, type QuestView } from '../../src/simulation/progression';
import { reconcileRestoration } from '../../src/simulation/restoration';
import { createInitialState, type GameState } from '../../src/simulation/state';
import { InventoryPanel } from '../../src/ui/inventoryPanel';
import { ProgressionGuide } from '../../src/ui/progressionGuide';
import { pinQuest } from '../../src/ui/questPin';
import { completeCivic } from './civicHelpers';

/**
 * Quest clarity Phase 2 (quest-clarity-plan.md): every open quest either names
 * a place the compass can point at, or carries a guide — a compass search
 * (nearest node, creature, building, NPC, region) or a Go button to its page.
 */

function fresh(): GameState { const state = createInitialState(7); state.onboarding.status = 'legacy'; return state; }
function fallen(): GameState {
  const state = createInitialState(415); state.onboarding = createOpeningChapter(state.seed, true);
  state.player.level = 8; reconcileRestoration(state); return state;
}
function reunited(): GameState { const state = fallen(); for (const b of CORE_CIVIC_BUILDINGS) completeCivic(state, b.id); return state; }
const open = (state: GameState): QuestView[] => [...openingQuestViews(state), ...questViews(state)]
  .filter(quest => !quest.complete && !quest.failed && !quest.paused);

afterEach(() => { pinQuest(null); document.body.replaceChildren(); });

describe('every open quest leads somewhere', () => {
  it.each([['a fresh world', fresh], ['after the fall', fallen], ['once every resident is home', reunited]] as const)(
    'in %s, each open quest has a place or a guide', (_name, make) => {
      const state = make();
      const lost = open(state).filter(quest => !quest.mapAreaKey && !quest.guide).map(quest => quest.id);
      expect(lost).toEqual([]);
    });
});

describe('compass guides find the nearest match', () => {
  it('a gathering quest points at the nearest live node of that resource', () => {
    const state = fresh();
    const quest = questViews(state).find(view => view.id === 'gather-fiber')!;
    expect(quest.guide).toEqual({ kind: 'gather', resources: ['fiber'] });
    const spot = trackedQuestSpot(quest, state)!;
    expect(spot.label).toMatch(/^Nearest /);
    const plants = state.resourceNodes.filter(node => node.kind === 'plant' && node.hp > 0);
    const best = plants.reduce((a, b) => Math.hypot(a.x - state.player.x, a.y - state.player.y) <= Math.hypot(b.x - state.player.x, b.y - state.player.y) ? a : b);
    expect(spot.tile).toEqual({ x: Math.floor(best.x / 16), y: Math.floor(best.y / 16) });
    // A depleted node is skipped.
    best.hp = 0;
    expect(trackedQuestSpot(quest, state)!.tile).not.toEqual({ x: Math.floor(best.x / 16), y: Math.floor(best.y / 16) });
  });

  it('a two-part stockpile points at whichever resource is still short', () => {
    const state = fresh();
    state.resourcesCollected.wood = 10; state.resourcesCollected.fiber = 10;
    expect(questViews(state).find(view => view.id === 'basic-stockpile')!.guide).toEqual({ kind: 'gather', resources: ['stone'] });
  });

  it('a creature quest points at a wild one of that species', () => {
    const state = fresh();
    const quest = questViews(state).find(view => view.id === 'tame-tuftle')!;
    const wild = state.wildCreatures.find(creature => creature.speciesId === 'tuftle')!;
    expect(wild).toBeDefined();
    expect(guideSpot(quest, quest.guide!, state)!.label).toBe('Nearest Tuftle');
  });

  it('travel quests name the NPC they send you to, not just the region', () => {
    const state = fresh();
    for (const id of ['missing-farm-shipments', 'blights-trail']) {
      const quest = questViews(state).find(view => view.id === id);
      if (!quest) continue;
      expect(quest.mapTile, id).toBeTruthy();
      expect(quest.locationLabel, id).toMatch(/ at the /);
    }
  });
});

describe('Go buttons', () => {
  it('a making quest gets a Go button that opens its page searched for the recipe', () => {
    const state = fresh();
    const quest = questViews(state).find(view => view.id === 'craft-wooden-sickle')!;
    expect(quest.guide?.kind).toBe('page');
    const menu = new InventoryPanel(document.body, state, { onEquipTool: () => {}, onRepairTool: () => {}, onDropTool: () => {}, onSplitStack: () => {}, onDropStack: () => {}, onOpened: () => {} });
    const opened: string[] = [];
    const original = menu.openTabSearching.bind(menu);
    menu.openTabSearching = (id, query) => { opened.push(`${id}:${query}`); original(id, query); };
    const guide = new ProgressionGuide(document.body, state);
    guide.attachToMenu(menu);
    menu.openTab('quests'); pinQuest(quest.id); guide.refresh();
    const go = document.querySelector<HTMLButtonElement>(`[data-quest-go="${quest.id}"]`)!;
    expect(go).not.toBeNull();
    go.click();
    expect(opened).toHaveLength(1);
    expect(opened[0]).toMatch(/^(craft:Wooden Sickle|blueprints:)$/);
  });
});

describe('progress notes', () => {
  const view = (done: number): QuestView => ({ id: 'gather-fiber', title: 'First Materials', objective: `Gather fiber from plants (${done}/5)`,
    complete: false, rewardClaimed: false, reward: null, category: 'main', categoryLabel: 'Main Journey', tier: 1, mapAreaKey: null, locationLabel: null });
  it('speaks only when the tracked counter rises on the same quest', () => {
    expect(trackedProgressNote(trackedCounter(view(2)), view(3))).toBe('First Materials · 3/5');
    expect(trackedProgressNote(trackedCounter(view(3)), view(3))).toBeNull();
    expect(trackedProgressNote(null, view(3))).toBeNull();
    expect(trackedProgressNote(trackedCounter({ ...view(1), id: 'other' }), view(3))).toBeNull();
  });
});
