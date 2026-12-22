export const ELARIS_SQUARE = { x: 82, y: 85, radius: 6.4 } as const;
export const GREAT_PURIFIER = { x: ELARIS_SQUARE.x, z: 76 } as const;
export const FOUNTAIN = { kind: 'fountain', x: 91.5, z: 80.5, w: 3, d: 3 } as const;

export function inCivicCourtyard(x: number, z: number): boolean {
  return inFountainCourt(x, z) || (x - GREAT_PURIFIER.x) ** 2 + (z - GREAT_PURIFIER.z) ** 2 < 2.9 ** 2;
}

export function inFountainCourt(x: number, z: number): boolean {
  return (x - FOUNTAIN.x) ** 2 + (z - FOUNTAIN.z) ** 2 < 16;
}

/** Static masonry remains on these lots even while a district is in ruins. */
export const ELARIS_LOTS = [
  { kind: 'terrace', district: 'tavern', x: 74.5, z: 91, w: 3, d: 2 },
  { kind: 'terrace', district: 'market', x: 99.5, z: 89, w: 3, d: 2 },
  FOUNTAIN,
  { kind: 'bench', x: FOUNTAIN.x - 3, z: FOUNTAIN.z, w: 1, d: 3 },
  { kind: 'bench', x: FOUNTAIN.x + 3, z: FOUNTAIN.z, w: 1, d: 3 },
  { kind: 'stall', x: 90.5, z: 89, w: 3, d: 2 },
  { kind: 'stall', x: 95.5, z: 89, w: 3, d: 2 },
  { kind: 'cottage', x: 82, z: 103, w: 4, d: 4 },
  { kind: 'cottage', x: 90, z: 102, w: 4, d: 4 },
] as const;
export type ElarisLot = typeof ELARIS_LOTS[number];

export function elarisLotAt(x: number, z: number): ElarisLot | undefined {
  if (x < 73 || x >= 101 || z < FOUNTAIN.z - FOUNTAIN.d/2 || z >= 105) return;
  return ELARIS_LOTS.find(lot => x >= lot.x - lot.w/2 && x < lot.x + lot.w/2
    && z >= lot.z - lot.d/2 && z < lot.z + lot.d/2);
}
