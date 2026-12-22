import type { TempleLayout } from './temples';
import { BOSS_DEFEATED } from './templeParts';
import { EARTH_JUMP_GAPS, EARTH_PLATFORMS } from './templeElevation';

// The stairs are an optional high route. The lower street reaches the same bridge.
const court = { x: 70, y: 84, w: 21, h: 18 };
const street = { x: 54, y: 86, w: 16, h: 13 };
const dig = { x: 38, y: 83, w: 12, h: 16 };
// Remains of the last shift. Furniture occupies wall tiles so the same mask
// blocks movement, projectiles and aiming in both views.
const home = { x: 54, y: 77, w: 7, h: 8 };
const kiln = { x: 62, y: 77, w: 8, h: 8 };
const memorial = { x: 93, y: 86, w: 10, h: 13 };
const lanes = [{ x: 56, y: 85, w: 3, h: 1 }, { x: 64, y: 85, w: 3, h: 1 }];
const arch = { x: 91, y: 92, w: 2, h: 3 };

export const KINGDOM_RECORDS = [
  { id: 'supper', x: 57, y: 77, label: 'Read note', hint: 'A note between two bowls',
    text: '“Keep the soup warm. The lift is stuck again. I’ll take the lower road home.”' },
  { id: 'lamps', x: 65, y: 77, label: 'Read tally', hint: 'Lampmaker’s tally',
    text: '“Forty lamps for the shift below. Forty more for the families waiting at the lift.”' },
  { id: 'names', x: 97, y: 86, label: 'Read names', hint: 'Names cut into basalt',
    text: 'Forty names. Beneath the last, a child has scratched a little house and a path leading home.',
    awake: 'Light runs through forty names. A path beneath the last one shines all the way to a little house.' },
] as const;

const ravine = { x: 50, y: 83, w: 4, h: 16 };
const lift = { x: 77, y: 75, w: 7, h: 5 };
const shaft = { x: 77, y: 80, w: 7, h: 4 };
const lava = { x: 86, y: 69, w: 9, h: 11 };
const vault = [{ x: 87, y: 80, w: 3, h: 4 }, lava, { x: 86, y: 61, w: 9, h: 8 }];
const landing = { x: 74, y: 53, w: 11, h: 9 };
// Stable bit positions in the Warden save. Coordinates are tile indices.
export const WARDEN_PILLARS = [
  {x:80,y:42}, {x:80,y:31}, {x:71,y:36}, {x:89,y:36}, {x:71,y:46}, {x:89,y:46},
] as const;
const arena = { x: 62, y: 26, w: 37, h: 27 };
const sanctum = { x: 74, y: 12, w: 13, h: 13 };
const roots = ['winch-left', 'winch-centre', 'winch-right'];

