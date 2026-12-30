import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TILE_SIZE } from '../../src/config/platform';
import { TELEPORTER_COST } from '../../src/content/npcStock';
import { WORLD_BOUNDS } from '../../src/content/world';
import { isTownFootprintTile } from '../../src/content/townBuildings';
import { migrateToCurrent } from '../../src/persistence/migrations';
import { SAVE_VERSION } from '../../src/persistence/types';
import { npcServiceModel } from '../../src/presentation/npcServiceModel';
import { canonicalizeGameState } from '../../src/simulation/determinism';
import { enterWorldArea } from '../../src/simulation/areas';
import { terrainAtWithBuildings, terrainCapabilities } from '../../src/simulation/landscape';
import { createInitialState, type GameState } from '../../src/simulation/state';
import { teleportLanding, teleportTo } from '../../src/simulation/teleporter';
import { WorldNavigator } from '../../src/ui/worldNavigator';

function carrying(seed = 2024): GameState {
  const state = createInitialState(seed);
  state.inventory.teleporter = 1;
  state.inventoryStacks.teleporter = [1];
  return state;
}
const spot = (areaX: number, areaY: number, tileX = 80, tileY = 80) => ({ areaX, areaY, tileX, tileY });

describe('buying a Teleporter', () => {
  it.each(['lyra-apprentice', 'selene-arcanist'] as const)('%s sells one, and never a second', (npcId) => {
    const state = createInitialState(7);
    const buy = () => npcServiceModel(state, 'magic-shop', npcId).offers.find((offer) => offer.id === 'teleporter')!.actions[0]!;
    state.coins = TELEPORTER_COST - 1;
    expect(buy().disabledReason).toBe('Need 1 more coins');
    expect(buy().execute().ok).toBe(false);
    state.coins = TELEPORTER_COST + 5;
    expect(buy().execute().ok).toBe(true);
    expect([state.coins, state.inventory.teleporter]).toEqual([5, 1]);
    state.coins = TELEPORTER_COST;
    expect(buy().execute().ok).toBe(false);
    expect(state.coins).toBe(TELEPORTER_COST);
  });
});

describe('teleporting', () => {
  it('goes to the picked spot, keeps the item and stays a valid whole-number state', () => {
    const state = carrying();
    const landing = teleportLanding(state, spot(2, -1, 40, 60))!;
    expect(teleportTo(state, spot(2, -1, 40, 60)).ok).toBe(true);
    expect(state.currentArea.key).toBe('2,-1');
    expect([state.player.x, state.player.y]).toEqual([(landing.tileX + .5) * TILE_SIZE, (landing.tileY + .5) * TILE_SIZE]);
    expect(state.inventory.teleporter).toBe(1);
    expect(() => canonicalizeGameState(state)).not.toThrow();
  });

  it('finds open ground in every region of the map, without visiting any of them', () => {
    const state = carrying();
    const before = canonicalizeGameState(state);
    const landings = [];
    for (let y = WORLD_BOUNDS.minY; y <= WORLD_BOUNDS.maxY; y += 1) for (let x = WORLD_BOUNDS.minX; x <= WORLD_BOUNDS.maxX; x += 1) {
      landings.push(teleportLanding(state, spot(x, y))!, teleportLanding(state, spot(x, y, 0, 0))!);
    }
    expect(landings.every(Boolean)).toBe(true);
    expect(canonicalizeGameState(state)).toBe(before);
    // The far corners are cut off by the glass; landing there must still be on ground.
    for (const landing of [landings[0]!, landings.at(-1)!]) {
      enterWorldArea(state, landing.areaX, landing.areaY);
      expect(terrainCapabilities(terrainAtWithBuildings(state.seed, state.currentArea, state.buildings, landing.tileX, landing.tileY)).walkable).toBe(true);
    }
  }, 30_000);

  it('lands beside a town building or a standing resource, not in it', () => {
    const state = carrying();
    const shop = teleportLanding(state, spot(0, 0, 98, 79))!;
    expect(isTownFootprintTile(98, 79, '0,0')).toBe(true);
    expect(isTownFootprintTile(shop.tileX, shop.tileY, '0,0')).toBe(false);
    const node = state.resourceNodes.find((candidate) => candidate.hp > 0)!;
    const tile = { x: Math.floor(node.x / TILE_SIZE), y: Math.floor(node.y / TILE_SIZE) };
    expect(teleportLanding(state, spot(0, 0, tile.x, tile.y))).not.toMatchObject({ tileX: tile.x, tileY: tile.y });
  });

  it('refuses without the item, while defeated, inside an instance and off the map', () => {
    const state = carrying();
    expect(teleportTo(state, spot(WORLD_BOUNDS.maxX + 1, 0)).ok).toBe(false);
    state.inventory.teleporter = 0;
    expect(teleportTo(state, spot(1, 0)).message).toBe('Needs a Teleporter (0/1)');
    state.inventory.teleporter = 1;
    const home = state.currentArea;
    state.currentArea = { ...home, key: '900,900', x: 900, y: 900 };
    expect(teleportTo(state, spot(1, 0)).message).toContain('Go outside first');
    state.currentArea = home;
    state.pendingRespawn = {} as NonNullable<GameState['pendingRespawn']>;
    expect(teleportTo(state, spot(1, 0)).ok).toBe(false);
    expect(state.currentArea.key).toBe('0,0');
  });
});

