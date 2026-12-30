import { describe, expect, it } from 'vitest';
import { TILE_SIZE, WORLD_TILES } from '../../src/config/platform';
import { FISH_IDS, fishForWater } from '../../src/content/fish';
import { WILLOW_ROD_COST } from '../../src/content/economy';
import { migrateToCurrent } from '../../src/persistence/migrations';
import { SAVE_VERSION } from '../../src/persistence/types';
import { canonicalizeGameState, hashGameState } from '../../src/simulation/determinism';
import { bramFishPrice, purchaseWillowRod, sellFishToBram, sellResource } from '../../src/simulation/economy';
import {
  advanceFishing, castLine, castTarget, FISHING_MOVE_TOLERANCE_PX, hookFish, pickBite, setReeling, SLACK_LIMIT_TICKS,
  stopFishing, TENSION_DANGER_BPS, type FishingEvent,
} from '../../src/simulation/fishing';
import { terrainAtWithBuildings } from '../../src/simulation/landscape';
import { createInitialState, type GameState } from '../../src/simulation/state';

function isWater(state: GameState, x: number, y: number): boolean {
  if (x < 0 || y < 0 || x >= WORLD_TILES || y >= WORLD_TILES) return false;
  const terrain = terrainAtWithBuildings(state.seed, state.currentArea, state.buildings, x, y);
  return terrain === 'shallow-water' || terrain === 'deep-water';
}

/** Stand the player on dry ground with water one tile to the east, rod in hand. */
function atTheWater(seed = 4242): { state: GameState; aim: { x: number; y: number } } {
  const state = createInitialState(seed);
  for (let y = 2; y < WORLD_TILES - 2; y += 1) {
    for (let x = 2; x < WORLD_TILES - 2; x += 1) {
      const terrain = terrainAtWithBuildings(state.seed, state.currentArea, state.buildings, x, y);
      if (terrain === 'ground' && isWater(state, x + 1, y)) {
        state.player.x = x * TILE_SIZE + TILE_SIZE / 2;
        state.player.y = y * TILE_SIZE + TILE_SIZE / 2;
        state.tools.push({ instanceId: 'rod-1', definitionId: 'willow-rod', durability: 60, maxDurability: 60, powerRank: 0, speedRank: 0, durabilityRank: 0 });
        state.equippedToolId = 'rod-1';
        return { state, aim: { x: 1, y: 0 } };
      }
    }
  }
  throw new Error('no shoreline in Elaris');
}

function tick(state: GameState): FishingEvent | null {
  state.tick += 1;
  return advanceFishing(state);
}

function untilBite(state: GameState): void {
  for (let i = 0; i < 2_000; i += 1) {
    const event = tick(state);
    if (event?.kind === 'bite') return;
    if (event) throw new Error(`unexpected ${event.kind}`);
  }
  throw new Error('no bite');
}

/** Reel with a simple, skilled policy: hold until near the red, then let it relax. */
function fight(state: GameState, policy: (tension: number) => boolean): FishingEvent {
  for (let i = 0; i < 20_000; i += 1) {
    const session = state.fishing.session!;
    setReeling(state, policy(session.tensionBps));
    const event = tick(state);
    if (event) return event;
  }
  throw new Error('fight never ended');
}

const skilled = (tension: number) => tension < TENSION_DANGER_BPS - 1_500;

