import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TILE_SIZE, WORLD_TILES } from '../../src/config/platform';
import { MATERIAL_SETS } from '../../src/content/blueprintGates';
import { RESOURCE_FIELD_NOTES } from '../../src/content/codex';
import { hollowHunt } from '../../src/content/hollowHunts';
import { compassPips, type CompassTarget } from '../../src/presentation/compass';
import { huntAdvice, huntCompassTarget, huntGuardLabel, huntRegion, trackedHuntSpot, withTrackedHunt } from '../../src/presentation/huntGuide';
import { compassTargets, siteViewsForArea } from '../../src/presentation/siteViews';
import { enterWorldArea } from '../../src/simulation/areas';
import { ensureSiteProgress, liveAreaSites, siteRestockIndex } from '../../src/simulation/sites';
import type { GameState } from '../../src/simulation/state';
import { createTutorialState } from '../../src/content/tutorial';
import { CompassStrip } from '../../src/ui/compassStrip';
import { HuntTrackRow } from '../../src/ui/huntTrackRow';
import { trackHunt, trackedHunt } from '../../src/ui/huntTrack';
import { MaterialLessonCards, type MaterialLessonActions } from '../../src/ui/materialLessonCards';
import { claimMaterialLesson, learnMaterialLesson } from '../../src/simulation/materialLessons';
import { createOrdinaryState } from './helpers/ordinaryWorld';

const breaker = hollowHunt('breaker');
function travel(state: GameState, key: string): void {
  const [x, y] = key.split(',').map(Number) as [number, number];
  enterWorldArea(state, x, y);
}
const ruins = (state: GameState) => liveAreaSites(state).filter((site) => site.kind !== 'warden-vault');
function defeatGuard(state: GameState, id: string): void {
  const record = ensureSiteProgress(state, id); record.guardsDefeated += 1; record.regionalDefeated = true;
}
const text = (node: ParentNode, selector: string) => node.querySelector(selector)?.textContent ?? '';
const buttons = (node: ParentNode) => [...node.querySelectorAll<HTMLButtonElement>('button')];

beforeEach(() => { localStorage.clear(); });

describe('hunt advice', () => {
  it('names both regions, then only the one that still has guards, then a quiet source', () => {
    const state = createOrdinaryState(2024);
    expect(huntAdvice(state, breaker)).toBe('Hunt a Breaker at a ruin in Cinderpost (−3, 0) or Ironwatch (0, −3).');
    travel(state, '-3,0');
    for (const site of ruins(state)) defeatGuard(state, site.id);
    expect(huntRegion(state, '-3,0').status).toBe('down');
    expect(huntAdvice(state, breaker)).toMatch(/^Hunt a Breaker at a ruin in Ironwatch \(0, −3\)\. Cinderpost’s Breakers are down until the refill (next cycle|in \d cycles)\.$/);
    travel(state, '0,-3');
    for (const site of ruins(state)) defeatGuard(state, site.id);
    expect(huntAdvice(state, breaker)).toContain('chests sometimes hold Clockwork.');
    expect(huntAdvice(state, breaker)).not.toContain('Hunt a');
  });

  it('knows a covered ruin, an older roster and a world without guards', () => {
    const state = createOrdinaryState(2024);
    travel(state, '-3,0');
    state.hollowHunts.legacySites = { restockIndex: siteRestockIndex(state), siteIds: ruins(state).map((site) => site.id) };
    expect(huntRegion(state, '-3,0').status).toBe('later');
    expect(huntGuardLabel(state, ruins(state)[0]!)).toMatch(/^Breaker from /);
    delete state.hollowHunts.legacySites;
    state.buildings = ruins(state).map((site, index) => ({ id: `lot-${index}`, definitionId: 'wood-floor' as const, tileX: site.anchorTileX, tileY: site.anchorTileY }));
    expect(huntRegion(state, '-3,0').status).toBe('blocked');
    state.gameBalance.outlands.guardsPerSite = 0;
    expect(huntAdvice(state, breaker)).toBe('No Hollow guard the ruins in this world. Ruined Homestead and Collapsed Workshop chests sometimes hold Clockwork.');
  });

  it('writes the same places in the Codex', () => {
    expect(RESOURCE_FIELD_NOTES.clockwork).toContain('Breakers guarding the ruins of Cinderpost (−3, 0) or Ironwatch (0, −3) drop 1 each.');
    expect(RESOURCE_FIELD_NOTES['scrap-iron']).toContain('Scavengers guarding the ruins of Verdant Reach (1, 0) or Fallowmere (1, 2) drop 2 each.');
    expect(RESOURCE_FIELD_NOTES.cornerstone).toContain('Every second Spitter drops one.');
  });
});

