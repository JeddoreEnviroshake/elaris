import type { WildCreatureState, WorldContainerKind } from '../simulation/state';
import { TILE_SIZE } from '../config/platform';
import type { TileRect } from './templeParts';

interface DungeonEnemy {
  readonly x: number;
  readonly y: number;
  readonly speciesId: WildCreatureState['speciesId'];
  readonly level: number;
}

export interface DungeonBoss extends DungeonEnemy {
  readonly name: string;
  readonly arena: { readonly top: number; readonly bottom: number };
  readonly attack: 'slam' | 'cross' | 'frost';
  readonly bonusHp?: number;
}

export const BOSS_SLAM_RADIUS_PX = 32;
export const BOSS_CROSS_REACH_PX = 7 * TILE_SIZE;
export const BOSS_CROSS_HALF_WIDTH_PX = 12;
export const BOSS_FROST_INNER_PX = 36;
export const BOSS_FROST_OUTER_PX = 112;

export interface DungeonEvidence {
  readonly questId: string;
  readonly x: number;
  readonly y: number;
  readonly title: string;
  readonly action: string;
  readonly clue: string;
}

interface DungeonMap {
  readonly x: number;
  readonly y: number;
  readonly rows: readonly string[];
}

export interface DungeonDefinition {
  readonly name: string;
  readonly style: 'cave' | 'vault' | 'crypt' | 'bastion';
  readonly instance: { readonly key: string; readonly x: number; readonly y: number };
  readonly entrance: { readonly areaKey: string; readonly x: number; readonly y: number };
  readonly returnTile: { readonly x: number; readonly y: number };
  readonly exit: { readonly x: number; readonly y: number };
  readonly spawn: { readonly x: number; readonly y: number };
  readonly map: DungeonMap;
  readonly enemies?: readonly DungeonEnemy[];
  readonly boss?: DungeonBoss;
  readonly treasure?: { readonly x: number; readonly y: number };
  readonly treasureKind?: WorldContainerKind;
  readonly evidence?: DungeonEvidence;
}

/** Add passages and rooms while leaving every tile in the original floor plan walkable. */
function expandDungeonMap(core: DungeonMap, additions: readonly (TileRect & { readonly shape?: 'ellipse' })[]): DungeonMap {
  const x = Math.min(core.x, ...additions.map(room => room.x));
  const y = Math.min(core.y, ...additions.map(room => room.y));
  const right = Math.max(core.x + Math.max(...core.rows.map(row => row.length)), ...additions.map(room => room.x + room.w));
  const bottom = Math.max(core.y + core.rows.length, ...additions.map(room => room.y + room.h));
  const grid = Array.from({ length: bottom - y }, () => Array<string>(right - x).fill('.'));
  for (const [rowIndex, row] of core.rows.entries()) {
    grid[core.y - y + rowIndex]!.splice(core.x - x, row.length, ...row);
  }
  for (const room of additions) {
    for (let dy = 0; dy < room.h; dy++) {
      const row = grid[room.y - y + dy]!;
      for (let dx = 0; dx < room.w; dx++) {
        if (room.shape === 'ellipse') {
          const nx = (2 * dx + 1) / room.w - 1;
          const ny = (2 * dy + 1) / room.h - 1;
          if (nx * nx + ny * ny > 1) continue;
        }
        row[room.x - x + dx] = '#';
      }
    }
  }
  return { x, y, rows: grid.map(row => row.join('')) };
}

