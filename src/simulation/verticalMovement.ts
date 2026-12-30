import { TILE_SIZE } from '../config/platform';
import { buildableById, isPillar, PILLAR_BLOCKS } from '../content/buildingParts';
import { boundarySegmentAnchors, buildingBoundarySpan, effectiveBoundaryEdge } from './buildingGeometry';
import { pointInsideWallArt, wallSpriteBounds, type Bounds } from './buildingCollision';
import { boundaryEdgeKey } from './environmentProgress';
import type { BuildingState, GameState, StairFacing } from './state';
import type { TemplePlatform } from '../content/templeElevation';
import { platformContains, platformTopAt } from '../content/templeElevation';

/**
 * Vertical movement for the main world, using the same rules as The Broken
 * Courtyard: gravity, a buffered jump with coyote time, a one-riser step-up,
 * landing on whatever is underneath, head bumps on ceilings and safe falls.
 *
 * Heights are whole thousandths of a block ("milliblocks"); a block is one
 * tile, so 1000 = one tile tall. Everything stays an integer so the canonical
 * state hash and replays stay exact. Courtyard values were per second at 120 Hz;
 * these are the same arc at the main world's 60 Hz fixed step.
 */
export const MILLIBLOCKS = 1000;
/** 5.5 blocks/s → peak ≈ 0.85 blocks, about 0.6 s in the air. */
export const JUMP_VELOCITY = 92;
/** 18 blocks/s² at 60 Hz. */
export const GRAVITY = 5;
export const MAX_FALL_SPEED = 160;
/** One stair riser can be walked up without jumping. */
export const STEP_UP = 320;
/** Eye height is 1.5 blocks; the head sits a little above it. */
export const BODY_HEIGHT = 1700;
/** Levitation floats this far above the height it was cast from. */
export const LEVITATION_LIFT = 1800;
export const COYOTE_TICKS = 6;
export const JUMP_BUFFER_TICKS = 8;
/**
 * Ground hostiles can still swing at feet below this. A 1-block wall top or a
 * Levitation hover is within reach; a 2-block wall top or a roof is not, and
 * raiders go after the structure underneath instead.
 */
export const HOSTILE_REACH = 2000;

const WALL_BLOCK = 1100;
/** Fences and gates, matching their art. */
export const FENCE_TOP = 750;
const CEILING_THICKNESS = 80;
const DOOR_LINTEL = 100;

/** Wood Stairs: 1 × 4 tiles, eight half-tile risers up to a two-block wall top or roof. */
export const STAIR_LENGTH_TILES = 4;
export const STAIR_STEPS = 8;
export const STAIR_RISE = 2 * WALL_BLOCK;
export const STAIR_STEP_HEIGHT = STAIR_RISE / STAIR_STEPS;

export function isStairs(definitionId: string): boolean {
  return definitionId === 'wood-stairs';
}

/** The direction you walk to climb. Saved stairs keep theirs; a fresh one climbs away from the builder. */
export function stairFacing(building: Pick<BuildingState, 'rotated' | 'stairFacing'>): StairFacing {
  return building.stairFacing ?? (building.rotated ? 'east' : 'south');
}

export function stairFacingFromPlayer(playerX: number, playerY: number, tileX: number, tileY: number, rotated: boolean): StairFacing {
  if (rotated) return playerX <= (tileX + STAIR_LENGTH_TILES / 2) * TILE_SIZE ? 'east' : 'west';
  return playerY <= (tileY + STAIR_LENGTH_TILES / 2) * TILE_SIZE ? 'south' : 'north';
}

/** The tile under the lowest step: the end you walk onto to start climbing. */
export function stairFootTile(tileX: number, tileY: number, rotated: boolean, facing: StairFacing): { x: number; y: number } {
  const last = STAIR_LENGTH_TILES - 1;
  if (rotated) return { x: facing === 'west' ? tileX + last : tileX, y: tileY };
  return { x: tileX, y: facing === 'north' ? tileY + last : tileY };
}

function hasCeilingAt(buildings: readonly BuildingState[], x: number, y: number, level: number): boolean {
  return buildings.some((building) => building.tileX === x && building.tileY === y
    && buildableById(building.definitionId).layer === 'ceiling' && (building.ceilingLevel ?? 1) === level);
}

