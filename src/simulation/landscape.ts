import { TILE_SIZE, WORLD_TILES } from '../config/platform';
import { EMPTY_BASIN, FROSTMERE, basinTerrain } from '../content/frostmere';
import { authoredWorldAreaByKey } from '../content/world';
import { townPrecinctForArea } from '../content/townBuildings';
import { isRegionalLandmarkTileClear } from '../content/regions';
import { elarisAuthoredWaterAt, elarisUnderlyingWaterAt, isElarisWaterTempleReservedTile } from '../content/elarisWaters';
import { isRoadTile } from '../content/roads';
import { ELARIS_WEST_ENTRANCE, ELARIS_EAST_FENCE_X } from '../content/townDefences';
import { coordinateHash } from './biomes';
import { isBeyondGlobeRim } from '../content/snowGlobe';
import { templeTerrainAt } from './templeTerrain';
import { earthExteriorSolidTile } from '../content/earthTempleExterior';
import { giantObjectSolidAt } from './giantObjects';
import { isSilverfallReserved, silverfallTerrainAt } from '../content/silverfall';
import { dungeonFloorAt, dungeonForInstance, isDungeonApproach } from '../content/dungeons';
import { geographyInfluence, geographyRiver, geographyWaterDistance } from '../content/worldGeography';
import { wildernessReserved } from '../content/wildernessLandforms';
import { isStillwaterCausewayArea, isStillwaterDeckTile, stillwaterBankDistance } from '../content/stillwaterCauseway';
import type { AreaDescriptor, AreaThemeId, BuildingState, Facing, TraversalMode } from './state';

export type TerrainKind = 'ground' | 'shallow-water' | 'deep-water' | 'bridge' | 'rock-wall';

export interface TerrainCapabilities {
  readonly walkable: boolean;
  readonly boatable: boolean;
  readonly buildable: boolean;
  readonly spawnable: boolean;
}

export interface LandscapeContext {
  readonly verdantMill?: Exclude<AreaDescriptor['verdantMill'], undefined>;
  readonly key?: string;
  readonly x: number;
  readonly y: number;
  readonly theme: AreaThemeId;
  readonly landClearingTiles?: readonly string[];
}

const CAPABILITIES: Readonly<Record<TerrainKind, TerrainCapabilities>> = {
  ground: { walkable: true, boatable: false, buildable: true, spawnable: true },
  bridge: { walkable: true, boatable: false, buildable: false, spawnable: false },
  'shallow-water': { walkable: false, boatable: true, buildable: false, spawnable: false },
  'deep-water': { walkable: false, boatable: true, buildable: false, spawnable: false },
  'rock-wall': { walkable: false, boatable: false, buildable: false, spawnable: false },
};
const clearingCache = new WeakMap<readonly string[], ReadonlySet<string>>();

/** Convert a region-local tile to the one global tile plane used by every feature. */
export function globalTile(areaCoordinate: number, localTile: number): number {
  return areaCoordinate * WORLD_TILES + localTile;
}

export function terrainCapabilities(kind: TerrainKind): TerrainCapabilities {
  return CAPABILITIES[kind];
}

export function terrainAllows(kind: TerrainKind, mode: TraversalMode): boolean {
  const capabilities = terrainCapabilities(kind);
  return mode === 'boat' ? capabilities.boatable : capabilities.walkable;
}

/**
 * Deterministic terrain classification in global coordinates. Rivers and lake
 * polygons are therefore identical at opposite region borders regardless of
 * which region is generated first.
 */
export function terrainAt(
  worldSeed: number,
  area: LandscapeContext,
  tileX: number,
  tileY: number,
): TerrainKind {
  if (tileX < 0 || tileY < 0 || tileX >= WORLD_TILES || tileY >= WORLD_TILES
    || !Number.isInteger(tileX) || !Number.isInteger(tileY)) return computeTerrainAt(worldSeed, area, tileX, tileY);
  const grid = terrainGrid(worldSeed, area);
  const index = tileY * WORLD_TILES + tileX;
  const cached = grid[index]!;
  if (cached !== UNKNOWN_TERRAIN) return TERRAIN_KINDS[cached]!;
  const kind = computeTerrainAt(worldSeed, area, tileX, tileY);
  grid[index] = TERRAIN_KINDS.indexOf(kind);
  return kind;
}

