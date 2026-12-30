import { describe, expect, it } from 'vitest';
import { TILE_SIZE, WORLD_TILES } from '../../src/config/platform';
import { townBuildingsInArea } from '../../src/content/townBuildings';
import { describeArea, enterWorldArea } from '../../src/simulation/areas';
import { createGridMovementState, stepMovement, type GridMovementState, type MoveIntent } from '../../src/simulation/commands';
import { createFlightState, FLIGHT_CEILING, FLIGHT_REST_SHARE, flyerOf, flightStaminaMax, pathToLanding, terrainClearance } from '../../src/simulation/flight';
import { giantObjectSolidAt } from '../../src/simulation/giantObjects';
import { terrainAt } from '../../src/simulation/landscape';
import { createInitialState, type GameState } from '../../src/simulation/state';

const STILL: MoveIntent = { x: 0, y: 0, slow: false, continuous: true };
const go = (x: number, y: number): MoveIntent => ({ x, y, slow: false, continuous: true });
const centre = (tile: number): number => tile * TILE_SIZE + TILE_SIZE / 2;

function rider(state: GameState): GridMovementState {
  const movement = createGridMovementState();
  movement.flight = createFlightState(state);
  return movement;
}
function run(state: GameState, movement: GridMovementState, ticks: number, intent = STILL, climb: -1 | 0 | 1 = 0): void {
  movement.flight!.climb = climb;
  for (let i = 0; i < ticks; i++) stepMovement(state, intent, 1000 / 60, movement);
}
/** A world with the player on open ground in Verdant Reach. */
function meadow(): GameState {
  const state = createInitialState(12345);
  enterWorldArea(state, 1, 0);
  state.player.x = centre(80); state.player.y = centre(87);
  return state;
}