/** Roof stairs whose foot no longer stands on their roof (that ceiling was removed or fell). */
export function strandedStairs(buildings: readonly BuildingState[]): BuildingState[] {
  return buildings.filter((stairs) => {
    const level = stairs.stairLevel ?? 0;
    if (!isStairs(stairs.definitionId) || level <= 0) return false;
    const foot = stairFootTile(stairs.tileX, stairs.tileY, stairs.rotated === true, stairFacing(stairs));
    return !hasCeilingAt(buildings, foot.x, foot.y, level);
  });
}

/** Height the stairs start from: the ground, or the roof they were built on. */
export function stairBase(building: Pick<BuildingState, 'stairLevel'>): number {
  return (building.stairLevel ?? 0) * WALL_BLOCK;
}

/**
 * The level (in wall blocks) a staircase here would stand on: 0 on open ground,
 * or a roof height. Null when the footing is uneven.
 *
 * A roof staircase needs a ceiling under its foot (the lowest step); the rest
 * may run over the same roof or out past its edge into open air, so even a
 * small room can carry stairs up to the next storey. With `facing`, that
 * overhang is allowed for a roof the builder stands on. Where several roofs
 * stack, the one under the builder's feet wins over a higher one.
 *
 * Floors: with `standingElevation` (the builder's feet, in milliblocks), when
 * every tile has a floor under it, roofs above the builder are ignored, so
 * stairs built inside a room stand on its floor and climb toward the ceiling
 * instead of being read as stairs on top of that roof.
 */
export function stairPlacementLevel(
  buildings: readonly BuildingState[], tileX: number, tileY: number, rotated: boolean, standingElevation?: number,
  facing?: StairFacing,
): number | null {
  const wide = rotated ? STAIR_LENGTH_TILES : 1, high = rotated ? 1 : STAIR_LENGTH_TILES;
  const tiles: Array<{ x: number; y: number }> = [];
  for (let y = tileY; y < tileY + high; y++) for (let x = tileX; x < tileX + wide; x++) tiles.push({ x, y });
  const onFloors = standingElevation !== undefined && tiles.every(({ x, y }) => buildings.some((building) =>
    building.tileX === x && building.tileY === y && buildableById(building.definitionId).surfaceKind === 'floor'));
  const reachable = (level: number) => !onFloors || level * WALL_BLOCK <= standingElevation! + STEP_UP;
  const perTile = tiles.map(({ x, y }) => buildings.filter((building) => building.tileX === x && building.tileY === y
    && buildableById(building.definitionId).layer === 'ceiling').map((building) => building.ceilingLevel ?? 1).filter(reachable));
  if (perTile.every((levels) => levels.length === 0)) return 0;
  const underFeet = (level: number) => standingElevation !== undefined && level * WALL_BLOCK <= standingElevation + STEP_UP;
  const highest = (levels: readonly number[]) => {
    const below = levels.filter(underFeet);
    return Math.max(...(below.length > 0 ? below : levels));
  };
  const common = perTile[0]!.filter((level) => perTile.every((levels) => levels.includes(level)));
  if (common.length > 0) return highest(common);
  // The foot on the roof you stand on, the upper steps out past its edge.
  if (!facing || standingElevation === undefined) return null;
  const foot = stairFootTile(tileX, tileY, rotated, facing);
  const footLevels = perTile[tiles.findIndex(({ x, y }) => x === foot.x && y === foot.y)] ?? [];
  const standing = footLevels.filter((level) => Math.abs(level * WALL_BLOCK - standingElevation) <= STEP_UP
    && perTile.every((levels) => levels.length === 0 || levels.includes(level)));
  return standing.length > 0 ? Math.max(...standing) : null;
}

