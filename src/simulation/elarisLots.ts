import { elarisLotAt, type ElarisLot } from '../content/elarisLots';
import { effectiveBuildingDimensions } from './buildingGeometry';
import type { GameState } from './state';

// Pre-expansion saves may already have a home here. Always yield to player property.
export function lotAvailable(state: GameState, lot: ElarisLot): boolean {
  return !state.buildings.some(b => {
    const size = effectiveBuildingDimensions(b);
    return b.tileX < lot.x + lot.w/2 && b.tileX + size.tilesWide > lot.x - lot.w/2
      && b.tileY < lot.z + lot.d/2 && b.tileY + size.tilesHigh > lot.z - lot.d/2;
  });
}

export function districtBlocks(state: GameState, x: number, z: number): boolean {
  const lot = elarisLotAt(x, z);
  if (!lot || !lotAvailable(state, lot)) return false;
  if (lot.kind === 'fountain') return Math.hypot(x-lot.x, z-lot.z) < 1.45;
  return true;
}
