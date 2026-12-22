import { afterEach, describe, expect, it } from 'vitest';
import { ProgressionGuide } from '../../src/ui/progressionGuide';
import { InventoryPanel } from '../../src/ui/inventoryPanel';
import { claimQuestReward, reconcileQuestProgress } from '../../src/simulation/progression';
import { createInitialState } from '../../src/simulation/state';

afterEach(() => { document.body.replaceChildren(); });

function questState() {
  const state = createInitialState(7);
  state.onboarding.status = 'legacy';
  state.questProgress.areaKeysVisited.push('1,0', '2,0');
  reconcileQuestProgress(state);
  return state;
}

describe('quest log', () => {
  it('leads with rewards, then the current quest, and folds finished quests away', () => {
    const state = questState();
    const guide = new ProgressionGuide(document.body, state, (id) => claimQuestReward(state, id));
    const log = document.getElementById('quest-log')!;
    const headings = [...log.children].filter((el) => el.tagName === 'H3').map((el) => el.textContent);
    expect(headings.slice(0, 2)).toEqual(['Ready to collect', 'Up next']);
    expect(guide.rewardsWaitingOn('quests')).toBe(3);
    expect(log.querySelectorAll('[data-claim-quest]')).toHaveLength(3);
    // Finished quests are not in the open list until their reward is collected.
    expect(log.querySelector('[data-quest-fold="completed"]')).toBeNull();

    (log.querySelector('[data-claim-quest="missing-farm-shipments"]') as HTMLButtonElement).click();
    expect(guide.rewardsWaitingOn('quests')).toBe(2);
    const fold = log.querySelector<HTMLDetailsElement>('[data-quest-fold="completed"]')!;
    expect(fold.open).toBe(false);
    expect(fold.querySelector('summary')!.textContent).toBe('Completed (1)');
    expect(fold.querySelector('[data-quest-id="missing-farm-shipments"]')!.textContent).toContain('Earned:');
    // No finished quest is left in the open list outside the fold.
    const outside = [...log.querySelectorAll('.elaris-quest-row[data-complete="true"]')]
      .filter((row) => !row.closest('details') && !row.classList.contains('elaris-quest-ready'));
    expect(outside).toHaveLength(0);
    expect(log.textContent).not.toContain('Tier ');
  });

  it('lists only the next step of each questline and folds the later steps', () => {
    const state = questState();
    const noop = (): void => {};
    const menu = new InventoryPanel(document.body, state, { onEquipTool: noop, onRepairTool: noop, onDropTool: noop, onSplitStack: noop, onDropStack: noop, onOpened: noop });
    new ProgressionGuide(document.body, state).attachToMenu(menu);
    menu.openTab('goals');
    const log = document.getElementById('quest-log-goals')!;
    const pinned = [...log.querySelectorAll('[data-pin-quest]')].filter((pin) => !pin.closest('details'));
    const lines = [...log.querySelectorAll('.elaris-quest-row')]
      .filter((row) => !row.closest('details') && row.querySelector('[data-pin-quest]'))
      .map((row) => row.querySelector('div')!.textContent);
    // The featured card has no line label; every other open row names a distinct line.
    expect(new Set(lines.slice(1)).size).toBe(lines.length - 1);
    expect(pinned.length).toBeLessThan(30);
    expect(log.querySelector<HTMLDetailsElement>('[data-quest-fold="later"]')!.open).toBe(false);
  });

  it('keeps an opened fold open across refreshes', () => {
    const state = questState();
    claimQuestReward(state, 'missing-farm-shipments');
    const guide = new ProgressionGuide(document.body, state, (id) => claimQuestReward(state, id));
    const fold = () => document.querySelector<HTMLDetailsElement>('[data-quest-fold="completed"]')!;
    fold().open = true;
    fold().dispatchEvent(new Event('toggle'));
    claimQuestReward(state, 'blights-trail');
    guide.refresh();
    expect(fold().open).toBe(true);
    expect(fold().querySelector('summary')!.textContent).toBe('Completed (2)');
  });
});

describe('menu attention badges', () => {
  it('shows per-tab counts and their total on the Menu button without renaming the tab', () => {
    const state = createInitialState(17);
    const noop = (): void => {};
    const menu = new InventoryPanel(document.body, state, { onEquipTool: noop, onRepairTool: noop, onDropTool: noop, onSplitStack: noop, onDropStack: noop, onOpened: noop });
    menu.registerTab('quests', 'Quests', document.createElement('section'));
    menu.registerTab('character', 'Character', document.createElement('section'));
    const questBadge = document.querySelector<HTMLElement>('[data-tab-badge="quests"]')!;
    const menuBadge = document.querySelector<HTMLElement>('[data-menu-badge]')!;
    expect(questBadge.hidden).toBe(true);
    expect(menuBadge.hidden).toBe(true);

    menu.setTabBadge('quests', 2);
    menu.setTabBadge('character', 12);
    expect(questBadge.hidden).toBe(false);
    expect(questBadge.textContent).toBe('2');
    expect(document.querySelector('[data-tab-badge="character"]')!.textContent).toBe('9+');
    expect(menuBadge.textContent).toBe('9+');
    expect(questBadge.getAttribute('aria-hidden')).toBe('true');
    expect(document.querySelector('[data-menu-tab="quests"]')!.getAttribute('aria-description')).toBe('2 waiting');

    menu.setTabBadge('character', 0);
    expect(menuBadge.textContent).toBe('2');
    menu.setTabBadge('quests', 0);
    expect(menuBadge.hidden).toBe(true);
    menu.destroy();
  });
});