/*
 * terrainAt is a pure function of (seed, region, saved clearings), but each
 * call walks river noise, road splines and the Elaris water outline. Raider
 * pathfinding asks it thousands of times a tick during a raid, which is what
 * made a big base's night run at single-digit fps on a phone. Answers are
 * memoised per region in a lazily filled tile grid. A clearing list is replaced,
 * never edited in place (clearingSet relies on the same), so its identity is
 * part of the key.
 */
const TERRAIN_KINDS: readonly TerrainKind[] = ['ground', 'shallow-water', 'deep-water', 'bridge', 'rock-wall'];
const UNKNOWN_TERRAIN = -1;
const TERRAIN_GRID_LIMIT = 6;
const terrainGrids = new Map<string, Int8Array>();
const clearingIds = new WeakMap<readonly string[], number>();
let nextClearingId = 1;

let lastTerrainGrid: {
  seed: number; area: LandscapeContext; x: number; y: number; key: string | undefined;
  clearings: readonly string[] | undefined; clearingCount: number; grid: Int8Array;
} | null = null;

function terrainGrid(worldSeed: number, area: LandscapeContext): Int8Array {
  const clearings = area.landClearingTiles;
  // Same region object as last time (every check in one raid tick): skip the key.
  const last = lastTerrainGrid;
  if (last && last.area === area && last.seed === worldSeed && last.x === area.x && last.y === area.y
    && last.key === area.key && last.clearings === clearings && last.clearingCount === (clearings?.length ?? 0)) return last.grid;
  const grid = keyedTerrainGrid(worldSeed, area);
  lastTerrainGrid = { seed: worldSeed, area, x: area.x, y: area.y, key: area.key, clearings, clearingCount: clearings?.length ?? 0, grid };
  return grid;
}

function keyedTerrainGrid(worldSeed: number, area: LandscapeContext): Int8Array {
  const clearings = area.landClearingTiles;
  let clearingId = 0;
  if (clearings) {
    clearingId = clearingIds.get(clearings) ?? 0;
    if (!clearingId) { clearingId = nextClearingId++; clearingIds.set(clearings, clearingId); }
  }
  const key = `${worldSeed}|${area.x},${area.y}|${area.key ?? ''}|${clearingId}:${clearings?.length ?? 0}`;
  let grid = terrainGrids.get(key);
  if (grid) {
    // Most recently used last, so the oldest region is the one evicted.
    terrainGrids.delete(key); terrainGrids.set(key, grid);
    return grid;
  }
  grid = new Int8Array(WORLD_TILES * WORLD_TILES).fill(UNKNOWN_TERRAIN);
  terrainGrids.set(key, grid);
  if (terrainGrids.size > TERRAIN_GRID_LIMIT) terrainGrids.delete(terrainGrids.keys().next().value!);
  return grid;
}

function computeTerrainAt(
  worldSeed: number,
  area: LandscapeContext,
  tileX: number,
  tileY: number,
): TerrainKind {
  if (import.meta.env?.DEV && area.key === FROSTMERE) return basinTerrain(tileX, tileY);
  if (import.meta.env?.DEV && area.key === EMPTY_BASIN) return 'ground';
  const areaKey = `${area.x},${area.y}`;
  const dungeon = dungeonForInstance(areaKey);
  if (dungeon) return dungeonFloorAt(dungeon, tileX, tileY) ? 'ground' : 'rock-wall';
  // Elemental temples own their interiors and door approaches outright, so no
  // road bridge or river crossing can cut across the Water temple's lake.
  const temple = templeTerrainAt(areaKey, tileX, tileY);
  if (temple) return temple;
  // Past the globe's rounded corner: rim, even under a road that ran to the edge.
  if (isGlobeRim(area, tileX, tileY)) return 'rock-wall';
  const base = terrainWithoutBridgesAt(worldSeed, area, tileX, tileY);
  const water = base === 'shallow-water' || base === 'deep-water';
  if (isStillwaterCausewayArea(areaKey, tileX, tileY)) {
    return water && isStillwaterDeckTile(areaKey, tileX, tileY) ? 'bridge' : base;
  }
  if (isRoadTile(areaKey, tileX, tileY)) return water ? 'bridge' : 'ground';
  if (water && areaKey === '0,0' && elarisAuthoredWaterAt(tileX, tileY) === 'bridge') return 'bridge';
  if (water) {
    const gx = globalTile(area.x, tileX); const gy = globalTile(area.y, tileY);
    const river = riverSample(worldSeed, gx, gy);
    if (river.distance <= river.halfWidth && isBridgeCrossing(worldSeed, gx, gy, river.band, river.centerX, river.halfWidth)) return 'bridge';
  }
  return base;
}

