import type { TempleLayout } from '../../src/content/temples';
import { BOSS_DEFEATED } from '../../src/content/templeParts';
import { EARTH_JUMP_GAPS, EARTH_PLATFORMS } from '../../src/content/templeElevation';

/**
 * Earth Temple — "The Choking Deep", grey version (build order step 4).
 *
 * Tiles in the 160 × 160 instance area. The route, south to north:
 *
 *   Vestibule (spawn, exit, entry shrine). No caches anywhere: bring masks and arrows.
 *     → Entry Hall: a 5-tile first breath of fog, clean air, then 20 tiles with
 *       a clean-air alcove (one mask at a steady walk)
 *     → Hub: shrine, mana well, four ways on
 *         west  → Wing of Far Sight: chasm sigil drops a bridge; three timed
 *                 sigils; shoot the rope so the counterweight holds the plate
 *         east  → Wing of Held Breath: fog maze, vent valves seen
 *                 only from inside the fog; a push block or a companion can
 *                 hold the second vent open instead
 *         north-west → Wing of Roots: root (axe) + cracked wall (pick); the
 *                 pale decoy wall floods the corridor with fog; brambles
 *                 (sickle) in fog; thick bramble the sickle cannot cut
 *       each wing ends at a brazier (Lightning). Three lit open the shaft.
 *     → Central Shaft: two fog stretches, each with a vent valve to shoot
 *     → Antechamber (shrine) → Arena: the Stone Warden
 *     → Sanctum: take Fireball at the Molten Heart, burn the thick bramble on
 *       the shortcut, walk the Roots wing back to the hub, open the shortcut
 *       door to the vestibule, leave.
 *
 * Every puzzle is solvable without a companion: the only plate that wants
 * holding has a push block beside it (Held Breath) or a counterweight rope
 * (Far Sight).
 */
/**
 * The backtrack secret (needs Levitation, from Fire): north of the hub, an
 * 11-tile lava moat seen from the first visit, and the vault beyond it.
 */
const VAULT_LAVA = { x: 86, y: 69, w: 9, h: 11 };

