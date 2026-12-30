import type { TempleLayout } from './temples';
import { BOSS_DEFEATED, BOSS_FOG, BOSS_ISLANDS, BOSS_WHOLE, type TemplePartDefinition, type TileRect } from './templeParts';

/**
 * Air Temple — "The Storm Crown", grey version (build order step 8).
 *
 * Everything together, in moving air. You arrive with Shield, Levitation,
 * Fireball and Bolt; the reward is Gale, and the way out needs it.
 *
 * Tuned for the lowest max MP a player can bring: 30 + 10 from each earlier
 * temple = 60. Walking and levitating both cover 6 tiles a second; Levitation
 * costs 5 MP a second; Shield 10 MP for 5 s; Bolt 2 MP with a 3-tile reach;
 * Fireball spends every MP and deals that much. A wind vent pushes 7.5 tiles a
 * second (more than you can walk against), doubled while you levitate.
 *
 * Tiles in the 160 × 160 instance area. The route, south to north:
 *
 *   Storm Gate (spawn, exit, shrine) → Storm Stair: two storm rings you can
 *     step between, then a gallery whose rhythm no one can walk through:
 *     time a Shield.
 *   → Hollow Spire (hub): shrine, well; two wings, each ending at a Crown Stone
 *       west → Wing of Winds: the Gust Bridge (40 tiles of sky; one vent lane
 *              blows west, one east: ride the right one), then the Chime
 *              Platforms (two crystal chains, both charged at once)
 *       east → Wing of Thresholds: the Storm Gap (levitate across under a storm:
 *              Shield and Levitation together) and the Eye Seal (a 40–55 seal
 *              inside a storm ring: Shield first, then the Fireball)
 *     Both Crown Stones open the Hall of the Four: one room for each earlier
 *     temple (fog maze, seal window, a sluice, a storm field). Each lights a
 *     socket on the summit door.
 *   → Antechamber (shrine, well) → Arena: the Storm Sovereign in three phases
 *     (pylons; islands and vents; fog and braziers, then an arrow)
 *   → Sanctum: take Gale from the Storm Crown. The way out is two walls of wind
 *     with a headwind between them: only Gale goes through. Then down the east
 *     column and back into the Hollow Spire.
 *
 * No caches. Nothing needs a companion.
 */

// Wing of Winds
const GUST_CHASM: TileRect = { x: 12, y: 100, w: 40, h: 13 };
const CHIME_ROOM: TileRect = { x: 4, y: 62, w: 40, h: 18 };
// Wing of Thresholds
const STORM_GAP: TileRect = { x: 109, y: 100, w: 20, h: 13 };
const SEAL_ROOM: TileRect = { x: 120, y: 62, w: 25, h: 18 };
// Hall of the Four
const EARTH_ROOM: TileRect = { x: 60, y: 58, w: 9, h: 18 };
const FIRE_ROOM: TileRect = { x: 72, y: 58, w: 6, h: 18 };
const WATER_ROOM: TileRect = { x: 83, y: 58, w: 6, h: 18 };
const AIR_ROOM: TileRect = { x: 92, y: 58, w: 9, h: 18 };
const SOCKET_PASSAGE: TileRect = { x: 83, y: 60, w: 6, h: 14 };
// Arena
export const SOVEREIGN_ARENA: TileRect = { x: 56, y: 12, w: 48, h: 36 };
/** The arena with its islands cut out: what falls away in the islands phase. */
const ARENA_GAPS: readonly TileRect[] = [
  { x: 56, y: 12, w: 48, h: 1 },
  { x: 56, y: 13, w: 18, h: 7 }, { x: 87, y: 13, w: 17, h: 7 },
  { x: 56, y: 20, w: 48, h: 6 },
  { x: 56, y: 26, w: 2, h: 9 }, { x: 65, y: 26, w: 11, h: 9 }, { x: 85, y: 26, w: 11, h: 9 }, { x: 103, y: 26, w: 1, h: 9 },
  { x: 56, y: 35, w: 48, h: 5 },
  { x: 56, y: 40, w: 18, h: 8 }, { x: 87, y: 40, w: 17, h: 8 },
];
const ARENA_FOG: TileRect = { x: 68, y: 22, w: 25, h: 15 };

/** Vents push 7.5 tiles a second: more than walking, and 15 while you levitate. */
const GUST = 120;
/** The exit's headwind is stronger still. */
const HEADWIND = 150;

