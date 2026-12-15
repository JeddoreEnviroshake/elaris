/** Static masonry remains on these lots even while a district is in ruins. */
export const ELARIS_LOTS = [
  { kind: 'terrace', district: 'tavern', x: 74.5, z: 91, w: 3, d: 2 },
  { kind: 'terrace', district: 'market', x: 99.5, z: 89, w: 3, d: 2 },
  { kind: 'fountain', x: 86.5, z: 81.5, w: 3, d: 3 },
  { kind: 'stall', x: 90.5, z: 89, w: 3, d: 2 },
  { kind: 'stall', x: 95.5, z: 89, w: 3, d: 2 },
  { kind: 'cottage', x: 82, z: 103, w: 4, d: 4 },
  { kind: 'cottage', x: 90, z: 102, w: 4, d: 4 },
] as const;
export type ElarisLot = typeof ELARIS_LOTS[number];

export function elarisLotAt(x: number, z: number): ElarisLot | undefined {
  if (x < 73 || x >= 101 || z < 80 || z >= 105) return;
  return ELARIS_LOTS.find(lot => x >= lot.x - lot.w/2 && x < lot.x + lot.w/2
    && z >= lot.z - lot.d/2 && z < lot.z + lot.d/2);
}
