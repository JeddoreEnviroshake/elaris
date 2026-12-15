import { describe, expect, it } from 'vitest';
import { compassPips, type CompassTarget } from '../../src/presentation/compass';
import { surfaceAreaCoords, trackedQuestCompassTarget, trackedQuestSpot, withTrackedQuest } from '../../src/presentation/questCompass';
import { questViews, type QuestView } from '../../src/simulation/progression';
import { createInitialState } from '../../src/simulation/state';
import { createOpeningChapter } from '../../src/content/onboarding';
import { reconcileRestoration } from '../../src/simulation/restoration';

const TILE = 16;
const REGION_TILES = 160;
const REGION_PX = TILE * REGION_TILES;

function view(overrides: Partial<QuestView>): QuestView {
  return {
    id: 'q', title: 'A Trader Without a Road', objective: '', complete: false, rewardClaimed: false, reward: null,
    category: 'main', categoryLabel: 'Main Journey', tier: 3,
    mapAreaKey: '2,-2', locationLabel: 'Tavi at Kestrel Crossing Market', mapTile: { x: 78, y: 72 },
    ...overrides,
  };
}

describe('tracked quest on the compass', () => {
  it('reads surface regions and refuses keys outside the world', () => {
    expect(surfaceAreaCoords('2,-2')).toEqual({ x: 2, y: -2 });
    expect(surfaceAreaCoords('9,0')).toBeNull();
    expect(surfaceAreaCoords('not-a-key')).toBeNull();
  });

  it('points across regions at the exact tile, with +y south', () => {
    const target = trackedQuestCompassTarget(trackedQuestSpot(view({})), '0,0', TILE, REGION_TILES)!;
    expect(target.kind).toBe('tracked');
    expect(target.x).toBe(2 * REGION_PX + 78.5 * TILE);
    expect(target.y).toBe(-2 * REGION_PX + 72.5 * TILE);
    // From the middle of Elaris, Kestrel Crossing is north-east.
    const [pip] = compassPips({ x: 80 * TILE, y: 80 * TILE }, 45, [target], TILE);
    expect(Math.abs(pip!.offset)).toBeLessThan(0.2);
    expect(pip!.behind).toBeUndefined();
  });

  it('aims a region-only quest at the region middle until you arrive', () => {
    const spot = trackedQuestSpot(view({ mapAreaKey: '1,0', mapTile: null }));
    const away = trackedQuestCompassTarget(spot, '0,0', TILE, REGION_TILES)!;
    expect(away.x).toBe(REGION_PX + 80.5 * TILE);
    expect(trackedQuestCompassTarget(spot, '1,0', TILE, REGION_TILES)).toBeNull();
  });

  it('tracks nothing for finished or placeless quests', () => {
    expect(trackedQuestSpot(null)).toBeNull();
    expect(trackedQuestSpot(view({ complete: true }))).toBeNull();
    expect(trackedQuestSpot(view({ paused: true }))).toBeNull();
    expect(trackedQuestSpot(view({ mapAreaKey: null }))).toBeNull();
  });

  it('keeps the tracked pip on the strip edge when it is behind you', () => {
    const target: CompassTarget = { id: 't', kind: 'tracked', label: 'Quest', x: 100, y: 200 };
    // Target due south, facing north: behind, slightly to the right of straight back.
    const [right] = compassPips({ x: 99, y: 0 }, 0, [target], TILE);
    expect(right).toMatchObject({ offset: 1, behind: 'right' });
    const [left] = compassPips({ x: 101, y: 0 }, 0, [target], TILE);
    expect(left).toMatchObject({ offset: -1, behind: 'left' });
    // Plain quest pips still drop off behind you.
    expect(compassPips({ x: 99, y: 0 }, 0, [{ ...target, kind: 'quest' }], TILE)).toEqual([]);
  });

  it('replaces the plain quest pip at the same spot instead of doubling it', () => {
    const tracked: CompassTarget = { id: 't', kind: 'tracked', label: 'Quest', x: 100, y: 100 };
    const targets: CompassTarget[] = [
      { id: 'same', kind: 'quest', label: 'Board', x: 104, y: 100 },
      { id: 'other', kind: 'quest', label: 'Far', x: 400, y: 100 },
      { id: 'site', kind: 'site', label: 'Site', x: 100, y: 100 },
    ];
    expect(withTrackedQuest(targets, tracked, TILE).map((target) => target.id)).toEqual(['other', 'site', 't']);
  });

  it('gives resident and Mara steps their authored tile even before they are current', () => {
    // Elaris has fallen (level 8), so the restoration questlines are open.
    const state = createInitialState(415);
    state.onboarding = createOpeningChapter(state.seed, true);
    state.player.level = 8;
    reconcileRestoration(state);
    const quests = questViews(state);
    expect(quests.find((quest) => quest.id === 'mara-find')?.mapTile).toEqual({ x: 79, y: 73 });
    const tavi = quests.find((quest) => quest.id === 'tavi-restoration-find');
    expect(tavi?.mapTile).toEqual({ x: 78, y: 72 });
    expect(trackedQuestSpot(tavi!)).toMatchObject({ areaX: 2, areaY: -2, tile: { x: 78, y: 72 } });
  });
});