/**
 * The snow globe's rim (snow-globe-plan.md Phase 2): tiles past the world's
 * rounded corners are impassable. A saved land clearing keeps a tip as land,
 * which is how a base built there before the rim existed survives (save v156).
 */
function isGlobeRim(area: LandscapeContext, tileX: number, tileY: number): boolean {
  if (!isBeyondGlobeRim(area.x, area.y, tileX, tileY)) return false;
  return !(area.landClearingTiles && clearingSet(area.landClearingTiles).has(`${tileX},${tileY}`));
}

/** Columns west of the Elaris gate that the entrance bridges may span. */
const WEST_CROSSING_MIN_X = 40;

/**
 * The bridges into Elaris's west gate are clean rectangles: exactly the gate's
 * width (rows 83-86, the road between the timber posts) and, per crossing, the
 * same length on every row. A river bank that wobbles across those four rows
 * is squared off instead, so the water (and the deck the road lays over it)
 * ends on one straight line at both banks.
 */
function isElarisWestCrossingWater(worldSeed: number, area: LandscapeContext, tileX: number, tileY: number): boolean {
  if (tileX < WEST_CROSSING_MIN_X || tileX >= ELARIS_WEST_ENTRANCE.x) return false;
  if (tileY < ELARIS_WEST_ENTRANCE.top || tileY >= ELARIS_WEST_ENTRANCE.bottom) return false;
  for (let row = ELARIS_WEST_ENTRANCE.top; row < ELARIS_WEST_ENTRANCE.bottom; row++) {
    const kind = naturalTerrainAt(worldSeed, area, tileX, row);
    if (kind === 'shallow-water' || kind === 'deep-water') return true;
  }
  return false;
}

/** The real terrain beneath generated roads and bridges, including saved land clearing. */
export function terrainWithoutBridgesAt(worldSeed: number, area: LandscapeContext, tileX: number, tileY: number): TerrainKind {
  const kind = naturalTerrainAt(worldSeed, area, tileX, tileY);
  if (kind === 'ground' && area.x === 0 && area.y === 0
    && !(area.landClearingTiles && clearingSet(area.landClearingTiles).has(`${tileX},${tileY}`))
    && isElarisWestCrossingWater(worldSeed, area, tileX, tileY)) return 'shallow-water';
  return kind;
}

