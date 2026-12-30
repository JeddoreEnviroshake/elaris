import { afterEach, describe, expect, it } from 'vitest';
import { SAVE_SCHEMA_VERSION } from '../../src/config/versions';
import { HOMESTEAD_STARTERS, JOURNAL_TABS, journalPlace, type HomesteadTab } from '../../src/content/journal';
import { OPENING_MILESTONES, type OpeningMilestoneId } from '../../src/content/onboarding';
import { QUEST_DEFINITIONS } from '../../src/content/quests';
import { claimQuestReward, questViews, reconcileQuestProgress } from '../../src/simulation/progression';
import { createInitialState, type GameState } from '../../src/simulation/state';
import { InventoryPanel } from '../../src/ui/inventoryPanel';
import { ProgressionGuide } from '../../src/ui/progressionGuide';
import { pinQuest } from '../../src/ui/questPin';

const TABS = Object.keys(HOMESTEAD_STARTERS) as HomesteadTab[];
afterEach(() => { pinQuest(null); document.body.replaceChildren(); });

function reach(state: GameState, id: OpeningMilestoneId): void {
  const ids = OPENING_MILESTONES.map((step) => step.id);
  state.onboarding.completedMilestoneIds = ids.slice(0, ids.indexOf(id) + 1);
}
const idsOn = (state: GameState, tab: string) => questViews(state).filter((quest) => journalPlace(quest).tab === tab).map((quest) => quest.id);

function journal(state: GameState) {
  const noop = (): void => {};
  const menu = new InventoryPanel(document.body, state, { onEquipTool: noop, onRepairTool: noop, onDropTool: noop, onSplitStack: noop, onDropStack: noop, onOpened: noop });
  const guide = new ProgressionGuide(document.body, state, (id) => claimQuestReward(state, id));
  guide.attachToMenu(menu);
  return { menu, guide };
}

describe('journal tabs', () => {
  it('keeps homestead lessons and optional goals out of the story tab', () => {
    const story = QUEST_DEFINITIONS.filter((quest) => journalPlace(quest).tab === 'quests');
    expect(story.every((quest) => quest.category === 'main')).toBe(true);
    for (const id of ['gather-fiber', 'build-nook', 'tame-tuftle', 'working-yard']) expect(story.some((quest) => quest.id === id), id).toBe(false);
    for (const id of ['missing-farm-shipments', 'mara-find', 'tavi-restoration-find', 'lyra-temple-earth-door']) expect(story.some((quest) => quest.id === id), id).toBe(true);
    for (const tab of JOURNAL_TABS) expect(QUEST_DEFINITIONS.some((quest) => journalPlace(quest).tab === tab), tab).toBe(true);
  });

  it.each(TABS)('%s offers only its starter until that is done, then opens the rest', (tab) => {
    const state = createInitialState(7);
    const starter = HOMESTEAD_STARTERS[tab];
    expect(idsOn(state, tab)).toEqual([starter.questId]);
    reach(state, starter.milestone);
    expect(idsOn(state, tab).length).toBeGreaterThan(4);
    reconcileQuestProgress(state);
    expect(state.completedQuestIds).toContain(starter.questId);
    const coins = state.coins;
    expect(claimQuestReward(state, starter.questId)).toBe(true);
    expect(state.coins).toBe(coins + starter.coins);
  });

  it('counts work done before the tab opened, and pays it only then', () => {
    const state = createInitialState(7);
    state.questProgress.resourcesSold.wood = 25;
    reconcileQuestProgress(state);
    expect(state.completedQuestIds).not.toContain('timber-merchant');
    reach(state, 'recover-supplies');
    reconcileQuestProgress(state);
    expect(state.completedQuestIds).toContain('timber-merchant');
  });

  it('opens every tab for characters from before the opening, and keeps finished quests', () => {
    const legacy = createInitialState(7); legacy.onboarding.status = 'legacy';
    for (const tab of TABS) {
      expect(idsOn(legacy, tab)).not.toContain(HOMESTEAD_STARTERS[tab].questId);
      expect(idsOn(legacy, tab).length).toBeGreaterThan(4);
    }
    const partway = createInitialState(7); partway.completedQuestIds.push('timber-merchant');
    expect(idsOn(partway, 'supply-run')).toContain('timber-merchant');
    expect(SAVE_SCHEMA_VERSION).toBeGreaterThanOrEqual(162);
  });

  it('shows one card for every open storyline', () => {
    const state = createInitialState(415); state.onboarding.status = 'legacy';
    state.player.level = 8; state.restoration.fallenAtTick = 1;
    new ProgressionGuide(document.body, state);
    const open = questViews(state).filter((quest) => !quest.complete && !quest.failed && !quest.paused && journalPlace(quest).tab === 'quests');
    const lines = new Set(open.map((quest) => journalPlace(quest).line));
    expect(lines.size).toBeGreaterThan(3);
    const shown = [...document.querySelectorAll<HTMLElement>('#quest-log .elaris-quest-row')].filter((row) => !row.closest('details')).map((row) => row.dataset.questId);
    for (const line of lines) expect(open.some((quest) => journalPlace(quest).line === line && shown.includes(quest.id)), line).toBe(true);
  });
});

