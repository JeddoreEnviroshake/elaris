import { townInteriorDefinition } from '../../src/content/interiors';
import { townBuildingsInArea, type TownBuildingId } from '../../src/content/townBuildings';

/**
 * Where a player stands to use a spot inside a town building, in tiles, from
 * the same content the game places the resident with. Rooms get rearranged, so
 * a spec that writes the numbers down goes stale.
 */
export function hotspotTile(areaKey: string, buildingId: TownBuildingId, hotspotId: string): { x: number; y: number } {
  const building = townBuildingsInArea(areaKey).find(candidate => candidate.id === buildingId)!;
  const hotspot = townInteriorDefinition(building).hotspots.find(candidate => candidate.id === hotspotId)!;
  return { x: building.footprint.tileX + hotspot.x, y: building.footprint.tileY + hotspot.y };
}