/** Top of the stair tread under a point, or null when the point is off these stairs. */
export function stairTopAt(building: BuildingState, x: number, y: number): number | null {
  const rotated = building.rotated === true;
  const wide = rotated ? STAIR_LENGTH_TILES : 1;
  const high = rotated ? 1 : STAIR_LENGTH_TILES;
  const left = building.tileX * TILE_SIZE, top = building.tileY * TILE_SIZE;
  if (x < left || y < top || x >= left + wide * TILE_SIZE || y >= top + high * TILE_SIZE) return null;
  const length = STAIR_LENGTH_TILES * TILE_SIZE;
  const facing = stairFacing(building);
  const along = facing === 'south' ? y - top : facing === 'north' ? top + length - y
    : facing === 'east' ? x - left : left + length - x;
  const step = Math.min(STAIR_STEPS - 1, Math.max(0, Math.floor(along * STAIR_STEPS / length)));
  return stairBase(building) + (step + 1) * STAIR_STEP_HEIGHT;
}

interface Span { bottom: number; top: number }

function boundarySpanHeights(building: BuildingState): Span | null {
  const boundaryClass = buildableById(building.definitionId).boundaryClass;
  const level = (building.wallLevel ?? 0) * WALL_BLOCK;
  switch (boundaryClass) {
    case 'wall': return { bottom: level, top: level + WALL_BLOCK };
    case 'door': return { bottom: level, top: level + 2 * WALL_BLOCK };
    case 'fence': case 'gate': return { bottom: 0, top: FENCE_TOP };
    default: return null;
  }
}

/** Something whose top is above what a step (or a mid-air body) can pass, and which reaches the body. */
function blocksBody(span: Span, feet: number, allowance: number): boolean {
  return span.top > feet + allowance && span.bottom < feet + BODY_HEIGHT;
}

/** A door or gate opening that the body is passing through. */
function opensForBody(span: Span, feet: number): boolean {
  return span.bottom < feet + BODY_HEIGHT && span.top > feet;
}

/** Per-tick lookup of the player-built pieces that have height. */
export interface VerticalIndex {
  authored: readonly TemplePlatform[];
  authoredCells?: ReadonlyMap<string, readonly TemplePlatform[]>;
  edges: Map<string, BuildingState[]>;
  walls: BuildingState[];
  doors: BuildingState[];
  ceilings: BuildingState[];
  stairs: BuildingState[];
  pillars: BuildingState[];
}

/** Half the width of a pillar's solid column, in pixels around its tile centre. */
const PILLAR_HALF_PX = TILE_SIZE * 0.25;

/** The top of a pillar's column if the point is inside it, else null. */
function pillarTopAt(pillar: BuildingState, x: number, y: number): number | null {
  const cx = (pillar.tileX + 0.5) * TILE_SIZE, cy = (pillar.tileY + 0.5) * TILE_SIZE;
  return Math.abs(x - cx) < PILLAR_HALF_PX && Math.abs(y - cy) < PILLAR_HALF_PX ? PILLAR_BLOCKS * WALL_BLOCK : null;
}

const authoredCellCache = new WeakMap<readonly TemplePlatform[], ReadonlyMap<string, readonly TemplePlatform[]>>();
const EMPTY_AUTHORED: readonly TemplePlatform[] = [];
/** Immutable landform facets share a four-tile lookup across movement frames. */
function authoredCells(authored: readonly TemplePlatform[]): ReadonlyMap<string, readonly TemplePlatform[]> | undefined {
  if (authored.length < 128) return undefined;
  const cached = authoredCellCache.get(authored); if (cached) return cached;
  const cells = new Map<string, TemplePlatform[]>();
  for (const p of authored) for (let y = Math.floor(p.y / 4); y <= Math.floor((p.y + p.h) / 4); y++)
    for (let x = Math.floor(p.x / 4); x <= Math.floor((p.x + p.w) / 4); x++) {
      const key = `${x},${y}`, list = cells.get(key) ?? []; list.push(p); cells.set(key, list);
    }
  authoredCellCache.set(authored, cells); return cells;
}
export function authoredPlatformsAt(index: VerticalIndex, x: number, y: number): readonly TemplePlatform[] {
  return index.authoredCells ? index.authoredCells.get(`${Math.floor(x / TILE_SIZE / 4)},${Math.floor(y / TILE_SIZE / 4)}`) ?? EMPTY_AUTHORED : index.authored;
}