export const GLOWSTONE_CAVE: DungeonDefinition = {
  name: 'Glowstone Cave',
  style: 'cave',
  instance: { key: '72,64', x: 72, y: 64 },
  entrance: { areaKey: '0,0', x: 85, y: 18 },
  returnTile: { x: 83, y: 20 },
  exit: { x: 70, y: 88 },
  spawn: { x: 70, y: 86 },
  evidence: {
    questId: 'hollow-glowstone-nest', x: 84, y: 71, title: 'The Empty Nest',
    action: 'Inspect the brood beds',
    clue: 'Three nests in the rock are lined with drained Elarium, and one shard still has Elaris’s market seal on it. This is where Tavi’s stolen Elarium went. Small claw tracks lead to a shaft dug up from below.',
  },
  map: expandDungeonMap({
    x: 60, y: 67,
    rows: [
      '...................#####......',
      '................##########....',
      '...............############...',
      '..............##############..',
      '.............################.',
      '...........##################.',
      '.........###################..',
      '........####...############...',
      '.......####.....#########.....',
      '......####.......####.........',
      '...######.......####..........',
      '..########.....####...........',
      '.###########..####............',
      '.################.............',
      '#################.............',
      '################..............',
      '.##############...............',
      '..############................',
      '....#########.................',
      '.......######.................',
      '........#####.................',
      '.........###..................',
    ],
  }, [
    // Lower cavern with two cracks back to the entrance chamber.
    { x: 42, y: 72, w: 17, h: 18, shape: 'ellipse' },
    { x: 54, y: 77, w: 12, h: 3 },
    { x: 54, y: 82, w: 11, h: 3 },
    // A crooked passage opens into the smaller crystal grotto.
    { x: 50, y: 68, w: 4, h: 7 },
    { x: 50, y: 65, w: 8, h: 4 },
    { x: 52, y: 56, w: 17, h: 14, shape: 'ellipse' },
    { x: 64, y: 60, w: 12, h: 4, shape: 'ellipse' },
    // The brood chamber opens into a wide gallery and a loop around solid rock.
    { x: 85, y: 68, w: 12, h: 4, shape: 'ellipse' },
    { x: 91, y: 61, w: 17, h: 20, shape: 'ellipse' },
    { x: 93, y: 77, w: 5, h: 8, shape: 'ellipse' },
    { x: 75, y: 81, w: 22, h: 5, shape: 'ellipse' },
    { x: 71, y: 80, w: 9, h: 5, shape: 'ellipse' },
  ]),
};

/** Optional single opponent in Southwatch's lower east archive. */
export const SOUTHWATCH_BREAKER = { id: 'southwatch-breaker', x: 65, y: 47 };

export const SOUTHWATCH_VAULT: DungeonDefinition = {
  name: 'Southwatch Vault',
  style: 'vault',
  instance: { key: '74,64', x: 74, y: 64 },
  entrance: { areaKey: '0,0', x: 85, y: 141 },
  returnTile: { x: 83, y: 143 },
  exit: { x: 40, y: 53 },
  spawn: { x: 40, y: 51 },
  evidence: {
    questId: 'hollow-southwatch-shafts', x: 44, y: 37, title: 'The Roads Beneath',
    action: 'Read the shaft survey',
    clue: 'The survey shows a chain of vents under the roads, which is how the Hollow get around unseen. Fresh Stalker tracks lead up out of them. The widest shaft starts outside Elaris’s north gate and runs to Rimegate Bastion.',
  },
  map: expandDungeonMap({
    x: 27, y: 24,
    rows: [
      '........###########........',
      '........###########........',
      '........###########........',
      '........###########........',
      '........###########........',
      '............###............',
      '............###............',
      '..#######################..',
      '..#######################..',
      '..#######################..',
      '..#####.###########.#####..',
      '..#####.###########.#####..',
      '..#######################..',
      '..#######################..',
      '..#######################..',
      '............###............',
      '............###............',
      '............###............',
      '........###########........',
      '........###########........',
      '........###########........',
      '........###########........',
      '........###########........',
      '........###########........',
      '........###########........',
      '............###............',
      '............###............',
      '............###............',
      '............###............',
      '............###............',
    ],
  }, [
    // The west galleries loop around the sealed cistern.
    { x: 16, y: 32, w: 15, h: 3 },
    { x: 16, y: 34, w: 5, h: 6 },
    { x: 11, y: 38, w: 16, h: 4 },
    { x: 11, y: 42, w: 5, h: 8 },
    { x: 22, y: 42, w: 5, h: 8 },
    { x: 11, y: 50, w: 16, h: 4 },
    { x: 26, y: 44, w: 10, h: 3 },
    // A pair of counting rooms off the west galleries.
    { x: 22, y: 24, w: 4, h: 9 },
    { x: 15, y: 18, w: 18, h: 7 },
    { x: 12, y: 20, w: 3, h: 3 },
    { x: 7, y: 17, w: 5, h: 9 },
    // East archive rooms join the survey hall to the lower guardroom.
    { x: 51, y: 32, w: 8, h: 3 },
    { x: 59, y: 28, w: 14, h: 9 },
    { x: 63, y: 37, w: 5, h: 6 },
    { x: 56, y: 43, w: 15, h: 9 },
    { x: 45, y: 44, w: 11, h: 3 },
    { x: 71, y: 45, w: 6, h: 5 },
  ]),
  enemies: [
    { x: 40, y: 44, speciesId: 'snarlfox', level: 1 },
    { x: 33, y: 36, speciesId: 'snarlfox', level: 2 },
    { x: 45, y: 32, speciesId: 'bulwark-boar', level: 2 },
  ],
  treasure: { x: 40, y: 26 },
};