export const EARTH_TEMPLE_LAYOUT: TempleLayout = {
  wordless: true,
  spawn: { x: 80, y: 94 },
  floors: [court, street, home, kiln, ...lanes, arch, memorial, dig, lift, ...vault, landing, arena, { x: 79, y: 25, w: 3, h: 1 }, sanctum],
  walls: [
    { x: 56, y: 77, w: 3, h: 1 }, { x: 64, y: 77, w: 3, h: 1 },
    { x: 96, y: 86, w: 4, h: 1 },
    { x: 54, y: 79, w: 1, h: 3 }, { x: 68, y: 79, w: 2, h: 2 },
    ...[95,100].flatMap(x => [90,95].map(y => ({ x, y, w: 1, h: 1 }))),
  ],
  chasms: [ravine, shaft, ...EARTH_JUMP_GAPS, lava],
  lava: [lava],
  platforms: EARTH_PLATFORMS,
  jumpGaps: EARTH_JUMP_GAPS,
  // `goal` feeds only the debug panel (?templeText=1). Players follow the room and the route beacon.
  chambers: [
    { id: 'hub', name: 'The Crown Court', rooms: [court, shaft, lift], solvedBy: 'lift-bridge',
      goal: 'Burn the petrified roots in front of the lift with a Fireball to open the gangway, then ride it down. Fireball is taught at the Buried Flame, west across the Miners’ Road.' },
    { id: 'home', name: 'A Miner’s Home', rooms: [home, lanes[0]!], goal: 'Optional · Read the note between the bowls and listen to the miner here.' },
    { id: 'kiln', name: 'The Lampworks', rooms: [kiln, lanes[1]!], goal: 'Optional · Read the lampmaker’s tally and listen to the miner here.' },
    { id: 'memorial', name: 'Hall of the Forty', rooms: [arch, memorial], goal: 'Optional · Read the forty names on the north wall. Come back once the lift runs.' },
    { id: 'street', name: 'The Miners’ Road', rooms: [street, ravine], solvedBy: 'fs-bridge',
      goal: 'Step on the bridge treadle to lower the Miners’ bridge, then cross west to the excavation.' },
    { id: 'dig', name: 'The Excavation', rooms: [dig], goal: 'Attune at the Buried Flame to learn Fireball, then take it back to the roots in front of the lift.' },
    { id: 'secret', name: 'The Lava Vault', solvedBy: 'e-relic', rooms: vault,
      goal: 'Optional relic · Return when you can cross the lava.' },
    { id: 'landing', name: 'The Lower Landing', rooms: [landing], goal: 'Face the Stone Warden to the north.',
      // The Temple's only sign. The route beacon and the room itself cover everything
      // else, but nothing visible says to lure a charge. It stands outside the arena, so
      // it can be read before the fight and again after a respawn at the lift shrine.
      signs: [{ id: 'sign-warden', x: 78, y: 54, facing: 'south', pictogram: 'pillar', lines: [
        'The Stone Warden waits to the north. It charges in a straight line. Stand behind a brass-banded pillar and let it charge through.',
        'A smashed pillar leaves a glowing stump. Cast Fireball at the stump to strip one armour plate. The blue well near the south gate refills your MP.',
        'With both plates gone, dodge a charge into the wall. While it’s stunned, Fireball or shoot its open core. Leave any red circle on the floor fast.',
      ] }] },
    { id: 'warden', name: 'The Stone Warden', solvedBy: 'sanctum-door', rooms: [arena],
      goal: 'Lure the Warden through the brass-banded pillars.' },
    { id: 'exit', name: 'The Molten Heart', rooms: [sanctum, { x: 79, y: 25, w: 3, h: 1 }],
      goal: 'Claim the Elemental Heart.' },
  ],
  parts: [
    { kind: 'temple-exit', id: 'exit', chamber: 'hub', x: 80, y: 101, label: 'Exit Temple' },
    { kind: 'attunement-shrine', id: 'shrine-hub', chamber: 'hub', x: 75, y: 87, label: 'Court Shrine' },
    { kind: 'mana-well', id: 'hub-well', chamber: 'hub', x: 80, y: 90, rect: { x: 78, y: 89, w: 5, h: 3 }, manaPerSecond: 10, label: 'Mana Well' },
    { kind: 'pressure-plate', id: 'winch', chamber: 'street', x: 55, y: 91, label: 'Bridge treadle' },
    { kind: 'bridge', id: 'fs-bridge', chamber: 'street', x: 50, y: 90, rect: { x: 50, y: 90, w: 4, h: 3 }, when: { all: ['winch'] }, label: 'Miners’ bridge' },
    { kind: 'attunement-shrine', id: 'flame', chamber: 'dig', x: 41, y: 91, label: 'Buried Flame', teaches: 'fireball' },
    ...roots.map((id, i) => ({ kind: 'bramble' as const, id, chamber: 'hub', x: 79 + i, y: 84, hits: 1, thick: true, label: 'Petrified roots' })),
    { kind: 'bridge', id: 'lift-bridge', chamber: 'hub', x: 79, y: 80, rect: { x: 79, y: 80, w: 3, h: 4 }, when: { all: roots }, label: 'Lift gangway' },
    { kind: 'attunement-shrine', id: 'lift-top', chamber: 'hub', x: 80, y: 77, label: 'Descend', liftTo: 'shrine-warden' },
    { kind: 'attunement-shrine', id: 'shrine-warden', chamber: 'landing', x: 80, y: 59, label: 'Ascend', liftTo: 'lift-top' },
    { kind: 'mana-well', id: 'warden-well', chamber: 'warden', x: 80, y: 47, rect: { x: 78, y: 45, w: 5, h: 5 }, manaPerSecond: 15, label: 'Mana Well' },
    { kind: 'door', id: 'sanctum-door', chamber: 'warden', x: 79, y: 25, w: 3, latch: true, when: { all: [BOSS_DEFEATED] }, label: 'Sanctum door' },
    { kind: 'reward-altar', id: 'molten-heart', chamber: 'exit', x: 80, y: 15, label: 'The Molten Heart' },
    { kind: 'temple-exit', id: 'sanctum-exit', chamber: 'exit', x: 85, y: 16, label: 'Exit Temple' },
    { kind: 'secret-relic', id: 'e-relic', chamber: 'secret', x: 90, y: 63, equipment: 'deepstone-greaves', label: 'Relic of the Deep' },
  ],
  boss: { kind: 'stone-warden', arena, start: { x: 80, y: 36 },
    cleanRings: [{ x: 67, y: 47, r: 2 }, { x: 93, y: 47, r: 2 }, { x: 80, y: 30, r: 2 }] },
};
