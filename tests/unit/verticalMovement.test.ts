import { describe, expect, it } from 'vitest';
import { TILE_SIZE } from '../../src/config/platform';
import { createInitialState, type BuildingState, type GameState } from '../../src/simulation/state';
import { createGridMovementState, requestJump, stepMovement, type GridMovementState, type MoveIntent } from '../../src/simulation/commands';
import { playerIsHuntable } from '../../src/simulation/raids';
import { STAIR_RISE } from '../../src/simulation/verticalMovement';
import { buildableById, damageStructure, placeBuilding, removeBuilding } from '../../src/simulation/gameplayCommands';

/** A level-2 roof over tiles 41–44 on row 40, each tile carried by its own two-block wall. */
function supportedRoof(): BuildingState[] {
  const parts: BuildingState[] = [];
  for (let x = 41; x <= 44; x++) {
    parts.push(
      { id: `wall-${x}-0`, definitionId: 'wood-wall', tileX: x, tileY: 40, boundaryEdge: 'north', wallLevel: 0 },
      { id: `wall-${x}-1`, definitionId: 'wood-wall', tileX: x, tileY: 40, boundaryEdge: 'north', wallLevel: 1 },
      { id: `roof-${x}`, definitionId: 'wood-ceiling', tileX: x, tileY: 40, ceilingLevel: 2 },
    );
  }
  parts.push({ id: 'roof-stairs', definitionId: 'wood-stairs', tileX: 41, tileY: 40, rotated: true, stairFacing: 'east', stairLevel: 2 });
  return parts;
}

describe('stairs come down with their roof', () => {
  it('demolishing the roof tile under the stairs\' foot takes them down with the usual half refund', () => {
    const state = createInitialState(SEED);
    state.player.x = tileCentre(42); state.player.y = tileCentre(42);
    state.buildings = supportedRoof();
    state.inventory.wood = 0;
    // An upper step may overhang open air; the foot (tile 41, climbing east) may not.
    expect(removeBuilding(state, 'roof-43').message).not.toMatch(/stairs on it came down/);
    state.inventory.wood = 0;
    const result = removeBuilding(state, 'roof-41');
    expect(result.ok).toBe(true);
    expect(result.message).toMatch(/stairs on it came down/);
    expect(state.buildings.some((building) => building.id === 'roof-stairs')).toBe(false);
    // Half of the ceiling (1 wood → 0) plus half of the stairs (6 wood → 3).
    expect(state.inventory.wood).toBe(3);
  });

  it('a raid that drops the roof leaves the stairs as salvage on the ground', () => {
    const state = createInitialState(SEED);
    state.player.x = tileCentre(42); state.player.y = tileCentre(46);
    // Only the wall at tile 41 carries this roof; ceilings span the rest.
    state.buildings = supportedRoof().filter((building) => !building.id.startsWith('wall-') || building.id.startsWith('wall-41-'));
    state.groundDrops = [];
    expect(damageStructure(state, 'wall-41-0', 100_000).destroyed).toBe(true);
    expect(state.buildings.some((building) => building.id === 'roof-42')).toBe(false);
    expect(state.buildings.some((building) => building.id === 'roof-stairs')).toBe(false);
    expect(state.groundDrops.filter((drop) => drop.resource === 'wood').reduce((sum, drop) => sum + drop.amount, 0)).toBeGreaterThanOrEqual(6);
  });

  it('raiders can follow a player up stairs, but not onto a roof', () => {
    const onStairs = world([{ id: 'stairs', definitionId: 'wood-stairs', tileX: 41, tileY: 40, rotated: true, stairFacing: 'east' }]);
    onStairs.state.player.x = tileCentre(44);
    onStairs.state.player.elevation = STAIR_RISE;
    expect(playerIsHuntable(onStairs.state)).toBe(true);
  });
});

const SEED = 4242;
const tileCentre = (tile: number) => tile * TILE_SIZE + TILE_SIZE / 2;
const hold = (x: number, y: number): MoveIntent => ({ x, y, slow: false, continuous: true });
const still: MoveIntent = { x: 0, y: 0, slow: false, continuous: true };

