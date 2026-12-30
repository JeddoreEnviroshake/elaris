export const STILLWATER_CAUSEWAY = {
  areaKey: '-1,3',
  name: 'Lantern Causeway',
  footprint: { tileX: 68, tileY: 76, tilesWide: 22, tilesHigh: 9 },
  road: { start: { x: 78.5, y: 76.5 }, end: { x: 78.5, y: 85 }, width: 3 },
  bell: { x: 83.5, y: 77.5 },
} as const;

export function isStillwaterCausewayArea(areaKey: string, x: number, y: number, margin = 0): boolean {
  if (areaKey !== STILLWATER_CAUSEWAY.areaKey) return false;
  const { tileX, tileY, tilesWide, tilesHigh } = STILLWATER_CAUSEWAY.footprint;
  return x >= tileX - margin && x < tileX + tilesWide + margin
    && y >= tileY - margin && y < tileY + tilesHigh + margin;
}

export function isStillwaterDeckTile(areaKey: string, x: number, y: number): boolean {
  return areaKey === STILLWATER_CAUSEWAY.areaKey && x >= 77 && x < 80 && y >= 77 && y < 84;
}

/** Signed bank distance in tiles. A second, smaller lobe gives the channel a curved shore. */
export function stillwaterBankDistance(x: number, y: number): number {
  return Math.min(
    (Math.hypot((x - 78.1) / 9, (y - 80.7) / 2.6) - 1) * 2.6,
    (Math.hypot((x - 84) / 4.9, (y - 81.4) / 1.85) - 1) * 1.85,
  );
}

/** The same late-day window as the sky, starting once sunset is clearly underway. */
export function isReedlightDusk(phase: 'safe' | 'danger', safeProgress: number): boolean {
  return phase === 'safe' && safeProgress >= .73;
}
