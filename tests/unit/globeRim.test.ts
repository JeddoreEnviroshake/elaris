import { describe, expect, it } from 'vitest';
import { TILE_SIZE, WORLD_TILES } from '../../src/config/platform';
import { APP_VERSION, WORLD_GEN_VERSION } from '../../src/config/versions';
import {
  GLOBE_CORNER_RADIUS_TILES, globeGroundRadiusTiles, globeRimDepthTiles, globeRimTiles, isBeyondGlobeRim, worldHalfSpanTiles,
} from '../../src/content/snowGlobe';
import { TEMPLES } from '../../src/content/temples';
import { templeTerrainAt } from '../../src/simulation/templeTerrain';
import { isRegionalLandmarkTileClear } from '../../src/content/regions';
import { isDungeonApproach } from '../../src/content/dungeons';
import { areaSites, siteOverlapsRect } from '../../src/simulation/sites';
import { terrainAt } from '../../src/simulation/landscape';
import { generateAreaContainers, generateAreaResourceNodes } from '../../src/simulation/worldGeneration';
import { createInitialState } from '../../src/simulation/state';
import { migrateToCurrent } from '../../src/persistence/migrations';

const CORNERS = [[3, 3], [-3, -3], [-3, 3], [3, -3]] as const;
/** Authored things must stand at least this far inside the curve. */
const FOOTPRINT_MARGIN_TILES = 4;

describe('globe rim geometry', () => {
  it('cuts only the outer tip of the four corner areas', () => {
    for (let ax = -3; ax <= 3; ax += 1) {
      for (let ay = -3; ay <= 3; ay += 1) {
        const corner = Math.abs(ax) === 3 && Math.abs(ay) === 3;
        expect(globeRimTiles(ax, ay).length > 0).toBe(corner);
      }
    }
    // Roughly the corner square minus a quarter circle.
    const expected = GLOBE_CORNER_RADIUS_TILES ** 2 * (1 - Math.PI / 4);
    for (const [ax, ay] of CORNERS) {
      expect(Math.abs(globeRimTiles(ax, ay).length - expected)).toBeLessThan(expected * .15);
    }
    expect(isBeyondGlobeRim(3, 3, WORLD_TILES - 1, WORLD_TILES - 1)).toBe(true);
    expect(isBeyondGlobeRim(-3, -3, 0, 0)).toBe(true);
    expect(isBeyondGlobeRim(3, 3, 80, 80)).toBe(false);
  });

  it('never cuts temple or cave instances, which live outside the world', () => {
    for (const temple of TEMPLES) {
      expect(globeRimDepthTiles(temple.instance.x, temple.instance.y, 0, 0)).toBe(-Infinity);
    }
  });

  it('sizes the glass from the rounded outline', () => {
    const inner = worldHalfSpanTiles() - GLOBE_CORNER_RADIUS_TILES;
    expect(globeGroundRadiusTiles()).toBeGreaterThan(Math.hypot(inner, inner) + GLOBE_CORNER_RADIUS_TILES);
  });
});

describe('globe rim footprints', () => {
  it('keeps every temple, landmark, cave approach and field site whole', () => {
    for (const [ax, ay] of CORNERS) {
      const key = `${ax},${ay}`;
      const sites = [1, 77, 4242].flatMap(seed => areaSites(seed, { key, x: ax, y: ay, theme: 'meadow', seed } as never));
      for (let y = 0; y < WORLD_TILES; y += 1) {
        for (let x = 0; x < WORLD_TILES; x += 1) {
          const depth = globeRimDepthTiles(ax, ay, x, y);
          if (depth <= -FOOTPRINT_MARGIN_TILES) continue;
          const claim = templeTerrainAt(key, x, y) ? 'temple'
            : isRegionalLandmarkTileClear(key, x, y, 8) ? 'landmark'
              : isDungeonApproach(key, x, y) ? 'cave approach'
                : sites.some(site => siteOverlapsRect(site, x, y, 1, 1)) ? 'site'
                  : null;
          expect(claim, `${claim} at ${key} ${x},${y} is within ${FOOTPRINT_MARGIN_TILES} tiles of the rim`).toBeNull();
        }
      }
    }
  });

  it('keeps every temple door well inside', () => {
    for (const temple of TEMPLES) {
      const [ax, ay] = temple.areaKey.split(',').map(Number) as [number, number];
      expect(globeRimDepthTiles(ax, ay, temple.door.tileX, temple.door.tileY)).toBeLessThan(-20);
    }
  });
});

