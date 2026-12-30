import type { TempleLayout } from './temples';
import { BOSS_DEFEATED, type TileRect } from './templeParts';

/**
 * Water Temple — "The Drowned Choir", grey version (build order step 7).
 *
 * Teaches changing the level itself: a valve's water is a state, and the same
 * room is a different room at high, mid and low water. You arrive with
 * Levitation, so plain deep water gates nothing here. What the water does
 * instead (content/templeParts.ts, TempleWaterFloor):
 *   - flooded passages are solid to the ceiling, levitating or not;
 *   - float gates (doors on `valve@level`) rise only on high enough water;
 *   - pontoons float only on high water and sink to a pit below it;
 *   - pools drown braziers until they are drained;
 *   - currents carry you, twice as hard while you levitate: with one you fly at
 *     twice the speed for the same MP, against one you hang in place.
 *
 * Tuned for the lowest max MP a player can bring: 30 + 10 (Earth) + 10 (Fire)
 * = 50. Walking and levitating both cover 6 tiles a second; Levitation costs
 * 5 MP a second; a current's 3 tiles a second doubles to 6 under Levitation.
 *
 * Tiles in the 160 × 160 instance area. The route, south to north:
 *
 *   Flooded Porch (spawn, exit, shrine) → Narthex: lower the water to reach the
 *     Tide Sigil down the west passage, raise it again so the float gate rises.
 *   → Cloister (hub): shrine, well; three wings, each ending at a Choir Stone
 *       west  → Wing of Tides: three cisterns, each with its own valve and its
 *               own mark (low, high, exactly mid); then the Float: ride a block
 *               down on a sinking pontoon onto the plate beneath it
 *       east  → Wing of Currents: the Long Reach (70 tiles of water, two
 *               opposed currents) and the Eddies (a loop of currents to the
 *               choir island)
 *       north-west → Wing of Echoes: drained braziers before the sluice
 *               refills, then a fog crypt under a passage you must drain
 *     Three Choir Stones open the nave door.
 *   → Drowned Nave: a self-refilling passage, then a current across open water
 *   → Antechamber (shrine, well) → Arena: the Tide Serpent
 *   → Sanctum: take Shield from the Pressure Bell; the way out is a crushing
 *     current that only a Shield survives, then a shortcut back into the Cloister.
 *
 * No caches. The one plate has a push block; nothing needs a companion.
 */

const NARTHEX_PASSAGE: TileRect = { x: 60, y: 138, w: 10, h: 3 };
const CISTERN_A: TileRect = { x: 29, y: 107, w: 5, h: 3 };
const CISTERN_C: TileRect = { x: 40, y: 107, w: 3, h: 3 };
const FLOAT_SHAFT: TileRect = { x: 26, y: 81, w: 3, h: 5 };
const REACH: TileRect = { x: 124, y: 34, w: 12, h: 70 };
const DRAINED_POOL: TileRect = { x: 63, y: 70, w: 10, h: 7 };
const CRYPT_PASSAGE: TileRect = { x: 66, y: 43, w: 3, h: 14 };
const NAVE_PASSAGE: TileRect = { x: 84, y: 76, w: 3, h: 8 };
const NAVE_WATER: TileRect = { x: 90, y: 70, w: 16, h: 5 };
export const SERPENT_ARENA: TileRect = { x: 88, y: 14, w: 30, h: 34 };
export const SERPENT_BASIN: TileRect = { x: 92, y: 18, w: 22, h: 26 };
const EDDIES = [
  { x: 145, y: 26, w: 8, h: 5 },
  { x: 142, y: 31, w: 11, h: 17 },
  { x: 153, y: 31, w: 5, h: 17 },
  { x: 142, y: 48, w: 9, h: 12 },
  { x: 151, y: 55, w: 7, h: 5 },
];

/** Currents run at 3 tiles a second; Levitation doubles that to its own speed. */
const FLOW = 48;
/** Self-refilling sluices: the Echoes pool and the nave passage drain for 10 s, the arena for 12 s. */
const REFILL_TICKS = 600;
const ARENA_REFILL_TICKS = 720;

/** The backtrack secret (needs Gale, from Air): east of the Cloister, two walls of wind and a headwind between. */
const LOFT_CORRIDOR: TileRect = { x: 95, y: 114, w: 10, h: 3 };
const CHOIR_LOFT: TileRect = { x: 105, y: 112, w: 9, h: 7 };