function naturalTerrainAt(worldSeed: number, area: LandscapeContext, tileX: number, tileY: number): TerrainKind {
  const gx = globalTile(area.x, tileX);
  const gy = globalTile(area.y, tileY);
  const areaKey = `${area.x},${area.y}`;

  const temple = templeTerrainAt(areaKey, tileX, tileY);
  if (temple) return temple;
  const dungeon = dungeonForInstance(areaKey);
  if (dungeon) return dungeonFloorAt(dungeon, tileX, tileY) ? 'ground' : 'rock-wall';
  if (isDungeonApproach(areaKey, tileX, tileY)) return 'ground';
  if (area.landClearingTiles && clearingSet(area.landClearingTiles).has(`${tileX},${tileY}`)) return 'ground';
  if (isBeyondGlobeRim(area.x, area.y, tileX, tileY)) return 'rock-wall';
  if (isStillwaterCausewayArea(areaKey, tileX, tileY)) {
    const bank = stillwaterBankDistance(tileX + .5, tileY + .5);
    return bank < -1.6 ? 'deep-water' : bank < 0 ? 'shallow-water' : 'ground';
  }
  const silverfall = silverfallTerrainAt(areaKey, tileX, tileY);
  if (silverfall) return silverfall;
  if (isRegionalLandmarkTileClear(areaKey, tileX, tileY)) return 'ground';
  if (areaKey === '0,0' && tileX >= 106 && tileX < ELARIS_EAST_FENCE_X && tileY >= 64 && tileY < 96) return 'ground';

  const elarisWater = areaKey === '0,0' ? elarisUnderlyingWaterAt(tileX, tileY) : null;

  // The first expedition's east road is a guaranteed, seam-safe walking route.
  // Settlement precincts are equally authoritative: a service door must never
  // generate inside a lake or impassable ridge.
  if (authoredWorldAreaByKey(areaKey)) {
    // Authored water wins over the settlement's broad dry-land reservation.
    // The reservation protects building doors from procedural lakes, but the
    // Elaris moat intentionally occupies its outer western and southern edge.
    if (elarisWater) return elarisWater;
    const precinct = townPrecinctForArea(areaKey);
    if (tileX >= precinct.tileX && tileX < precinct.tileX + precinct.tilesWide
      && tileY >= precinct.tileY && tileY < precinct.tileY + precinct.tilesHigh) return 'ground';
  }

  if (elarisWater) return elarisWater;

  // Elaris' service precinct and onboarding clearing always remain dry land.
  // The authored river runs just west of this rectangle.
  if (gx >= 63 && gx <= 105 && gy >= 58 && gy <= 109) return 'ground';

  const influence = geographyInfluence(gx + .5, gy + .5);
  if (influence > 0) {
    const distance = geographyWaterDistance(worldSeed, gx + .5, gy + .5);
    if (distance <= 0) return distance < -1.8 ? 'deep-water' : 'shallow-water';
    return influence < .25 && isRockWall(worldSeed, gx, gy) ? 'rock-wall' : 'ground';
  }

  const river = riverSample(worldSeed, gx, gy);
  if (river.distance <= river.halfWidth) {
    return river.distance <= Math.max(1, river.halfWidth - 1.35) ? 'deep-water' : 'shallow-water';
  }

  const lake = lakeDepth(worldSeed, gx, gy);
  if (lake > 0) return lake > 0.44 ? 'deep-water' : 'shallow-water';

  if (isRockWall(worldSeed, gx, gy)) return 'rock-wall';
  return 'ground';
}

/**
 * The only buildings terrainAtWithBuildings reads. A caller asking about many
 * tiles in one pass can filter once and hand this short list in instead.
 */
export function landscapeBuildings(buildings: readonly BuildingState[]): BuildingState[] {
  return buildings.filter((building) => building.definitionId === 'water'
    || building.definitionId === 'wood-bridge' || building.definitionId === 'stone-bridge');
}

/**
 * Resolve generated terrain plus player landscaping. Bridges deliberately win
 * over water so a crossing can sit on top of a player-shaped channel.
 */
export function terrainAtWithBuildings(
  worldSeed: number,
  area: LandscapeContext,
  buildings: readonly BuildingState[],
  tileX: number,
  tileY: number,
): TerrainKind {
  if(area.x===3&&area.y===3&&earthExteriorSolidTile(tileX,tileY))return 'rock-wall';
  // Giant fallen objects block like the Earth temple's exterior: over terrain, never in it.
  if (giantObjectSolidAt(worldSeed, area, tileX, tileY)) return 'rock-wall';
  if (buildings.some((building) => isLandscapeTile(building, tileX, tileY, 'bridge'))) return 'bridge';
  if (buildings.some((building) => isLandscapeTile(building, tileX, tileY, 'water'))) return 'shallow-water';
  return terrainAt(worldSeed, area, tileX, tileY);
}