export function isSouthwatchBreaker(areaKey: string, raiderId: string): boolean {
  return areaKey === SOUTHWATCH_VAULT.instance.key && raiderId === SOUTHWATCH_BREAKER.id;
}

export const BRIARHOLD_KEEP: DungeonDefinition = {
  name: 'Briarhold Keep', style: 'vault',
  instance: { key: '76,64', x: 76, y: 64 },
  entrance: { areaKey: '1,0', x: 132, y: 81 },
  returnTile: { x: 132, y: 84 },
  exit: { x: 42, y: 55 }, spawn: { x: 42, y: 53 },
  map: expandDungeonMap({
    x: 26, y: 24,
    rows: [
      '............#########............',
      '............#########............',
      '............#########............',
      '..............#####..............',
      '..............#####..............',
      '......#####################......',
      '.....#######################.....',
      '....#########################....',
      '....#########################....',
      '....#########################....',
      '....#########################....',
      '....#########################....',
      '....#########################....',
      '.....#######################.....',
      '......#####################......',
      '..............#####..............',
      '..............#####..............',
      '.........###############.........',
      '........#################........',
      '........###.#########.###........',
      '........###.#########.###........',
      '........#################........',
      '.........###############.........',
      '..............#####..............',
      '..............#####..............',
      '...........###########...........',
      '...........###########...........',
      '...........###########...........',
      '...........###########...........',
      '..............#####..............',
      '..............#####..............',
      '..............#####..............',
    ],
  }, [
    // West barracks and connecting galleries.
    { x: 16, y: 43, w: 19, h: 3 },
    { x: 10, y: 40, w: 12, h: 10 },
    { x: 14, y: 48, w: 4, h: 8 },
    { x: 10, y: 55, w: 12, h: 10 },
    { x: 21, y: 60, w: 11, h: 4 },
    { x: 28, y: 56, w: 9, h: 8 },
    { x: 32, y: 50, w: 4, h: 7 },
    { x: 34, y: 50, w: 5, h: 3 },
    // Storehouse beyond the barracks.
    { x: 14, y: 65, w: 4, h: 7 },
    { x: 8, y: 70, w: 18, h: 7 },
    // East hall with a return through the lower guardroom.
    { x: 50, y: 42, w: 15, h: 3 },
    { x: 63, y: 41, w: 13, h: 13 },
    { x: 67, y: 53, w: 4, h: 6 },
    { x: 62, y: 58, w: 10, h: 9 },
    { x: 53, y: 59, w: 11, h: 3 },
    { x: 47, y: 55, w: 9, h: 11 },
    { x: 49, y: 51, w: 4, h: 6 },
    { x: 46, y: 51, w: 4, h: 3 },
  ]),
  enemies: [
    { x: 37, y: 42, speciesId: 'snarlfox', level: 3 },
    { x: 46, y: 43, speciesId: 'bulwark-boar', level: 3 },
  ],
  boss: { name: 'The Ironback', x: 42, y: 34, arena: { top: 29, bottom: 38 }, attack: 'slam', speciesId: 'bulwark-boar', level: 4 },
  treasure: { x: 42, y: 25 },
};