export const WATER_TEMPLE_LAYOUT: TempleLayout = {
  spawn: { x: 80, y: 151 },
  floors: [
    { x: 74, y: 146, w: 13, h: 8 },   // Flooded Porch
    { x: 79, y: 143, w: 3, h: 3 },
    // Narthex
    { x: 70, y: 136, w: 21, h: 7 },   // the bank
    NARTHEX_PASSAGE,
    { x: 54, y: 134, w: 6, h: 10 },   // the crypt
    { x: 79, y: 120, w: 3, h: 16 },   // the float gate corridor
    // Cloister
    { x: 66, y: 98, w: 29, h: 22 },
    // Wing of Tides: three cisterns
    { x: 54, y: 107, w: 12, h: 3 },
    { x: 48, y: 104, w: 6, h: 9 },    // east bank
    { x: 28, y: 107, w: 20, h: 3 },   // the lane through the cisterns
    { x: 45, y: 104, w: 3, h: 3 },    // valve niches
    { x: 38, y: 104, w: 2, h: 3 },
    { x: 34, y: 104, w: 2, h: 3 },
    { x: 20, y: 104, w: 8, h: 9 },    // west bank
    { x: 24, y: 92, w: 3, h: 12 },
    // The Float
    { x: 20, y: 86, w: 16, h: 6 },    // bank
    FLOAT_SHAFT,                      // the shaft (a chasm; listed so a block can ride the float)
    { x: 24, y: 76, w: 7, h: 5 },     // choir landing
    // Wing of Currents
    { x: 95, y: 107, w: 25, h: 3 },
    { x: 120, y: 104, w: 18, h: 10 }, // south bank
    { x: 120, y: 26, w: 18, h: 8 },   // north bank
    { x: 138, y: 28, w: 4, h: 3 },
    { x: 142, y: 26, w: 16, h: 34 },  // the Eddies (islands are what the water leaves)
    // Wing of Echoes
    { x: 70, y: 84, w: 3, h: 14 },
    { x: 58, y: 66, w: 20, h: 18 },   // the drowned braziers
    { x: 66, y: 62, w: 3, h: 4 },
    { x: 62, y: 57, w: 11, h: 5 },    // crypt ledge
    CRYPT_PASSAGE,
    { x: 63, y: 38, w: 9, h: 5 },     // choir alcove
    // Drowned Nave
    { x: 79, y: 90, w: 3, h: 8 },
    { x: 80, y: 84, w: 12, h: 6 },    // bank
    NAVE_PASSAGE,
    { x: 82, y: 70, w: 8, h: 6 },     // landing
    { x: 106, y: 64, w: 10, h: 12 },  // antechamber
    { x: 109, y: 48, w: 3, h: 16 },
    // Arena and sanctum
    SERPENT_ARENA,
    { x: 101, y: 8, w: 3, h: 6 },
    { x: 95, y: 1, w: 15, h: 7 },     // sanctum
    // The way out: the crushing current, then down the west side to the Cloister.
    { x: 50, y: 3, w: 45, h: 3 },
    { x: 50, y: 3, w: 3, h: 94 },
    { x: 50, y: 94, w: 20, h: 3 },
    // The Choir Loft (backtrack secret)
    LOFT_CORRIDOR,
    CHOIR_LOFT,
  ],
  walls: [],
  chasms: [FLOAT_SHAFT, REACH, ...EDDIES, NAVE_WATER],
  waterFloors: [
    { id: 'narthex-passage', valve: 'n-valve', kind: 'passage', floor: 'low', rect: NARTHEX_PASSAGE },
    { id: 'cistern-a', valve: 'tA', kind: 'passage', floor: 'low', rect: CISTERN_A },
    { id: 'cistern-c', valve: 'tC', kind: 'passage', floor: 'mid', rect: CISTERN_C },
    { id: 'float', valve: 'f-valve', kind: 'pontoon', floor: 'high', rect: FLOAT_SHAFT },
    { id: 'drowned-pool', valve: 'e-valve', kind: 'pool', floor: 'mid', rect: DRAINED_POOL },
    { id: 'crypt-passage', valve: 'k-valve', kind: 'passage', floor: 'low', rect: CRYPT_PASSAGE },
    { id: 'nave-passage', valve: 'v-valve', kind: 'passage', floor: 'mid', rect: NAVE_PASSAGE },
    { id: 'serpent-basin', valve: 'a-sluice', kind: 'pool', floor: 'mid', rect: SERPENT_BASIN },
  ],
  chambers: [
    { id: 'secret', name: 'The Choir Loft', solvedBy: 'w-relic', rooms: [LOFT_CORRIDOR, CHOIR_LOFT],
      goal: 'Walls of wind seal the loft: no foot or Levitation gets through. A spell from a later temple dashes straight through them.' },
    { id: 'vestibule', name: 'The Flooded Porch', rooms: [{ x: 74, y: 146, w: 13, h: 8 }, { x: 79, y: 143, w: 3, h: 3 }],
      goal: 'Every valve here moves its water one level per arrow: high, then mid, then low, then high again. Attune at the shrine and go north.' },
    { id: 'narthex', name: 'The Narthex', solvedBy: 'n-gate', rooms: [{ x: 54, y: 134, w: 37, h: 9 }, { x: 79, y: 120, w: 3, h: 14 }],
      goal: 'The west passage is flooded to the ceiling until the water is low; the Tide Sigil waits beyond it. The float gate north rises only on high water, once the sigil is lit. Shoot the valve to change the level.',
      progress: { parts: ['n-sigil', 'n-valve=high'], label: 'sigil lit · water high' } },
    { id: 'hub', name: 'The Cloister', rooms: [{ x: 66, y: 98, w: 29, h: 22 }],
      goal: 'Make each wing’s Choir Stone sing with an arrow to open the nave door north. West: cisterns. East: currents. North-west: echoes of the old temples.',
      progress: { parts: ['t-choir', 'c-choir', 'e-choir'], label: 'Choir Stones singing' } },
    { id: 'tides-pools', name: 'Three Cisterns', solvedBy: 'tides-door', rooms: [{ x: 20, y: 103, w: 34, h: 10 }, { x: 54, y: 107, w: 12, h: 3 }],
      goal: 'Each cistern has its own valve in the niche before it and its own mark. The tunnel in the east cistern wants exactly mid; the middle one’s float gate wants high; the west tunnel wants low. All three on their marks open the far door.',
      progress: { parts: ['tA=low', 'tB=high', 'tC=mid'], label: 'cisterns on their marks' } },
    { id: 'tides-float', name: 'The Float', solvedBy: 't-choir', rooms: [{ x: 20, y: 76, w: 16, h: 27 }],
      goal: 'The plate lies at the bottom of the shaft. Raise the water so the pontoon floats, push the block onto it over the plate, then lower the water: the pontoon sinks and the block presses the plate. Then sing the Choir Stone.',
      progress: { parts: ['f-plate', 't-choir'], label: 'done' } },
    { id: 'currents-reach', name: 'The Long Reach', rooms: [{ x: 95, y: 107, w: 25, h: 3 }, { x: 120, y: 26, w: 18, h: 88 }],
      goal: 'Seventy tiles of water and two currents. Levitate with a current and you fly at twice the speed for the same MP; against one you only hang in place until your MP runs out. The west lane runs north.' },
    { id: 'currents-eddies', name: 'The Eddies', solvedBy: 'c-choir', rooms: [{ x: 138, y: 26, w: 20, h: 34 }],
      goal: 'The Choir Stone stands on the south-east island, and the water between runs north. Ride the current east to the well island, then the current south to the stone.',
      progress: { parts: ['c-choir'], label: 'Choir Stone singing' } },
    { id: 'echoes-braziers', name: 'The Drowned Braziers', solvedBy: 'e-door', rooms: [{ x: 58, y: 62, w: 20, h: 22 }, { x: 70, y: 84, w: 3, h: 14 }],
      goal: 'The three braziers are underwater. Shoot the sluice valve to drain the pool, then light all three with Bolt before it refills in 10 s.',
      progress: { parts: ['e-br-1', 'e-br-2', 'e-br-3'], label: 'braziers lit' } },
    { id: 'echoes-crypt', name: 'The Fog Crypt', solvedBy: 'e-choir', rooms: [{ x: 62, y: 38, w: 11, h: 24 }],
      goal: 'The crypt passage is flooded until the water is low, and full of temple fog once it drains. Lower it with the valve and bring a mask.',
      progress: { parts: ['e-choir'], label: 'Choir Stone singing' } },
    { id: 'nave', name: 'The Drowned Nave', rooms: [{ x: 80, y: 70, w: 26, h: 20 }, { x: 79, y: 90, w: 3, h: 7 }],
      goal: 'The passage north drains for 10 s when you shoot its valve, then floods again. Run it, then levitate east across the open water with the current.' },
    { id: 'serpent', name: 'The Tide Serpent', solvedBy: 'sanctum-door', rooms: [SERPENT_ARENA, { x: 106, y: 48, w: 10, h: 28 }],
      goal: 'It cannot be hurt under the water. Shoot the sluice to drain the basin for 12 s: stranded, its gill plate splits under an arrow, and then a Fireball of 20 or more wounds it. Each wound floods the basin again. Step off the water-jets and its thrashing.' },
    { id: 'exit', name: 'The Way Out', rooms: [{ x: 95, y: 1, w: 15, h: 7 }, { x: 50, y: 3, w: 45, h: 3 }, { x: 50, y: 3, w: 3, h: 94 }, { x: 50, y: 94, w: 20, h: 3 }],
      goal: 'Take Shield from the Pressure Bell. The way out is a crushing current that kills anything unshielded: raise a Shield at the door (10 MP, 5 s) and walk with the current, then down the west stair to the Cloister.' },
  ],
  parts: [
    { kind: 'wind-wall', id: 'w-loft-1', chamber: 'secret', x: 97, y: 114, rect: { x: 97, y: 114, w: 1, h: 3 }, label: 'Wind wall' },
    { kind: 'wind-vent', id: 'w-loft-headwind', chamber: 'secret', x: 99, y: 114, rect: { x: 99, y: 114, w: 4, h: 3 }, dx: -1, dy: 0, pxPerSecond: 150, label: 'Headwind' },
    { kind: 'wind-wall', id: 'w-loft-2', chamber: 'secret', x: 104, y: 114, rect: { x: 104, y: 114, w: 1, h: 3 }, label: 'Wind wall' },
    { kind: 'secret-relic', id: 'w-relic', chamber: 'secret', x: 109, y: 115, equipment: 'choirsilk-hood', label: 'Relic of the Choir' },
    // Flooded Porch
    { kind: 'temple-exit', id: 'exit', chamber: 'vestibule', x: 80, y: 153, label: 'Leave the Water Temple' },
    { kind: 'attunement-shrine', id: 'shrine-entry', chamber: 'vestibule', x: 76, y: 149, label: 'Porch Shrine' },
    // Narthex
    { kind: 'water-valve', id: 'n-valve', chamber: 'narthex', x: 88, y: 137, initial: 'high', solvedLevel: 'high', label: 'Narthex valve' },
    { kind: 'target-sigil', id: 'n-sigil', chamber: 'narthex', x: 55, y: 135, mode: 'latch', heightTiles: 1, label: 'Tide Sigil' },
    { kind: 'door', id: 'n-gate', chamber: 'narthex', x: 79, y: 135, w: 3, latch: true, when: { all: ['n-sigil', 'n-valve@high'] }, label: 'Float gate' },
    // Cloister
    { kind: 'attunement-shrine', id: 'shrine-hub', chamber: 'hub', x: 68, y: 117, label: 'Cloister Shrine' },
    { kind: 'mana-well', id: 'hub-well', chamber: 'hub', x: 90, y: 116, rect: { x: 90, y: 116, w: 3, h: 2 }, manaPerSecond: 10, label: 'Mana Well' },
    { kind: 'door', id: 'nave-door', chamber: 'nave', x: 79, y: 97, w: 3, latch: true, when: { all: ['t-choir', 'c-choir', 'e-choir'] }, label: 'Nave door' },
    // Wing of Tides: three cisterns
    { kind: 'water-valve', id: 'tC', chamber: 'tides-pools', x: 46, y: 104, initial: 'high', solvedLevel: 'mid', label: 'East cistern valve' },
    { kind: 'door', id: 'tC-gate', chamber: 'tides-pools', x: 43, y: 107, w: 2, h: 3, latch: false, when: { all: ['tC@mid'] }, label: 'East float gate' },
    { kind: 'water-valve', id: 'tB', chamber: 'tides-pools', x: 38, y: 104, initial: 'low', solvedLevel: 'high', label: 'Middle cistern valve' },
    { kind: 'door', id: 'tB-gate', chamber: 'tides-pools', x: 36, y: 107, w: 2, h: 3, latch: false, when: { all: ['tB@high'] }, label: 'Middle float gate' },
    { kind: 'water-valve', id: 'tA', chamber: 'tides-pools', x: 34, y: 104, initial: 'high', solvedLevel: 'low', label: 'West cistern valve' },
    { kind: 'door', id: 'tides-door', chamber: 'tides-pools', x: 24, y: 103, w: 3, latch: true, when: { all: ['tA=low', 'tB=high', 'tC=mid'] }, label: 'Door of Tides' },
    // The Float
    { kind: 'water-valve', id: 'f-valve', chamber: 'tides-float', x: 33, y: 88, initial: 'low', solvedLevel: 'high', label: 'Float valve' },
    { kind: 'push-block', id: 'f-block', chamber: 'tides-float', x: 27, y: 88, label: 'Push block' },
    { kind: 'pressure-plate', id: 'f-plate', chamber: 'tides-float', x: 27, y: 83, label: 'Shaft plate' },
    { kind: 'door', id: 'f-door', chamber: 'tides-float', x: 26, y: 80, w: 3, latch: true, when: { all: ['f-plate'] }, label: 'Choir door' },
    { kind: 'target-sigil', id: 't-choir', chamber: 'tides-float', x: 27, y: 77, mode: 'latch', heightTiles: 1, label: 'Choir Stone of Tides' },
    // Wing of Currents
    { kind: 'current', id: 'c-up', chamber: 'currents-reach', x: 124, y: 34, rect: { x: 124, y: 34, w: 6, h: 70 }, dx: 0, dy: -1, pxPerSecond: FLOW, label: 'Current north' },
    { kind: 'current', id: 'c-down', chamber: 'currents-reach', x: 130, y: 34, rect: { x: 130, y: 34, w: 6, h: 70 }, dx: 0, dy: 1, pxPerSecond: FLOW, label: 'Current south' },
    { kind: 'attunement-shrine', id: 'shrine-reach', chamber: 'currents-reach', x: 122, y: 28, label: 'Reach Shrine' },
    { kind: 'mana-well', id: 'reach-well', chamber: 'currents-reach', x: 132, y: 27, rect: { x: 132, y: 27, w: 3, h: 2 }, manaPerSecond: 10, label: 'Mana Well' },
    { kind: 'current', id: 'c-east', chamber: 'currents-eddies', x: 145, y: 26, rect: { x: 145, y: 26, w: 8, h: 5 }, dx: 1, dy: 0, pxPerSecond: FLOW, label: 'Current east' },
    { kind: 'current', id: 'c-south', chamber: 'currents-eddies', x: 153, y: 31, rect: { x: 153, y: 31, w: 5, h: 17 }, dx: 0, dy: 1, pxPerSecond: FLOW, label: 'Current south' },
    { kind: 'current', id: 'c-north', chamber: 'currents-eddies', x: 142, y: 31, rect: { x: 142, y: 31, w: 9, h: 29 }, dx: 0, dy: -1, pxPerSecond: FLOW, label: 'Current north' },
    { kind: 'mana-well', id: 'eddy-well', chamber: 'currents-eddies', x: 154, y: 27, rect: { x: 154, y: 27, w: 3, h: 2 }, manaPerSecond: 10, label: 'Island Mana Well' },
    { kind: 'target-sigil', id: 'c-choir', chamber: 'currents-eddies', x: 154, y: 51, mode: 'latch', heightTiles: 1, label: 'Choir Stone of Currents' },
    // Wing of Echoes
    { kind: 'water-valve', id: 'e-valve', chamber: 'echoes-braziers', x: 60, y: 81, initial: 'high', resetTicks: REFILL_TICKS, label: 'Sluice valve' },
    { kind: 'brazier', id: 'e-br-1', chamber: 'echoes-braziers', x: 64, y: 71, label: 'Drowned brazier' },
    { kind: 'brazier', id: 'e-br-2', chamber: 'echoes-braziers', x: 71, y: 71, label: 'Drowned brazier' },
    { kind: 'brazier', id: 'e-br-3', chamber: 'echoes-braziers', x: 67, y: 75, label: 'Drowned brazier' },
    { kind: 'door', id: 'e-door', chamber: 'echoes-braziers', x: 66, y: 65, w: 3, latch: true, when: { all: ['e-br-1', 'e-br-2', 'e-br-3'] }, label: 'Crypt door' },
    { kind: 'water-valve', id: 'k-valve', chamber: 'echoes-crypt', x: 71, y: 58, initial: 'high', solvedLevel: 'low', label: 'Crypt valve' },
    { kind: 'temple-fog', id: 'k-fog', chamber: 'echoes-crypt', x: CRYPT_PASSAGE.x, y: CRYPT_PASSAGE.y, rects: [CRYPT_PASSAGE], label: 'Crypt fog' },
    { kind: 'target-sigil', id: 'e-choir', chamber: 'echoes-crypt', x: 67, y: 39, mode: 'latch', heightTiles: 1, label: 'Choir Stone of Echoes' },
    // Drowned Nave
    { kind: 'attunement-shrine', id: 'shrine-nave', chamber: 'nave', x: 82, y: 86, label: 'Nave Shrine' },
    { kind: 'water-valve', id: 'v-valve', chamber: 'nave', x: 90, y: 85, initial: 'high', resetTicks: REFILL_TICKS, label: 'Nave sluice' },
    { kind: 'current', id: 'v-current', chamber: 'nave', x: NAVE_WATER.x, y: NAVE_WATER.y, rect: NAVE_WATER, dx: 1, dy: 0, pxPerSecond: FLOW, label: 'Current east' },
    // Antechamber, arena, sanctum
    { kind: 'attunement-shrine', id: 'shrine-serpent', chamber: 'serpent', x: 108, y: 73, label: 'Serpent Shrine' },
    { kind: 'mana-well', id: 'ante-well', chamber: 'serpent', x: 112, y: 72, rect: { x: 112, y: 72, w: 3, h: 2 }, manaPerSecond: 10, label: 'Mana Well' },
    { kind: 'water-valve', id: 'a-sluice', chamber: 'serpent', x: 90, y: 45, initial: 'high', resetTicks: ARENA_REFILL_TICKS, solvedLevel: 'low', label: 'Arena sluice' },
    { kind: 'mana-well', id: 'a-well', chamber: 'serpent', x: 89, y: 15, rect: { x: 89, y: 15, w: 2, h: 2 }, manaPerSecond: 10, label: 'Arena Mana Well' },
    { kind: 'mana-well', id: 'a-well-2', chamber: 'serpent', x: 115, y: 45, rect: { x: 115, y: 45, w: 2, h: 2 }, manaPerSecond: 10, label: 'Arena Mana Well' },
    { kind: 'door', id: 'sanctum-door', chamber: 'serpent', x: 101, y: 13, w: 3, latch: true, when: { all: [BOSS_DEFEATED] }, label: 'Sanctum door' },
    { kind: 'reward-altar', id: 'pressure-bell', chamber: 'serpent', x: 102, y: 3, label: 'the Pressure Bell' },
    // The way out
    { kind: 'door', id: 'bell-door', chamber: 'exit', x: 93, y: 3, w: 1, h: 3, latch: true, when: { all: ['pressure-bell'] }, label: 'Bell door' },
    { kind: 'current', id: 'crush', chamber: 'exit', x: 62, y: 3, rect: { x: 62, y: 3, w: 30, h: 3 }, dx: -1, dy: 0, pxPerSecond: FLOW, crushing: 120, label: 'Crushing current' },
    { kind: 'shortcut-door', id: 'way-home', chamber: 'exit', x: 68, y: 94, w: 1, h: 3, insideDx: -1, insideDy: 0, label: 'Open the way to the Cloister' },
  ],
  boss: {
    kind: 'tide-serpent',
    arena: SERPENT_ARENA,
    basin: 'serpent-basin',
    sluice: 'a-sluice',
    circuit: { x: 95, y: 21, w: 16, h: 20 },
  },
};
