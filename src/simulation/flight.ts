import { TILE_SIZE, WORLD_TILES } from '../config/platform';
import { dungeonForInstance } from '../content/dungeons';
import { townBuildingsInArea } from '../content/townBuildings';
import { townFenceBlocksWorldMove } from '../content/townDefences';
import { creatureBondLevel } from '../content/companionAbilities';
import { creatureDefinition, type CreatureDefinition } from '../content/creatures';
import { isWithinWorldBounds } from '../content/world';
import { isBagOverburdened, isBagOverweight } from './bagWeight';
import { elarisProtectionHolds } from './elarisFall';
import { giantObjectSolidAt } from './giantObjects';
import { terrainAllows, terrainAtWithBuildings } from './landscape';
import { MOUNT_TOP_SPEED_PX_PER_S } from './mounts';
import type { BuildingState, GameState, SpeciesId } from './state';
import { isTownPositionBlocked } from './town';
import { BODY_HEIGHT, floorAt, surfacesAt, type VerticalIndex } from './verticalMovement';

/**
 * Flight test: a loaned Quillfinch or Mistmoth, switched on from Admin or `?flight=1`.
 * It lives in the transient movement state, never in the save, so trying it
 * changes nothing but where the player stands. Heights are milliblocks above
 * the local ground, like every other elevation here.
 */
export const FLYERS = ['quillfinch', 'mistmoth'] as const satisfies readonly SpeciesId[];
export type FlyerId = (typeof FLYERS)[number];
export const flyerOf = (species: FlyerId): NonNullable<CreatureDefinition['flight']> => creatureDefinition(species).flight!;

export interface FlightState {
  species: FlyerId;
  flying: boolean;
  climb: -1 | 0 | 1;
  /** The bird's own stamina, in the units below. */
  stamina: number;
  /** Ran dry: it lands, and won't lift off until rested past FLIGHT_REST_SHARE. */
  exhausted: boolean;
  /** Tiles to the nearest ground it can land on, once it has taken over the steering. */
  landing: LandingTile[] | null;
  /** Where the last tick left it: not having moved means something is in the way. */
  lastX?: number;
  lastY?: number;
}
export interface LandingTile { x: number; y: number }

export const createFlightState = (state: GameState, species: FlyerId = 'quillfinch'): FlightState =>
  ({ species, flying: false, climb: 0, stamina: flightStaminaMax(state, species), exhausted: false, landing: null });

/** Sprinting tires it half as fast again, and a second's rest buys three of cruising. */
const CRUISE_COST_PER_TICK = 2;
const SPRINT_COST_PER_TICK = 3;
const REST_PER_TICK = 6;
export const FLIGHT_LOW_SHARE = .2;
export const FLIGHT_REST_SHARE = .25;

/** Each bond level past the first adds a tenth. The player's own creature lends its bond; a loaned one has none. */
export function flightStaminaMax(state: GameState, species: FlyerId): number {
  let bond = 1;
  for (const creature of state.ownedCreatures) if (creature.speciesId === species) bond = Math.max(bond, creatureBondLevel(creature));
  const base = flyerOf(species).cruiseSeconds * 60 * CRUISE_COST_PER_TICK;
  return base + (bond - 1) * base / 10;
}

/** Flying spends the bird's stamina, hovering included; only standing on the ground gives it back. */
export function advanceFlightStamina(state: GameState, flight: FlightState, sprinting: boolean, grounded: boolean): void {
  const max = flightStaminaMax(state, flight.species);
  if (flight.flying) flight.stamina = Math.max(0, flight.stamina - (sprinting ? SPRINT_COST_PER_TICK : CRUISE_COST_PER_TICK));
  else if (grounded) flight.stamina += REST_PER_TICK;
  flight.stamina = Math.min(max, flight.stamina);
  if (flight.flying && flight.stamina === 0) flight.exhausted = true;
  else if (flight.stamina >= max * FLIGHT_REST_SHARE) flight.exhausted = false;
  if (!flight.flying) flight.landing = null;
}

/** The tallest tree is 7 blocks, so this clears the woods and not much else. */
export const FLIGHT_CEILING = 9000;
/** Room above a cliff or roof that is itself near the ceiling. */
const CEILING_OVER_SURFACE = 2500;
/** 3.6 blocks a second, up or down. */
const CLIMB_PER_TICK = 60;
const WATER_CLEARANCE = 600;
const ROCK_CLEARANCE = 2000;
const TOWN_FIXTURE_CLEARANCE = 4000;
const TOWN_FENCE_CLEARANCE = 3000;
const ROOF_CLEARANCE = 8500;
/** Roofs taller than the flight ceiling: flown around, not over. */
const TALL_ROOFS: ReadonlySet<string> = new Set(['church', 'magic-shop']);
const BOX_HALF = 5;

