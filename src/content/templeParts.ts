/**
 * The shared puzzle vocabulary of the elemental temples (elemental-temples-plan.md,
 * "Shared puzzle vocabulary"). Every temple is authored as data from these
 * parts; the rules live in simulation/templeParts.ts as small state machines.
 *
 * RENDERING CONTRACT: each part type has exactly one placeholder renderer in
 * src/three/templePlaceholders/. A renderer reads the part's definition (where
 * it is, how big) and its saved state (below) and nothing else. Art may change
 * how a state looks, never the positions, sizes or timings here.
 *
 * Coordinates are whole tiles in the temple instance area (160 × 160), x east,
 * y south. Durations are whole ticks (60 per second) so saves stay integer-only.
 */

export const TEMPLE_PART_KINDS = [
  'target-sigil', 'pressure-plate', 'push-block', 'cracked-wall', 'root-barrier', 'bramble',
  'temple-fog', 'purifier-vent', 'brazier', 'conduit-crystal', 'seal-stone', 'mana-well',
  'bridge', 'water-valve', 'current', 'wind-vent', 'wind-wall', 'storm-ring', 'attunement-shrine',
  'shortcut-door', 'door', 'reward-altar', 'secret-relic', 'temple-exit',
] as const;
export type TemplePartKind = typeof TEMPLE_PART_KINDS[number];