export const MOONGLASS_CRYPT: DungeonDefinition = {
  name: 'Moonglass Crypt', style: 'crypt',
  instance: { key: '78,64', x: 78, y: 64 },
  entrance: { areaKey: '2,0', x: 129, y: 81 },
  returnTile: { x: 129, y: 84 },
  exit: { x: 43, y: 58 }, spawn: { x: 43, y: 56 },
  map: expandDungeonMap({
    x: 26, y: 22,
    rows: [
      '.............#########.............',
      '............###########............',
      '............###########............',
      '.............#########.............',
      '...............#####...............',
      '...............#####...............',
      '.........#################.........',
      '......#######################......',
      '.....#########################.....',
      '....###########################....',
      '....###########################....',
      '....###########################....',
      '....###########################....',
      '....###########################....',
      '....###########################....',
      '.....#########################.....',
      '......#######################......',
      '.........#################.........',
      '...............#####...............',
      '...............#####...............',
      '..........###############..........',
      '........###################........',
      '........#####.........#####........',
      '........#####.........#####........',
      '........#####.........#####........',
      '........###################........',
      '..........###############..........',
      '...............#####...............',
      '...............#####...............',
      '...............#####...............',
      '............###########............',
      '............###########............',
      '............###########............',
      '............###########............',
      '...............#####...............',
      '...............#####...............',
      '...............#####...............',
    ],
  }, [
    // Ossuary passages open into the two round burial chambers.
    { x: 22, y: 44, w: 14, h: 3 },
    { x: 51, y: 44, w: 15, h: 3 },
    { x: 8, y: 41, w: 21, h: 17, shape: 'ellipse' },
    { x: 58, y: 41, w: 21, h: 17, shape: 'ellipse' },
    // The southern colonnade links three smaller crypts.
    { x: 16, y: 54, w: 4, h: 13 },
    { x: 68, y: 54, w: 4, h: 13 },
    { x: 10, y: 63, w: 14, h: 11, shape: 'ellipse' },
    { x: 64, y: 63, w: 14, h: 11, shape: 'ellipse' },
    { x: 19, y: 68, w: 50, h: 3 },
    { x: 34, y: 65, w: 20, h: 15, shape: 'ellipse' },
  ]),
  enemies: [
    { x: 36, y: 46, speciesId: 'slingtail', level: 4 },
    { x: 50, y: 45, speciesId: 'snarlfox', level: 4 },
  ],
  boss: { name: 'The Glassback', x: 43, y: 34, arena: { top: 28, bottom: 39 }, attack: 'cross', speciesId: 'masonmole', level: 6 },
  treasure: { x: 43, y: 23 }, treasureKind: 'crypt-treasure',
};

export const RIMEGATE_BASTION: DungeonDefinition = {
  name: 'Rimegate Bastion', style: 'bastion',
  instance: { key: '80,64', x: 80, y: 64 },
  entrance: { areaKey: '0,-1', x: 85, y: 152 },
  returnTile: { x: 83, y: 154 },
  exit: { x: 45, y: 62 }, spawn: { x: 45, y: 60 },
  evidence: {
    questId: 'hollow-rimegate-keystone', x: 46, y: 28, title: 'The Stolen Keystone',
    action: 'Ground the keystone',
    clue: 'It’s the Ward’s stolen keystone, its broken mounting pins still attached. You turn the old grounding ring and its surges settle to a steady glow. One branch of the ring points past the mapped trade roads.',
  },
  map: expandDungeonMap({
    x: 26, y: 24,
    rows: [
      '..............###########..............',
      '.............#############.............',
      '.............#############.............',
      '.................#####.................',
      '..........###################..........',
      '.......#########################.......',
      '.....#############################.....',
      '....###############################....',
      '....###############################....',
      '....###############################....',
      '....###############################....',
      '....###############################....',
      '....###############################....',
      '....###############################....',
      '.....#############################.....',
      '.......#########################.......',
      '..........###################..........',
      '.................#####.................',
      '.................#####.................',
      '...........#################...........',
      '.........#####################.........',
      '.........#####.#########.#####.........',
      '.........#####.#########.#####.........',
      '.........#####################.........',
      '.........#####################.........',
      '.................#####.................',
      '.................#####.................',
      '.................##########............',
      '.................##########............',
      '.....................######............',
      '.....................######............',
      '...............############............',
      '...............############............',
      '............###############............',
      '............###############............',
      '............###############............',
      '.................#####.................',
      '.................#####.................',
      '.................#####.................',
    ],
  }, [
    // The west rampart steps down around the entrance hall.
    { x: 25, y: 44, w: 11, h: 3 },
    { x: 11, y: 43, w: 20, h: 10 },
    { x: 8, y: 46, w: 21, h: 9 },
    { x: 15, y: 53, w: 5, h: 7 },
    { x: 10, y: 57, w: 14, h: 13 },
    { x: 22, y: 64, w: 8, h: 3 },
    { x: 28, y: 61, w: 9, h: 11 },
    { x: 27, y: 70, w: 5, h: 4 },
    { x: 19, y: 73, w: 19, h: 7 },
    { x: 25, y: 50, w: 5, h: 8 },
    { x: 27, y: 55, w: 12, h: 3 },
    { x: 36, y: 56, w: 4, h: 3 },
    // The east guard galleries join both levels of the approach.
    { x: 54, y: 45, w: 12, h: 4 },
    { x: 63, y: 44, w: 6, h: 14 },
    { x: 68, y: 42, w: 12, h: 11 },
    { x: 65, y: 57, w: 16, h: 13 },
    { x: 51, y: 55, w: 15, h: 4 },
    // A passage behind the gate links the lower ramparts.
    { x: 59, y: 64, w: 10, h: 3 },
    { x: 56, y: 63, w: 8, h: 11 },
    { x: 48, y: 70, w: 15, h: 11 },
    { x: 34, y: 74, w: 16, h: 4 },
  ]),
  enemies: [
    { x: 37, y: 46, speciesId: 'slingtail', level: 5 },
    { x: 54, y: 45, speciesId: 'bulwark-boar', level: 5 },
  ],
  boss: { name: 'The Rimehorn', x: 45, y: 34, arena: { top: 28, bottom: 40 }, attack: 'frost', speciesId: 'glade-stag', level: 7, bonusHp: 90 },
  treasure: { x: 45, y: 25 }, treasureKind: 'bastion-treasure',
};