export function flightSpeed(state: GameState, species: FlyerId, sprinting: boolean): number {
  const { cruisePxPerSecond, sprintPxPerSecond } = flyerOf(species);
  return Math.min(MOUNT_TOP_SPEED_PX_PER_S, sprinting ? sprintPxPerSecond : cruisePxPerSecond) * (isBagOverweight(state) ? .5 : 1);
}

/** Open sky only: no temples, vaults, boats, or bags too heavy to lift. */
export function flightAllowed(state: GameState): boolean {
  return !state.pendingRespawn && state.player.hp > 0 && !state.templeInstance
    && !dungeonForInstance(state.currentArea.key) && isWithinWorldBounds(state.currentArea.x, state.currentArea.y)
    && (state.player.traversalMode ?? 'foot') === 'foot' && !isBagOverburdened(state);
}

/** How high feet must be to pass over a tile's terrain; Infinity is solid at any height. */
export function terrainClearance(seed: number, area: GameState['currentArea'], buildings: readonly BuildingState[], tileX: number, tileY: number): number {
  if (terrainAtWithBuildings(seed, area, buildings, tileX, tileY) !== 'rock-wall') return 0;
  // The corner areas hold the temples and the globe's glass, which share this terrain and have no height of their own.
  const outerCorner = Math.abs(area.x) === 3 && Math.abs(area.y) === 3;
  return outerCorner || giantObjectSolidAt(seed, area, tileX, tileY) ? Infinity : ROCK_CLEARANCE;
}

function townClearance(state: GameState, x: number, y: number): number {
  const tileX = x / TILE_SIZE, tileY = y / TILE_SIZE;
  for (const building of townBuildingsInArea(state.currentArea.key)) {
    const { footprint } = building;
    if (tileX < footprint.tileX || tileY < footprint.tileY
      || tileX >= footprint.tileX + footprint.tilesWide || tileY >= footprint.tileY + footprint.tilesHigh) continue;
    return TALL_ROOFS.has(building.id) ? Infinity : ROOF_CLEARANCE;
  }
  return isTownPositionBlocked(state, x, y) ? TOWN_FIXTURE_CLEARANCE : 0;
}

function clearanceAt(state: GameState, x: number, y: number): number {
  let clearance = townClearance(state, x, y);
  for (const cornerX of [x - BOX_HALF, x + BOX_HALF - 1]) for (const cornerY of [y - BOX_HALF, y + BOX_HALF - 1]) {
    clearance = Math.max(clearance, terrainClearance(state.seed, state.currentArea, state.buildings,
      Math.floor(cornerX / TILE_SIZE), Math.floor(cornerY / TILE_SIZE)));
  }
  return clearance;
}

/** Terrain and town checks for one airborne pixel. Player buildings and cliffs already compare heights. */
export function flightStepBlocked(state: GameState, fromX: number, fromY: number, toX: number, toY: number, feet: number): boolean {
  if (feet < TOWN_FENCE_CLEARANCE && state.currentArea.key === '0,0' && elarisProtectionHolds(state, 'walls')
    && townFenceBlocksWorldMove(fromX, fromY, toX, toY)) return true;
  const clearance = clearanceAt(state, toX, toY);
  // Already inside something too tall (a teleport, a reload): any step that is no worse is allowed.
  return clearance > feet && clearance > clearanceAt(state, fromX, fromY);
}

/** Not from inside a town building: the bird would carry its rider up through the roof. */
export function canTakeOff(state: GameState): boolean {
  return clearanceAt(state, state.player.x, state.player.y) <= (state.player.elevation ?? 0);
}

function landableAt(state: GameState, x: number, y: number): boolean {
  return clearanceAt(state, x, y) === 0 && terrainAllows(terrainAtWithBuildings(state.seed, state.currentArea, state.buildings,
    Math.floor(x / TILE_SIZE), Math.floor(y / TILE_SIZE)), 'foot');
}