describe('a ruin on the map', () => {
  it('keeps the chests and the guard apart', () => {
    const state = createOrdinaryState(2024);
    travel(state, '-3,0');
    const [first, second] = ruins(state);
    defeatGuard(state, first!.id);
    const search = ensureSiteProgress(state, second!.id);
    search.searched = second!.containers.map((container) => container.index);
    const views = new Map(siteViewsForArea(state).map((view) => [view.id, view]));
    expect(views.get(first!.id)).toMatchObject({ status: 'Ready' });
    expect(views.get(first!.id)!.guard).toMatch(/^Breaker down, back /);
    expect(views.get(second!.id)!.status).toMatch(/^Refills/);
    expect(views.get(second!.id)!.guard).toBe('Breaker here');
    travel(state, '1,1');
    for (const view of siteViewsForArea(state)) expect(view.guard).toBeNull();
  });
});

describe('the tracked hunt on the compass', () => {
  const spot = (state: GameState) => trackedHuntSpot(state, { kindId: 'breaker', areaKey: '-3,0' });
  const target = (state: GameState) => huntCompassTarget(spot(state), state.currentArea.key, TILE_SIZE, WORLD_TILES);

  it('points at the region, then at the nearest ruin with a guard, then at nothing', () => {
    const state = createOrdinaryState(2024);
    expect(target(state)).toMatchObject({ id: 'tracked-hunt', kind: 'hunt', label: 'Breaker · Cinderpost' });
    expect(target(state)!.x).toBeLessThan(0);
    travel(state, '-3,0');
    state.siteProgress = {};
    const [first, second] = ruins(state);
    state.player.x = first!.x; state.player.y = first!.y + 60;
    // Not found yet: a direction, and no name for the ruin.
    expect(target(state)).toMatchObject({ label: 'Breaker · ruin' });
    expect(Math.abs(target(state)!.x - first!.x)).toBeLessThanOrEqual(TILE_SIZE);
    expect(compassTargets(state).some((entry) => entry.kind === 'site')).toBe(false);
    ensureSiteProgress(state, first!.id);
    expect(target(state)!.label).not.toBe('Breaker · ruin');
    // The found ruin shows one marker, not two.
    const shown = withTrackedHunt(compassTargets(state), target(state), TILE_SIZE);
    expect(shown.filter((entry) => Math.hypot(entry.x - first!.x, entry.y - first!.y) < 40)).toHaveLength(1);
    defeatGuard(state, first!.id);
    expect(Math.abs(target(state)!.x - second!.x)).toBeLessThanOrEqual(TILE_SIZE);
    defeatGuard(state, second!.id);
    expect(target(state)).toBeNull();
  });

  it('keeps its own pip and caption beside the active quest', () => {
    const strip = new CompassStrip(document.body);
    const at = (id: string, kind: CompassTarget['kind'], x: number): CompassTarget => ({ id, kind, label: id, x, y: 500 });
    strip.update(true, [], compassPips({ x: 0, y: 0 }, 0, [at('quest', 'tracked', 100), at('hunt', 'hunt', -100)], TILE_SIZE));
    expect(text(document, '[data-compass-caption]')).toContain('quest');
    expect(text(document, '[data-compass-hunt-caption]')).toContain('hunt');
    expect(document.querySelectorAll('[data-compass-pip]')).toHaveLength(2);
    strip.update(true, [], compassPips({ x: 0, y: 0 }, 180, [at('quest', 'tracked', 100)], TILE_SIZE));
    expect(document.querySelector<HTMLElement>('[data-compass-hunt-caption]')!.style.display).toBe('none');
    strip.destroy();
    expect(document.querySelector('[data-compass-hunt-caption]')).toBeNull();
  });
});

describe('Track buttons', () => {
  it('store the choice apart from the pinned quest, switch region and stop', () => {
    localStorage.setItem('elaris.pinnedQuest', 'first-materials');
    const state = createOrdinaryState(2024), said = vi.fn();
    const row = new HuntTrackRow(state, said);
    row.update(breaker, 'where');
    expect(buttons(row.element).map((button) => button.textContent)).toEqual(['Track Cinderpost', 'Track Ironwatch']);
    buttons(row.element)[0]!.click();
    expect(trackedHunt()).toEqual({ kindId: 'breaker', areaKey: '-3,0' });
    expect(said).toHaveBeenLastCalledWith('Tracking Breakers in Cinderpost (−3, 0)');
    buttons(row.element)[1]!.click();
    expect(trackedHunt()?.areaKey).toBe('0,-3');
    expect(buttons(row.element).map((button) => button.getAttribute('aria-pressed'))).toEqual(['false', 'true']);
    buttons(row.element)[1]!.click();
    expect(trackedHunt()).toBeNull();
    expect(localStorage.getItem('elaris.pinnedQuest')).toBe('first-materials');
    row.update(null);
    expect(row.element.style.display).toBe('none');
  });

  it('offer only a region that still has guards, and ignore a stored place that means nothing', () => {
    const state = createOrdinaryState(2024);
    travel(state, '-3,0');
    for (const site of ruins(state)) defeatGuard(state, site.id);
    const row = new HuntTrackRow(state, () => {});
    row.update(breaker);
    expect(buttons(row.element).map((button) => button.disabled)).toEqual([true, false]);
    for (const junk of ['breaker@1,0', 'drifter@1,0', 'x', '']) { localStorage.setItem('elaris.trackedHunt', junk); expect(trackedHunt()).toBeNull(); }
    trackHunt({ kindId: 'spitter', areaKey: '-1,3' });
    expect(trackedHunt()).toEqual({ kindId: 'spitter', areaKey: '-1,3' });
  });
});

