import { expect, it } from 'vitest';
import { WORLD_TILES } from '../../src/config/platform';
import {
  BRIARHOLD_KEEP, GLOWSTONE_CAVE, MOONGLASS_CRYPT, RIMEGATE_BASTION, SOUTHWATCH_VAULT,
} from '../../src/content/dungeons';
import { enterDungeonArea } from '../../src/simulation/areas';
import { terrainAt } from '../../src/simulation/landscape';
import { createInitialState } from '../../src/simulation/state';
import { undergroundMapFor } from '../../src/ui/undergroundMap';

const layouts = [
  { dungeon: GLOWSTONE_CAVE, previousFloorCount: 266 },
  { dungeon: SOUTHWATCH_VAULT, previousFloorCount: 342 },
  { dungeon: BRIARHOLD_KEEP, previousFloorCount: 448 },
  { dungeon: MOONGLASS_CRYPT, previousFloorCount: 524 },
  { dungeon: RIMEGATE_BASTION, previousFloorCount: 659 },
];

it.each(layouts)('$dungeon.name has a larger connected floor plan shared by movement and the map', ({ dungeon, previousFloorCount }) => {
  const state = createInitialState(733);
  expect(enterDungeonArea(state, dungeon.instance.key)).toBe(true);

  const map = undergroundMapFor(state.currentArea.key)!;
  const left = dungeon.map.x;
  const top = dungeon.map.y;
  const width = Math.max(...dungeon.map.rows.map(row => row.length));
  const height = dungeon.map.rows.length;
  expect(map).toMatchObject({ x: left, y: top, w: width, h: height, exits: [dungeon.exit] });
  expect(left).toBeGreaterThan(0);
  expect(top).toBeGreaterThan(0);
  expect(left + width).toBeLessThan(WORLD_TILES);
  expect(top + height).toBeLessThan(WORLD_TILES);

  const floor = new Set<string>();
  const mapFloor = new Set<string>();
  for (let y = top - 1; y <= top + height; y++) {
    for (let x = left - 1; x <= left + width; x++) {
      const key = `${x},${y}`;
      if (terrainAt(state.seed, state.currentArea, x, y) === 'ground') floor.add(key);
      if (map.terrain(x, y) === 'ground') mapFloor.add(key);
    }
  }
  expect(mapFloor).toEqual(floor);

  const reachable = new Set<string>();
  const pending = [dungeon.spawn];
  for (const { x, y } of pending) {
    const key = `${x},${y}`;
    if (!floor.has(key) || reachable.has(key)) continue;
    reachable.add(key);
    pending.push({ x: x - 1, y }, { x: x + 1, y }, { x, y: y - 1 }, { x, y: y + 1 });
  }
  expect(reachable.size).toBeGreaterThanOrEqual(previousFloorCount * 2);
  expect(reachable).toEqual(floor);

  const landmarks = [dungeon.exit, dungeon.evidence, dungeon.treasure, dungeon.boss, ...(dungeon.enemies ?? [])];
  for (const point of landmarks) {
    if (point) expect(reachable.has(`${point.x},${point.y}`)).toBe(true);
  }
});