/** The way to the nearest open ground in this area, around whatever is too tall to fly over; empty if there is none. */
export function pathToLanding(state: GameState): LandingTile[] {
  const middle = (tile: number): number => tile * TILE_SIZE + TILE_SIZE / 2;
  const start = Math.floor(state.player.y / TILE_SIZE) * WORLD_TILES + Math.floor(state.player.x / TILE_SIZE);
  const from = new Int32Array(WORLD_TILES * WORLD_TILES).fill(-1), queue = [start];
  from[start] = start;
  for (let next = 0; next < queue.length; next++) {
    const tile = queue[next]!, x = tile % WORLD_TILES, y = Math.floor(tile / WORLD_TILES);
    if (tile !== start && landableAt(state, middle(x), middle(y))) {
      const path: LandingTile[] = [];
      for (let at = tile; at !== start; at = from[at]!) path.unshift({ x: at % WORLD_TILES, y: Math.floor(at / WORLD_TILES) });
      return path;
    }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const toX = x + dx, toY = y + dy, to = toY * WORLD_TILES + toX;
      if (toX < 0 || toY < 0 || toX >= WORLD_TILES || toY >= WORLD_TILES || from[to] !== -1
        || clearanceAt(state, middle(toX), middle(toY)) > FLIGHT_CEILING) continue;
      from[to] = tile; queue.push(to);
    }
  }
  return [];
}

/**
 * An exhausted bird that can sink no further, over water or a roof, takes the
 * steering and carries its rider to the nearest open ground. It keeps it until
 * it touches down, so a spent bird can't be skimmed along a shoreline forever.
 */
export function landingHeading(state: GameState, flight: FlightState): { x: number; y: number } | null {
  const path = flight.landing;
  if (!flight.flying || !path) return null;
  while (path.length) {
    const x = path[0]!.x * TILE_SIZE + TILE_SIZE / 2 - state.player.x, y = path[0]!.y * TILE_SIZE + TILE_SIZE / 2 - state.player.y;
    if (Math.max(Math.abs(x), Math.abs(y)) > 3) return { x, y };
    path.shift();
  }
  return { x: 0, y: 0 };
}

/** Rise, sink, hold height or touch down for one tick. Returns the new height. */
export function advanceFlight(state: GameState, flight: FlightState, index: VerticalIndex): number {
  const { x, y } = state.player;
  const feet = state.player.elevation ?? 0;
  const floor = floorAt(index, x, y, feet).top;
  const clearance = clearanceAt(state, x, y);
  const overLand = terrainAllows(terrainAtWithBuildings(state.seed, state.currentArea, state.buildings,
    Math.floor(x / TILE_SIZE), Math.floor(y / TILE_SIZE)), 'foot');
  const canLand = clearance <= floor && (floor > 0 || overLand);
  const lowest = canLand ? floor : Math.max(floor, Number.isFinite(clearance) ? clearance : 0, WATER_CLEARANCE);
  const highest = Math.max(FLIGHT_CEILING, floor + CEILING_OVER_SURFACE);

  if (flight.exhausted && !canLand && feet <= lowest && !flight.landing) {
    const path = pathToLanding(state);
    // Nothing in reach (never seen in the real world): the rider keeps steering.
    if (path.length) flight.landing = path;
  }
  // On its way to open ground it holds height, rising when something stops it.
  const stalled = flight.landing?.length && flight.lastX === x && flight.lastY === y;
  flight.lastX = x; flight.lastY = y;
  const climb = !flight.exhausted ? flight.climb : canLand || !flight.landing?.length ? -1 : stalled ? 1 : 0;
  if (stalled && feet >= highest) {
    // Something no height clears, a player's tower say: a second wind, so the rider can steer out.
    flight.stamina = Math.round(flightStaminaMax(state, flight.species) * FLIGHT_LOW_SHARE);
    flight.exhausted = false; flight.landing = null;
  }
  let next = feet + climb * CLIMB_PER_TICK;
  // Past the edge of a high cliff the ceiling drops away: ease down to it.
  if (next > highest) next = Math.max(highest, feet - CLIMB_PER_TICK);
  if (next < lowest) next = Math.min(lowest, feet + CLIMB_PER_TICK);
  if (next > feet) for (const hit of surfacesAt(index, x, y)) {
    if (hit.bottom > 0 && feet + BODY_HEIGHT <= hit.bottom) next = Math.min(next, hit.bottom - BODY_HEIGHT);
  }
  if (canLand && climb <= 0 && next <= floor) flight.flying = false;
  return Math.max(0, next);
}