/** Whole-tile rectangle, inclusive of its minimum corner. */
export interface TileRect { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

/**
 * A condition over other parts. `all` is satisfied when every named part is
 * "active" (see partActive): a lit sigil or brazier, a pressed plate, a broken
 * wall, a cut root, a burned bramble, an open door, a broken seal.
 *
 * A water valve is tested by level instead: `valve=mid` holds while that valve
 * stands exactly at mid; `valve@mid` holds while the water is at least that
 * high (mid or high), which is how a float gate rises with the water.
 */
export interface PartCondition { readonly all: readonly string[] }
/** Pseudo part id usable in a condition: true once the temple boss is defeated. */
export const BOSS_DEFEATED = 'boss:defeated';
/**
 * Pseudo part ids for the Storm Sovereign's arena (the Air temple):
 *   boss:whole   the arena floor is whole (every temple but Air, always);
 *   boss:islands the Sovereign has broken its arena into islands;
 *   boss:fog     the Sovereign is breathing fog from its lung.
 */
export const BOSS_WHOLE = 'boss:whole';
export const BOSS_ISLANDS = 'boss:islands';
export const BOSS_FOG = 'boss:fog';

interface PartBase {
  readonly id: string;
  /** The chamber whose solution this part belongs to; solved chambers stay solved. */
  readonly chamber: string;
  readonly x: number;
  readonly y: number;
  /** Tile span for walls, doors and barriers (default 1 × 1). */
  readonly w?: number;
  readonly h?: number;
  /** Short in-world label for the placeholder and interaction prompt. */
  readonly label?: string;
}

export type TemplePartDefinition =
  /** Arrow hit lights it. `latch` stays lit; `timed` stays lit for `ticks`. */
  | PartBase & { readonly kind: 'target-sigil'; readonly mode: 'latch' | 'timed'; readonly ticks?: number; readonly heightTiles?: number }
  /** Held by the player, a companion told to stay, a push block, or `heldWhen` (e.g. a dropped counterweight). */
  | PartBase & { readonly kind: 'pressure-plate'; readonly heldWhen?: PartCondition }
  /** Walk into it to push it one tile; solid to the player. */
  | PartBase & { readonly kind: 'push-block' }
  /** Pick. `hits` swings to break; `floodsFog` names a fog zone it releases when broken. */
  | PartBase & { readonly kind: 'cracked-wall'; readonly hits: number; readonly floodsFog?: string }
  /** Axe. */
  | PartBase & { readonly kind: 'root-barrier'; readonly hits: number }
  /** Sickle (unless `thick`) or fire. Fire burns it away for good and spreads to neighbours. */
  | PartBase & { readonly kind: 'bramble'; readonly hits: number; readonly thick?: boolean }
  /** No grace period, fast ramp; cloth masks or a purifier vent are the only way through. */
  | PartBase & { readonly kind: 'temple-fog'; readonly rects: readonly TileRect[]; readonly activeWhen?: PartCondition }
  /** Clears `fog` for `ticks` when its valve is shot; also held open while `plate` is pressed. */
  | PartBase & { readonly kind: 'purifier-vent'; readonly fog: string; readonly ticks: number; readonly plate?: string }
  /**
   * Lightning or Fireball lights it; stays lit. A `sequence` brazier belongs to an
   * ordered group (the Fire temple's mural): lit out of order, the whole group goes dark.
   * A bramble burning out beside any brazier lights it too (fire spreads).
   */
  | PartBase & { readonly kind: 'brazier'; readonly sequence?: { readonly group: string; readonly index: number } }
  /** Lightning charges it; a charged crystal relays the charge to `next` for `ticks`. */
  | PartBase & { readonly kind: 'conduit-crystal'; readonly next?: string; readonly ticks: number }
  /** One hit of at least `minDamage` (and at most `maxDamage`, when set) breaks it. */
  | PartBase & { readonly kind: 'seal-stone'; readonly minDamage: number; readonly maxDamage?: number }
  /** Standing in it refills MP. */
  | PartBase & { readonly kind: 'mana-well'; readonly rect: TileRect; readonly manaPerSecond: number }
  /**
   * Covers chasm/lava/deep water while `when` holds. A bridge stays down once lowered
   * unless `latch` is false: then it is a cooling crust that holds only while `when` does.
   */
  | PartBase & { readonly kind: 'bridge'; readonly rect: TileRect; readonly when: PartCondition; readonly latch?: boolean }
  /**
   * An arrow cycles its water high → mid → low → high. The layout's waterFloors
   * name the tiles it floods. With `resetTicks`, water moved off `initial` flows
   * back to it that long after the last shot (a sluice that refills itself).
   * `solvedLevel` is where it starts once its chamber is solved.
   */
  | PartBase & { readonly kind: 'water-valve'; readonly initial: WaterLevel; readonly resetTicks?: number; readonly solvedLevel?: WaterLevel }
  /**
   * Pushes the player along (dx, dy) by `pxPerSecond`; doubled while levitating.
   * `crushing` is HP lost per second inside it unless a Shield is up.
   */
  | PartBase & { readonly kind: 'current'; readonly rect: TileRect; readonly dx: -1 | 0 | 1; readonly dy: -1 | 0 | 1; readonly pxPerSecond: number; readonly crushing?: number }
  /**
   * Like a current (doubled while levitating); Gale passes straight through it.
   * With `activeWhen` it blows only while that holds.
   */
  | PartBase & { readonly kind: 'wind-vent'; readonly rect: TileRect; readonly dx: -1 | 0 | 1; readonly dy: -1 | 0 | 1; readonly pxPerSecond: number; readonly activeWhen?: PartCondition }
  /** A wall of wind: solid to walking and Levitation, and to nothing else. Only a Gale dash goes through. */
  | PartBase & { readonly kind: 'wind-wall'; readonly rect: TileRect }
  /** Telegraphs then strikes the tiles in `rect` on a fixed rhythm; Shield blocks it. */
  | PartBase & { readonly kind: 'storm-ring'; readonly rect: TileRect; readonly periodTicks: number; readonly warningTicks: number; readonly damage: number }
  /** Touch: checkpoint plus a full MP refill. */
  | PartBase & { readonly kind: 'attunement-shrine'; readonly teaches?: 'fireball'; readonly liftTo?: string }
  /** Opens only from the side named by `insideDy`/`insideDx` (the player must stand there). */
  | PartBase & { readonly kind: 'shortcut-door'; readonly insideDx: -1 | 0 | 1; readonly insideDy: -1 | 0 | 1 }
  /** Opens when `when` holds. `latch` keeps it open afterwards. */
  | PartBase & { readonly kind: 'door'; readonly when: PartCondition; readonly latch: boolean }
  /** The sanctum altar that grants the temple's reward once the boss is down. */
  | PartBase & { readonly kind: 'reward-altar' }
  /**
   * The backtrack secret: a relic behind a room that needs a later temple's
   * spell. Taking it grants the equipment piece `equipment` once per player
   * (progress.secretClaimed).
   */
  | PartBase & { readonly kind: 'secret-relic'; readonly equipment: string }
  /** Leave the instance and return to the temple door outside. */
  | PartBase & { readonly kind: 'temple-exit' };

export type WaterLevel = 'high' | 'mid' | 'low';
export const WATER_LEVELS: readonly WaterLevel[] = ['high', 'mid', 'low'];

/**
 * Tiles whose footing depends on a water valve (the Water temple).
 *   passage: a low tunnel. Dry and walkable while the water stands at or below
 *     `floor`; flooded to the ceiling above it, and then solid to everyone,
 *     levitating or not, and to every projectile.
 *   pool: an open basin. Dry at or below `floor`; deep water above it
 *     (Levitation crosses, feet do not). Braziers in it are doused.
 *   pontoon: a float moored in a deep shaft. Afloat and walkable while the
 *     water is at or above `floor`; below that it has sunk and the shaft is a
 *     pit. A push block on it rides it down, and a plate under it is pressed
 *     only while it rests at the bottom.
 * None of these tiles is ever a safe footing: water that rises under you (or a
 * float that sinks) puts you back where you last stood on stone, unhurt.
 */
export interface TempleWaterFloor {
  readonly id: string;
  readonly valve: string;
  readonly kind: 'passage' | 'pool' | 'pontoon';
  readonly floor: WaterLevel;
  readonly rect: TileRect;
}

/**
 * Saved state per part kind. This is the rendering contract: a placeholder (and
 * later ChatGPT's art) draws exactly these fields and adds no rules.
 *
 * | kind              | state fields                                                       |
 * | ----------------- | ------------------------------------------------------------------ |
 * | target-sigil      | lit, litUntilTick (null = latched or unlit)                         |
 * | pressure-plate    | pressedBy: null / 'player' / 'companion' / 'block' / 'weight'       |
 * | push-block        | tileX, tileY, lastPushTick                                          |
 * | cracked-wall      | hitsLeft, broken                                                    |
 * | root-barrier      | hitsLeft, cut                                                       |
 * | bramble           | hitsLeft, phase 'intact' / 'burning' / 'gone', burnsOutAtTick        |
 * | temple-fog        | active (fog present this tick), clearUntilTick                      |
 * | purifier-vent     | openUntilTick (null = closed), heldByPlate                          |
 * | brazier           | lit                                                                 |
 * | conduit-crystal   | chargedUntilTick (null = dark)                                      |
 * | seal-stone        | broken, lastDamage (shown as "28 / 30")                             |
 * | mana-well         | — (definition only)                                                 |
 * | bridge            | lowered                                                             |
 * | water-valve       | level 'high' / 'mid' / 'low', resetAtTick (null = stays put)        |
 * | current, wind-vent| — (definition only)                                                 |
 * | wind-wall         | — (definition only)                                                 |
 * | storm-ring        | nextStrikeTick, warning (telegraph showing)                         |
 * | attunement-shrine | attuned (this is the player's last shrine)                          |
 * | shortcut-door     | open                                                                |
 * | door              | open                                                                |
 * | reward-altar      | claimed                                                             |
 * | temple-exit       | — (definition only)                                                 |
 */
export type TemplePartState =
  | { kind: 'target-sigil'; lit: boolean; litUntilTick: number | null }
  | { kind: 'pressure-plate'; pressedBy: PlateHolder | null }
  | { kind: 'push-block'; tileX: number; tileY: number; lastPushTick: number }
  | { kind: 'cracked-wall'; hitsLeft: number; broken: boolean }
  | { kind: 'root-barrier'; hitsLeft: number; cut: boolean }
  | { kind: 'bramble'; hitsLeft: number; phase: 'intact' | 'burning' | 'gone'; burnsOutAtTick: number | null }
  | { kind: 'temple-fog'; active: boolean; clearUntilTick: number | null }
  | { kind: 'purifier-vent'; openUntilTick: number | null; heldByPlate: boolean }
  | { kind: 'brazier'; lit: boolean }
  | { kind: 'conduit-crystal'; chargedUntilTick: number | null }
  | { kind: 'seal-stone'; broken: boolean; lastDamage: number }
  | { kind: 'mana-well' }
  | { kind: 'bridge'; lowered: boolean }
  | { kind: 'water-valve'; level: WaterLevel; resetAtTick: number | null }
  | { kind: 'current' }
  | { kind: 'wind-vent' }
  | { kind: 'wind-wall' }
  | { kind: 'storm-ring'; nextStrikeTick: number; warning: boolean }
  | { kind: 'attunement-shrine'; attuned: boolean }
  | { kind: 'shortcut-door'; open: boolean }
  | { kind: 'door'; open: boolean }
  | { kind: 'reward-altar'; claimed: boolean }
  | { kind: 'secret-relic'; claimed: boolean }
  | { kind: 'temple-exit' };

export type PlateHolder = 'player' | 'companion' | 'block' | 'weight';

export type TemplePartStateOf<K extends TemplePartKind> = Extract<TemplePartState, { kind: K }>;
export type TemplePartDefinitionOf<K extends TemplePartKind> = Extract<TemplePartDefinition, { kind: K }>;

/** Temple fog: no grace period, death from full health in this many ticks without a mask. */
export const TEMPLE_FOG_TICKS_TO_DEATH = 180;
/** A push block can move at most once per this many ticks (about one tile per push). */
export const PUSH_BLOCK_COOLDOWN_TICKS = 18;
/** Fire spreads to a touching bramble after this delay, and the burning one is gone after it. */
export const BRAMBLE_BURN_TICKS = 30;