export const LEGACY_EARTH: TempleLayout = {
  spawn: { x: 80, y: 143 },
  floors: [
    { x: 76, y: 140, w: 13, h: 7 },   // vestibule
    { x: 79, y: 100, w: 3, h: 40 },   // entry hall
    { x: 82, y: 118, w: 3, h: 4 },    // clean-air alcove
    { x: 86, y: 100, w: 3, h: 40 },   // shortcut corridor (hub → vestibule)
    { x: 70, y: 84, w: 21, h: 16 },   // hub
    // Wing of Far Sight
    { x: 60, y: 90, w: 10, h: 3 },
    { x: 44, y: 86, w: 16, h: 11 },   // chasm room
    { x: 43, y: 90, w: 1, h: 3 },
    { x: 28, y: 84, w: 15, h: 15 },   // timed sigils
    { x: 34, y: 83, w: 3, h: 1 },
    { x: 28, y: 70, w: 15, h: 13 },   // counterweight room
    { x: 34, y: 69, w: 3, h: 1 },
    { x: 33, y: 64, w: 5, h: 5 },     // brazier alcove
    // Wing of Held Breath
    { x: 91, y: 86, w: 8, h: 11 },    // wing entrance, mask cache, plate + block
    { x: 99, y: 80, w: 30, h: 25 },   // fog maze
    { x: 129, y: 90, w: 4, h: 5 },    // brazier alcove
    // Wing of Roots
    { x: 70, y: 64, w: 3, h: 20 },
    { x: 46, y: 52, w: 27, h: 12 },   // root room
    { x: 56, y: 48, w: 3, h: 4 },     // decoy pocket behind the pale wall
    { x: 50, y: 30, w: 3, h: 22 },    // corridor C
    { x: 44, y: 24, w: 12, h: 6 },    // brazier room
    { x: 48, y: 20, w: 3, h: 4 },     // thick bramble passage
    { x: 48, y: 17, w: 26, h: 3 },    // sanctum shortcut
    // Central shaft, warden, sanctum
    { x: 79, y: 60, w: 3, h: 24 },
    { x: 74, y: 54, w: 13, h: 6 },    // antechamber
    { x: 79, y: 53, w: 3, h: 1 },
    { x: 62, y: 26, w: 37, h: 27 },   // arena
    { x: 79, y: 25, w: 3, h: 1 },
    { x: 74, y: 12, w: 13, h: 13 },   // sanctum
    // The Lava Vault (backtrack secret)
    { x: 87, y: 80, w: 3, h: 4 },     // the lip of the moat
    { x: 86, y: 61, w: 9, h: 8 },     // the vault
  ],
  walls: [
    { x: 106, y: 80, w: 1, h: 20 },   // maze spine A (gap along the bottom)
    { x: 121, y: 85, w: 1, h: 20 },   // maze spine B (gap along the top)
  ],
  chasms: [{ x: 50, y: 86, w: 4, h: 11 }, ...EARTH_JUMP_GAPS, VAULT_LAVA],
  lava: [VAULT_LAVA],
  platforms: EARTH_PLATFORMS,
  jumpGaps: EARTH_JUMP_GAPS,
  chambers: [
    { id: 'secret', name: 'The Lava Vault', solvedBy: 'e-relic', rooms: [{ x: 87, y: 80, w: 3, h: 4 }, VAULT_LAVA, { x: 86, y: 61, w: 9, h: 8 }],
      goal: 'A relic waits beyond the lava. No bridge, no crust: only a spell from a later temple carries you over.' },
    { id: 'entry', name: 'The Entry Hall', rooms: [{ x: 76, y: 140, w: 13, h: 7 }, { x: 79, y: 100, w: 6, h: 40 }],
      goal: 'Cross the fogged hall. Temple fog hurts at once; each cloth mask you carry is used automatically and lasts 5 s. Breathe in the side alcove.' },
    { id: 'hub', name: 'The Hub', rooms: [{ x: 70, y: 84, w: 21, h: 16 }],
      goal: 'Light each wing’s brazier to open the shaft. West: climb the broken gallery and jump its short break. The east stairs lead to an overlook; you can also walk beneath it.',
      progress: { parts: ['fs-brazier', 'hb-brazier', 'r-brazier'], label: 'braziers lit' } },
    { id: 'gallery', name: 'The Broken Gallery', rooms: [{ x: 56, y: 90, w: 14, h: 3 }],
      goal: 'Climb the stone stairs, then jump the short amber-edged break (Space / Jump). A missed jump returns you safely to your last footing. Descend the far stairs to the sigil chamber.' },
    { id: 'far-sight-chasm', name: 'The Chasm', solvedBy: 'fs-bridge', rooms: [{ x: 44, y: 86, w: 26, h: 11 }],
      goal: 'Shoot the sigil across the chasm with your bow to lower the stone bridge.',
      progress: { parts: ['fs-far-sigil'], label: 'sigil lit' } },
    { id: 'far-sight-timed', name: 'Three Eyes', solvedBy: 'fs-timed-door', rooms: [{ x: 28, y: 84, w: 15, h: 15 }],
      goal: 'Each sigil stays lit for 6 s. Light all three together to open the Door of Three Eyes to the north.',
      progress: { parts: ['fs-timed-west', 'fs-timed-north', 'fs-timed-south'], label: 'sigils lit' } },
    { id: 'far-sight-weight', name: 'The Counterweight', solvedBy: 'fs-brazier', rooms: [{ x: 28, y: 64, w: 15, h: 19 }],
      goal: 'The plate holds the north door open. Shoot the lantern rope so its counterweight drops onto the plate (a companion can hold it too), then light the brazier with Bolt.',
      progress: { parts: ['fs-weight-plate', 'fs-brazier'], label: 'done' } },
    { id: 'held-breath', name: 'Held Breath', solvedBy: 'hb-brazier', rooms: [{ x: 91, y: 80, w: 42, h: 25 }],
      goal: 'Push the block onto the plate (or send a companion) to clear the far half of the maze. Shoot the near vent valve from inside the fog. Light the brazier at the far end.',
      progress: { parts: ['hb-plate', 'hb-brazier'], label: 'done' } },
    { id: 'roots', name: 'The Roots', solvedBy: 'r-brazier', rooms: [{ x: 46, y: 24, w: 27, h: 40 }, { x: 70, y: 64, w: 3, h: 20 }],
      goal: 'Chop the roots with an axe, then break the cracked wall with a pick (not the pale one: it hides fog). Cut through the brambles with a sickle and light the brazier.',
      progress: { parts: ['r-root', 'r-crack', 'r-brazier'], label: 'done' } },
    { id: 'shaft', name: 'The Central Shaft', solvedBy: 'shaft-door', rooms: [{ x: 79, y: 60, w: 3, h: 24 }, { x: 74, y: 54, w: 13, h: 6 }],
      goal: 'Shoot each vent valve to clear the fog ahead, or hold your breath behind a mask. Attune at the shrine before the arena.' },
    { id: 'warden', name: 'The Stone Warden', solvedBy: 'sanctum-door', rooms: [{ x: 62, y: 26, w: 37, h: 28 }],
      goal: 'Step aside when it charges. While it is stuck in a wall, shoot a glowing seam on its back. When it slams the floor, mask up or stand in a white ring.' },
    { id: 'exit', name: 'The Way Out', solvedBy: 'entry-shortcut', rooms: [{ x: 74, y: 12, w: 13, h: 13 }, { x: 48, y: 17, w: 26, h: 7 }],
      goal: 'Take Fireball from the Molten Heart. Burn the thick bramble on the shortcut west of the sanctum, then open the shortcut door from the hub.' },
  ],
  parts: [
    { kind: 'secret-relic', id: 'e-relic', chamber: 'secret', x: 90, y: 63, equipment: 'deepstone-greaves', label: 'Relic of the Deep' },
    // Vestibule
    { kind: 'temple-exit', id: 'exit', chamber: 'entry', x: 80, y: 146, label: 'Leave the Earth Temple' },
    { kind: 'attunement-shrine', id: 'shrine-entry', chamber: 'entry', x: 77, y: 141, label: 'Entry Shrine' },
    // A short first stretch (under a second) teaches fog with no grace, then clean air, then the long hall.
    { kind: 'temple-fog', id: 'entry-fog-first', chamber: 'entry', x: 80, y: 136, rects: [{ x: 79, y: 134, w: 3, h: 5 }], label: 'First breath of fog' },
    { kind: 'temple-fog', id: 'entry-fog', chamber: 'entry', x: 80, y: 119, rects: [{ x: 79, y: 110, w: 3, h: 20 }], label: 'Entry Hall fog' },
    // Hub
    { kind: 'attunement-shrine', id: 'shrine-hub', chamber: 'hub', x: 75, y: 87, label: 'Hub Shrine' },
    { kind: 'mana-well', id: 'hub-well', chamber: 'hub', x: 80, y: 95, rect: { x: 78, y: 94, w: 5, h: 3 }, manaPerSecond: 10, label: 'Mana Well' },
    { kind: 'shortcut-door', id: 'entry-shortcut', chamber: 'exit', x: 86, y: 100, w: 3, insideDx: 0, insideDy: -1, label: 'Shortcut to the entrance' },
    // Wing of Far Sight
    { kind: 'target-sigil', id: 'fs-far-sigil', chamber: 'far-sight-chasm', x: 49, y: 91, mode: 'latch', label: 'Far Sigil' },
    { kind: 'bridge', id: 'fs-bridge', chamber: 'far-sight-chasm', x: 50, y: 90, rect: { x: 50, y: 90, w: 4, h: 3 }, when: { all: ['fs-far-sigil'] }, label: 'Stone bridge' },
    { kind: 'target-sigil', id: 'fs-timed-west', chamber: 'far-sight-timed', x: 31, y: 91, mode: 'timed', ticks: 360, heightTiles: 1 },
    { kind: 'target-sigil', id: 'fs-timed-north', chamber: 'far-sight-timed', x: 35, y: 87, mode: 'timed', ticks: 360, heightTiles: 2 },
    { kind: 'target-sigil', id: 'fs-timed-south', chamber: 'far-sight-timed', x: 35, y: 95, mode: 'timed', ticks: 360, heightTiles: 3 },
    { kind: 'door', id: 'fs-timed-door', chamber: 'far-sight-timed', x: 34, y: 83, w: 3, latch: true,
      when: { all: ['fs-timed-west', 'fs-timed-north', 'fs-timed-south'] }, label: 'Door of Three Eyes' },
    { kind: 'target-sigil', id: 'fs-rope', chamber: 'far-sight-weight', x: 30, y: 72, mode: 'latch', heightTiles: 3, label: 'Lantern rope' },
    { kind: 'pressure-plate', id: 'fs-weight-plate', chamber: 'far-sight-weight', x: 40, y: 80, heldWhen: { all: ['fs-rope'] }, label: 'Counterweight plate' },
    { kind: 'door', id: 'fs-brazier-door', chamber: 'far-sight-weight', x: 34, y: 69, w: 3, latch: false, when: { all: ['fs-weight-plate'] } },
    { kind: 'brazier', id: 'fs-brazier', chamber: 'far-sight-weight', x: 35, y: 65, label: 'Brazier of Far Sight' },
    // Wing of Held Breath
    { kind: 'pressure-plate', id: 'hb-plate', chamber: 'held-breath', x: 92, y: 95, label: 'Vent plate' },
    { kind: 'push-block', id: 'hb-block', chamber: 'held-breath', x: 95, y: 95, label: 'Push block' },
    { kind: 'temple-fog', id: 'hb-fog-a', chamber: 'held-breath', x: 105, y: 92, rects: [{ x: 99, y: 80, w: 15, h: 25 }] },
    { kind: 'temple-fog', id: 'hb-fog-b', chamber: 'held-breath', x: 120, y: 92, rects: [{ x: 114, y: 80, w: 15, h: 25 }] },
    { kind: 'purifier-vent', id: 'hb-vent-a', chamber: 'held-breath', x: 104, y: 84, fog: 'hb-fog-a', ticks: 720, label: 'Vent valve' },
    { kind: 'purifier-vent', id: 'hb-vent-b', chamber: 'held-breath', x: 118, y: 100, fog: 'hb-fog-b', ticks: 720, plate: 'hb-plate', label: 'Vent valve' },
    { kind: 'brazier', id: 'hb-brazier', chamber: 'held-breath', x: 131, y: 92, label: 'Brazier of Held Breath' },
    // Wing of Roots
    { kind: 'attunement-shrine', id: 'shrine-roots', chamber: 'roots', x: 48, y: 54, label: 'Root Shrine' },
    { kind: 'root-barrier', id: 'r-root', chamber: 'roots', x: 50, y: 51, w: 3, hits: 3, label: 'Root barrier' },
    { kind: 'cracked-wall', id: 'r-crack', chamber: 'roots', x: 50, y: 49, w: 3, hits: 3, label: 'Cracked wall' },
    { kind: 'cracked-wall', id: 'r-decoy', chamber: 'roots', x: 56, y: 51, w: 3, hits: 3, floodsFog: 'r-flood', label: 'Pale cracked wall' },
    { kind: 'temple-fog', id: 'r-flood', chamber: 'roots', x: 51, y: 42, rects: [{ x: 50, y: 30, w: 3, h: 19 }], activeWhen: { all: ['r-decoy'] } },
    { kind: 'temple-fog', id: 'r-bramble-fog', chamber: 'roots', x: 51, y: 41, rects: [{ x: 50, y: 38, w: 3, h: 8 }] },
    { kind: 'bramble', id: 'r-bramble-1a', chamber: 'roots', x: 50, y: 44, hits: 3 },
    { kind: 'bramble', id: 'r-bramble-1b', chamber: 'roots', x: 51, y: 44, hits: 3 },
    { kind: 'bramble', id: 'r-bramble-1c', chamber: 'roots', x: 52, y: 44, hits: 3 },
    { kind: 'bramble', id: 'r-bramble-2a', chamber: 'roots', x: 50, y: 39, hits: 3 },
    { kind: 'bramble', id: 'r-bramble-2b', chamber: 'roots', x: 51, y: 39, hits: 3 },
    { kind: 'bramble', id: 'r-bramble-2c', chamber: 'roots', x: 52, y: 39, hits: 3 },
    { kind: 'brazier', id: 'r-brazier', chamber: 'roots', x: 46, y: 25, label: 'Brazier of Roots' },
    { kind: 'bramble', id: 'r-thick-1', chamber: 'exit', x: 48, y: 21, hits: 1, thick: true, label: 'Thick bramble' },
    { kind: 'bramble', id: 'r-thick-2', chamber: 'exit', x: 49, y: 21, hits: 1, thick: true },
    { kind: 'bramble', id: 'r-thick-3', chamber: 'exit', x: 50, y: 21, hits: 1, thick: true },
    { kind: 'bramble', id: 'r-thick-4', chamber: 'exit', x: 48, y: 22, hits: 1, thick: true },
    { kind: 'bramble', id: 'r-thick-5', chamber: 'exit', x: 49, y: 22, hits: 1, thick: true },
    { kind: 'bramble', id: 'r-thick-6', chamber: 'exit', x: 50, y: 22, hits: 1, thick: true },
    // Central shaft
    { kind: 'door', id: 'shaft-door', chamber: 'shaft', x: 79, y: 83, w: 3, latch: true, when: { all: ['fs-brazier', 'hb-brazier', 'r-brazier'] }, label: 'Shaft seal' },
    { kind: 'temple-fog', id: 'shaft-fog-1', chamber: 'shaft', x: 80, y: 76, rects: [{ x: 79, y: 71, w: 3, h: 12 }] },
    { kind: 'temple-fog', id: 'shaft-fog-2', chamber: 'shaft', x: 80, y: 65, rects: [{ x: 79, y: 60, w: 3, h: 11 }] },
    { kind: 'purifier-vent', id: 'shaft-vent-1', chamber: 'shaft', x: 80, y: 78, fog: 'shaft-fog-1', ticks: 480, label: 'Vent valve' },
    { kind: 'purifier-vent', id: 'shaft-vent-2', chamber: 'shaft', x: 80, y: 66, fog: 'shaft-fog-2', ticks: 480, label: 'Vent valve' },
    // Antechamber, arena, sanctum
    { kind: 'attunement-shrine', id: 'shrine-warden', chamber: 'warden', x: 76, y: 56, label: 'Warden Shrine' },
    { kind: 'door', id: 'sanctum-door', chamber: 'warden', x: 79, y: 25, w: 3, latch: true, when: { all: [BOSS_DEFEATED] }, label: 'Sanctum door' },
    { kind: 'reward-altar', id: 'molten-heart', chamber: 'warden', x: 80, y: 15, label: 'The Molten Heart' },
  ],
  boss: {
    kind: 'stone-warden',
    arena: { x: 62, y: 26, w: 37, h: 27 },
    start: { x: 80, y: 36 },
    cleanRings: [{ x: 67, y: 47, r: 2 }, { x: 93, y: 47, r: 2 }, { x: 80, y: 30, r: 2 }],
  },
};