it('upgrades a v163 save with an empty Teleporter slot', () => {
  const state = JSON.parse(JSON.stringify(createInitialState(5)));
  delete state.inventory.teleporter; delete state.inventoryStacks.teleporter;
  delete state.gameBalance.bagWeight.itemHundredths.teleporter;
  const { save } = migrateToCurrent({ meta: { saveVersion: 163, contentVersion: 129, worldGenVersion: 25, appVersion: 'test', savedAt: 1 }, state });
  expect(save.meta.saveVersion).toBe(SAVE_VERSION);
  expect(save.state.inventory.teleporter).toBe(0);
  expect(save.state.inventoryStacks.teleporter).toEqual([]);
  expect(save.state.gameBalance.bagWeight.itemHundredths.teleporter).toBe(100);
});

describe('the map', () => {
  beforeEach(() => {
    const context = new Proxy({}, { get: () => () => undefined, set: () => true });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as CanvasRenderingContext2D);
  });
  afterEach(() => { vi.restoreAllMocks(); document.body.replaceChildren(); });

  const prompt = () => document.querySelector<HTMLElement>('[role=alertdialog]')!;
  const button = (name: string) => [...prompt().querySelectorAll('button')].find((entry) => entry.textContent === name)!;
  const region = (key: string) => document.querySelector<HTMLButtonElement>(`[data-region="${key}"]`)!;

  it('asks before going, and cancelling or Escape goes nowhere', () => {
    const travel = vi.fn(() => ({ ok: true, message: '' }));
    const navigator = new WorldNavigator(document.body, carrying(), undefined, travel);
    navigator.openTeleportMap();
    expect(prompt().hidden).toBe(true);
    region('1,0').click();
    expect(prompt().hidden).toBe(false);
    expect(prompt().textContent).toMatch(/Teleport to .+, X\s\d+, Y\s\d+\?/);
    button('Cancel').click();
    expect(prompt().hidden).toBe(true);
    region('1,0').click();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(prompt().hidden).toBe(true);
    expect([travel.mock.calls.length, navigator.largeMapOpen]).toEqual([0, true]);
    region('1,0').click();
    button('Teleport').click();
    expect(travel).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ areaX: 1, areaY: 0 }));
    expect(navigator.largeMapOpen).toBe(false);
    navigator.destroy();
  });

  it('only describes regions when no Teleporter is carried', () => {
    const navigator = new WorldNavigator(document.body, createInitialState(3), undefined, vi.fn());
    navigator.openTeleportMap();
    region('1,0').click();
    expect(prompt().hidden).toBe(true);
    expect([...document.querySelectorAll<HTMLButtonElement>('.magic-map header button')].find((entry) => entry.textContent === 'Teleport')!.hidden).toBe(true);
    navigator.destroy();
  });
});