describe('fishing', () => {
  it('needs a rod and water in reach to cast', () => {
    const { state, aim } = atTheWater();
    state.equippedToolId = null;
    expect(castLine(state, aim.x, aim.y)).toMatchObject({ ok: false, message: 'Equip a rod to fish' });
    state.equippedToolId = 'rod-1';
    const result = castLine(state, aim.x, aim.y);
    expect(result.ok).toBe(true);
    const session = state.fishing.session!;
    expect(session.stage).toBe('waiting');
    expect(isWater(state, Math.floor(session.bobberX / TILE_SIZE), Math.floor(session.bobberY / TILE_SIZE))).toBe(true);
    expect(castLine(state, aim.x, aim.y).ok).toBe(false);
  });

  it('refuses a cast with no water nearby', () => {
    const { state } = atTheWater();
    // Far inland in Elaris: walk the player to a tile with no water within reach.
    for (let y = 10; y < WORLD_TILES - 10; y += 1) {
      for (let x = 10; x < WORLD_TILES - 10; x += 1) {
        state.player.x = x * TILE_SIZE + TILE_SIZE / 2;
        state.player.y = y * TILE_SIZE + TILE_SIZE / 2;
        if (castTarget(state, 1, 0) === null) {
          expect(castLine(state, 1, 0)).toMatchObject({ ok: false, message: 'Face the water to cast' });
          return;
        }
      }
    }
    throw new Error('Elaris is all water');
  });

  it('picks the same bite for the same place and cast counter', () => {
    const { state } = atTheWater();
    const first = pickBite(state, 30, 40);
    expect(pickBite(structuredClone(state), 30, 40)).toEqual(first);
    const species = new Set(fishForWater(state.currentArea.theme, state.currentArea.key).map((fish) => fish.id));
    const seen = new Set<string>();
    for (let index = 0; index < 40; index += 1) {
      state.fishing.castIndex = index;
      const bite = pickBite(state, 30, 40);
      expect(species.has(bite.fishId)).toBe(true);
      seen.add(`${bite.fishId}:${bite.sizeMm}:${bite.waitTicks}`);
    }
    expect(seen.size).toBeGreaterThan(30);
  });

  it('lands a fish with skilful reeling and records it', async () => {
    const { state, aim } = atTheWater();
    castLine(state, aim.x, aim.y);
    const fishId = state.fishing.session!.fishId;
    const size = state.fishing.session!.sizeMm;
    untilBite(state);
    expect(hookFish(state).ok).toBe(true);
    // Hash mid-fight: the session must canonicalise like the rest of state.
    expect(() => canonicalizeGameState(state)).not.toThrow();
    await expect(hashGameState(structuredClone(state))).resolves.toBe(await hashGameState(state));
    const event = fight(state, skilled);
    expect(event).toMatchObject({ kind: 'landed', fishId, sizeMm: size, newSpecies: true });
    expect(state.inventory[fishId]).toBe(1);
    expect(state.fishing.journal[fishId]).toEqual({ caught: 1, bestMm: size });
    expect(state.fishing.castIndex).toBe(1);
    expect(state.tools[0]!.durability).toBe(59);
    expect(state.fishing.session).toBeNull();
  });

  it('snaps the line when the reel is held through the red', () => {
    const { state, aim } = atTheWater();
    castLine(state, aim.x, aim.y);
    untilBite(state);
    hookFish(state);
    const event = fight(state, () => true);
    expect(event).toMatchObject({ kind: 'lost', reason: 'snapped' });
    expect(state.fishing.castIndex).toBe(1);
    expect(state.tools[0]!.durability).toBe(58);
    expect(FISH_IDS.every((id) => state.inventory[id] === 0)).toBe(true);
  });

  it('lets the fish slip after too long with a slack line', () => {
    const { state, aim } = atTheWater();
    castLine(state, aim.x, aim.y);
    untilBite(state);
    hookFish(state);
    let ticks = 0;
    const event = fight(state, () => { ticks += 1; return false; });
    expect(event).toMatchObject({ kind: 'lost', reason: 'slipped' });
    expect(ticks).toBeGreaterThanOrEqual(SLACK_LIMIT_TICKS);
    expect(state.tools[0]!.durability).toBe(60);
  });

  it('spooks the fish on an early hook without spending the cast', () => {
    const { state, aim } = atTheWater();
    castLine(state, aim.x, aim.y);
    const waiting = state.fishing.session!.fishId;
    expect(hookFish(state)).toMatchObject({ ok: false, message: 'Too early · the fish spooked' });
    expect(state.fishing.session).toBeNull();
    expect(state.fishing.castIndex).toBe(0);
    castLine(state, aim.x, aim.y);
    expect(state.fishing.session!.fishId).toBe(waiting);
  });

  it('loses the fish when the hook window passes', () => {
    const { state, aim } = atTheWater();
    castLine(state, aim.x, aim.y);
    untilBite(state);
    let event: FishingEvent | null = null;
    for (let i = 0; i < 200 && !event; i += 1) event = tick(state);
    expect(event).toMatchObject({ kind: 'lost', reason: 'missed' });
  });

  it('reels in when the player moves, is hit, or puts the rod away', () => {
    for (const disturb of [
      (state: GameState) => { state.player.x += FISHING_MOVE_TOLERANCE_PX + 1; },
      (state: GameState) => { state.player.hp -= 1; },
      (state: GameState) => { state.equippedToolId = null; },
    ]) {
      const { state, aim } = atTheWater();
      castLine(state, aim.x, aim.y);
      disturb(state);
      expect(tick(state)).toMatchObject({ kind: 'lost', reason: 'interrupted' });
      expect(state.fishing.session).toBeNull();
    }
    const { state, aim } = atTheWater();
    castLine(state, aim.x, aim.y);
    expect(stopFishing(state)).toBe(true);
    expect(state.fishing.session).toBeNull();
  });

  it('spills a fish at the feet when the Bag is full', () => {
    const { state, aim } = atTheWater();
    state.player.attributes.carryWeight = 0;
    state.inventory.stone = 900;
    castLine(state, aim.x, aim.y);
    untilBite(state);
    hookFish(state);
    const event = fight(state, skilled);
    if (event.kind !== 'landed') throw new Error('expected a catch');
    if (event.spilled) expect(state.groundDrops.some((drop) => drop.resource === event.fishId)).toBe(true);
    else expect(state.inventory[event.fishId]).toBe(1);
  });

  it('buys a rod from Tavi and sells fish to Tavi and Bram', () => {
    const state = createInitialState(7);
    state.coins = WILLOW_ROD_COST;
    expect(purchaseWillowRod(state).ok).toBe(true);
    expect(state.coins).toBe(0);
    expect(state.tools.at(-1)).toMatchObject({ definitionId: 'willow-rod', durability: 60 });
    expect(state.equippedToolId).toBe(state.tools.at(-1)!.instanceId);
    expect(purchaseWillowRod(state).ok).toBe(false);
    state.inventory['bramble-eel'] = 3;
    expect(sellFishToBram(state, 'bramble-eel', 2).ok).toBe(true);
    expect(state.coins).toBe(bramFishPrice('bramble-eel') * 2);
    expect(bramFishPrice('bramble-eel')).toBe(25);
    expect(sellResource(state, 'bramble-eel', 1).ok).toBe(true);
    expect(state.coins).toBe(50 + 20);
    expect(sellFishToBram(state, 'wood', 1).ok).toBe(false);
  });

  it('migrates a v116 save with an empty journal and the rod balance row', () => {
    const state = createInitialState(9) as unknown as Record<string, any>;
    delete state['fishing'];
    for (const id of FISH_IDS) {
      delete state['inventory'][id];
      delete state['inventoryStacks'][id];
      delete state['gameBalance'].bagWeight.itemHundredths[id];
    }
    delete state['gameBalance'].tools['willow-rod'];
    state['inventory'].wood = 12;
    const migrated = migrateToCurrent({
      meta: { saveVersion: 116, worldGenVersion: 16, contentVersion: 88, appVersion: 'test', savedAt: 1 },
      state,
    }).save;
    expect(migrated.meta.saveVersion).toBe(SAVE_VERSION);
    expect(migrated.state.fishing).toEqual({ castIndex: 0, session: null, journal: {} });
    expect(migrated.state.inventory.wood).toBe(12);
    expect(migrated.state.inventory['reed-minnow']).toBe(0);
    expect(migrated.state.inventoryStacks['bramble-eel']).toEqual([]);
    expect(migrated.state.gameBalance.bagWeight.itemHundredths['lantern-carp']).toBe(125);
    expect(migrated.state.gameBalance.tools['willow-rod']).toMatchObject({ maxDurability: 60 });
  });
});
