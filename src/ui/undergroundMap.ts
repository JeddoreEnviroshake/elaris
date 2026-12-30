import { TILE_SIZE } from '../config/platform';
import { dungeonBossFor, dungeonFloorAt, dungeonForInstance, isDungeonTreasure } from '../content/dungeons';
import { hollowEvidenceAvailable } from '../content/hollowQuestEvidence';
import type { TileRect } from '../content/templeParts';
import { TEMPLES, type TempleLayout } from '../content/temples';
import { rectContainsTile } from '../simulation/templeParts';
import { templeLayoutTerrain } from '../simulation/templeTerrain';
import type { GameState } from '../simulation/state';
import { drawPlayerArrow } from './mapArt';
import { drawBeaconMarker, drawPassageMarker, drawSiteMarker } from './mapMarkers';

type MapTile = 'ground' | 'deep-water' | 'rock-wall' | 'lava';

interface UndergroundMap extends TileRect {
  name: string;
  exits: readonly { x: number; y: number }[];
  hasTreasure: boolean;
  hasBoss: boolean;
  terrain: (x: number, y: number) => MapTile;
  bridges?: readonly { id: string; rect: TileRect }[];
}

function templeMap(name: string, layout: TempleLayout): UndergroundMap {
  const floor = [...layout.floors, ...layout.chasms];
  const x = Math.min(...floor.map(rect => rect.x));
  const y = Math.min(...floor.map(rect => rect.y));
  return {
    name, x, y, hasTreasure: false, hasBoss: false,
    exits: layout.parts.filter(part => part.kind === 'temple-exit'),
    bridges: layout.parts.filter(part => part.kind === 'bridge'),
    w: Math.max(...floor.map(rect => rect.x + rect.w)) - x,
    h: Math.max(...floor.map(rect => rect.y + rect.h)) - y,
    terrain: (x, y) => {
      const tile = templeLayoutTerrain(layout, x, y);
      return tile === 'deep-water' && layout.lava?.some(rect => rectContainsTile(rect, x, y)) ? 'lava' : tile;
    },
  };
}

const templeMaps = new Map<string, UndergroundMap>();
for (const temple of TEMPLES) {
  if (temple.layout) templeMaps.set(`${temple.instance.x},${temple.instance.y}`, templeMap(temple.name, temple.layout));
}

export function undergroundMapFor(areaKey: string): UndergroundMap | null {
  const dungeon = dungeonForInstance(areaKey);
  if (dungeon) return {
    name: dungeon.name, exits: [dungeon.exit], x: dungeon.map.x, y: dungeon.map.y, hasTreasure: !!dungeon.treasure, hasBoss: !!dungeon.boss,
    w: Math.max(...dungeon.map.rows.map(row => row.length)), h: dungeon.map.rows.length,
    terrain: (x, y) => dungeonFloorAt(dungeon, x, y) ? 'ground' : 'rock-wall',
  };
  return templeMaps.get(areaKey) ?? null;
}

const floorColors = { ground: '#718785', 'deep-water': '#263f53', lava: '#b9533c' };
const layers = new Map<string, HTMLCanvasElement>();

export function drawUndergroundMap(ctx: CanvasRenderingContext2D, map: UndergroundMap, state: GameState, size: number): void {
  const scale = size * .84 / Math.max(map.w, map.h);
  const left = (size - map.w * scale) / 2;
  const top = (size - map.h * scale) / 2;
  const mapX = (tileX: number) => left + (tileX - map.x) * scale;
  const mapY = (tileY: number) => top + (tileY - map.y) * scale;
  const key = `${state.currentArea.key}:${size}`;
  let layer = layers.get(key);
  if (!layer) {
    layer = document.createElement('canvas');
    layer.width = layer.height = size;
    const terrain = layer.getContext('2d')!;
    terrain.fillStyle = '#14232a';
    terrain.fillRect(0, 0, size, size);
    for (let y = map.y; y < map.y + map.h; y++) {
      for (let x = map.x; x < map.x + map.w; x++) {
        const tile = map.terrain(x, y);
        if (tile === 'rock-wall') continue;
        const px = Math.floor(mapX(x));
        const py = Math.floor(mapY(y));
        terrain.fillStyle = floorColors[tile];
        terrain.fillRect(px, py, Math.floor(mapX(x + 1)) - px, Math.floor(mapY(y + 1)) - py);
      }
    }
    layers.set(key, layer);
  }
  ctx.drawImage(layer, 0, 0);
  // Draw crossings over the cached floor plan so timed lava crusts update as they melt.
  for (const { id, rect } of map.bridges ?? []) {
    const part = state.templeInstance?.parts[id];
    if (part?.kind !== 'bridge' || !part.lowered) continue;
    const x = Math.floor(mapX(rect.x));
    const y = Math.floor(mapY(rect.y));
    ctx.fillStyle = floorColors.ground;
    ctx.fillRect(x, y, Math.floor(mapX(rect.x + rect.w)) - x, Math.floor(mapY(rect.y + rect.h)) - y);
  }
  for (const exit of map.exits) drawPassageMarker(ctx, mapX(exit.x + .5), mapY(exit.y + .5), size < 200 ? 4.5 : 17);
  const evidence = dungeonForInstance(state.currentArea.key)?.evidence;
  if (evidence && hollowEvidenceAvailable(state, evidence.questId)) {
    ctx.save();
    drawSiteMarker(ctx, mapX(evidence.x + .5), mapY(evidence.y + .5), size < 200 ? 3 : 8,
      '#b0eed1', state.completedQuestIds.includes(evidence.questId));
    ctx.restore();
  }
  if (map.hasTreasure) {
    const radius = size < 200 ? 2.5 : 9;
    for (const creature of state.wildCreatures) {
      if (creature.hp <= 0) continue;
      const x = mapX(creature.x / TILE_SIZE);
      const y = mapY(creature.y / TILE_SIZE);
      if (dungeonBossFor(state.currentArea.key, creature.id)) {
        const span = radius * 1.65;
        ctx.fillStyle = '#ffb16d';
        ctx.beginPath();
        ctx.moveTo(x, y - span);
        ctx.lineTo(x + span, y);
        ctx.lineTo(x, y + span);
        ctx.lineTo(x - span, y);
        ctx.closePath();
        ctx.fill();
        continue;
      }
      ctx.fillStyle = '#ff806a';
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, 2 * Math.PI);
      ctx.fill();
    }
    const chest = state.containers.find(item => isDungeonTreasure(item.kind));
    if (chest && !chest.opened) {
      const x = mapX(chest.x / TILE_SIZE);
      const y = mapY(chest.y / TILE_SIZE);
      ctx.fillStyle = '#f4ca71';
      ctx.fillRect(x - radius * 1.5, y - radius, radius * 3, radius * 2);
      ctx.fillStyle = '#4a3825';
      ctx.fillRect(x - radius / 3, y - radius / 3, radius * 2 / 3, radius * 2 / 3);
    }
  }
  const cache = state.deathCache;
  if (cache?.areaKey === state.currentArea.key) drawBeaconMarker(ctx, mapX(cache.x / TILE_SIZE), mapY(cache.y / TILE_SIZE), size < 200 ? 4 : 12);
  drawPlayerArrow(ctx, mapX(state.player.x / TILE_SIZE), mapY(state.player.y / TILE_SIZE), state.player.facing, size < 200 ? 5 : 22);
}