function isLandscapeTile(
  building: BuildingState,
  tileX: number,
  tileY: number,
  kind: 'bridge' | 'water',
): boolean {
  const matches = kind === 'water'
    ? building.definitionId === 'water'
    : building.definitionId === 'wood-bridge' || building.definitionId === 'stone-bridge';
  if (!matches) return false;
  const canonicalWidth = kind === 'bridge' ? 2 : 1;
  const width = building.rotated ? 1 : canonicalWidth;
  const height = building.rotated ? canonicalWidth : 1;
  return tileX >= building.tileX && tileX < building.tileX + width
    && tileY >= building.tileY && tileY < building.tileY + height;
}

export function terrainAtWorldPosition(
  worldSeed: number,
  area: LandscapeContext,
  worldX: number,
  worldY: number,
): TerrainKind {
  return terrainAt(
    worldSeed,
    area,
    Math.max(0, Math.min(WORLD_TILES - 1, Math.floor(worldX / TILE_SIZE))),
    Math.max(0, Math.min(WORLD_TILES - 1, Math.floor(worldY / TILE_SIZE))),
  );
}

export function isTerrainSpawnable(worldSeed: number, area: LandscapeContext, worldX: number, worldY: number): boolean {
  const mill = area.verdantMill;
  if (mill && (worldX / TILE_SIZE - mill.tileX - .5) ** 2 + (worldY / TILE_SIZE - mill.tileY - .5) ** 2 < 4 ** 2) return false;
  if (isStillwaterCausewayArea(`${area.x},${area.y}`, worldX / TILE_SIZE, worldY / TILE_SIZE)) return false;
  if (isDungeonApproach(`${area.x},${area.y}`, worldX / TILE_SIZE, worldY / TILE_SIZE, 2)) return false;
  if (wildernessReserved(worldSeed, area, worldX / TILE_SIZE, worldY / TILE_SIZE)) return false;
  if (isSilverfallReserved(`${area.x},${area.y}`, worldX / TILE_SIZE, worldY / TILE_SIZE, 3)) return false;
  if (`${area.x},${area.y}` === '0,0'
    && isElarisWaterTempleReservedTile(Math.floor(worldX / TILE_SIZE), Math.floor(worldY / TILE_SIZE))) return false;
  return terrainCapabilities(terrainAtWorldPosition(worldSeed, area, worldX, worldY)).spawnable;
}

export function adjacentTile(
  area: AreaDescriptor,
  tileX: number,
  tileY: number,
  facing: Facing,
): { areaX: number; areaY: number; tileX: number; tileY: number } {
  let nextX = tileX + (facing === 'left' ? -1 : facing === 'right' ? 1 : 0);
  let nextY = tileY + (facing === 'up' ? -1 : facing === 'down' ? 1 : 0);
  let areaX = area.x;
  let areaY = area.y;
  if (nextX < 0) { areaX -= 1; nextX = WORLD_TILES - 1; }
  if (nextX >= WORLD_TILES) { areaX += 1; nextX = 0; }
  if (nextY < 0) { areaY -= 1; nextY = WORLD_TILES - 1; }
  if (nextY >= WORLD_TILES) { areaY += 1; nextY = 0; }
  return { areaX, areaY, tileX: nextX, tileY: nextY };
}

interface RiverSample { readonly band: number; readonly centerX: number; readonly halfWidth: number; readonly distance: number }

function riverSample(seed: number, gx: number, gy: number): RiverSample {
  return geographyRiver(seed, gx, gy);
}

/** Continuous shoreline for wilderness art, with the same authoritative
 * clearings and settlement reservations as the walk/boat tile mask. */
export function wildernessWaterDistanceAt(seed: number, area: LandscapeContext, x: number, y: number): number {
  if (isStillwaterCausewayArea(`${area.x},${area.y}`, x, y)) {
    if (area.landClearingTiles && clearingSet(area.landClearingTiles).has(`${Math.floor(x)},${Math.floor(y)}`)) return 1;
    return stillwaterBankDistance(x, y);
  }
  const distance = geographyWaterDistance(seed, globalTile(area.x, x), globalTile(area.y, y));
  if (distance >= 0) return distance;
  const kind = terrainAt(seed, area, Math.floor(x), Math.floor(y));
  return (kind === 'ground' || kind === 'rock-wall') && distance < 0 ? 1 : distance;
}