describe('flight test', () => {
  it('takes off, stops at the ceiling, holds height and lands', () => {
    const state = meadow(), movement = rider(state);
    run(state, movement, 400, STILL, 1);
    expect(movement.flight!.flying).toBe(true);
    expect(state.player.elevation).toBe(FLIGHT_CEILING);
    run(state, movement, 60);
    expect(state.player.elevation).toBe(FLIGHT_CEILING);
    run(state, movement, 400, STILL, -1);
    expect(movement.flight!.flying).toBe(false);
    expect(state.player.elevation).toBeUndefined();
    expect(movement.grounded).toBe(true);
  });

  it('flies at its own speed and keeps its height across a border', () => {
    const state = meadow(), movement = rider(state);
    run(state, movement, 120, STILL, 1);
    const height = state.player.elevation, startX = state.player.x;
    run(state, movement, 60, go(1, 0));
    expect(Math.abs(state.player.x - startX - flyerOf('quillfinch').cruisePxPerSecond)).toBeLessThanOrEqual(1);
    state.player.x = WORLD_TILES * TILE_SIZE - 20;
    run(state, movement, 30, go(1, 0));
    expect(state.currentArea.key).toBe('2,0');
    expect(state.player.elevation).toBe(height);
    expect(movement.flight!.flying).toBe(true);
  });

  it('crosses water but never lands on it', () => {
    const state = meadow(), movement = rider(state);
    const water = findTile(state, 'deep-water');
    run(state, movement, 60, STILL, 1);
    state.player.x = centre(water.x); state.player.y = centre(water.y);
    run(state, movement, 300, STILL, -1);
    expect(movement.flight!.flying).toBe(true);
    expect(state.player.elevation).toBeGreaterThan(0);
  });

  it('is stopped by a low roof, passes over it higher up, and never lands inside', () => {
    const state = createInitialState(12345), movement = rider(state);
    const tavern = townBuildingsInArea('0,0').find((building) => building.id === 'tavern')!.footprint;
    const middle = centre(tavern.tileX + Math.floor(tavern.tilesWide / 2));
    const north = centre(tavern.tileY - 2);
    const land = (height: number): void => {
      state.player.x = middle; state.player.y = north; state.player.elevation = height; movement.flight!.flying = true;
    };
    land(5000);
    run(state, movement, 60, go(0, 1));
    expect(state.player.y).toBeLessThan(tavern.tileY * TILE_SIZE);
    land(FLIGHT_CEILING);
    run(state, movement, 30, go(0, 1));
    expect(state.player.y).toBeGreaterThan(tavern.tileY * TILE_SIZE);
    run(state, movement, 300, STILL, -1);
    expect(movement.flight!.flying).toBe(true);
    expect(state.player.elevation).toBe(8500);
  });

  it('does not take off from inside a building', () => {
    const state = createInitialState(12345), movement = rider(state);
    enterWorldArea(state, 1, 0);
    state.player.x = centre(79); state.player.y = centre(79);
    run(state, movement, 60, STILL, 1);
    expect(movement.flight!.flying).toBe(false);
  });

  it('keeps the globe rim and temple corners solid at any height', () => {
    const corner = describeArea(12345, 3, 3);
    expect(terrainClearance(12345, corner, [], WORLD_TILES - 1, WORLD_TILES - 1)).toBe(Infinity);
  });

  it('spends the bird, not the rider: eighteen seconds cruising, twelve sprinting', () => {
    const state = meadow(), movement = rider(state), player = state.player.stamina;
    run(state, movement, 1, STILL, 1);
    movement.flight!.stamina = flightStaminaMax(state, 'quillfinch');
    run(state, movement, 180);
    expect(movement.flight!.stamina).toBe(flightStaminaMax(state, 'quillfinch') * 5 / 6);
    movement.flight!.stamina = flightStaminaMax(state, 'quillfinch');
    for (let i = 0; i < 180; i++) stepMovement(state, { ...go(i % 2 ? 1 : -1, 0), sprint: true }, 1000 / 60, movement);
    expect(movement.flight!.stamina).toBe(flightStaminaMax(state, 'quillfinch') * 3 / 4);
    expect(state.player.stamina).toBe(player);
  });

  it('lends a slower Mistmoth that covers more ground', () => {
    const [finch, moth] = [flyerOf('quillfinch'), flyerOf('mistmoth')];
    expect(moth.cruisePxPerSecond).toBeLessThan(finch.cruisePxPerSecond);
    expect(moth.sprintPxPerSecond).toBeLessThan(finch.sprintPxPerSecond);
    expect(moth.cruisePxPerSecond * moth.cruiseSeconds).toBeGreaterThan(finch.cruisePxPerSecond * finch.cruiseSeconds);
    const state = meadow(), movement = createGridMovementState();
    movement.flight = createFlightState(state, 'mistmoth');
    run(state, movement, 120, STILL, 1);
    const startX = state.player.x;
    run(state, movement, 60, go(1, 0));
    expect(Math.abs(state.player.x - startX - moth.cruisePxPerSecond)).toBeLessThanOrEqual(1);
    movement.flight.stamina = flightStaminaMax(state, 'mistmoth');
    run(state, movement, 29 * 60, STILL);
    expect(movement.flight).toMatchObject({ flying: true, exhausted: false });
    run(state, movement, 60, STILL);
    expect(movement.flight.exhausted).toBe(true);
    // A Quillfinch's bond is its own.
    state.ownedCreatures.push({ speciesId: 'quillfinch', bondXp: 1000 } as GameState['ownedCreatures'][number]);
    expect(flightStaminaMax(state, 'mistmoth')).toBe(30 * 120);
  });

  it('lasts longer with a stronger bond', () => {
    const state = meadow(), loaned = flightStaminaMax(state, 'quillfinch');
    state.ownedCreatures.push({ speciesId: 'quillfinch', bondXp: 1000 } as GameState['ownedCreatures'][number]);
    expect(flightStaminaMax(state, 'quillfinch')).toBe(loaned * 1.5);
  });

  it('glides down when spent, rests on the ground, and lifts off again once rested', () => {
    const state = meadow(), movement = rider(state);
    run(state, movement, 200, STILL, 1);
    movement.flight!.stamina = 2;
    const hp = state.player.hp;
    run(state, movement, 100, STILL, 1);
    expect(movement.flight).toMatchObject({ flying: true, exhausted: true });
    expect(state.player.elevation).toBeLessThan(FLIGHT_CEILING - 5000);
    run(state, movement, 90, STILL, 1);
    expect(movement.flight).toMatchObject({ flying: false, exhausted: true });
    expect(state.player.hp).toBe(hp);
    // Down for about 40 ticks so far; a quarter takes 90.
    run(state, movement, 30, STILL, 0);
    run(state, movement, 5, STILL, 1);
    expect(movement.flight!.flying).toBe(false);
    run(state, movement, 60, STILL, 0);
    expect(movement.flight!.stamina).toBeGreaterThan(flightStaminaMax(state, 'quillfinch') * FLIGHT_REST_SHARE);
    run(state, movement, 5, STILL, 1);
    expect(movement.flight!.flying).toBe(true);
    movement.flight!.flying = false; movement.grounded = true; delete state.player.elevation;
    run(state, movement, 400);
    expect(movement.flight!.stamina).toBe(flightStaminaMax(state, 'quillfinch'));
  });

  it('spent over water, carries the rider to land whatever they steer', () => {
    const state = meadow(), movement = rider(state), water = findTile(state, 'deep-water');
    state.player.x = centre(water.x); state.player.y = centre(water.y); state.player.elevation = 5000;
    Object.assign(movement.flight!, { flying: true, stamina: 0, exhausted: true });
    for (let i = 0; i < 1800 && movement.flight!.flying; i++) run(state, movement, 1, go(1, 0), 1);
    expect(movement.flight!.flying).toBe(false);
    expect(['deep-water', 'shallow-water']).not.toContain(terrainAt(state.seed, state.currentArea, Math.floor(state.player.x / TILE_SIZE), Math.floor(state.player.y / TILE_SIZE)));
  });

  it('spent over a roof, glides off it and lands in the street', () => {
    const state = createInitialState(12345), movement = rider(state);
    for (const { id, footprint } of townBuildingsInArea('0,0')) {
      if (id === 'church' || id === 'magic-shop') continue; // Taller than the ceiling: no bird is ever above them.
      state.player.x = centre(footprint.tileX + Math.floor(footprint.tilesWide / 2)); state.player.y = centre(footprint.tileY + Math.floor(footprint.tilesHigh / 2));
      state.player.elevation = FLIGHT_CEILING;
      Object.assign(movement.flight!, { flying: true, stamina: 0, exhausted: true, landing: null });
      run(state, movement, 1200);
      expect(movement.flight!.flying).toBe(false);
      expect(state.player.elevation ?? 0).toBe(0);
    }
  });

  it('finds ground from anywhere in the open world without holding up a frame', () => {
    const state = createInitialState(12345);
    let worst = 0, stranded = 0, searched = 0;
    for (let ax = -3; ax <= 3; ax++) for (let ay = -3; ay <= 3; ay++) {
      if (Math.abs(ax) === 3 && Math.abs(ay) === 3) continue;
      enterWorldArea(state, ax, ay);
      for (const tx of [20, 60, 100, 140]) for (const ty of [20, 60, 100, 140]) {
        if (giantObjectSolidAt(state.seed, state.currentArea, tx, ty)) continue; // Inside a giant's shell.
        state.player.x = centre(tx); state.player.y = centre(ty);
        const at = performance.now(), path = pathToLanding(state);
        worst = Math.max(worst, performance.now() - at); searched++;
        if (!path.length) stranded++;
      }
    }
    expect(searched).toBeGreaterThan(600);
    expect(stranded).toBe(0);
    expect(worst).toBeLessThan(50); // About 5 ms in practice, once per landing.

  });

  it('does nothing while switched off', () => {
    const state = meadow(), movement = createGridMovementState();
    for (let i = 0; i < 60; i++) stepMovement(state, STILL, 1000 / 60, movement);
    expect(movement.flight).toBeUndefined();
    expect(state.player.elevation).toBeUndefined();
  });
});

function findTile(state: GameState, kind: string): { x: number; y: number } {
  for (const [x, y] of [[1, 0], [0, 1], [-1, 0], [0, -1], [2, 0], [-2, 0], [0, 2], [0, -2], [2, 1], [-2, -1]] as const) {
    enterWorldArea(state, x, y);
    for (let ty = 4; ty < WORLD_TILES - 4; ty++) for (let tx = 4; tx < WORLD_TILES - 4; tx++) {
      if ([-1, 0, 1].every(d => terrainAt(state.seed, state.currentArea, tx + d, ty) === kind)) return { x: tx, y: ty };
    }
  }
  throw new Error(`No ${kind}`);
}
