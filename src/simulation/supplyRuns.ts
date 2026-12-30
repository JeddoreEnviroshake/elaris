import { BAG_ITEM_LABELS, TICKS_PER_SECOND } from '../config/balance';
import { TILE_SIZE, WORLD_TILES } from '../config/platform';
import { homesteadTabOpen } from '../content/journal';
import { isRoadPosition } from '../content/roads';
import { SUPPLY_BANDS, SUPPLY_RUN_WAIT_MINUTES, supplyBand, type SupplyBand, type SupplyBandId } from '../content/supplyRuns';
import { isTownFootprintTile } from '../content/townBuildings';
import { WORLD_BOUNDS } from '../content/world';
import { describeArea } from './areas';
import { effectiveBuildingDimensions } from './buildingGeometry';
import { creditCoins } from './coins';
import { addGroundDrop, tryAddResource, type CommandResult } from './gameplayCommands';
import { terrainAtWithBuildings, terrainCapabilities } from './landscape';
import type { GameState, WorldContainerState } from './state';
import { generateAreaContainers } from './worldGeneration';

/** The run under way. Its cart becomes a real container once you reach the region. */
export interface ActiveSupplyRun {
  id: string;
  band: SupplyBandId;
  areaKey: string;
  tileX: number;
  tileY: number;
}

export interface SupplyRunsState {
  /** Lifetime carts recovered; also opens the longer routes. */
  completed: number;
  /** Which set of offers is posted. Moves on after every run, recovered or given up. */
  route: number;
  active: ActiveSupplyRun | null;
  /** First tick the current offers can be taken. */
  readyAtTick: number;
  /** Where the last cart was, so the next is somewhere else. */
  lastAreaKey: string | null;
}

export const createSupplyRuns = (): SupplyRunsState => ({ completed: 0, route: 0, active: null, readyAtTick: 0, lastAreaKey: null });

const CART_PREFIX = 'supply-run-';
export const isSupplyRunCart = (id: string): boolean => id.startsWith(CART_PREFIX);

export interface SupplyRunOffer {
  readonly band: SupplyBand;
  readonly areaKey: string;
  readonly areaName: string;
  /** Carts still to recover before this distance opens; 0 when it is open. */
  readonly lockedFor: number;
}

/** Surface regions exactly this many steps out. The four corners belong to the temples. */
const bandAreas = (ring: number): string[] => {
  const keys: string[] = [];
  for (let y = WORLD_BOUNDS.minY; y <= WORLD_BOUNDS.maxY; y++) for (let x = WORLD_BOUNDS.minX; x <= WORLD_BOUNDS.maxX; x++) {
    if (Math.max(Math.abs(x), Math.abs(y)) !== ring || (Math.abs(x) === 3 && Math.abs(y) === 3)) continue;
    keys.push(`${x},${y}`);
  }
  return keys;
};

function hashKey(key: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < key.length; index++) hash = Math.imul(hash ^ key.charCodeAt(index), 0x01000193) >>> 0;
  return hash;
}

/** Pure in the seed and route, so the same carts stay posted until one is taken. */
export function supplyRunOffers(state: GameState): SupplyRunOffer[] {
  const { route, lastAreaKey, completed } = state.supplyRuns;
  return SUPPLY_BANDS.map((band) => {
    const areas = bandAreas(band.ring).filter((key) => key !== lastAreaKey);
    const areaKey = areas[hashKey(`${state.seed >>> 0}|${route}|${band.id}`) % areas.length]!;
    const [x, y] = areaKey.split(',').map(Number) as [number, number];
    return { band, areaKey, areaName: describeArea(state.seed, x, y).name, lockedFor: Math.max(0, band.unlockAt - completed) };
  });
}

export const supplyRunWaitTicks = (state: GameState): number => Math.max(0, state.supplyRuns.readyAtTick - state.tick);

export function supplyCargoText(band: SupplyBand): string {
  return [...band.cargo.map(([id, amount]) => `${amount} ${BAG_ITEM_LABELS[id]}`), `${band.coins} coins`].join(' · ');
}

/** Of the spots loot may stand on, the one nearest a road: a cart was lost travelling, and roads are always walkable. */
function cartTile(state: GameState, areaKey: string): { tileX: number; tileY: number } | null {
  const [x, y] = areaKey.split(',').map(Number) as [number, number];
  const area = describeArea(state.seed, x, y);
  const spots = generateAreaContainers((area.seed ^ Math.imul(state.supplyRuns.route + 1, 0x9e37_79b9)) >>> 0, 'cart', true, area, state.seed, areaKey, 24, 'supply-cache')
    .map((spot) => ({ tileX: Math.floor(spot.x / TILE_SIZE), tileY: Math.floor(spot.y / TILE_SIZE) }));
  for (const clearance of [1, 3, 6, 12, 24]) {
    const near = spots.find((spot) => isRoadPosition(areaKey, spot.tileX + .5, spot.tileY + .5, clearance));
    if (near) return near;
  }
  return spots[0] ?? null;
}

