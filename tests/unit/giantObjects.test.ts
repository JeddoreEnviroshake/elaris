import { describe, expect, it } from 'vitest';
import { TILE_SIZE, WORLD_TILES } from '../../src/config/platform';
import { APP_VERSION, WORLD_GEN_VERSION } from '../../src/config/versions';
import { isDungeonApproach } from '../../src/content/dungeons';
import { isRoadPosition } from '../../src/content/roads';
import { globeRimDepthTiles } from '../../src/content/snowGlobe';
import { wildernessReserved } from '../../src/content/wildernessLandforms';
import { geographyWaterDistance } from '../../src/content/worldGeography';
import { migrateToCurrent } from '../../src/persistence/migrations';
import { describeArea } from '../../src/simulation/areas';
import {
  GIANT_OBJECT_KINDS, areaGiantObject, giantObjectClearingKey, giantObjectCovers, giantObjectSolidAt, giantObjectTiles,
  isGiantObjectArea, standingGiantObject, type GiantObjectPlacement,
} from '../../src/simulation/giantObjects';
import { terrainAt, terrainAtWithBuildings } from '../../src/simulation/landscape';
import { areaSites, areaVault, siteOverlapsRect } from '../../src/simulation/sites';
import { createInitialState } from '../../src/simulation/state';
import { generateAreaContainers, generateAreaResourceNodes } from '../../src/simulation/worldGeneration';

const SEEDS = [415, 42, 12345, 987654];

function everyGiant(seed: number): Array<{ x: number; y: number; giant: GiantObjectPlacement }> {
  const found: Array<{ x: number; y: number; giant: GiantObjectPlacement }> = [];
  for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) {
    const giant = areaGiantObject(seed, x, y);
    if (giant) found.push({ x, y, giant });
  }
  return found;
}

describe('giant fallen objects', () => {
  it('lie in roughly one wilderness area in three, never in authored places', () => {
    const kinds = new Set<string>();
    for (const seed of SEEDS) {
      const giants = everyGiant(seed);
      expect(giants.length).toBeGreaterThanOrEqual(6);
      expect(giants.length).toBeLessThanOrEqual(20);
      for (const { x, y, giant } of giants) {
        expect(isGiantObjectArea(x, y)).toBe(true);
        kinds.add(giant.kind);
      }
    }
    expect(isGiantObjectArea(0, 0)).toBe(false);
    expect(isGiantObjectArea(3, 3)).toBe(false);
    expect(kinds.size).toBe(GIANT_OBJECT_KINDS.length);
    expect(areaGiantObject(415, 4, 0)).toBeNull();
  });

  it('is the same every time for the same world', () => {
    for (const { x, y, giant } of everyGiant(42)) expect(areaGiantObject(42, x, y)).toEqual(giant);
  });

  it('keeps clear of roads, water, sites, highlands, cave mouths and the rim', () => {
    for (const seed of SEEDS) {
      for (const { x, y, giant } of everyGiant(seed)) {
        const area = describeArea(seed, x, y);
        const sites = [...areaSites(seed, area, 99), ...[areaVault(seed, area)].filter(site => site !== null)];
        for (const tile of giantObjectTiles(giant)) {
          const [tx, ty] = tile.split(',').map(Number) as [number, number];
          expect(isRoadPosition(area.key, tx, ty, 1)).toBe(false);
          expect(geographyWaterDistance(seed, x * WORLD_TILES + tx, y * WORLD_TILES + ty)).toBeGreaterThanOrEqual(2);
          expect(wildernessReserved(seed, area, tx, ty, 0)).toBe(false);
          expect(isDungeonApproach(area.key, tx, ty, 0)).toBe(false);
          expect(globeRimDepthTiles(x, y, tx, ty)).toBeLessThan(0);
          expect(sites.some(site => siteOverlapsRect(site, tx - 2, ty - 2, 5, 5))).toBe(false);
        }
      }
    }
  });

  it('matches the models: a ring thimble with an open door and a walkable floor', () => {
    const thimble = { kind: 'thimble', tileX: 80, tileY: 80, quarterTurns: 0 } as const;
    expect(giantObjectCovers(thimble, 80, 80)).toBe(false);   // floor inside
    expect(giantObjectCovers(thimble, 80, 84)).toBe(false);   // doorway on +Z
    expect(giantObjectCovers(thimble, 80, 76)).toBe(true);    // back wall
    expect(giantObjectCovers(thimble, 84, 80)).toBe(true);
    const turned = { ...thimble, quarterTurns: 1 } as const;  // door now faces +X
    expect(giantObjectCovers(turned, 84, 80)).toBe(false);
    expect(giantObjectCovers(turned, 80, 84)).toBe(true);
    const match = { kind: 'matchstick', tileX: 80, tileY: 80, quarterTurns: 0 } as const;
    expect(giantObjectTiles(match)).toHaveLength(25);
    expect(giantObjectTiles({ ...match, quarterTurns: 1 }).every(tile => tile.endsWith(',80'))).toBe(true);
  });

  it('blocks movement over the terrain without changing the terrain itself', () => {
    const seed = 415;
    const { x, y, giant } = everyGiant(seed)[0]!;
    const area = describeArea(seed, x, y);
    const [tx, ty] = giantObjectTiles(giant)[0]!.split(',').map(Number) as [number, number];
    expect(terrainAt(seed, area, tx, ty)).not.toBe('rock-wall');
    expect(terrainAtWithBuildings(seed, area, [], tx, ty)).toBe('rock-wall');
    const cleared = { ...area, landClearingTiles: [giantObjectClearingKey(giant)] };
    expect(standingGiantObject(seed, cleared)).toBeNull();
    expect(giantObjectSolidAt(seed, cleared, tx, ty)).toBe(false);
    expect(terrainAtWithBuildings(seed, cleared, [], tx, ty)).not.toBe('rock-wall');
  });

  it('gets no new resource nodes or caches on or beside it', () => {
    for (const { x, y, giant } of everyGiant(42).slice(0, 6)) {
      const landscape = describeArea(42, x, y);
      const nodes = generateAreaResourceNodes(42, { tree: 600, stone: 300, metal: 60, plant: 100, 'berry-bush': 60 }, false, undefined, landscape);
      const containers = generateAreaContainers(42, 'test', false, landscape, 42, landscape.key, 80);
      for (const entity of [...nodes, ...containers]) {
        const tx = Math.floor(entity.x / TILE_SIZE), ty = Math.floor(entity.y / TILE_SIZE);
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          expect(giantObjectCovers(giant, tx + dx, ty + dy)).toBe(false);
        }
      }
    }
  });
});

