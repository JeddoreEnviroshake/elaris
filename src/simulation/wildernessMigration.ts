import { TILE_SIZE, WORLD_TILES } from '../config/platform';
import { buildableById } from '../content/buildingParts';
import { isResourceClearOfRoad, isRoadPosition } from '../content/roads';
import { isWithinTownPrecinct } from '../content/townBuildings';
import { isWildernessArea } from '../content/worldGeography';
import { wildernessReserved, wildernessGroundBlocked } from '../content/wildernessLandforms';
import { effectiveBuildingDimensions } from './buildingGeometry';
import { terrainAtWithBuildings, terrainAllows } from './landscape';
import type { AreaDescriptor, AreaSnapshot, GameState } from './state';

/** One-time terrain adoption: keep all player property and object identities.
 * Naturally scattered objects move off new water/cliffs without restocking. */
export function reconcileWildernessGeography(
  state: GameState,
  onlyArea?: string | ((area: AreaDescriptor) => boolean),
  changedTile?: (areaKey: string, x: number, y: number) => boolean,
): void {
  const reconcile = (area: AreaDescriptor, data: Pick<AreaSnapshot, 'buildings' | 'groundDrops' | 'resourceNodes' | 'containers' | 'wildCreatures' | 'raiders'>) => {
    if (!isWildernessArea(area) || (typeof onlyArea === 'string' ? area.key !== onlyArea : onlyArea && !onlyArea(area))) return;
    const affected = (x: number, y: number) => changedTile?.(area.key, x, y) ?? true;
    const clearings = new Set(area.landClearingTiles ?? []);
    const protect = (x: number, y: number, width: number, height: number, margin: number) => {
      for (let z = Math.max(0, y - margin); z < Math.min(WORLD_TILES, y + height + margin); z++)
        for (let px = Math.max(0, x - margin); px < Math.min(WORLD_TILES, x + width + margin); px++) {
          if (affected(px, z)) clearings.add(`${px},${z}`);
        }
    };
    for (const building of data.buildings) {
      if (!changedTile && buildableById(building.definitionId).landscapeKind) continue;
      const size = effectiveBuildingDimensions(building); protect(building.tileX, building.tileY, size.tilesWide, size.tilesHigh, 2);
    }
    for (const drop of data.groundDrops) protect(Math.floor(drop.x / TILE_SIZE), Math.floor(drop.y / TILE_SIZE), 1, 1, 1);
    if (area === state.currentArea) {
      for (const drop of [...state.blueprintDrops, ...state.toolDrops]) {
        protect(Math.floor(drop.x / TILE_SIZE), Math.floor(drop.y / TILE_SIZE), 1, 1, 1);
      }
    }
    if (clearings.size) area.landClearingTiles = [...clearings];
    const occupied = new Set(data.resourceNodes.map(n => `${Math.floor(n.x / TILE_SIZE)},${Math.floor(n.y / TILE_SIZE)}`));
    const dry = (x: number, y: number) => terrainAllows(terrainAtWithBuildings(state.seed, area, data.buildings, x, y), 'foot')
      && !wildernessGroundBlocked(state.seed, area, x + .5, y + .5);
    const nearest = (startX: number, startY: number, allowed: (x: number, y: number) => boolean) => {
      for (let radius = 0; radius < WORLD_TILES; radius++) {
        for (let dy = -radius; dy <= radius; dy++) for (let dx = -radius; dx <= radius; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== radius) continue;
          const x = startX + dx, y = startY + dy;
          if (x >= 1 && y >= 1 && x < WORLD_TILES - 1 && y < WORLD_TILES - 1 && allowed(x, y)) return { x: x * TILE_SIZE + TILE_SIZE / 2, y: y * TILE_SIZE + TILE_SIZE / 2 };
        }
      }
      return null;
    };
    for (const node of data.resourceNodes) {
      const x = Math.floor(node.x / TILE_SIZE), y = Math.floor(node.y / TILE_SIZE);
      if (!affected(x, y)) continue;
      const valid = (px: number, py: number) => dry(px, py) && !wildernessReserved(state.seed, area, px, py)
        && !(changedTile && affected(px, py))
        && !isWithinTownPrecinct((px + .5) * TILE_SIZE, (py + .5) * TILE_SIZE, area.key)
        && !clearings.has(`${px},${py}`) && isResourceClearOfRoad(area.key, { ...node, x: (px + .5) * TILE_SIZE, y: (py + .5) * TILE_SIZE });
      if (valid(x, y)) continue;
      occupied.delete(`${x},${y}`);
      const target = nearest(x, y, (px, py) => valid(px, py) && !occupied.has(`${px},${py}`));
      if (target) { node.x = target.x; node.y = target.y; occupied.add(`${Math.floor(node.x / TILE_SIZE)},${Math.floor(node.y / TILE_SIZE)}`); }
    }
    for (const entity of [...data.containers, ...data.wildCreatures, ...data.raiders]) {
      const x = Math.floor(entity.x / TILE_SIZE), y = Math.floor(entity.y / TILE_SIZE);
      if (!affected(x, y)) continue;
      const valid = (px: number, py: number) => dry(px, py) && !wildernessReserved(state.seed, area, px, py)
        && !(changedTile && affected(px, py))
        && !isWithinTownPrecinct((px + .5) * TILE_SIZE, (py + .5) * TILE_SIZE, area.key)
        && !isRoadPosition(area.key, px + .5, py + .5, 1) && !clearings.has(`${px},${py}`);
      if (valid(x, y)) continue;
      const target = nearest(x, y, valid);
      if (target) {
        entity.x = target.x; entity.y = target.y;
        if ('homeX' in entity) { entity.homeX = target.x; entity.homeY = target.y; }
      }
    }
    if (area === state.currentArea) {
      const boat = state.player.traversalMode === 'boat';
      const valid = (x: number, y: number) => boat ? terrainAllows(terrainAtWithBuildings(state.seed, area, data.buildings, x, y), 'boat') : dry(x, y);
      const x = Math.floor(state.player.x / TILE_SIZE), y = Math.floor(state.player.y / TILE_SIZE);
      if (affected(x, y) && !valid(x, y)) {
        const target = nearest(x, y, valid);
        if (target) {
          state.player.x = target.x; state.player.y = target.y;
          delete state.player.elevation; delete state.player.verticalVelocity; delete state.player.hoverElevation;
        }
      }
    }
  };
  reconcile(state.currentArea, state);
  for (const area of Object.values(state.visitedAreas)) reconcile(area, area);
}
