import * as THREE from 'three';
import { TILE_SIZE } from '../config/platform';
import { townBuildingsInArea } from '../content/townBuildings';
import { TOWN_PERIMETER_SEGMENTS } from '../content/townDefences';
import { previewAreaActivation, previewAreaResourceNodes } from '../simulation/areas';
import { verdantMillArt } from './verdantMillArt';
import { fountainTime } from './fountainCourt';
import { coordinateHash } from '../simulation/biomes';
import { civicStagesDone, isTownBuildingMended, isTownBuildingStanding } from '../simulation/elarisFall';
import { VERDANT_HALL_RISE_HEIGHT, civicRiseHeight } from './townLook';
import type { AreaDescriptor, GameState, ResourceNodeState } from '../simulation/state';
import { continuationRegions } from './areaContinuation';
import { HEIGHT_RANGE } from './terrainRelief';
import type { TerrainVisibility } from './terrainVisibility';
import { VisibleGroup } from './visibleGroup';
import type { ModelLibrary, ModelPlacement } from './modelLibrary';
import { QuaterniusArt, buildStyledSettlement } from './quaterniusArt';
import type { RegionalTrees } from './regionalTrees';
import { ROCK_BASE_Y, TREE_BASE_Y } from './resourceGrounding';

/**
 * Neighbour trees within this many tiles of the shared border draw at full
 * detail; past it the player is always farther than the distance at which
 * performance mode already swaps home trees for silhouettes (24 tiles).
 */
export const CONTINUATION_DETAIL_DEPTH = 24;

/** Group placements by 32-tile chunk, matching the entity chunk index. */
function byChunk<T extends { x: number; z: number }>(items: readonly T[]): T[][] {
  const chunks = new Map<string, T[]>();
  for (const item of items) {
    const key = `${Math.floor(item.x / 32)},${Math.floor(item.z / 32)}`;
    const list = chunks.get(key) ?? [];
    list.push(item); chunks.set(key, list);
  }
  return [...chunks.values()];
}

export interface ContinuationSceneryOptions {
  /** Silhouettes only, no small plants: for a home area already near budget. */
  readonly lightweight: boolean;
}

export interface ContinuationSceneryStats {
  trees: number;
  detailedTrees: number;
  rocks: number;
  plants: number;
  buildings: number;
}

/**
 * Read-only scenery past the area edge: the neighbours' trees, rocks, ore,
 * plants and settlement shells, drawn as instanced batches (a few draws per
 * neighbour). Nothing here is interactive, collides, or writes to state, and
 * unvisited neighbours are previewed without counting as a visit.
 */
export class ContinuationScenery {
  readonly root = new THREE.Group();
  readonly stats: ContinuationSceneryStats = { trees: 0, detailedTrees: 0, rocks: 0, plants: 0, buildings: 0 };
  private readonly art: QuaterniusArt;
  private static readonly previews = new Map<string, readonly ResourceNodeState[]>();

  constructor(models: ModelLibrary, private readonly trees: RegionalTrees, private readonly visibility?: TerrainVisibility) {
    this.root.name = 'landscape.continuation-scenery';
    this.art = new QuaterniusArt(models, this.root);
  }

  /** Call after `root` is in the scene: model batches attach only to a live root. */
  build(state: GameState, options: ContinuationSceneryOptions): void {
    for (const _ of this.buildSteps(state, options)) { /* run to the end */ }
  }