describe('giant object save migration (v156 → v157)', () => {
  const seed = 415;
  const { x, y, giant } = everyGiant(seed)[0]!;
  const key = `${x},${y}`;
  const [tx, ty] = giantObjectTiles(giant)[0]!.split(',').map(Number) as [number, number];
  const under = { id: 'under-tree', kind: 'tree', x: tx * TILE_SIZE + 8, y: ty * TILE_SIZE + 8, hp: 3, maxHp: 3, renewAtTick: null };
  const save = (state: unknown) => ({
    meta: { saveVersion: 156, worldGenVersion: WORLD_GEN_VERSION - 1, contentVersion: 125, appVersion: APP_VERSION, savedAt: 0 }, state,
  });
  const visitedWith = (buildings: unknown[]) => {
    const state = createInitialState(seed) as unknown as Record<string, unknown>;
    const visited = { ...describeArea(seed, x, y), resourceNodes: [under], wildCreatures: [], groundDrops: [], containers: [], buildings, raiders: [] };
    return { ...structuredClone(state), visitedAreas: { [key]: visited } };
  };
  type Snapshot = { resourceNodes: unknown[]; landClearingTiles?: string[] };

  it('drops what lay under a giant in an empty spot', () => {
    const migrated = migrateToCurrent(save(visitedWith([]))).save;
    const area = (migrated.state.visitedAreas as Record<string, Snapshot>)[key]!;
    expect(area.resourceNodes).toEqual([]);
    expect(area.landClearingTiles).toBeUndefined();
    expect(migrated.meta.worldGenVersion).toBe(WORLD_GEN_VERSION);
  });

  it('leaves out the giant where the player already built', () => {
    const building = { id: 'b1', definitionId: 'wood-wall', tileX: tx, tileY: ty, rotated: false };
    const migrated = migrateToCurrent(save(visitedWith([building]))).save;
    const area = (migrated.state.visitedAreas as Record<string, Snapshot>)[key]!;
    expect(area.resourceNodes).toHaveLength(1);
    expect(area.landClearingTiles).toContain(giantObjectClearingKey(giant));
  });
});
