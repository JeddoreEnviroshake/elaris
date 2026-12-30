import { WORLD_TILES } from '../config/platform';
import { isDungeonApproach } from '../content/dungeons';
import { isRegionalLandmarkTileClear } from '../content/regions';
import { isRoadPosition } from '../content/roads';
import { globeRimDepthTiles } from '../content/snowGlobe';
import { townPrecinctForArea } from '../content/townBuildings';
import { wildernessReserved } from '../content/wildernessLandforms';
import { authoredWorldAreaAt, isWithinWorldBounds } from '../content/world';
import { geographyHash, geographyWaterDistance } from '../content/worldGeography';
import { describeArea } from './areas';
import { areaSites, areaVault, siteOverlapsRect } from './sites';

/**
 * Giant fallen objects (snow-globe-plan.md Phase 5): everyday things from the
 * Far Room that fell in through the crack, lying in about one wilderness area
 * in three. Placement is derived from the world seed and never stored.
 *
 * They are solid. Their footprint blocks movement through
 * `terrainAtWithBuildings`, the same overlay the Earth temple's exterior uses,
 * so `terrainAt` (and with it field sites, highlands and every other generated
 * layout) is unchanged. Generation keeps new resource nodes, containers and
 * creatures off them. A save whose player built where a giant lands keeps its
 * buildings: the migration lists the giant's anchor tile in the area's
 * `landClearingTiles`, which removes that giant for good.
 */
export const GIANT_OBJECT_KINDS = ['button', 'thimble', 'pin', 'matchstick', 'bead', 'coin'] as const;
export type GiantObjectKind = typeof GIANT_OBJECT_KINDS[number];

export interface GiantObjectPlacement {
  readonly kind: GiantObjectKind;
  /** The tile whose centre is the model's origin. */
  readonly tileX: number;
  readonly tileY: number;
  /** Quarter turns about the vertical axis, applied as `rotation.y = quarterTurns * π/2`. */
  readonly quarterTurns: 0 | 1 | 2 | 3;
}

/** Share of procedural areas that hold a giant object, in basis points. */
export const GIANT_OBJECT_AREA_SHARE_BPS = 3_400;

/**
 * How far each model reaches from its origin, in tiles (the pin's head hangs
 * 12 tiles out in the air). Placement keeps this much plus a margin clear.
 */
export const GIANT_OBJECT_REACH_TILES: Readonly<Record<GiantObjectKind, number>> = {
  button: 5, thimble: 4.3, pin: 13, matchstick: 12, bead: 3.2, coin: 6,
};

/**
 * Whether a tile centre at model-local offset (x, z) is solid. Matches the
 * models in src/three/globeGiantProps.ts: the thimble is a ring with an open
 * doorway on +Z and a walkable floor inside; only the buried end of the pin is
 * low enough to block (the rest of it slants overhead).
 */
function solidLocal(kind: GiantObjectKind, x: number, z: number): boolean {
  switch (kind) {
    case 'button': return x * x + z * z <= 25;
    case 'thimble': {
      const r = Math.hypot(x, z);
      if (r < 2.9 || r > 4.3) return false;
      return !(z > 0 && Math.abs(x) < 1.6);
    }
    case 'pin': return Math.abs(z) < .6 && x >= -12.5 && x <= -8;
    case 'matchstick': return Math.abs(x) < 1 && Math.abs(z) <= 12;
    case 'bead': return x * x + z * z <= 10.24;
    case 'coin': return Math.abs(z) < .6 && Math.abs(x) <= 6;
  }
}

/** Whether an area tile is inside a placed giant's solid footprint. */
export function giantObjectCovers(placement: GiantObjectPlacement, tileX: number, tileY: number): boolean {
  const wx = tileX - placement.tileX, wz = tileY - placement.tileY;
  const reach = GIANT_OBJECT_REACH_TILES[placement.kind];
  if (Math.abs(wx) > reach || Math.abs(wz) > reach) return false;
  // World offset → model-local: undo rotation.y = quarterTurns · 90°.
  const q = placement.quarterTurns;
  const cos = q === 0 ? 1 : q === 2 ? -1 : 0, sin = q === 1 ? 1 : q === 3 ? -1 : 0;
  return solidLocal(placement.kind, wx * cos - wz * sin, wx * sin + wz * cos);
}

/** Every solid tile of a giant, as 'x,y' keys. */
export function giantObjectTiles(placement: GiantObjectPlacement): string[] {
  const reach = Math.ceil(GIANT_OBJECT_REACH_TILES[placement.kind]);
  const tiles: string[] = [];
  for (let y = placement.tileY - reach; y <= placement.tileY + reach; y++) {
    for (let x = placement.tileX - reach; x <= placement.tileX + reach; x++) {
      if (x >= 0 && y >= 0 && x < WORLD_TILES && y < WORLD_TILES && giantObjectCovers(placement, x, y)) tiles.push(`${x},${y}`);
    }
  }
  return tiles;
}

/** Wilderness areas that are not authored settlements, temples or Elaris. */
export function isGiantObjectArea(x: number, y: number): boolean {
  if (!isWithinWorldBounds(x, y) || authoredWorldAreaAt(x, y)) return false;
  return !(Math.abs(x) === 3 && Math.abs(y) === 3);
}

const placements = new Map<string, GiantObjectPlacement | null>();

/**
 * The giant object an area would hold before any save's clearings, or null.
 * Pure and memoised: the same seed and area always give the same answer.
 */