export function buildVerticalIndex(buildings: readonly BuildingState[], authored: readonly TemplePlatform[] = []): VerticalIndex {
  const index: VerticalIndex = { authored, edges: new Map(), walls: [], doors: [], ceilings: [], stairs: [], pillars: [] };
  const cells = authoredCells(authored); if (cells) index.authoredCells = cells;
  for (const building of buildings) {
    const definition = buildableById(building.definitionId);
    if (definition.layer === 'boundary') {
      const edge = effectiveBoundaryEdge(building);
      for (const segment of boundarySegmentAnchors(building.tileX, building.tileY, edge, buildingBoundarySpan(building))) {
        const key = boundaryEdgeKey(segment.tileX, segment.tileY, segment.edge);
        const list = index.edges.get(key);
        if (list) list.push(building); else index.edges.set(key, [building]);
      }
      if (definition.boundaryClass === 'wall') index.walls.push(building);
      if (definition.boundaryClass === 'door') index.doors.push(building);
    } else if (definition.layer === 'ceiling') index.ceilings.push(building);
    else if (isStairs(building.definitionId)) index.stairs.push(building);
    else if (isPillar(building.definitionId)) index.pillars.push(building);
  }
  return index;
}

/**
 * Height-aware version of the boundary step rule in buildingCollision: a wall
 * or fence stops the step only where it overlaps the body, so a jump clears a
 * fence, a wall top can be walked along, and a door's opening stays open.
 */
export function boundaryStepBlockedAt(
  index: VerticalIndex, fromX: number, fromY: number, toX: number, toY: number, feet: number, allowance: number,
): boolean {
  const horizontal = toX !== fromX;
  if (horizontal === (toY !== fromY)) return false;
  const fromTile = Math.floor((horizontal ? fromX : fromY) / TILE_SIZE);
  const toTile = Math.floor((horizontal ? toX : toY) / TILE_SIZE);
  if (fromTile !== toTile) {
    const forward = (horizontal ? toX - fromX : toY - fromY) > 0;
    const edge = horizontal ? (forward ? 'east' : 'west') : (forward ? 'south' : 'north');
    const perpendicular = horizontal ? fromY : fromX;
    const perpendicularTile = Math.floor(perpendicular / TILE_SIZE);
    const keyFor = (tile: number) => horizontal ? boundaryEdgeKey(fromTile, tile, edge) : boundaryEdgeKey(tile, fromTile, edge);
    const keys = [keyFor(perpendicularTile)];
    if (perpendicular % TILE_SIZE === 0) keys.push(keyFor(perpendicularTile - 1));
    const pieces = keys.flatMap((key) => index.edges.get(key) ?? []);
    const opening = pieces.some((piece) => {
      const boundaryClass = buildableById(piece.definitionId).boundaryClass;
      const span = boundarySpanHeights(piece);
      return (boundaryClass === 'door' || boundaryClass === 'gate') && span !== null && opensForBody(span, feet);
    });
    if (opening) return false;
    if (pieces.some((piece) => {
      const boundaryClass = buildableById(piece.definitionId).boundaryClass;
      const span = boundarySpanHeights(piece);
      return (boundaryClass === 'wall' || boundaryClass === 'fence') && span !== null && blocksBody(span, feet, allowance);
    })) return true;
  }
  const walls: Bounds[] = index.walls
    .filter((wall) => blocksBody(boundarySpanHeights(wall)!, feet, allowance))
    .map(wallSpriteBounds);
  return walls.length > 0 && pointInsideWallArt(toX, toY, walls) && !pointInsideWallArt(fromX, fromY, walls);
}