export function acceptSupplyRun(state: GameState, bandId: SupplyBandId): CommandResult {
  const runs = state.supplyRuns;
  if (!homesteadTabOpen(state, 'supply-run')) return { ok: false, message: 'Recover the lost supply cart first' };
  if (runs.active) return { ok: false, message: 'You are already looking for a cart' };
  if (supplyRunWaitTicks(state) > 0) return { ok: false, message: 'No word of new carts yet' };
  const offer = supplyRunOffers(state).find((candidate) => candidate.band.id === bandId);
  if (!offer) return { ok: false, message: 'That cart is no longer posted' };
  if (offer.lockedFor > 0) return { ok: false, message: `Recover ${offer.lockedFor} more ${offer.lockedFor === 1 ? 'cart' : 'carts'} to open this route` };
  const tile = cartTile(state, offer.areaKey);
  if (!tile) return { ok: false, message: 'No word of where that cart lies. Try another.' };
  runs.active = { id: `${CART_PREFIX}${runs.route}`, band: bandId, areaKey: offer.areaKey, ...tile };
  advanceSupplyRun(state);
  return { ok: true, message: `Supply run: find the cart in ${offer.areaName} (region ${offer.areaKey}), X ${tile.tileX}, Y ${tile.tileY}` };
}

function finishRun(state: GameState): void {
  const runs = state.supplyRuns;
  runs.lastAreaKey = runs.active!.areaKey;
  runs.active = null;
  runs.route += 1;
  runs.readyAtTick = state.tick + SUPPLY_RUN_WAIT_MINUTES * 60 * TICKS_PER_SECOND;
}

/** A way out of a run you no longer want. The same wait applies, so it never fishes for a closer cart. */
export function abandonSupplyRun(state: GameState): CommandResult {
  const active = state.supplyRuns.active;
  if (!active) return { ok: false, message: 'No supply run to give up' };
  state.containers = state.containers.filter((container) => container.id !== active.id);
  finishRun(state);
  return { ok: true, message: `Supply run given up. Word of new carts in ${SUPPLY_RUN_WAIT_MINUTES} minutes.` };
}

function freeTileNear(state: GameState, tileX: number, tileY: number): { tileX: number; tileY: number } {
  const clear = (x: number, y: number) => x > 1 && y > 1 && x < WORLD_TILES - 2 && y < WORLD_TILES - 2
    && terrainCapabilities(terrainAtWithBuildings(state.seed, state.currentArea, state.buildings, x, y)).walkable
    && !isTownFootprintTile(x, y, state.currentArea.key)
    && !state.buildings.some((building) => {
      const size = effectiveBuildingDimensions(building);
      return x >= building.tileX && x < building.tileX + size.tilesWide && y >= building.tileY && y < building.tileY + size.tilesHigh;
    })
    && !state.resourceNodes.some((node) => node.hp > 0 && Math.floor(node.x / TILE_SIZE) === x && Math.floor(node.y / TILE_SIZE) === y);
  for (let radius = 0; radius <= 12; radius++) for (let dy = -radius; dy <= radius; dy++) for (let dx = -radius; dx <= radius; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) === radius && clear(tileX + dx, tileY + dy)) return { tileX: tileX + dx, tileY: tileY + dy };
  }
  return { tileX, tileY };
}

/**
 * Stand the cart up once its region is loaded, and clear an older, emptied one
 * so they never pile up. Runs every tick: a few string checks unless there is
 * something to do.
 */
export function advanceSupplyRun(state: GameState): boolean {
  const active = state.supplyRuns.active;
  const here = active !== null && active.areaKey === state.currentArea.key;
  let standing = false, stale = false;
  for (const container of state.containers) {
    if (!isSupplyRunCart(container.id)) continue;
    if (active && container.id === active.id) standing = true;
    // The cart just emptied stays until the next run begins; one given up from another region goes at once.
    else if (active || !container.opened) stale = true;
  }
  if (stale) state.containers = state.containers.filter((container) => !isSupplyRunCart(container.id)
    || (active ? container.id === active.id : container.opened));
  if (!here || standing) return stale;
  const tile = freeTileNear(state, active.tileX, active.tileY);
  active.tileX = tile.tileX; active.tileY = tile.tileY;
  state.containers.push({
    id: active.id, kind: 'supply-cache', opened: false,
    x: tile.tileX * TILE_SIZE + TILE_SIZE / 2, y: tile.tileY * TILE_SIZE + TILE_SIZE / 2,
  });
  return true;
}

/** Opening the cart is the payout. What the bag cannot hold lands beside it. */
export function recoverSupplyRunCart(state: GameState, container: WorldContainerState): CommandResult {
  const active = state.supplyRuns.active;
  if (!active || active.id !== container.id) { container.opened = true; return { ok: false, message: 'This cart is already empty' }; }
  const band = supplyBand(active.band);
  let spilled = false;
  for (const [id, amount] of band.cargo) if (!tryAddResource(state, id, amount)) {
    addGroundDrop(state, id, amount, container.x, container.y); spilled = true;
  }
  creditCoins(state, band.coins, 'Supply cart recovered');
  container.opened = true;
  state.supplyRuns.completed += 1;
  finishRun(state);
  return { ok: true, targetId: container.id, message: `Cart recovered · ${supplyCargoText(band)}${spilled ? ' · some is on the ground, your bag is full' : ''}` };
}