describe('journal pages', () => {
  it('shows a locked tab as its starter plus what it opens, with the guide unfolded', () => {
    const state = createInitialState(7);
    const { menu } = journal(state);
    const guide = document.createElement('div'); guide.textContent = 'layout';
    menu.mountGuide('shelter', 'Shelter', guide, () => {});
    menu.openTab('shelter');
    const page = document.querySelector<HTMLElement>('[data-menu-view="shelter"]')!;
    expect([...page.querySelectorAll<HTMLElement>('[data-quest-id]')].map((row) => row.dataset.questId)).toEqual(['starter-shelter']);
    expect(page.querySelector('[data-quest-note="locked"]')!.textContent).toMatch(/to open \d+ more quests here/);
    const fold = page.querySelector<HTMLDetailsElement>('[data-tab-guide]')!;
    expect(fold.open).toBe(true);
    expect(fold.contains(guide)).toBe(true);
  });

  it('puts each reward on its own tab and folds the guide after the lesson', () => {
    const state = createInitialState(7); reach(state, 'weather-fog'); reconcileQuestProgress(state);
    const { menu, guide } = journal(state);
    menu.openTab('shelter');
    expect(guide.rewardsWaitingOn('shelter')).toBeGreaterThan(0);
    const page = document.querySelector<HTMLElement>('[data-menu-view="shelter"]')!;
    expect(page.querySelector('[data-claim-quest="starter-shelter"]')).not.toBeNull();
    const fold = page.querySelector<HTMLDetailsElement>('[data-tab-guide]')!;
    // The Whiteout notice sits in the guide and waits for Continue.
    expect(fold.open).toBe(true);
    state.onboarding.firstThreat!.aftermathAcknowledged = true;
    guide.refresh();
    expect(fold.open).toBe(false);
    menu.openTab('quests');
    expect(document.querySelector('#quest-log [data-claim-quest="starter-shelter"]')).toBeNull();
  });

  it('shows a quest tracked from another tab first on Quests', () => {
    const state = createInitialState(7); state.onboarding.status = 'legacy';
    const { menu } = journal(state);
    pinQuest('timber-merchant');
    menu.openTab('quests');
    const tracked = document.querySelectorAll<HTMLElement>('#quest-log [data-tracked="true"]');
    expect([...tracked].map((row) => row.dataset.questId)).toEqual(['timber-merchant']);
    menu.openTab('goals');
    expect(document.querySelector('#quest-log-goals [data-tracked="true"]')).toBeNull();
  });

  it('names the level that moves the story on when nothing else is open', () => {
    const state = createInitialState(7); state.onboarding.status = 'legacy'; state.player.level = 3;
    state.completedQuestIds.push('missing-farm-shipments', 'blights-trail', 'news-for-elaris');
    new ProgressionGuide(document.body, state);
    expect(document.querySelector('[data-quest-note="level"]')!.textContent).toBe('The story continues at level 8. You are level 3/8.');
  });

  it('hides a page from the sub-tabs and still opens it directly', () => {
    const { menu } = journal(createInitialState(7));
    menu.registerTab('restoration', 'Rebuild Elaris', document.createElement('section'));
    menu.setTabHidden('restoration', true);
    menu.openTab('quests');
    const button = document.querySelector<HTMLButtonElement>('[data-menu-tab="restoration"]')!;
    expect(button.hidden).toBe(true);
    menu.openTab('restoration'); expect(button.hidden).toBe(false);
    menu.openTab('quests'); menu.setTabHidden('restoration', false); expect(button.hidden).toBe(false);
  });
});
