import { afterEach, describe, expect, it, vi } from 'vitest';
import { CONTENT_VERSION, SAVE_SCHEMA_VERSION, WORLD_GEN_VERSION } from '../../src/config/versions';
import { createOpeningChapter } from '../../src/content/onboarding';
import { SUPPLY_BANDS, SUPPLY_RUN_QUEST_ID, supplyBand } from '../../src/content/supplyRuns';
import { migrateToCurrent } from '../../src/persistence/migrations';
import { trackedQuestSpot } from '../../src/presentation/questCompass';
import { enterWorldArea } from '../../src/simulation/areas';
import { terrainAtWithBuildings, terrainCapabilities } from '../../src/simulation/landscape';
import { questViews } from '../../src/simulation/progression';
import { createInitialState, type GameState } from '../../src/simulation/state';
import { abandonSupplyRun, acceptSupplyRun, advanceSupplyRun, isSupplyRunCart, supplyRunOffers, supplyRunWaitTicks } from '../../src/simulation/supplyRuns';
import { containerPrompt, openNearestContainer } from '../../src/simulation/worldContainers';
import { SupplyRunBoard } from '../../src/ui/supplyRunBoard';
import type { InventoryPanel } from '../../src/ui/inventoryPanel';

afterEach(() => document.body.replaceChildren());

function ready(seed = 7): GameState {
  const state = createInitialState(seed); state.onboarding = createOpeningChapter(seed, true);
  return state;
}
function walkToCart(state: GameState): void {
  const run = state.supplyRuns.active!;
  const [x, y] = run.areaKey.split(',').map(Number);
  expect(enterWorldArea(state, x!, y!)).toBe(true);
  advanceSupplyRun(state);
  state.player.x = run.tileX * 16 + 8; state.player.y = run.tileY * 16 + 8;
}
const carts = (state: GameState) => state.containers.filter((container) => isSupplyRunCart(container.id));