export function areaGiantObject(worldSeed: number, areaX: number, areaY: number): GiantObjectPlacement | null {
  const key = `${worldSeed >>> 0}|${areaX},${areaY}`;
  const cached = placements.get(key);
  if (cached !== undefined) return cached;
  const placement = placeGiantObject(worldSeed >>> 0, areaX, areaY);
  if (placements.size >= 256) placements.delete(placements.keys().next().value!);
  placements.set(key, placement);
  return placement;
}

function placeGiantObject(seed: number, areaX: number, areaY: number): GiantObjectPlacement | null {
  if (!isGiantObjectArea(areaX, areaY)) return null;
  if (geographyHash(seed ^ 0x6a01, areaX, areaY) * 10_000 >= GIANT_OBJECT_AREA_SHARE_BPS) return null;
  const kind = GIANT_OBJECT_KINDS[Math.floor(geographyHash(seed ^ 0x6a02, areaX, areaY) * GIANT_OBJECT_KINDS.length) % GIANT_OBJECT_KINDS.length]!;
  const quarterTurns = (Math.floor(geographyHash(seed ^ 0x6a03, areaX, areaY) * 4) % 4) as 0 | 1 | 2 | 3;
  const area = describeArea(seed, areaX, areaY);
  const key = area.key;
  const precinct = townPrecinctForArea(key);
  // Every site the admin could switch on, not just today's count, so raising it never lands one on a giant.
  const sites = [...areaSites(seed, area, Number.MAX_SAFE_INTEGER), ...[areaVault(seed, area)].filter(site => site !== null)];
  const clearance = Math.ceil(GIANT_OBJECT_REACH_TILES[kind]) + 3;
  const clear = (cx: number, cy: number): boolean => {
    if (cx - clearance < 4 || cy - clearance < 4 || cx + clearance > WORLD_TILES - 5 || cy + clearance > WORLD_TILES - 5) return false;
    const span = 2 * (clearance + 3) + 1;
    if (sites.some(site => siteOverlapsRect(site, cx - clearance - 3, cy - clearance - 3, span, span))) return false;
    if (precinct.tilesWide && cx + clearance >= precinct.tileX - 4 && cx - clearance <= precinct.tileX + precinct.tilesWide + 4
      && cy + clearance >= precinct.tileY - 4 && cy - clearance <= precinct.tileY + precinct.tilesHigh + 4) return false;
    for (let y = cy - clearance; y <= cy + clearance; y += 2) {
      for (let x = cx - clearance; x <= cx + clearance; x += 2) {
        if (isRoadPosition(key, x, y, 2)
          || wildernessReserved(seed, area, x, y, 3)
          || isRegionalLandmarkTileClear(key, x, y, 10)
          || isDungeonApproach(key, x, y, 4)
          || globeRimDepthTiles(areaX, areaY, x, y) > -6
          || geographyWaterDistance(seed, areaX * WORLD_TILES + x, areaY * WORLD_TILES + y) < 3) return false;
      }
    }
    return true;
  };
  const candidates: Array<{ x: number; y: number }> = [];
  for (let y = 30; y <= 130; y += 10) for (let x = 30; x <= 130; x += 10) candidates.push({ x, y });
  const start = Math.floor(geographyHash(seed ^ 0x6a04, areaX, areaY) * candidates.length) % candidates.length;
  for (let i = 0; i < candidates.length; i++) {
    const candidate = candidates[(start + i * 7) % candidates.length]!;
    if (clear(candidate.x, candidate.y)) return { kind, tileX: candidate.x, tileY: candidate.y, quarterTurns };
  }
  return null;
}

/** The anchor tile key a save lists in `landClearingTiles` to remove the area's giant. */
export function giantObjectClearingKey(placement: GiantObjectPlacement): string {
  return `${placement.tileX},${placement.tileY}`;
}

interface GiantArea {
  readonly x: number;
  readonly y: number;
  readonly landClearingTiles?: readonly string[];
}

let lastSeed = -1, lastX = Number.NaN, lastY = Number.NaN;
let lastPlacement: GiantObjectPlacement | null = null;

/**
 * The giant actually standing in this area of this save: the derived one,
 * unless the save cleared it. Memoises the last area, since movement asks this
 * for the same area many times a frame.
 */
export function standingGiantObject(worldSeed: number, area: GiantArea): GiantObjectPlacement | null {
  if (worldSeed !== lastSeed || area.x !== lastX || area.y !== lastY) {
    lastSeed = worldSeed; lastX = area.x; lastY = area.y;
    lastPlacement = areaGiantObject(worldSeed, area.x, area.y);
  }
  const placement = lastPlacement;
  if (!placement || area.landClearingTiles?.includes(giantObjectClearingKey(placement))) return null;
  return placement;
}

/** Whether a tile is solid because a giant object lies on it. */
export function giantObjectSolidAt(worldSeed: number, area: GiantArea, tileX: number, tileY: number): boolean {
  const placement = standingGiantObject(worldSeed, area);
  return !!placement && giantObjectCovers(placement, tileX, tileY);
}

/** Within `margin` tiles of a standing giant's footprint: generation keeps nodes, caches and creatures out. */
export function giantObjectReserved(worldSeed: number, area: GiantArea, tileX: number, tileY: number, margin = 2): boolean {
  const placement = standingGiantObject(worldSeed, area);
  if (!placement) return false;
  for (let dy = -margin; dy <= margin; dy++) {
    for (let dx = -margin; dx <= margin; dx++) if (giantObjectCovers(placement, tileX + dx, tileY + dy)) return true;
  }
  return false;
}