function isBridgeCrossing(
  seed: number,
  gx: number,
  gy: number,
  band: number,
  centerX: number,
  halfWidth: number,
): boolean {
  const elarisBridge = gx >= 0 && gx < WORLD_TILES && gy >= 83 && gy <= 84;
  const interval = 97;
  const phase = Math.floor(coordinateHash(seed ^ 0x4252_4447, band, 0) * interval);
  const bridgeY = Math.round((gy - phase) / interval) * interval + phase;
  // Elaris's west entrance owns this stretch of river; a generated crossing
  // beside it would bolt a ragged extra lane onto the gate bridge.
  const nearElarisCrossing = gx >= 0 && gx < WORLD_TILES && Math.abs(gy - 85) <= 8;
  const generatedBridge = !nearElarisCrossing && Math.abs(gy - bridgeY) <= 0;
  return (elarisBridge || generatedBridge) && Math.abs(gx + 0.5 - centerX) <= halfWidth + 1;
}

/** Signed lake interior depth, evaluated against neighboring macro cells. */
function lakeDepth(seed: number, gx: number, gy: number): number {
  // Keep the authored starter region legible; its river provides the water
  // tutorial while large lakes begin in surrounding regions.
  if (gx >= 0 && gx < WORLD_TILES && gy >= 0 && gy < WORLD_TILES) return 0;
  const cellSize = WORLD_TILES * 2;
  const cellX = Math.floor(gx / cellSize);
  const cellY = Math.floor(gy / cellSize);
  let best = 0;
  for (let oy = -1; oy <= 1; oy += 1) {
    for (let ox = -1; ox <= 1; ox += 1) {
      const cx = cellX + ox;
      const cy = cellY + oy;
      const exists = coordinateHash(seed ^ 0x4c41_4b45, cx, cy);
      if (exists < 0.57) continue;
      const centerX = (cx + 0.18 + coordinateHash(seed ^ 0x4c58_504f, cx, cy) * 0.64) * cellSize;
      const centerY = (cy + 0.18 + coordinateHash(seed ^ 0x4c59_504f, cy, cx) * 0.64) * cellSize;
      const radiusX = 25 + coordinateHash(seed ^ 0x4c52_4144, cx, cy) * 31;
      const radiusY = radiusX * (0.68 + coordinateHash(seed ^ 0x4c41_5350, cy, cx) * 0.58);
      const normalized = Math.hypot((gx + 0.5 - centerX) / radiusX, (gy + 0.5 - centerY) / radiusY);
      best = Math.max(best, 1 - normalized);
    }
  }
  return best;
}

function isRockWall(seed: number, gx: number, gy: number): boolean {
  const frequency = 0.42;
  const ridgeBand = Math.round(gy / (WORLD_TILES * 1.7));
  if (coordinateHash(seed ^ 0x5249_4447, ridgeBand, 0) > frequency) return false;
  const phase = coordinateHash(seed ^ 0x5247_5048, ridgeBand, 1) * Math.PI * 2;
  const centerY = ridgeBand * WORLD_TILES * 1.7
    + Math.sin(gx / 29 + phase) * 5.5
    + Math.sin(gx / 67 - phase) * 3;
  const thickness = 1.35 + coordinateHash(seed ^ 0x5247_5744, ridgeBand, 2) * 1.15;
  const gapNoise = coordinateHash(seed ^ 0x5041_5353, Math.floor(gx / 13), ridgeBand);
  return gapNoise > 0.13 && Math.abs(gy + 0.5 - centerY) <= thickness;
}

function clearingSet(tiles: readonly string[]): ReadonlySet<string> {
  const cached = clearingCache.get(tiles);
  if (cached) return cached;
  const created = new Set(tiles);
  clearingCache.set(tiles, created);
  return created;
}