  /** `build`, yielding between neighbours and chunks: one pass ran 22–60 ms at phone speed. */
  *buildSteps(state: GameState, options: ContinuationSceneryOptions): Generator<void, void> {
    for (const region of continuationRegions(state)) {
      yield;
      const { area, dx, dy, minX, minY, maxX, maxY } = region;
      const originX = dx * 160, originZ = dy * 160;
      // The crossing owns the outer switch. A camera turn must never show a
      // stand-in over a real neighbour, or clear the crossing's hidden flag.
      const side = new VisibleGroup(), group = new VisibleGroup();
      side.name = `continuation-scenery.${area.key}`;
      side.userData.continuation = { dx, dy };
      side.position.set(originX, 0, originZ);
      side.add(group);
      this.root.add(side);
      // Objects are selected by their centres. Extend beyond the footprint of
      // the largest shell in each direction, including future async arrivals.
      const margin = 16;
      this.visibility?.registerScenery(group, new THREE.Box3(
        new THREE.Vector3(originX + minX - margin, -margin, originZ + minY - margin),
        new THREE.Vector3(originX + maxX + margin, HEIGHT_RANGE + margin, originZ + maxY + margin),
      ));
      // Distance in tiles from this neighbour's tile to the border the player stands behind.
      const depth = (x: number, y: number) => Math.max(
        dx < 0 ? 160 - x : dx > 0 ? x : 0,
        dy < 0 ? 160 - y : dy > 0 ? y : 0,
      );
      const inside = (x: number, y: number) => x >= minX && x < maxX && y >= minY && y < maxY;

      const near: { x: number; y: number; z: number; variation: number }[] = [];
      const far: typeof near = [];
      const stumps: ModelPlacement[] = [], stones: ModelPlacement[] = [], ores: ModelPlacement[] = [];
      const ferns: ModelPlacement[] = [], bushes: ModelPlacement[] = [];
      // Even the nearest candidate lies beyond the 65-tile cutoff on a diagonal.
      const reach = area.key === '1,0' && dx === 1 && dy === 0 ? previewAreaActivation(state, area) : null;
      const mill = reach?.currentArea.verdantMill;
      if (mill && inside(mill.tileX + .5, mill.tileY + .5))
        group.add(verdantMillArt(mill, () => state.regionalProgress.windmill === 'repaired' ? fountainTime.value : 0));
      for (const node of reach?.resourceNodes ?? this.nodes(state, area)) {
        const x = node.x / TILE_SIZE, z = node.y / TILE_SIZE;
        if (!inside(x, z)) continue;
        const hash = coordinateHash(area.seed, Math.floor(x), Math.floor(z));
        const variation = hash < 0 ? hash + 1 : hash;
        if (node.kind === 'tree') {
          if (node.hp <= 0) { stumps.push({ x, y: TREE_BASE_Y, z }); continue; }
          (options.lightweight || depth(x, z) > CONTINUATION_DETAIL_DEPTH ? far : near).push({ x, y: TREE_BASE_Y, z, variation });
          continue;
        }
        if (node.hp <= 0) continue;
        if (node.kind === 'stone') stones.push({ x, y: ROCK_BASE_Y, z, rotation: node.x * .01 });
        else if (node.kind === 'metal') ores.push({ x, y: ROCK_BASE_Y, z, rotation: node.x * .01 });
        else if (!options.lightweight && node.kind === 'plant') ferns.push({ x, y: 0, z, rotation: node.y * .01 });
        else if (!options.lightweight && node.kind === 'berry-bush') bushes.push({ x, y: 0, z, rotation: node.y * .01 });
      }
      // One batch per 32-tile chunk (the plan's streaming unit), so frustum
      // and shadow culling can skip chunks out of view. A single strip-wide
      // batch has a bounding sphere that is always "visible" and costs its
      // full triangle count every frame, even from the middle of the area.
      yield;
      for (const chunk of byChunk(near)) { group.add(this.trees.batch(area.theme, chunk, false)); yield; }
      for (const chunk of byChunk(far)) { group.add(this.trees.batch(area.theme, chunk, true)); yield; }
      for (const chunk of byChunk(stumps)) void this.art.batch(group, 'nature.stump', chunk, .62, undefined, false, undefined, true);
      for (const chunk of byChunk(stones)) void this.art.batch(group, 'entrance.rock', chunk, 1.15, undefined, true, undefined, true);
      for (const chunk of byChunk(ores)) void this.art.batch(group, 'entrance.rock', chunk, 1.2, undefined, true, 0xc17a49, true);
      for (const chunk of byChunk(ferns)) void this.art.batch(group, 'entrance.fern', chunk, .88, undefined, false, undefined, true);
      for (const chunk of byChunk(bushes)) void this.art.batch(group, 'entrance.bush', chunk, .88, undefined, false, undefined, true);
      this.stats.trees += near.length + far.length;
      this.stats.detailedTrees += near.length;
      this.stats.rocks += stones.length + ores.length;
      this.stats.plants += ferns.length + bushes.length;
      yield;

      // Settlement exteriors only: no rooms, doors, labels or occluders.
      for (const building of townBuildingsInArea(area.key)) {
        if (building.id === 'arena') continue;
        const { tileX, tileY, tilesWide, tilesHigh } = building.footprint;
        const cx = tileX + tilesWide / 2, cz = tileY + tilesHigh / 2;
        if (!inside(cx, cz)) continue;
        // A new district hall has no ruin. Match its construction cut on
        // the far side of the border and omit the bare site at this distance.
        const standing = isTownBuildingStanding(state, building);
        const stages = !standing && building.district === 'verdant' && building.civicId
          ? civicStagesDone(state, building.civicId) : null;
        if (stages === 0) continue;
        const shell = new THREE.Group();
        shell.name = `continuation-town.${building.id}`;
        shell.position.set(cx, 0, cz);
        group.add(shell);
        const assembly = buildStyledSettlement(this.art, shell, building, !standing && stages === null,
          isTownBuildingMended(state, building));
        if (stages !== null) void assembly.then(materials => {
          const cut = new THREE.Plane(new THREE.Vector3(0, -1, 0), civicRiseHeight(VERDANT_HALL_RISE_HEIGHT, stages));
          for (const material of materials) material.clippingPlanes = [cut];
        });
        this.stats.buildings++;
        yield;
      }
      if (area.key === '0,0') {
        // Elaris's perimeter, so its houses are not seen standing in open field.
        const fences: ModelPlacement[] = [];
        for (const segment of TOWN_PERIMETER_SEGMENTS) {
          const sx = segment.end.x - segment.start.x, sz = segment.end.y - segment.start.y;
          const x = (segment.start.x + segment.end.x) / 2, z = (segment.start.y + segment.end.y) / 2;
          if (Math.abs(Math.hypot(sx, sz) - 2) > 1e-6 || !inside(x, z)) continue;
          fences.push({ x, y: 0, z, rotation: Math.atan2(-sz, sx) });
        }
        void this.art.batch(group, 'entrance.railing', fences, .92, undefined, true, undefined, true);
      }
    }
  }

  /** Saved nodes for visited neighbours; a cached generation preview otherwise. */
  private nodes(state: GameState, area: AreaDescriptor): readonly ResourceNodeState[] {
    if (state.visitedAreas[area.key]) return previewAreaResourceNodes(state, area);
    const key = `${state.seed}:${area.key}`;
    let nodes = ContinuationScenery.previews.get(key);
    if (!nodes) {
      nodes = previewAreaResourceNodes(state, area);
      ContinuationScenery.previews.set(key, nodes);
    }
    return nodes;
  }

  retire(): void { this.art.retire(); }
}
