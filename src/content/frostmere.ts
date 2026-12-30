import type { TemplePlatform } from './templeElevation';

// Non-coordinate keys keep these disposable fixtures out of generated worlds.
export const FROSTMERE = 'preview-frostmere';
export const EMPTY_BASIN = 'preview-empty';
export const isBasin = (key: string) => key === FROSTMERE || key === EMPTY_BASIN;
export const lake = { x: 81, y: 83, rx: 38, ry: 32 };
export const peaks = [[41, 35, 50, 26], [69, 32, 58, 35], [86, 29, 50, 44], [106, 34, 47, 29], [125, 38, 36, 23]] as const;
export const bell = { x: 81, y: 82 };
export const bridgeStart = { x: 81, y: 101, elevation: 1000 };

function block(id: string, x: number, y: number, w: number, h: number, top: number): TemplePlatform {
  return { id, x, y, w, h, bottom: 0, top };
}

export const court = block('court', 73, 75, 16, 14, 2400);
export const landing = block('landing', 78, 89, 6, 5, 2400);
export const pier = block('pier', 78, 100, 6, 16, 1000);
const steps = Array.from({ length: 4 }, (_, i) => block('stair-' + i, 78, 119 - i, 6, 1, (i + 1) * 250));
export const span = Array.from({ length: 6 }, (_, i) => ({
  ...block('span-' + i, 78, 99 - i, 6, 1, 1000 + (i + 1) * 200), bottom: 900,
}));
export const basinPlatforms = [
  ...steps, pier, landing, court,
  block('west-wall', 73, 75, 1, 12, 5100), block('east-wall', 88, 75, 1, 12, 5100),
  block('north-wall', 74, 75, 14, 1, 6000),
  block('tower-left', 78, 81, 1, 2, 9800), block('tower-right', 83, 81, 1, 2, 9800),
  { ...block('lintel', 78, 81, 6, 2, 10500), bottom: 9800 },
  // A climbable western shoulder, with a flat viewpoint.
  ...Array.from({ length: 32 }, (_, i) => block('trail-' + i, 30, 108 - i, 8, 1, (i + 1) * 250)),
  block('lookout', 28, 70, 12, 7, 8000),
];
export const joinedPlatforms = [...basinPlatforms, ...span];

// Keep the distant crest inaccessible until the mountain has a playable surface.
export function basinTerrain(x: number, y: number) {
  if (y < 62 && peaks.some(([cx, cy, width]) =>
    (x + .5 - cx) ** 2 + (y + .5 - cy) ** 2 < (width / 2) ** 2)) return 'rock-wall';
  return lakeTerrain(x, y);
}

export function lakeTerrain(x: number, y: number) {
  const d = ((x + .5 - lake.x) / lake.rx) ** 2 + ((y + .5 - lake.y) / lake.ry) ** 2;
  return d >= 1 ? 'ground' : d > .84 ? 'shallow-water' : 'deep-water';
}
