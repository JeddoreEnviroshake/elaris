import { TILE_SIZE, WORLD_TILES } from '../config/platform';
import { platformContains } from '../content/templeElevation';
import { isTownFootprintTile } from '../content/townBuildings';
import { isWithinWorldBounds } from '../content/world';
import { describeArea, enterWorldArea, previewAreaActivation } from './areas';
import { effectiveBuildingDimensions } from './buildingGeometry';
import { stopFishing } from './fishing';
import type { CommandResult } from './gameplayCommands';
import { terrainAtWithBuildings, terrainCapabilities } from './landscape';
import { worldPlatforms } from './silverfall';
import type { GameState } from './state';
import { isTownPositionBlocked } from './town';

/**
 * The Teleporter: bought at a magic shop, kept in the bag, never used up. The
 * player picks any spot on the world map and confirms it; the trip lands on
 * the nearest open ground to that spot.
 */

export interface TeleportSpot {
  readonly areaX: number;
  readonly areaY: number;
  readonly tileX: number;
  readonly tileY: number;
}

export function teleportBlockedReason(state: GameState): string | null {
  if (state.pendingRespawn) return 'Choose where to awaken first.';
  if (state.inventory.teleporter < 1) return 'Needs a Teleporter (0/1)';
  // Temple and dungeon interiors are instances off the world map.
  if (!isWithinWorldBounds(state.currentArea.x, state.currentArea.y)) return 'The Teleporter doesn’t work in here. Go outside first.';
  return null;
}

/**
 * Where a teleport aimed at `spot` lands: that tile, or the nearest one with
 * clear, dry, level ground. Read-only, so the map can name the landing before
 * the player agrees to it, and looking at a region does not visit it.
 */
export function teleportLanding(state: GameState, spot: TeleportSpot): TeleportSpot | null {
  const { areaX, areaY } = spot;
  if (!isWithinWorldBounds(areaX, areaY) || !Number.isInteger(spot.tileX) || !Number.isInteger(spot.tileY)) return null;
  const there: GameState = areaX === state.currentArea.x && areaY === state.currentArea.y ? state
    : { ...state, ...previewAreaActivation(state, describeArea(state.seed, areaX, areaY)) };
  const area = there.currentArea;
  const taken = new Set<string>();
  for (const building of there.buildings) {
    const { tilesWide, tilesHigh } = effectiveBuildingDimensions(building);
    for (let y = 0; y < tilesHigh; y += 1) for (let x = 0; x < tilesWide; x += 1) taken.add(`${building.tileX + x},${building.tileY + y}`);
  }
  for (const thing of [...there.resourceNodes.filter((node) => node.hp > 0), ...there.containers]) {
    taken.add(`${Math.floor(thing.x / TILE_SIZE)},${Math.floor(thing.y / TILE_SIZE)}`);
  }
  const platforms = worldPlatforms(there);
  const clear = (x: number, y: number): boolean => x > 0 && y > 0 && x < WORLD_TILES - 1 && y < WORLD_TILES - 1
    && !taken.has(`${x},${y}`)
    && terrainCapabilities(terrainAtWithBuildings(there.seed, area, there.buildings, x, y)).walkable
    && !isTownFootprintTile(x, y, area.key)
    && !isTownPositionBlocked(there, (x + 0.5) * TILE_SIZE, (y + 0.5) * TILE_SIZE)
    && !platforms.some((platform) => platformContains(platform, x + 0.5, y + 0.5));
  for (let radius = 0; radius < WORLD_TILES; radius += 1) {
    let best: { x: number; y: number; distance: number } | null = null;
    for (let dy = -radius; dy <= radius; dy += 1) {
      // Only the ring's edge: the inside was searched on the way out.
      for (let dx = -radius; dx <= radius; dx += Math.abs(dy) === radius ? 1 : Math.max(1, radius * 2)) {
        const distance = dx * dx + dy * dy;
        if ((!best || distance < best.distance) && clear(spot.tileX + dx, spot.tileY + dy)) {
          best = { x: spot.tileX + dx, y: spot.tileY + dy, distance };
        }
      }
    }
    if (best) return { areaX, areaY, tileX: best.x, tileY: best.y };
  }
  return null;
}

/** Carry the player to the open ground nearest `spot`. The Teleporter is kept. */
export function teleportTo(state: GameState, spot: TeleportSpot): CommandResult {
  const blocked = teleportBlockedReason(state);
  if (blocked) return { ok: false, message: blocked };
  const landing = teleportLanding(state, spot);
  if (!landing || !enterWorldArea(state, landing.areaX, landing.areaY)) return { ok: false, message: 'There is nowhere to land there.' };
  const player = state.player;
  player.x = landing.tileX * TILE_SIZE + TILE_SIZE / 2;
  player.y = landing.tileY * TILE_SIZE + TILE_SIZE / 2;
  delete player.elevation; delete player.verticalVelocity; delete player.hoverElevation;
  player.traversalMode = 'foot';
  state.dangerExposureStartedAtTick = null;
  state.activeSearch = null;
  stopFishing(state);
  return { ok: true, message: `Teleported to ${state.currentArea.name} · X ${landing.tileX}, Y ${landing.tileY}` };
}
