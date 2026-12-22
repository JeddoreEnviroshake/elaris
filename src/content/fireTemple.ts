import type { TempleLayout } from './temples';
import { BOSS_DEFEATED, type TileRect } from './templeParts';

/**
 * Fire Temple — "The Unbanked Forge", grey version (build order step 6).
 *
 * Teaches MP management: Fireball spends everything, and its damage is the MP
 * it spent. Every number here is solvable at the lowest max MP a player can
 * enter with (30 to start + 10 from Earth's Elemental Heart = 40). Bolt costs
 * 2 MP and reaches 3 tiles; Fireball reaches 3 tiles; the bow about 6.
 *
 * Tiles in the 160 × 160 instance area. The route, south to north:
 *
 *   Vestibule (spawn, exit, shrine, Mana Well): the Ash Seal needs one blow of
 *     30. East of it a lava moat bars the way home — the exit, once you can levitate.
 *     → Ash Walk → Forge Hall (hub): shrine, well, a lava pit, three wings
 *         west  → Wing of Braziers: four braziers, two beyond slits in the wall;
 *                 the mural's three in order; a bramble chain carries fire
 *                 across the lava to the furnace no spell can reach
 *         east  → Wing of Measure: a seal with a window (20–26: too much heat
 *                 cracks it); a low seal (8–12) and a high one (36+) with one well
 *         north-west → Wing of Cooling: shoot a valve and the lava crusts over
 *                 for 8 s; push a block across the crust onto a plate
 *       each wing ends at a furnace. Three lit open the forge door.
 *     → Forge Floor: crust a lane across the lava, break the Forge Seal (30)
 *     → Antechamber (shrine, well) → Arena: the Cinder Colossus
 *     → Sanctum: take Levitation at the Updraft, walk the Long Flue home and
 *       levitate across the moat into the vestibule.
 *
 * No caches. Every plate has a push block; nothing needs a companion.
 */

export const FORGE_HALL: TileRect = { x: 68, y: 96, w: 25, h: 24 };
export const FORGE_HALL_PIT: TileRect = { x: 75, y: 101, w: 11, h: 9 };
const SLIT_NORTH: TileRect = { x: 38, y: 104, w: 2, h: 1 };
const SLIT_SOUTH: TileRect = { x: 38, y: 110, w: 2, h: 1 };
const CHAIN_MOAT: TileRect = { x: 44, y: 76, w: 12, h: 2 };
const CHANNEL_A: TileRect = { x: 66, y: 76, w: 11, h: 3 };
const CHANNEL_B: TileRect = { x: 66, y: 66, w: 11, h: 3 };
const BLOCK_CHANNEL: TileRect = { x: 56, y: 46, w: 17, h: 3 };
const FORGE_LAVA: TileRect = { x: 79, y: 62, w: 20, h: 4 };
const EXIT_MOAT: TileRect = { x: 88, y: 137, w: 5, h: 3 };
/** The backtrack secret (needs Shield, from Water): slag falls on this gallery every second. */
const SLAG_GALLERY: TileRect = { x: 88, y: 122, w: 20, h: 3 };
const SLAG_FALL: TileRect = { x: 91, y: 122, w: 16, h: 3 };
const SLAG_VAULT: TileRect = { x: 108, y: 120, w: 7, h: 7 };
const LAVA = [FORGE_HALL_PIT, SLIT_NORTH, SLIT_SOUTH, CHAIN_MOAT, CHANNEL_A, CHANNEL_B, BLOCK_CHANNEL, FORGE_LAVA, EXIT_MOAT];

/** Cooling valves keep their crust for 8 s. */
const CRUST_TICKS = 480;
const chain = Array.from({ length: 9 }, (_, index) => ({
  kind: 'bramble' as const, id: `b-chain-${index + 1}`, chamber: 'b-chain', x: 37 + index * 2, y: 75, w: 2, hits: 1, thick: true,
  ...(index === 8 ? { label: 'Dry bramble' } : {}),
}));