describe('supply runs', () => {
  it('stay closed until the first supply cart is recovered', () => {
    expect(acceptSupplyRun(createInitialState(7), 'near').ok).toBe(false);
    expect(acceptSupplyRun(ready(), 'near').ok).toBe(true);
  });

  it('offers a cart at each distance and opens the longer routes with practice', () => {
    const state = ready();
    expect(supplyRunOffers(state).map((offer) => offer.lockedFor)).toEqual([0, 2, 5]);
    expect(acceptSupplyRun(state, 'distant')).toMatchObject({ ok: false, message: 'Recover 5 more carts to open this route' });
    for (const offer of supplyRunOffers(state)) {
      const [x, y] = offer.areaKey.split(',').map(Number);
      expect(Math.max(Math.abs(x!), Math.abs(y!))).toBe(offer.band.ring);
    }
    state.supplyRuns.completed = 5;
    expect(acceptSupplyRun(state, 'distant').ok).toBe(true);
  });

  it('pays the cargo and coins at the cart, once, then waits before the next', () => {
    const state = ready();
    expect(acceptSupplyRun(state, 'near').ok).toBe(true);
    expect(acceptSupplyRun(state, 'near').ok).toBe(false);
    const from = state.supplyRuns.active!.areaKey;
    walkToCart(state);
    expect(carts(state)).toHaveLength(1);
    advanceSupplyRun(state); expect(carts(state)).toHaveLength(1);
    const wood = state.inventory.wood, coins = state.coins;
    // Nothing else may be nearer than the cart the player stands on.
    expect(openNearestContainer(state)).toMatchObject({ ok: true, message: expect.stringContaining('Cart recovered') });
    expect(state.inventory.wood).toBe(wood + 12);
    expect(state.coins).toBe(coins + supplyBand('near').coins);
    expect(state.supplyRuns).toMatchObject({ completed: 1, active: null, lastAreaKey: from });
    expect(carts(state)[0]!.opened).toBe(true);
    expect(acceptSupplyRun(state, 'near').message).toBe('No word of new carts yet');
    state.tick += supplyRunWaitTicks(state);
    expect(supplyRunOffers(state)[0]!.areaKey).not.toBe(from);
    expect(acceptSupplyRun(state, 'near').ok).toBe(true);
    // The emptied cart is cleared once the next run begins.
    expect(carts(state).every((cart) => cart.id === state.supplyRuns.active!.id)).toBe(true);
  });

  it('names the press beside a cart or a cache', () => {
    const state = ready(); acceptSupplyRun(state, 'near'); walkToCart(state);
    expect(containerPrompt(carts(state)[0]!, state.seed)).toEqual({ label: 'Open', hint: 'Lost cart · E' });
    expect(containerPrompt({ id: 'x', kind: 'hollow-log', x: 1, y: 1, opened: false }, state.seed)).toEqual({ label: 'Open', hint: 'Hollow Log · E' });
  });

  it('leaves cargo on the ground when the bag is full', () => {
    const state = ready(); acceptSupplyRun(state, 'near'); walkToCart(state);
    state.inventory.stone = 100_000;
    const drops = state.groundDrops.length;
    expect(openNearestContainer(state).message).toContain('on the ground');
    expect(state.groundDrops.length).toBeGreaterThan(drops);
  });

  it('giving up costs the wait, changes the carts, and leaves none behind', () => {
    const state = ready(); acceptSupplyRun(state, 'near'); walkToCart(state);
    const area = state.currentArea;
    enterWorldArea(state, 0, 0);
    expect(abandonSupplyRun(state).ok).toBe(true);
    expect(state.supplyRuns).toMatchObject({ completed: 0, route: 1, active: null });
    expect(supplyRunWaitTicks(state)).toBeGreaterThan(0);
    enterWorldArea(state, area.x, area.y); advanceSupplyRun(state);
    expect(carts(state)).toHaveLength(0);
  });

  it('always stands the cart on open ground, everywhere it can be sent', () => {
    for (const seed of [7, 415]) for (const band of SUPPLY_BANDS) for (let route = 0; route < 6; route++) {
      const state = ready(seed); state.supplyRuns.completed = 9; state.supplyRuns.route = route;
      expect(acceptSupplyRun(state, band.id).ok).toBe(true);
      walkToCart(state);
      const run = state.supplyRuns.active!;
      expect(terrainCapabilities(terrainAtWithBuildings(state.seed, state.currentArea, state.buildings, run.tileX, run.tileY)).walkable, `${seed} ${run.areaKey}`).toBe(true);
    }
  }, 60_000);

  it('points the compass at the cart while a run is under way', () => {
    const state = ready();
    expect(questViews(state).some((quest) => quest.id === SUPPLY_RUN_QUEST_ID)).toBe(false);
    acceptSupplyRun(state, 'near');
    const run = state.supplyRuns.active!;
    const spot = trackedQuestSpot(questViews(state).find((quest) => quest.id === SUPPLY_RUN_QUEST_ID)!, state)!;
    expect(`${spot.areaX},${spot.areaY}`).toBe(run.areaKey);
    expect(spot.tile).toEqual({ x: run.tileX, y: run.tileY });
  });

  it('saves a run and gives older saves an empty record', () => {
    const state = ready(); acceptSupplyRun(state, 'near');
    const raw = (version: number, body: unknown) => ({ meta: { saveVersion: version, worldGenVersion: WORLD_GEN_VERSION, contentVersion: CONTENT_VERSION, appVersion: 'test', savedAt: 1 }, state: body });
    expect(migrateToCurrent(raw(SAVE_SCHEMA_VERSION, structuredClone(state))).save.state.supplyRuns).toEqual(state.supplyRuns);
    const { supplyRuns: _dropped, ...old } = structuredClone(state);
    expect(migrateToCurrent(raw(162, old)).save.state.supplyRuns).toEqual({ completed: 0, route: 0, active: null, readyAtTick: 0, lastAreaKey: null });
    const broken = structuredClone(state); broken.supplyRuns.active!.band = 'moon' as never;
    expect(() => migrateToCurrent(raw(SAVE_SCHEMA_VERSION, broken))).toThrow('invalid supplyRuns active');
  });
});

describe('the supply run board', () => {
  it('offers carts, then shows the run under way', () => {
    const state = ready(); const onAccept = vi.fn(); const onAbandon = vi.fn();
    const board = new SupplyRunBoard(state, { onAccept, onAbandon });
    board.attachToMenu({ mountGuide: (_id, _label, panel, onActivate) => { document.body.append(panel); onActivate(); } } as InventoryPanel);
    const take = [...document.querySelectorAll('button')];
    expect(take.map((button) => button.disabled)).toEqual([false, true, true]);
    take[0]!.click(); expect(onAccept).toHaveBeenCalledWith('near');
    acceptSupplyRun(state, 'near'); board.refresh();
    expect(document.querySelector('[data-supply-offer="active"]')!.textContent).toContain(`region ${state.supplyRuns.active!.areaKey}`);
    (document.querySelector('[data-supply-offer="active"] button') as HTMLButtonElement).click();
    expect(onAbandon).toHaveBeenCalledOnce();
  });
});