describe('lesson cards', () => {
  function cards(state: GameState) {
    const actions: MaterialLessonActions = {
      onLearnLesson: vi.fn((id, price) => { learnMaterialLesson(state, id, price); }),
      onClaimMaterialSet: vi.fn((id) => { claimMaterialLesson(state, id); }),
    };
    const view = new MaterialLessonCards(state, () => actions);
    view.refresh();
    return { view, actions, card: (id: string) => view.element.querySelector<HTMLElement>(`[data-material-lesson="${id}"]`) };
  }
  const know = (state: GameState, id: string) => state.unlockedItemIds.push(...MATERIAL_SETS.find((set) => set.id === id)!.parts.filter((part) => !state.unlockedItemIds.includes(part)));

  it('says what a lesson costs, where to hunt and when it is free', () => {
    const state = createOrdinaryState(2024);
    know(state, 'wood'); know(state, 'stone');
    state.player.level = 14; state.inventory.clockwork = 1;
    const { card } = cards(state);
    const metal = card('metal')!;
    expect(text(metal, 'strong')).toBe('Metal construction · 1/2 Clockwork');
    expect(metal.textContent).toContain('Hunt a Breaker at a ruin in Cinderpost (−3, 0) or Ironwatch (0, −3).');
    expect(metal.textContent).toContain('Learn the rest at a Workbench from level 14, or claim them free at level 18.');
    expect(metal.querySelector<HTMLButtonElement>('[data-lesson-action]')!.disabled).toBe(true);
    // The parts themselves stay undiscovered.
    expect(metal.textContent!.toLowerCase()).not.toMatch(/fence|gate|ceiling|wall|floor/);
  });

  it('learns at a bench, then the card is gone', () => {
    const state = createOrdinaryState(2024);
    state.player.level = 4; state.inventory['scrap-iron'] = 4; state.inventoryStacks['scrap-iron'] = [4];
    const { view, actions, card } = cards(state);
    expect(card('wood')!.textContent).toContain('Stand at a Workbench to learn this.');
    expect(card('wood')!.querySelector('[data-track-hunt]')).toBeNull();
    state.buildings.push({ id: 'bench', definitionId: 'workbench', tileX: Math.floor(state.player.x / TILE_SIZE) + 1, tileY: Math.floor(state.player.y / TILE_SIZE) });
    view.refresh();
    card('wood')!.querySelector<HTMLButtonElement>('[data-lesson-action="learn"]')!.click();
    expect(actions.onLearnLesson).toHaveBeenCalledWith('wood', 4);
    view.refresh();
    expect(card('wood')).toBeNull();
    expect(state.inventory['scrap-iron']).toBe(0);
  });

  it('offers Claim free when it is due, and never a price', () => {
    const state = createOrdinaryState(2024);
    state.player.level = 6; state.inventory['scrap-iron'] = 9;
    const { view, actions, card } = cards(state);
    expect(text(card('wood')!, 'strong')).toBe('Wood construction · Free');
    card('wood')!.querySelector<HTMLButtonElement>('[data-lesson-action="claim"]')!.click();
    expect(actions.onClaimMaterialSet).toHaveBeenCalledWith('wood');
    view.refresh();
    expect(card('wood')).toBeNull();
    expect(state.inventory['scrap-iron']).toBe(9);
  });

  it('waits for the opening tutorial and never swaps a button under a tap', () => {
    const state = createOrdinaryState(2024);
    state.player.level = 4;
    const { view, card } = cards(state);
    const button = card('wood')!.querySelector('[data-lesson-action]');
    view.refresh(); view.refresh();
    expect(card('wood')!.querySelector('[data-lesson-action]')).toBe(button);
    state.onboarding.tutorial = createTutorialState();
    view.refresh();
    expect(view.element.style.display).toBe('none');
  });
});