export const FIRE_TEMPLE_LAYOUT: TempleLayout = {
  wordless: true,
  spawn: { x: 80, y: 143 },
  floors: [
    { x: 74, y: 140, w: 13, h: 7 },   // vestibule
    { x: 79, y: 120, w: 3, h: 20 },   // Ash Walk
    FORGE_HALL,
    // Wing of Braziers
    { x: 56, y: 106, w: 12, h: 3 },
    { x: 40, y: 100, w: 16, h: 15 },  // the slits
    { x: 36, y: 103, w: 2, h: 3 },    // alcove beyond the north slit
    { x: 36, y: 109, w: 2, h: 3 },    // alcove beyond the south slit
    { x: 46, y: 98, w: 3, h: 2 },
    { x: 40, y: 86, w: 16, h: 12 },   // the mural
    { x: 46, y: 84, w: 3, h: 2 },
    { x: 44, y: 78, w: 12, h: 6 },    // the chain walkway
    { x: 36, y: 75, w: 20, h: 1 },    // the chain ledge (out of reach)
    // Wing of Measure
    { x: 93, y: 106, w: 12, h: 3 },
    { x: 105, y: 100, w: 14, h: 15 }, // the window
    { x: 110, y: 98, w: 3, h: 2 },
    { x: 105, y: 84, w: 14, h: 14 },  // two seals
    { x: 110, y: 80, w: 3, h: 4 },
    { x: 108, y: 76, w: 7, h: 4 },    // furnace alcove
    // Wing of Cooling
    { x: 70, y: 84, w: 3, h: 12 },
    { x: 66, y: 58, w: 11, h: 26 },   // the channels
    { x: 70, y: 56, w: 3, h: 2 },
    { x: 56, y: 40, w: 17, h: 16 },   // the block
    { x: 62, y: 39, w: 3, h: 1 },
    { x: 60, y: 34, w: 7, h: 5 },     // furnace alcove
    // Forge Floor, antechamber, arena, sanctum
    { x: 79, y: 76, w: 3, h: 20 },
    { x: 79, y: 56, w: 20, h: 20 },   // forge floor
    { x: 88, y: 53, w: 3, h: 3 },
    { x: 84, y: 47, w: 11, h: 6 },    // antechamber
    { x: 88, y: 45, w: 3, h: 2 },
    { x: 74, y: 20, w: 31, h: 25 },   // arena
    { x: 88, y: 17, w: 3, h: 3 },
    { x: 82, y: 6, w: 15, h: 11 },    // sanctum
    // The way out: the Long Flue down the east side to the moat.
    { x: 97, y: 10, w: 24, h: 3 },
    { x: 121, y: 10, w: 3, h: 130 },
    { x: 84, y: 137, w: 40, h: 3 },
    // The Slag Gallery (backtrack secret), south of the Forge Hall.
    { x: 88, y: 120, w: 3, h: 2 },
    SLAG_GALLERY,
    SLAG_VAULT,
  ],
  walls: [],
  chasms: LAVA,
  lava: LAVA,
  chambers: [
    { id: 'secret', name: 'The Slag Gallery', solvedBy: 'f-relic', rooms: [{ x: 88, y: 120, w: 3, h: 2 }, SLAG_GALLERY, SLAG_VAULT],
      goal: 'Slag falls on the gallery every second, too often to dodge and too hot to survive. A spell from a later temple can carry you through it.' },
    { id: 'vestibule', name: 'The Ash Gate', solvedBy: 'ash-door', rooms: [{ x: 74, y: 140, w: 13, h: 7 }, { x: 84, y: 137, w: 4, h: 3 }],
      goal: 'Fireball damage equals the MP it spends. Strike the Ash Seal with 30 or more; the Mana Well refills you. The lava moat to the east needs Levitation, which you earn at the end of this temple.' },
    { id: 'hub', name: 'The Forge Hall', rooms: [FORGE_HALL, { x: 79, y: 120, w: 3, h: 20 }],
      goal: 'Light each wing’s furnace to open the forge door north. West: braziers. East: seals that want an exact amount of heat. North-west: cooling valves.',
      progress: { parts: ['b-furnace', 'm-furnace', 'c-furnace'], label: 'furnaces lit' } },
    { id: 'b-slits', name: 'The Slits', solvedBy: 'b-slit-door', rooms: [{ x: 36, y: 100, w: 32, h: 15 }],
      goal: 'Light all four braziers with Bolt. Two sit in alcoves beyond the lava slits in the west wall: stand at the slit and cast through it.',
      progress: { parts: ['b-slit-1', 'b-slit-2', 'b-slit-3', 'b-slit-4'], label: 'braziers lit' } },
    { id: 'b-mural', name: 'The Mural', solvedBy: 'b-mural-door', rooms: [{ x: 40, y: 86, w: 16, h: 14 }],
      goal: 'The mural shows Ember, then Ash, then Flame. Light the three braziers in that order; a wrong one puts them all out.',
      progress: { parts: ['b-ember', 'b-ash', 'b-flame'], label: 'lit in order' } },
    { id: 'b-chain', name: 'The Chain', solvedBy: 'b-furnace', rooms: [{ x: 44, y: 75, w: 12, h: 11 }],
      goal: 'The furnace is too far for any spell. Fireball the dry bramble across the lava: the fire runs along the ledge and lights it.',
      progress: { parts: ['b-furnace'], label: 'furnace lit' } },
    { id: 'm-window', name: 'The Window', solvedBy: 'm-door-1', rooms: [{ x: 93, y: 100, w: 26, h: 15 }],
      goal: 'The seal breaks only between 20 and 26. Fireball damage is your MP: cast Bolt (2 MP) at nothing to come down into the window, then strike. Too much heat cracks it and resets it.',
      progress: { parts: ['m-seal-1'], label: 'seal broken' } },
    { id: 'm-pair', name: 'Two Seals', solvedBy: 'm-furnace', rooms: [{ x: 105, y: 76, w: 14, h: 24 }],
      goal: 'One seal wants 8–12, the other 36 or more, and there is one Mana Well. Break both, then light the furnace with Bolt.',
      progress: { parts: ['m-seal-low', 'm-seal-high', 'm-furnace'], label: 'done' } },
    { id: 'c-channels', name: 'The Channels', rooms: [{ x: 66, y: 58, w: 11, h: 38 }],
      goal: 'Shoot the cooling valve across each channel: the lava crusts over for 8 s. Cross before it melts; a fall puts you back on the bank.' },
    { id: 'c-block', name: 'The Block', solvedBy: 'c-furnace', rooms: [{ x: 56, y: 34, w: 17, h: 22 }],
      goal: 'Crust the lane with the valve, then push the block north across it onto the plate before the crust melts. A sunken block slides back out of its chute. The plate opens the furnace.',
      progress: { parts: ['c-plate', 'c-furnace'], label: 'done' } },
    { id: 'forge', name: 'The Forge Floor', solvedBy: 'f-door', rooms: [{ x: 79, y: 53, w: 20, h: 43 }],
      goal: 'Shoot the valve to crust a lane across the lava, cross, then break the Forge Seal with a Fireball of 30 or more. Attune at the shrine first.',
      progress: { parts: ['f-seal'], label: 'seal broken' } },
    { id: 'colossus', name: 'The Cinder Colossus', solvedBy: 'sanctum-door', rooms: [{ x: 74, y: 20, w: 31, h: 33 }],
      goal: 'Its shell only opens when it overheats: light all three arena braziers with Bolt. While it glows, hit it with a Fireball of 30 or more. Step off the slag rings; refill at the well; Bolt the imps before they smother a brazier.',
      progress: { parts: ['a-brazier-w', 'a-brazier-n', 'a-brazier-e'], label: 'braziers lit' } },
    { id: 'exit', name: 'The Way Out', rooms: [{ x: 82, y: 6, w: 15, h: 11 }, { x: 97, y: 10, w: 24, h: 3 }, { x: 121, y: 10, w: 3, h: 130 }, { x: 88, y: 137, w: 36, h: 3 }],
      goal: 'Take Levitation from the Updraft. Walk the Long Flue home and levitate across the lava moat into the vestibule (5 MP a second; cast again to land).' },
  ],
  parts: [
    { kind: 'storm-ring', id: 'f-slag', chamber: 'secret', x: SLAG_FALL.x, y: SLAG_FALL.y, rect: SLAG_FALL, periodTicks: 60, warningTicks: 30, damage: 90, label: 'Falling slag' },
    { kind: 'secret-relic', id: 'f-relic', chamber: 'secret', x: 111, y: 123, equipment: 'slagforged-gauntlets', label: 'Relic of the Forge' },
    // Vestibule: the Ash Gate
    { kind: 'temple-exit', id: 'exit', chamber: 'vestibule', x: 80, y: 146, label: 'Leave the Fire Temple' },
    { kind: 'attunement-shrine', id: 'shrine-entry', chamber: 'vestibule', x: 76, y: 144, label: 'Ash Shrine' },
    { kind: 'mana-well', id: 'ash-well', chamber: 'vestibule', x: 83, y: 143, rect: { x: 83, y: 143, w: 3, h: 2 }, manaPerSecond: 10, label: 'Mana Well' },
    { kind: 'seal-stone', id: 'ash-seal', chamber: 'vestibule', x: 84, y: 141, minDamage: 30, label: 'Ash Seal · 30' },
    { kind: 'door', id: 'ash-door', chamber: 'vestibule', x: 79, y: 139, w: 3, latch: true, when: { all: ['ash-seal'] }, label: 'Ash Gate' },
    // Forge Hall
    { kind: 'attunement-shrine', id: 'shrine-hub', chamber: 'hub', x: 70, y: 117, label: 'Forge Shrine' },
    { kind: 'mana-well', id: 'hub-well', chamber: 'hub', x: 87, y: 115, rect: { x: 87, y: 115, w: 4, h: 3 }, manaPerSecond: 10, label: 'Mana Well' },
    { kind: 'door', id: 'forge-door', chamber: 'forge', x: 79, y: 95, w: 3, latch: true, when: { all: ['b-furnace', 'm-furnace', 'c-furnace'] }, label: 'Forge door' },
    // Wing of Braziers
    { kind: 'brazier', id: 'b-slit-1', chamber: 'b-slits', x: 52, y: 102 },
    { kind: 'brazier', id: 'b-slit-2', chamber: 'b-slits', x: 52, y: 112 },
    { kind: 'brazier', id: 'b-slit-3', chamber: 'b-slits', x: 37, y: 104, label: 'Brazier beyond the slit' },
    { kind: 'brazier', id: 'b-slit-4', chamber: 'b-slits', x: 37, y: 110, label: 'Brazier beyond the slit' },
    { kind: 'door', id: 'b-slit-door', chamber: 'b-slits', x: 46, y: 99, w: 3, latch: true,
      when: { all: ['b-slit-1', 'b-slit-2', 'b-slit-3', 'b-slit-4'] }, label: 'Door of Four Fires' },
    { kind: 'brazier', id: 'b-ember', chamber: 'b-mural', x: 53, y: 88, sequence: { group: 'mural', index: 0 }, label: 'Ember' },
    { kind: 'brazier', id: 'b-ash', chamber: 'b-mural', x: 42, y: 95, sequence: { group: 'mural', index: 1 }, label: 'Ash' },
    { kind: 'brazier', id: 'b-flame', chamber: 'b-mural', x: 42, y: 88, sequence: { group: 'mural', index: 2 }, label: 'Flame' },
    { kind: 'door', id: 'b-mural-door', chamber: 'b-mural', x: 46, y: 85, w: 3, latch: true, when: { all: ['b-ember', 'b-ash', 'b-flame'] }, label: 'Mural door' },
    ...chain,
    { kind: 'brazier', id: 'b-furnace', chamber: 'b-chain', x: 36, y: 75, label: 'Furnace of Braziers' },
    // Wing of Measure
    { kind: 'seal-stone', id: 'm-seal-1', chamber: 'm-window', x: 116, y: 104, minDamage: 20, maxDamage: 26, label: 'Window Seal · 20–26' },
    { kind: 'mana-well', id: 'm-well-1', chamber: 'm-window', x: 106, y: 112, rect: { x: 106, y: 112, w: 3, h: 2 }, manaPerSecond: 10, label: 'Mana Well' },
    { kind: 'door', id: 'm-door-1', chamber: 'm-window', x: 110, y: 99, w: 3, latch: true, when: { all: ['m-seal-1'] }, label: 'Window door' },
    { kind: 'seal-stone', id: 'm-seal-low', chamber: 'm-pair', x: 107, y: 86, minDamage: 8, maxDamage: 12, label: 'Low Seal · 8–12' },
    { kind: 'seal-stone', id: 'm-seal-high', chamber: 'm-pair', x: 116, y: 86, minDamage: 36, label: 'High Seal · 36+' },
    { kind: 'mana-well', id: 'm-well-2', chamber: 'm-pair', x: 110, y: 93, rect: { x: 110, y: 93, w: 3, h: 2 }, manaPerSecond: 10, label: 'Mana Well' },
    { kind: 'door', id: 'm-door-2', chamber: 'm-pair', x: 110, y: 83, w: 3, latch: true, when: { all: ['m-seal-low', 'm-seal-high'] }, label: 'Door of Measure' },
    { kind: 'brazier', id: 'm-furnace', chamber: 'm-pair', x: 111, y: 77, label: 'Furnace of Measure' },
    // Wing of Cooling
    { kind: 'target-sigil', id: 'c-valve-a', chamber: 'c-channels', x: 68, y: 75, mode: 'timed', ticks: CRUST_TICKS, heightTiles: 1, label: 'Cooling valve' },
    { kind: 'bridge', id: 'c-crust-a', chamber: 'c-channels', x: CHANNEL_A.x, y: CHANNEL_A.y, rect: CHANNEL_A, latch: false, when: { all: ['c-valve-a'] }, label: 'Lava crust' },
    { kind: 'target-sigil', id: 'c-valve-b', chamber: 'c-channels', x: 74, y: 65, mode: 'timed', ticks: CRUST_TICKS, heightTiles: 1, label: 'Cooling valve' },
    { kind: 'bridge', id: 'c-crust-b', chamber: 'c-channels', x: CHANNEL_B.x, y: CHANNEL_B.y, rect: CHANNEL_B, latch: false, when: { all: ['c-valve-b'] }, label: 'Lava crust' },
    { kind: 'push-block', id: 'c-block', chamber: 'c-block', x: 64, y: 51, label: 'Push block' },
    { kind: 'pressure-plate', id: 'c-plate', chamber: 'c-block', x: 64, y: 43, label: 'Furnace plate' },
    { kind: 'target-sigil', id: 'c-valve-c', chamber: 'c-block', x: 68, y: 45, mode: 'timed', ticks: CRUST_TICKS, heightTiles: 1, label: 'Cooling valve' },
    { kind: 'bridge', id: 'c-crust-c', chamber: 'c-block', x: 62, y: 46, rect: { x: 62, y: 46, w: 5, h: 3 }, latch: false, when: { all: ['c-valve-c'] }, label: 'Lava crust' },
    { kind: 'door', id: 'c-furnace-door', chamber: 'c-block', x: 62, y: 39, w: 3, latch: true, when: { all: ['c-plate'] }, label: 'Furnace door' },
    { kind: 'brazier', id: 'c-furnace', chamber: 'c-block', x: 63, y: 35, label: 'Furnace of Cooling' },
    // Forge Floor
    { kind: 'attunement-shrine', id: 'shrine-forge', chamber: 'forge', x: 80, y: 73, label: 'Forge Floor Shrine' },
    { kind: 'target-sigil', id: 'f-valve', chamber: 'forge', x: 85, y: 61, mode: 'timed', ticks: CRUST_TICKS, heightTiles: 1, label: 'Cooling valve' },
    { kind: 'bridge', id: 'f-crust', chamber: 'forge', x: 84, y: 62, rect: { x: 84, y: 62, w: 4, h: 4 }, latch: false, when: { all: ['f-valve'] }, label: 'Lava crust' },
    { kind: 'mana-well', id: 'f-well', chamber: 'forge', x: 80, y: 57, rect: { x: 80, y: 57, w: 3, h: 2 }, manaPerSecond: 10, label: 'Mana Well' },
    { kind: 'seal-stone', id: 'f-seal', chamber: 'forge', x: 95, y: 58, minDamage: 30, label: 'Forge Seal · 30' },
    { kind: 'door', id: 'f-door', chamber: 'forge', x: 88, y: 55, w: 3, latch: true, when: { all: ['f-seal'] }, label: 'Forge Seal door' },
    // Antechamber, arena, sanctum
    { kind: 'attunement-shrine', id: 'shrine-colossus', chamber: 'colossus', x: 85, y: 48, label: 'Colossus Shrine' },
    { kind: 'mana-well', id: 'ante-well', chamber: 'colossus', x: 91, y: 49, rect: { x: 91, y: 49, w: 3, h: 2 }, manaPerSecond: 10, label: 'Mana Well' },
    { kind: 'brazier', id: 'a-brazier-w', chamber: 'colossus', x: 77, y: 38, label: 'West brazier' },
    { kind: 'brazier', id: 'a-brazier-n', chamber: 'colossus', x: 89, y: 23, label: 'North brazier' },
    { kind: 'brazier', id: 'a-brazier-e', chamber: 'colossus', x: 101, y: 38, label: 'East brazier' },
    { kind: 'mana-well', id: 'a-well', chamber: 'colossus', x: 87, y: 41, rect: { x: 87, y: 41, w: 5, h: 3 }, manaPerSecond: 10, label: 'Arena Mana Well' },
    { kind: 'door', id: 'sanctum-door', chamber: 'colossus', x: 88, y: 19, w: 3, latch: true, when: { all: [BOSS_DEFEATED] }, label: 'Sanctum door' },
    { kind: 'reward-altar', id: 'updraft', chamber: 'colossus', x: 89, y: 9, label: 'The Updraft' },
  ],
  boss: {
    kind: 'cinder-colossus',
    arena: { x: 74, y: 20, w: 31, h: 25 },
    start: { x: 89, y: 30 },
    braziers: ['a-brazier-w', 'a-brazier-n', 'a-brazier-e'],
  },
};