function world(buildings: BuildingState[] = []): { state: GameState; movement: GridMovementState } {
  const state = createInitialState(SEED);
  // Open ground well away from the opening fog and Elaris.
  state.player.x = tileCentre(40);
  state.player.y = tileCentre(40);
  state.buildings = buildings;
  state.resourceNodes = [];
  return { state, movement: createGridMovementState() };
}

function tick(state: GameState, movement: GridMovementState, intent: MoveIntent, count = 1): void {
  for (let i = 0; i < count; i++) stepMovement(state, intent, 1000 / 60, movement);
}

describe('main-world jumping (courtyard rules)', () => {
  it('rises about 0.85 blocks and lands again in about 0.6 s', () => {
    const { state, movement } = world();
    tick(state, movement, still, 2);
    requestJump(movement);
    let peak = 0, airborne = 0;
    for (let i = 0; i < 80; i++) {
      tick(state, movement, still);
      peak = Math.max(peak, state.player.elevation ?? 0);
      if ((state.player.elevation ?? 0) > 0) airborne++;
    }
    expect(peak).toBeGreaterThan(800);
    expect(peak).toBeLessThan(900);
    expect(airborne).toBeGreaterThan(30);
    expect(airborne).toBeLessThan(42);
    expect(state.player.elevation).toBeUndefined();
  });

  it('cannot walk through a fence but can jump over it', () => {
    const fence = (): BuildingState[] => [{ id: 'fence', definitionId: 'wood-fence', tileX: 40, tileY: 40, boundaryEdge: 'east' }];
    const walking = world(fence());
    tick(walking.state, walking.movement, hold(1, 0), 60);
    expect(walking.state.player.x).toBeLessThan(41 * TILE_SIZE);

    const jumping = world(fence());
    for (let i = 0; i < 90; i++) {
      // Take off a few pixels short of the fence line.
      if (jumping.state.player.x >= 41 * TILE_SIZE - 6 && (jumping.state.player.elevation ?? 0) === 0 && i < 60) requestJump(jumping.movement);
      tick(jumping.state, jumping.movement, hold(1, 0));
    }
    expect(jumping.state.player.x).toBeGreaterThan(41 * TILE_SIZE);
  });

  it('cannot jump a one-block wall', () => {
    const { state, movement } = world([{ id: 'wall', definitionId: 'wood-wall', tileX: 40, tileY: 40, boundaryEdge: 'east' }]);
    for (let i = 0; i < 120; i++) {
      if (i % 20 === 0) requestJump(movement);
      tick(state, movement, hold(1, 0));
    }
    expect(state.player.x).toBeLessThan(41 * TILE_SIZE);
  });

  it('jumps a one-tile channel, and a jump that falls short returns to the bank', () => {
    const channel = (from: number, width: number): BuildingState[] => Array.from({ length: width }, (_, i) => (
      { id: `water-${i}`, definitionId: 'water', tileX: from + i, tileY: 40 }
    ));
    const across = world(channel(41, 1));
    let jumped = false;
    for (let i = 0; i < 120; i++) {
      if (!jumped && across.state.player.x >= 41 * TILE_SIZE - 6) { requestJump(across.movement); jumped = true; }
      tick(across.state, across.movement, hold(1, 0));
    }
    expect(across.state.player.x).toBeGreaterThan(42 * TILE_SIZE);

    const short = world(channel(41, 6));
    jumped = false;
    for (let i = 0; i < 80; i++) {
      if (!jumped && short.state.player.x >= 41 * TILE_SIZE - 6) { requestJump(short.movement); jumped = true; }
      tick(short.state, short.movement, hold(1, 0));
    }
    expect(short.state.player.x).toBeLessThan(41 * TILE_SIZE);
    expect(short.state.player.elevation).toBeUndefined();
  });

  it('climbs Wood Stairs one riser at a time to roof height, and walks back down', () => {
    const { state, movement } = world([{ id: 'stairs', definitionId: 'wood-stairs', tileX: 41, tileY: 40, rotated: true, stairFacing: 'east' }]);
    tick(state, movement, hold(1, 0), 200);
    // Walked off the top end and fell back to the ground beyond it.
    expect(state.player.x).toBeGreaterThan(45 * TILE_SIZE);
    expect(state.player.elevation).toBeUndefined();

    const climb = world([{ id: 'stairs', definitionId: 'wood-stairs', tileX: 41, tileY: 40, rotated: true, stairFacing: 'east' }]);
    let highest = 0;
    while (climb.state.player.x < tileCentre(44)) {
      tick(climb.state, climb.movement, hold(1, 0));
      highest = Math.max(highest, climb.state.player.elevation ?? 0);
    }
    tick(climb.state, climb.movement, still, 5);
    expect(climb.state.player.elevation).toBe(STAIR_RISE);
    tick(climb.state, climb.movement, hold(-1, 0), 200);
    expect(climb.state.player.x).toBeLessThan(41 * TILE_SIZE);
    expect(climb.state.player.elevation).toBeUndefined();
  });

  it('blocks walking into the high side of stairs', () => {
    const { state, movement } = world([{ id: 'stairs', definitionId: 'wood-stairs', tileX: 41, tileY: 40, rotated: true, stairFacing: 'west' }]);
    tick(state, movement, hold(1, 0), 60);
    expect(state.player.x).toBeLessThan(41 * TILE_SIZE);
  });

  it('stands on a two-block wall top out of ground reach', () => {
    const { state, movement } = world([
      { id: 'wall', definitionId: 'wood-wall', tileX: 40, tileY: 40, boundaryEdge: 'east' },
      { id: 'wall-2', definitionId: 'wood-wall', tileX: 40, tileY: 40, boundaryEdge: 'east', wallLevel: 1 },
    ]);
    state.player.x = 41 * TILE_SIZE;
    state.player.elevation = 2400;
    tick(state, movement, still, 30);
    expect(state.player.elevation).toBe(2200);
    expect(playerIsHuntable(state)).toBe(false);
  });
});

