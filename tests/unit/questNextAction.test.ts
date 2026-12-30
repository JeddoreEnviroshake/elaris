import { afterEach, describe, expect, it } from 'vitest';
import { CORE_CIVIC_BUILDINGS, civicBuildingForChapter } from '../../src/content/civicBuild';
import { PROTECTION_CHAPTERS } from '../../src/content/elarisProtections';
import { RESIDENT_CHAPTERS, type RestorationTarget } from '../../src/content/residentRestoration';
import { createOpeningChapter } from '../../src/content/onboarding';
import { restorationWalkUp } from '../../src/presentation/restorationWalkUp';
import { enterWorldArea } from '../../src/simulation/areas';
import { civicDay } from '../../src/simulation/civicBuild';
import { questViews } from '../../src/simulation/progression';
import { performRestorationAction, reconcileRestoration } from '../../src/simulation/restoration';
import { createInitialState, type GameState } from '../../src/simulation/state';
import { pinQuest } from '../../src/ui/questPin';
import { ProgressionGuide } from '../../src/ui/progressionGuide';
import { completeCivic } from './civicHelpers';

/**
 * Quest clarity guard (quest-clarity-plan.md): a quest that waits on a whole
 * building must always say the next move — which stage, where, what it costs,
 * and why it is blocked when it is — never just "2/4 rebuilt".
 */

function travel(state: GameState, target: RestorationTarget) {
  const [x, y] = target.areaKey.split(',').map(Number); expect(enterWorldArea(state, x!, y!)).toBe(true);
  state.player.x = (target.tileX + .5) * 16; state.player.y = (target.tileY + .5) * 16;
}
function reunited(): GameState {
  const state = createInitialState(415); state.onboarding = createOpeningChapter(state.seed, true);
  state.player.level = 8; reconcileRestoration(state);
  for (const building of CORE_CIVIC_BUILDINGS) completeCivic(state, building.id);
  for (const id of ['wood', 'stone', 'fiber', 'iron-ore', 'iron-ingot'] as const) state.inventory[id] = 200;
  state.inventory.cornerstone = 20;
  return state;
}
const objective = (state: GameState, id: string) => questViews(state).find(quest => quest.id === id)!.objective;

afterEach(() => { pinQuest(null); document.body.replaceChildren(); });

describe('waiting on a building names the next move', () => {
  it.each(PROTECTION_CHAPTERS)('$title: the gate step says which stage to lay, where, and what it costs', (chapter) => {
    const state = reunited();
    const index = chapter.steps.findIndex(step => step.id === 'return');
    state.restoration.protections[chapter.id].step = index;
    state.civic.lays[chapter.civicId] = 2;
    const quest = `protection-${chapter.id}-return`;
    expect(objective(state, quest)).toMatch(/2\/4 stages built\. Next: lay “.+” \(stage 3\/4\) at the .+ worksite in Elaris, X \d+, Y \d+\./);
    expect(objective(state, quest)).toMatch(/Needs \d+\/\d+ .+ and 20\/1 Elarium\./);
    expect(objective(state, quest)).not.toMatch(/needs every stage/);

    // Short of Elarium: it says how much and where Elarium comes from.
    state.inventory.cornerstone = 0;
    expect(objective(state, quest)).toMatch(/0\/1 Elarium\. Earn Elarium from/);
    state.inventory.cornerstone = 20;

    // Standing at the worksite, the button lays the next stage instead of a dead count.
    travel(state, chapter.steps[index]!.target);
    const offer = restorationWalkUp(state)!;
    expect(offer.label).toMatch(/^Lay: /);
    expect(offer.action).toEqual({ civic: chapter.civicId });
    expect(offer.ready).toBe(true);
    expect(performRestorationAction(state, offer.action).ok).toBe(true);
    expect(state.civic.lays[chapter.civicId]).toBe(3);

    // The stage just filled, so the mortar sets: the quest says so and when it opens.
    expect(objective(state, quest)).toMatch(/mortar is still setting.*after the next danger phase/i);
    expect(restorationWalkUp(state)!.ready).toBe(false);
  });

  it('the daily lay cap is named rather than left as a silent block', () => {
    const state = reunited();
    const chapter = PROTECTION_CHAPTERS[0]!;
    state.restoration.protections[chapter.id].step = chapter.steps.findIndex(step => step.id === 'return');
    state.civic.lays[chapter.civicId] = 1;
    state.civic.day = civicDay(state); state.civic.laysToday = 3;
    expect(objective(state, `protection-${chapter.id}-return`)).toMatch(/laid 3 pieces today/);
  });

  it.each(RESIDENT_CHAPTERS.filter(chapter => civicBuildingForChapter(chapter.id)
    && chapter.steps.some(step => step.id === 'return')))('$name: the homecoming leads with the next lay', (chapter) => {
    const state = createInitialState(415); state.onboarding = createOpeningChapter(state.seed, true);
    state.player.level = 8; reconcileRestoration(state);
    const civic = civicBuildingForChapter(chapter.id)!;
    state.restoration.residents[chapter.id].step = chapter.steps.findIndex(step => step.id === 'return');
    state.civic.lays[civic.id] = 1;
    const text = objective(state, `${chapter.id}-restoration-return`);
    expect(text).toMatch(/1\/4 stages built\. Next: lay “.+” \(stage 2\/4\)/);
  });
});

describe('the tracked quest stands out in the log', () => {
  it('marks the Up next card as on the compass when nothing is tracked', () => {
    const state = createInitialState(7); state.onboarding.status = 'legacy';
    new ProgressionGuide(document.body, state);
    const log = document.getElementById('quest-log')!;
    const tracked = log.querySelectorAll('[data-tracked="true"]');
    expect(tracked).toHaveLength(1);
    expect(tracked[0]!.querySelector('[data-tracked-tag]')!.textContent).toContain('On your compass');
  });

  it('puts a tracked quest first, under its own heading, and keeps Up next visible', () => {
    const state = createInitialState(7); state.onboarding.status = 'legacy';
    new ProgressionGuide(document.body, state);
    const log = document.getElementById('quest-log')!;
    const upNext = log.querySelector<HTMLElement>('[data-tracked="true"]')!.dataset.questId!;
    const other = [...log.querySelectorAll<HTMLElement>('.elaris-quest-row')]
      .find(row => !row.closest('details') && row.dataset.questId !== upNext && row.querySelector('[data-pin-quest]'))!;
    (other.querySelector('[data-pin-quest]') as HTMLButtonElement).click();
    const headings = [...log.children].filter(el => el.tagName === 'H3').map(el => el.textContent);
    expect(headings.slice(0, 2)).toEqual(['Tracking', 'Up next']);
    const tracked = log.querySelectorAll<HTMLElement>('[data-tracked="true"]');
    expect(tracked).toHaveLength(1);
    expect(tracked[0]!.dataset.questId).toBe(other.dataset.questId);
    expect(log.querySelector(`[data-quest-id="${upNext}"]`)).not.toBeNull();
  });
});
