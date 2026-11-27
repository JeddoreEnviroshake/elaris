import { describe, expect, it } from 'vitest';
import { createOpeningChapter } from '../../src/content/onboarding';
import { townBuildingsInArea } from '../../src/content/townBuildings';
import { restorationWalkUp } from '../../src/presentation/restorationWalkUp';
import { civicProgress } from '../../src/simulation/civicBuild';
import { performRestorationAction, reconcileRestoration } from '../../src/simulation/restoration';
import { createInitialState, type GameState } from '../../src/simulation/state';

function fallenBesideMarket(): GameState {
  const state = createInitialState(612); state.onboarding = createOpeningChapter(state.seed, true);
  state.player.level = 8; reconcileRestoration(state);
  const market = townBuildingsInArea('0,0').find(building => building.id === 'market')!;
  state.player.x = (market.footprint.tileX + 2) * 16; state.player.y = (market.footprint.tileY - 1) * 16;
  return state;
}

describe('walking up to a Rebuild Elaris worksite', () => {
  it('shows carried/required costs and stays a menu opener while the bag is short', () => {
    const state = fallenBesideMarket();
    state.inventory.cornerstone = 0;
    const offer = restorationWalkUp(state)!;
    expect(offer).not.toBeNull();
    expect(offer.ready).toBe(false);
    expect(offer.detail).toMatch(/\d+\/\d+ \w+/);
    expect(offer.detail).toContain('0/1 Elarium');
  });

  it('becomes a one-tap lay when the bag covers it, and that action lays the piece', () => {
    const state = fallenBesideMarket();
    state.inventory.wood = 300; state.inventory.stone = 300; state.inventory.fiber = 300;
    state.inventory['iron-ingot'] = 100; state.inventory.cornerstone = 5;
    const offer = restorationWalkUp(state)!;
    expect(offer.ready).toBe(true);
    expect(offer.label).toMatch(/^Lay: /);
    const before = civicProgress(state, 'market').stagesDone;
    expect(performRestorationAction(state, offer.action).ok).toBe(true);
    expect(civicProgress(state, 'market').stagesDone).toBe(before + 1);
  });

  it('offers nothing away from every worksite', () => {
    const state = fallenBesideMarket();
    state.player.x = 20 * 16; state.player.y = 20 * 16;
    expect(restorationWalkUp(state)).toBeNull();
  });
});