describe('globe rim terrain', () => {
  it('is impassable rock, even where a road ran to the edge', () => {
    for (const [ax, ay] of CORNERS) {
      const area = { key: `${ax},${ay}`, x: ax, y: ay, theme: 'meadow' as const };
      for (const tile of globeRimTiles(ax, ay)) {
        const [x, y] = tile.split(',').map(Number) as [number, number];
        expect(terrainAt(9, area, x, y)).toBe('rock-wall');
      }
    }
  });

  it('stays land under a saved clearing', () => {
    const area = { key: '3,3', x: 3, y: 3, theme: 'meadow' as const, landClearingTiles: globeRimTiles(3, 3) };
    expect(terrainAt(9, area, WORLD_TILES - 1, WORLD_TILES - 1)).not.toBe('rock-wall');
  });

  it('gets no new resource nodes or caches', () => {
    for (const [ax, ay] of CORNERS) {
      const landscape = { key: `${ax},${ay}`, x: ax, y: ay, theme: 'meadow' as const };
      const nodes = generateAreaResourceNodes(31, { tree: 400, stone: 200, metal: 60, plant: 100, 'berry-bush': 60 }, false, undefined, landscape);
      const containers = generateAreaContainers(31, 'test', false, landscape, 31, '0,0', 40);
      for (const entity of [...nodes, ...containers]) {
        expect(isBeyondGlobeRim(ax, ay, Math.floor(entity.x / TILE_SIZE), Math.floor(entity.y / TILE_SIZE))).toBe(false);
      }
    }
  });
});

describe('globe rim save migration (v155 → v156)', () => {
  const corner = { key: '3,3', x: 3, y: 3, name: 'Corner', theme: 'meadow', seed: 3 };
  const tip = { x: (WORLD_TILES - 2) * TILE_SIZE + 8, y: (WORLD_TILES - 2) * TILE_SIZE + 8 };
  const node = { id: 'tip-tree', kind: 'tree', ...tip, hp: 3, maxHp: 3, renewAtTick: null };
  const save = (state: unknown) => ({
    meta: { saveVersion: 155, worldGenVersion: WORLD_GEN_VERSION - 1, contentVersion: 125, appVersion: APP_VERSION, savedAt: 0 }, state,
  });

  it('drops stranded nodes from an empty tip', () => {
    const state = createInitialState(5) as unknown as Record<string, unknown>;
    const visited = { ...corner, resourceNodes: [node], wildCreatures: [], groundDrops: [], containers: [], buildings: [], raiders: [] };
    const raw = { ...structuredClone(state), visitedAreas: { '3,3': visited } };
    const migrated = migrateToCurrent(save(raw)).save;
    const area = (migrated.state.visitedAreas as Record<string, { resourceNodes: unknown[]; landClearingTiles?: string[] }>)['3,3']!;
    expect(area.resourceNodes).toEqual([]);
    expect(area.landClearingTiles).toBeUndefined();
    expect(migrated.meta.worldGenVersion).toBe(WORLD_GEN_VERSION);
  });

  it('keeps a tip that holds a building as land', () => {
    const state = createInitialState(5) as unknown as Record<string, unknown>;
    const building = { id: 'b1', definitionId: 'wood-wall', tileX: WORLD_TILES - 3, tileY: WORLD_TILES - 3, rotated: false };
    const visited = { ...corner, resourceNodes: [node], wildCreatures: [], groundDrops: [], containers: [], buildings: [building], raiders: [] };
    const raw = { ...structuredClone(state), visitedAreas: { '3,3': visited } };
    const migrated = migrateToCurrent(save(raw)).save;
    const area = (migrated.state.visitedAreas as Record<string, { resourceNodes: unknown[]; landClearingTiles?: string[] }>)['3,3']!;
    expect(area.resourceNodes).toHaveLength(1);
    expect(area.landClearingTiles).toEqual(expect.arrayContaining(globeRimTiles(3, 3)));
  });
});