export const DUNGEONS: readonly DungeonDefinition[] = [GLOWSTONE_CAVE, SOUTHWATCH_VAULT, BRIARHOLD_KEEP, MOONGLASS_CRYPT, RIMEGATE_BASTION];

export function dungeonForInstance(areaKey: string): DungeonDefinition | undefined {
  return DUNGEONS.find(dungeon => dungeon.instance.key === areaKey);
}

export function dungeonBossId(areaKey: string): string {
  return `${areaKey}-boss`;
}

export function dungeonBossFor(areaKey: string, creatureId: string | undefined): DungeonBoss | undefined {
  return creatureId === dungeonBossId(areaKey) ? dungeonForInstance(areaKey)?.boss : undefined;
}

export function inDungeonBossArena(boss: DungeonBoss, worldY: number): boolean {
  return worldY >= boss.arena.top * TILE_SIZE && worldY < (boss.arena.bottom + 1) * TILE_SIZE;
}

export function isDungeonTreasure(kind: WorldContainerKind): boolean {
  return kind === 'dungeon-treasure' || kind === 'boss-treasure' || kind === 'crypt-treasure' || kind === 'bastion-treasure';
}

export function dungeonFloorAt(dungeon: DungeonDefinition, x: number, y: number): boolean {
  return dungeon.map.rows[y - dungeon.map.y]?.[x - dungeon.map.x] === '#';
}

/** Check a world-pixel segment against the same walls that stop movement. */
export function dungeonPathClear(areaKey: string, fromX: number, fromY: number, toX: number, toY: number): boolean {
  const dungeon = dungeonForInstance(areaKey);
  if (!dungeon) return true;
  const dx = toX - fromX;
  const dy = toY - fromY;
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / (TILE_SIZE / 4)));
  for (let step = 0; step <= steps; step++) {
    const x = Math.floor((fromX + dx * step / steps) / TILE_SIZE);
    const y = Math.floor((fromY + dy * step / steps) / TILE_SIZE);
    if (!dungeonFloorAt(dungeon, x, y)) return false;
  }
  return true;
}

/** Reserve each entrance and its approach from the road. */
export function isDungeonApproach(areaKey: string, x: number, y: number, padding = 0): boolean {
  return DUNGEONS.some(({ entrance }) => entrance.areaKey === areaKey
    && x >= entrance.x - 5 - padding && x < entrance.x + 4 + padding
    && y >= entrance.y - 3 - padding && y < entrance.y + 6 + padding);
}