const arenaBridges: TemplePartDefinition[] = ARENA_GAPS.map((rect, index) => ({
  kind: 'bridge', id: `arena-floor-${index + 1}`, chamber: 'sovereign', x: rect.x, y: rect.y, rect, latch: false,
  when: { all: [BOSS_WHOLE] }, label: 'Arena floor',
}));
const islandVent = (id: string, rect: TileRect, dx: -1 | 0 | 1, dy: -1 | 0 | 1, label: string): TemplePartDefinition => ({
  kind: 'wind-vent', id, chamber: 'sovereign', x: rect.x, y: rect.y, rect, dx, dy, pxPerSecond: GUST, activeWhen: { all: [BOSS_ISLANDS] }, label,
});

export const AIR_TEMPLE_LAYOUT: TempleLayout = {
  spawn: { x: 80, y: 151 },
  floors: [
    { x: 74, y: 146, w: 13, h: 8 },   // Storm Gate
    { x: 78, y: 118, w: 5, h: 28 },   // Storm Stair
    { x: 64, y: 96, w: 33, h: 22 },   // Hollow Spire
    // Wing of Winds
    { x: 58, y: 105, w: 6, h: 3 },
    { x: 52, y: 100, w: 6, h: 13 },   // east bank
    { x: 4, y: 100, w: 8, h: 13 },    // west bank
    { x: 4, y: 80, w: 8, h: 20 },
    CHIME_ROOM,                       // platforms are what the chasms leave
    { x: 18, y: 56, w: 7, h: 5 },     // crown alcove
    { x: 20, y: 61, w: 3, h: 1 },     // its doorway
    // Wing of Thresholds
    { x: 97, y: 105, w: 6, h: 3 },
    { x: 103, y: 100, w: 6, h: 13 },  // landing
    { x: 129, y: 100, w: 8, h: 13 },  // far bank
    { x: 130, y: 80, w: 5, h: 20 },
    SEAL_ROOM,
    { x: 129, y: 56, w: 7, h: 5 },    // crown alcove
    { x: 131, y: 61, w: 3, h: 1 },    // its doorway
    // Hall of the Four
    { x: 79, y: 82, w: 3, h: 14 },
    { x: 60, y: 76, w: 41, h: 6 },
    EARTH_ROOM, FIRE_ROOM, WATER_ROOM, AIR_ROOM,
    // Summit corridor, antechamber, arena, sanctum
    { x: 79, y: 49, w: 3, h: 27 },
    { x: 70, y: 48, w: 21, h: 7 },
    SOVEREIGN_ARENA,
    { x: 72, y: 2, w: 17, h: 10 },
    // The way out: the wind walls, then down the east column into the Hollow Spire.
    { x: 89, y: 4, w: 24, h: 3 },
    { x: 110, y: 7, w: 3, h: 86 },
    { x: 93, y: 90, w: 20, h: 3 },
    { x: 93, y: 93, w: 3, h: 3 },
  ],
  walls: [
    // The fog maze in the Earth socket room.
    { x: 60, y: 63, w: 6, h: 1 }, { x: 63, y: 67, w: 6, h: 1 }, { x: 60, y: 71, w: 6, h: 1 },
  ],
  chasms: [
    GUST_CHASM,
    { x: 4, y: 66, w: 40, h: 3 }, { x: 4, y: 69, w: 12, h: 3 }, { x: 19, y: 69, w: 9, h: 3 }, { x: 31, y: 69, w: 13, h: 3 }, { x: 4, y: 72, w: 40, h: 4 },
    STORM_GAP,
    ...ARENA_GAPS,
  ],
  waterFloors: [
    { id: 'socket-passage', valve: 'f4-valve', kind: 'passage', floor: 'low', rect: SOCKET_PASSAGE },
  ],
  chambers: [
    { id: 'vestibule', name: 'The Storm Gate', rooms: [{ x: 74, y: 146, w: 13, h: 8 }],
      goal: 'Attune at the shrine and climb the Storm Stair north. Every puzzle here uses the spells from the other three temples.' },
    { id: 'stair', name: 'The Storm Stair', rooms: [{ x: 78, y: 118, w: 5, h: 28 }],
      goal: 'The first two rings strike together every 2 s: wait on the stone between them, then go. The long gallery strikes every 1.5 s, faster than anyone can cross it: raise a Shield (10 MP, 5 s) at its edge and walk.' },
    { id: 'hub', name: 'The Hollow Spire', rooms: [{ x: 64, y: 96, w: 33, h: 22 }],
      goal: 'Light both Crown Stones with an arrow to open the Hall of the Four north. West: the Wing of Winds. East: the Wing of Thresholds.',
      progress: { parts: ['w-crown', 'e-crown'], label: 'Crown Stones lit' } },
    { id: 'winds-gust', name: 'The Gust Bridge', rooms: [{ x: 4, y: 100, w: 60, h: 13 }],
      goal: 'Forty tiles of sky. The north vent lane blows west, the south lane east, both harder than you can fly against. Levitate into the lane going your way and it carries you across for a few MP.' },
    { id: 'winds-chime', name: 'The Chime Platforms', solvedBy: 'w-crown', rooms: [{ x: 4, y: 56, w: 40, h: 44 }],
      goal: 'Two crystal chains, each holding a Bolt’s charge for 10 s: the first starts on this ledge, the second at the far end of the north ledge. Charge both at once to open the crown alcove, then light the Crown Stone of Winds.',
      progress: { parts: ['cA3', 'cB2'], label: 'chains charged' } },
    { id: 'thresholds-gap', name: 'The Storm Gap', rooms: [{ x: 97, y: 100, w: 40, h: 13 }],
      goal: 'A storm strikes the whole gap every 2.5 s. Fill up at the well, raise a Shield and levitate straight across before it fades.' },
    { id: 'thresholds-seal', name: 'The Eye Seal', solvedBy: 'e-crown', rooms: [{ x: 120, y: 56, w: 25, h: 24 }, { x: 130, y: 80, w: 5, h: 20 }],
      goal: 'The seal sits inside a storm ring and breaks only under a blow of 40 to 55. A full 60 is too much heat. Raise a Shield first, then Fireball it with what is left.' },
    { id: 'four', name: 'The Hall of the Four', solvedBy: 'summit-door', rooms: [{ x: 60, y: 76, w: 41, h: 6 }, { x: 79, y: 82, w: 3, h: 14 }],
      goal: 'One room for each temple you have walked. Each lights a socket on the summit door: Earth’s fog maze, Fire’s seal window, Water’s sluice and the Air storm field.',
      progress: { parts: ['f4-earth', 'f4-seal', 'f4-water', 'f4-air'], label: 'sockets lit' } },
    { id: 'four-earth', name: 'Earth Socket', solvedBy: 'f4-earth', rooms: [EARTH_ROOM],
      goal: 'A fog maze. Shoot the purifier vent at the door to clear it for 8 s, or wear a mask, and light the Earth socket at the far end.' },
    { id: 'four-fire', name: 'Fire Socket', solvedBy: 'f4-seal', rooms: [FIRE_ROOM],
      goal: 'The seal breaks only under a blow of 30 to 36. Spend MP (Bolt, or a Shield) until a Fireball lands in the window.' },
    { id: 'four-water', name: 'Water Socket', solvedBy: 'f4-water', rooms: [WATER_ROOM],
      goal: 'The passage is dry only at low water, and its sluice refills 5 s after your last shot. Drain it, run in and light the Water socket before the water throws you out.' },
    { id: 'four-air', name: 'Air Socket', solvedBy: 'f4-air', rooms: [AIR_ROOM],
      goal: 'Two storm rings on their own rhythms. Pass them, or Shield through, and light the Air socket from the stone beyond.' },
    { id: 'sovereign', name: 'The Storm Sovereign', solvedBy: 'sanctum-door', rooms: [SOVEREIGN_ARENA, { x: 70, y: 48, w: 21, h: 7 }, { x: 79, y: 55, w: 3, h: 21 }],
      goal: 'Phase 1: Bolt the four pylons so all hold a charge at once. Phase 2: the floor falls into islands; ride the vents and Bolt the anchor on each outer island. Phase 3: masks on, light the three braziers in its fog, then put an arrow in its eye. Shield the strikes.' },
    { id: 'exit', name: 'The Crown Wind', rooms: [{ x: 72, y: 2, w: 17, h: 10 }, { x: 89, y: 4, w: 24, h: 3 }, { x: 110, y: 7, w: 3, h: 86 }, { x: 93, y: 90, w: 20, h: 3 }, { x: 93, y: 93, w: 3, h: 3 }],
      goal: 'Take Gale from the Storm Crown. East are two walls of wind with a headwind between them: aim and cast Gale (15 MP, 5 tiles) to dash through each, then follow the column down to the Hollow Spire.' },
  ],
  parts: [
    // Storm Gate
    { kind: 'temple-exit', id: 'exit', chamber: 'vestibule', x: 80, y: 153, label: 'Leave the Air Temple' },
    { kind: 'attunement-shrine', id: 'shrine-entry', chamber: 'vestibule', x: 76, y: 149, label: 'Gate Shrine' },
    // Storm Stair
    { kind: 'storm-ring', id: 'st-a', chamber: 'stair', x: 78, y: 138, rect: { x: 78, y: 138, w: 5, h: 4 }, periodTicks: 120, warningTicks: 60, damage: 30, label: 'Storm ring' },
    { kind: 'storm-ring', id: 'st-b', chamber: 'stair', x: 78, y: 131, rect: { x: 78, y: 131, w: 5, h: 4 }, periodTicks: 120, warningTicks: 60, damage: 30, label: 'Storm ring' },
    { kind: 'storm-ring', id: 'st-gallery', chamber: 'stair', x: 78, y: 119, rect: { x: 78, y: 119, w: 5, h: 10 }, periodTicks: 90, warningTicks: 45, damage: 40, label: 'Storm gallery' },
    // Hollow Spire
    { kind: 'attunement-shrine', id: 'shrine-hub', chamber: 'hub', x: 66, y: 114, label: 'Spire Shrine' },
    { kind: 'mana-well', id: 'hub-well', chamber: 'hub', x: 92, y: 114, rect: { x: 92, y: 114, w: 3, h: 2 }, manaPerSecond: 10, label: 'Mana Well' },
    { kind: 'door', id: 'four-door', chamber: 'four', x: 79, y: 95, w: 3, latch: true, when: { all: ['w-crown', 'e-crown'] }, label: 'Hall door' },
    // Wing of Winds: the Gust Bridge
    { kind: 'wind-vent', id: 'w-west', chamber: 'winds-gust', x: 12, y: 100, rect: { x: 12, y: 100, w: 40, h: 6 }, dx: -1, dy: 0, pxPerSecond: GUST, label: 'Vent west' },
    { kind: 'wind-vent', id: 'w-east', chamber: 'winds-gust', x: 12, y: 107, rect: { x: 12, y: 107, w: 40, h: 6 }, dx: 1, dy: 0, pxPerSecond: GUST, label: 'Vent east' },
    { kind: 'attunement-shrine', id: 'shrine-winds', chamber: 'winds-gust', x: 6, y: 110, label: 'Winds Shrine' },
    { kind: 'mana-well', id: 'winds-well', chamber: 'winds-gust', x: 53, y: 101, rect: { x: 53, y: 101, w: 2, h: 2 }, manaPerSecond: 10, label: 'Mana Well' },
    // The Chime Platforms
    { kind: 'conduit-crystal', id: 'cA1', chamber: 'winds-chime', x: 6, y: 77, next: 'cA2', ticks: 600, label: 'Crystal' },
    { kind: 'conduit-crystal', id: 'cA2', chamber: 'winds-chime', x: 17, y: 70, next: 'cA3', ticks: 600, label: 'Crystal' },
    { kind: 'conduit-crystal', id: 'cA3', chamber: 'winds-chime', x: 29, y: 70, ticks: 600, label: 'Crystal' },
    { kind: 'conduit-crystal', id: 'cB1', chamber: 'winds-chime', x: 41, y: 63, next: 'cB2', ticks: 600, label: 'Crystal' },
    { kind: 'conduit-crystal', id: 'cB2', chamber: 'winds-chime', x: 35, y: 63, ticks: 600, label: 'Crystal' },
    { kind: 'door', id: 'chime-door', chamber: 'winds-chime', x: 20, y: 61, w: 3, latch: true, when: { all: ['cA3', 'cB2'] }, label: 'Crown alcove door' },
    { kind: 'target-sigil', id: 'w-crown', chamber: 'winds-chime', x: 21, y: 57, mode: 'latch', heightTiles: 1, label: 'Crown Stone of Winds' },
    // Wing of Thresholds
    { kind: 'mana-well', id: 'gap-well', chamber: 'thresholds-gap', x: 104, y: 101, rect: { x: 104, y: 101, w: 2, h: 2 }, manaPerSecond: 10, label: 'Mana Well' },
    { kind: 'storm-ring', id: 'th-storm', chamber: 'thresholds-gap', x: STORM_GAP.x, y: STORM_GAP.y, rect: STORM_GAP, periodTicks: 150, warningTicks: 60, damage: 50, label: 'Storm over the gap' },
    { kind: 'mana-well', id: 'seal-well', chamber: 'thresholds-seal', x: 121, y: 77, rect: { x: 121, y: 77, w: 3, h: 2 }, manaPerSecond: 10, label: 'Mana Well' },
    { kind: 'storm-ring', id: 'seal-storm', chamber: 'thresholds-seal', x: 126, y: 62, rect: { x: 126, y: 62, w: 13, h: 10 }, periodTicks: 120, warningTicks: 60, damage: 50, label: 'Storm ring' },
    { kind: 'seal-stone', id: 'th-seal', chamber: 'thresholds-seal', x: 132, y: 64, minDamage: 40, maxDamage: 55, label: 'Eye Seal' },
    { kind: 'door', id: 'th-door', chamber: 'thresholds-seal', x: 131, y: 61, w: 3, latch: true, when: { all: ['th-seal'] }, label: 'Crown alcove door' },
    { kind: 'target-sigil', id: 'e-crown', chamber: 'thresholds-seal', x: 132, y: 57, mode: 'latch', heightTiles: 1, label: 'Crown Stone of Thresholds' },
    // Hall of the Four
    { kind: 'attunement-shrine', id: 'shrine-hall', chamber: 'four', x: 62, y: 79, label: 'Hall Shrine' },
    { kind: 'mana-well', id: 'hall-well', chamber: 'four', x: 97, y: 79, rect: { x: 97, y: 79, w: 2, h: 2 }, manaPerSecond: 10, label: 'Mana Well' },
    { kind: 'temple-fog', id: 'f4-fog', chamber: 'four-earth', x: 60, y: 60, rects: [{ x: 60, y: 60, w: 9, h: 14 }], label: 'Fog maze' },
    { kind: 'purifier-vent', id: 'f4-vent', chamber: 'four-earth', x: 60, y: 75, fog: 'f4-fog', ticks: 480, label: 'Purifier vent' },
    { kind: 'target-sigil', id: 'f4-earth', chamber: 'four-earth', x: 64, y: 58, mode: 'latch', heightTiles: 1, label: 'Earth socket' },
    { kind: 'seal-stone', id: 'f4-seal', chamber: 'four-fire', x: 74, y: 59, minDamage: 30, maxDamage: 36, label: 'Fire socket seal' },
    { kind: 'water-valve', id: 'f4-valve', chamber: 'four-water', x: 85, y: 75, initial: 'high', resetTicks: 300, label: 'Socket sluice' },
    { kind: 'target-sigil', id: 'f4-water', chamber: 'four-water', x: 85, y: 58, mode: 'latch', heightTiles: 1, label: 'Water socket' },
    { kind: 'storm-ring', id: 'f4-ring-1', chamber: 'four-air', x: 92, y: 70, rect: { x: 92, y: 70, w: 9, h: 3 }, periodTicks: 90, warningTicks: 45, damage: 30, label: 'Storm ring' },
    { kind: 'storm-ring', id: 'f4-ring-2', chamber: 'four-air', x: 92, y: 65, rect: { x: 92, y: 65, w: 9, h: 3 }, periodTicks: 120, warningTicks: 45, damage: 30, label: 'Storm ring' },
    { kind: 'target-sigil', id: 'f4-air', chamber: 'four-air', x: 96, y: 58, mode: 'latch', heightTiles: 1, label: 'Air socket' },
    { kind: 'door', id: 'summit-door', chamber: 'four', x: 79, y: 75, w: 3, latch: true, when: { all: ['f4-earth', 'f4-seal', 'f4-water', 'f4-air'] }, label: 'Summit door' },
    // Antechamber and arena
    { kind: 'attunement-shrine', id: 'shrine-ante', chamber: 'sovereign', x: 72, y: 52, label: 'Summit Shrine' },
    { kind: 'mana-well', id: 'ante-well', chamber: 'sovereign', x: 87, y: 51, rect: { x: 87, y: 51, w: 2, h: 2 }, manaPerSecond: 10, label: 'Mana Well' },
    ...arenaBridges,
    { kind: 'conduit-crystal', id: 'p-w', chamber: 'sovereign', x: 72, y: 30, ticks: 720, label: 'Storm pylon' },
    { kind: 'conduit-crystal', id: 'p-n', chamber: 'sovereign', x: 80, y: 22, ticks: 720, label: 'Storm pylon' },
    { kind: 'conduit-crystal', id: 'p-e', chamber: 'sovereign', x: 88, y: 30, ticks: 720, label: 'Storm pylon' },
    { kind: 'conduit-crystal', id: 'p-s', chamber: 'sovereign', x: 80, y: 38, ticks: 720, label: 'Storm pylon' },
    { kind: 'mana-well', id: 'island-well', chamber: 'sovereign', x: 78, y: 32, rect: { x: 78, y: 32, w: 2, h: 2 }, manaPerSecond: 10, label: 'Island Mana Well' },
    islandVent('v-sc', { x: 78, y: 35, w: 5, h: 5 }, 0, -1, 'Vent north'),
    islandVent('v-cs', { x: 83, y: 35, w: 3, h: 5 }, 0, 1, 'Vent south'),
    islandVent('v-cw', { x: 65, y: 27, w: 11, h: 3 }, -1, 0, 'Vent west'),
    islandVent('v-wc', { x: 65, y: 31, w: 11, h: 3 }, 1, 0, 'Vent east'),
    islandVent('v-ce', { x: 85, y: 27, w: 11, h: 3 }, 1, 0, 'Vent east'),
    islandVent('v-ec', { x: 85, y: 31, w: 11, h: 3 }, -1, 0, 'Vent west'),
    islandVent('v-cn', { x: 78, y: 20, w: 5, h: 6 }, 0, -1, 'Vent north'),
    islandVent('v-nc', { x: 74, y: 20, w: 4, h: 6 }, 0, 1, 'Vent south'),
    { kind: 'temple-fog', id: 'a-fog', chamber: 'sovereign', x: ARENA_FOG.x, y: ARENA_FOG.y, rects: [ARENA_FOG], activeWhen: { all: [BOSS_FOG] }, label: 'The Sovereign’s fog' },
    { kind: 'brazier', id: 'a-brazier-w', chamber: 'sovereign', x: 72, y: 33, label: 'Arena brazier' },
    { kind: 'brazier', id: 'a-brazier-e', chamber: 'sovereign', x: 88, y: 33, label: 'Arena brazier' },
    { kind: 'brazier', id: 'a-brazier-n', chamber: 'sovereign', x: 84, y: 24, label: 'Arena brazier' },
    { kind: 'door', id: 'sanctum-door', chamber: 'sovereign', x: 79, y: 11, w: 3, latch: true, when: { all: [BOSS_DEFEATED] }, label: 'Crown door' },
    { kind: 'reward-altar', id: 'storm-crown', chamber: 'sovereign', x: 80, y: 4, label: 'the Storm Crown' },
    // The way out: only Gale passes the wind walls.
    { kind: 'door', id: 'crown-door', chamber: 'exit', x: 89, y: 4, w: 1, h: 3, latch: true, when: { all: ['storm-crown'] }, label: 'East door' },
    { kind: 'wind-wall', id: 'gw-1', chamber: 'exit', x: 96, y: 4, rect: { x: 96, y: 4, w: 1, h: 3 }, label: 'Wind wall' },
    { kind: 'wind-vent', id: 'gw-headwind', chamber: 'exit', x: 98, y: 4, rect: { x: 98, y: 4, w: 9, h: 3 }, dx: -1, dy: 0, pxPerSecond: HEADWIND, label: 'Headwind' },
    { kind: 'wind-wall', id: 'gw-2', chamber: 'exit', x: 108, y: 4, rect: { x: 108, y: 4, w: 1, h: 3 }, label: 'Wind wall' },
    { kind: 'shortcut-door', id: 'way-home', chamber: 'exit', x: 93, y: 95, w: 3, h: 1, insideDx: 0, insideDy: -1, label: 'Open the way to the Hollow Spire' },
  ],
  boss: {
    kind: 'storm-sovereign',
    arena: SOVEREIGN_ARENA,
    center: { x: 80, y: 30 },
    pylons: ['p-w', 'p-n', 'p-e', 'p-s'],
    anchors: [{ x: 61, y: 30 }, { x: 99, y: 30 }, { x: 80, y: 15 }],
    braziers: ['a-brazier-w', 'a-brazier-e', 'a-brazier-n'],
  },
};