/** Stairs are solid from the ground up to each tread; climbing is one riser at a time. */
export function stairStepBlockedAt(index: VerticalIndex, fromX: number, fromY: number, toX: number, toY: number, feet: number, allowance: number): boolean {
  for (const p of authoredPlatformsAt(index, toX, toY)) {
    const inside = (x: number, y: number) => platformContains(p, x / TILE_SIZE, y / TILE_SIZE);
    if (inside(toX, toY) && blocksBody({ bottom: p.bottom, top: platformTopAt(p, toX / TILE_SIZE, toY / TILE_SIZE) }, feet, allowance)
      && (p.surfacePlane || !inside(fromX, fromY))) return true;
  }
  for (const stairs of index.stairs) {
    const to = stairTopAt(stairs, toX, toY);
    // Stairs on a roof are above someone walking in the room below.
    if (to === null || to <= feet + allowance || stairBase(stairs) >= feet + BODY_HEIGHT) continue;
    // Already embedded (a legacy position, or the stairs were built around you): never trap.
    const from = stairTopAt(stairs, fromX, fromY);
    if (from !== null && from > feet + allowance && to <= from) continue;
    return true;
  }
  // Pillars are solid columns from the ground to their top; never trap a body already inside one.
  for (const pillar of index.pillars) {
    const to = pillarTopAt(pillar, toX, toY);
    if (to === null || to <= feet + allowance || pillarTopAt(pillar, fromX, fromY) !== null) continue;
    return true;
  }
  return false;
}

export interface SurfaceHit { top: number; building: BuildingState | null }

/** Everything standable directly under a point: wall and door tops, ceilings and stair treads. */
export function surfacesAt(index: VerticalIndex, x: number, y: number): Array<SurfaceHit & { bottom: number }> {
  const hits: Array<SurfaceHit & { bottom: number }> = [];
  for (const p of authoredPlatformsAt(index, x, y)) {
    if (platformContains(p, x / TILE_SIZE, y / TILE_SIZE))
      hits.push({ top: platformTopAt(p, x / TILE_SIZE, y / TILE_SIZE), bottom: p.bottom, building: null });
  }
  const inside = (bounds: Bounds) => x >= bounds.left && x <= bounds.right && y >= bounds.top && y <= bounds.bottom;
  for (const wall of index.walls) {
    if (!inside(wallSpriteBounds(wall))) continue;
    const span = boundarySpanHeights(wall)!;
    hits.push({ top: span.top, bottom: span.bottom, building: wall });
  }
  for (const door of index.doors) {
    if (!inside(wallSpriteBounds(door))) continue;
    const span = boundarySpanHeights(door)!;
    hits.push({ top: span.top, bottom: span.top - DOOR_LINTEL, building: door });
  }
  const tileX = Math.floor(x / TILE_SIZE), tileY = Math.floor(y / TILE_SIZE);
  for (const ceiling of index.ceilings) {
    if (ceiling.tileX !== tileX || ceiling.tileY !== tileY) continue;
    const top = (ceiling.ceilingLevel ?? 1) * WALL_BLOCK;
    hits.push({ top, bottom: top - CEILING_THICKNESS, building: ceiling });
  }
  for (const stairs of index.stairs) {
    const top = stairTopAt(stairs, x, y);
    if (top !== null) hits.push({ top, bottom: stairBase(stairs), building: stairs });
  }
  for (const pillar of index.pillars) {
    const top = pillarTopAt(pillar, x, y);
    if (top !== null) hits.push({ top, bottom: 0, building: pillar });
  }
  return hits;
}

/** The highest surface at or below `limit` (ground is 0, with no building). */
export function floorAt(index: VerticalIndex, x: number, y: number, limit: number): SurfaceHit {
  let best: SurfaceHit = { top: 0, building: null };
  for (const hit of surfacesAt(index, x, y)) {
    if (hit.top <= limit && hit.top > best.top) best = { top: hit.top, building: hit.building };
  }
  return best;
}

export function playerElevation(state: GameState): number {
  return state.player.elevation ?? 0;
}

/**
 * Ground hostiles cannot swing this high; raiders go for the structure underneath
 * instead. Stairs are the exception: anything can follow the player up them.
 */
export function playerOutOfGroundReach(state: GameState): boolean {
  if (playerElevation(state) < HOSTILE_REACH) return false;
  const support = playerSupport(state);
  return !(support && isStairs(support.definitionId));
}

/** The structure the player is standing on, if any. */
export function playerSupport(state: GameState): BuildingState | null {
  const feet = playerElevation(state);
  if (feet <= 0) return null;
  const hit = floorAt(buildVerticalIndex(state.buildings), state.player.x, state.player.y, feet);
  return hit.top === feet ? hit.building : null;
}