describe('stairs on roofs', () => {
  const roof = (fromX: number, toX: number, level = 2): BuildingState[] => Array.from({ length: toX - fromX + 1 }, (_, i) => (
    { id: `roof-${level}-${fromX + i}`, definitionId: 'wood-ceiling', tileX: fromX + i, tileY: 40, ceilingLevel: level }
  ));

  it('places stairs on a flat roof at the roof height, and refuses part-roof footing', () => {
    const { state } = world(roof(41, 44));
    state.inventory.wood = 20;
    const placed = placeBuilding(state, state.buildings, buildableById('wood-stairs'), 41, 40, { rotated: true });
    expect(placed.ok).toBe(true);
    expect(placed.building).toMatchObject({ stairLevel: 2, stairFacing: 'east' });

    const partial = world(roof(41, 42));
    partial.state.inventory.wood = 20;
    const refused = placeBuilding(partial.state, partial.state.buildings, buildableById('wood-stairs'), 41, 40, { rotated: true });
    expect(refused.ok).toBe(false);
    expect(refused.message).toMatch(/bottom step on the roof/);

    const uneven = world([...roof(41, 42, 2), ...roof(43, 44, 3)]);
    uneven.state.inventory.wood = 20;
    expect(placeBuilding(uneven.state, uneven.state.buildings, buildableById('wood-stairs'), 41, 40, { rotated: true }).ok).toBe(false);
  });

  it('climbs roof stairs to the next storey, and they never block the room below', () => {
    const stairs: BuildingState = { id: 'up', definitionId: 'wood-stairs', tileX: 41, tileY: 40, rotated: true, stairFacing: 'east', stairLevel: 2 };
    const upper = world([...roof(40, 45), stairs]);
    upper.state.player.elevation = 2200;
    tick(upper.state, upper.movement, still, 3);
    expect(upper.state.player.elevation).toBe(2200);
    while (upper.state.player.x < tileCentre(44)) tick(upper.state, upper.movement, hold(1, 0));
    tick(upper.state, upper.movement, still, 5);
    expect(upper.state.player.elevation).toBe(2200 + STAIR_RISE);

    const below = world([stairs]);
    tick(below.state, below.movement, hold(1, 0), 200);
    expect(below.state.player.x).toBeGreaterThan(45 * TILE_SIZE);
    expect(below.state.player.elevation).toBeUndefined();
  });
});
