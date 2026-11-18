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
  'bridge', 'water-valve', 'current', 'wind-vent', 'storm-ring', 'attunement-shrine',
  'shortcut-door', 'door', 'supply-cache', 'reward-altar', 'temple-exit',
] as const;
export type TemplePartKind = typeof TEMPLE_PART_KINDS[number];

/** Whole-tile rectangle, inclusive of its minimum corner. */
export interface TileRect { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

/**
 * A condition over other parts. `all` is satisfied when every named part is
 * "active" (see partActive): a lit sigil or brazier, a pressed plate, a broken
 * wall, a cut root, a burned bramble, an open door, a broken seal.
 */
export interface PartCondition { readonly all: readonly string[] }
/** Pseudo part id usable in a condition: true once the temple boss is defeated. */
export const BOSS_DEFEATED = 'boss:defeated';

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
  /** Lightning or Fireball lights it; stays lit. */
  | PartBase & { readonly kind: 'brazier' }
  /** Lightning charges it; a charged crystal relays the charge to `next` for `ticks`. */
  | PartBase & { readonly kind: 'conduit-crystal'; readonly next?: string; readonly ticks: number }
  /** One hit of at least `minDamage` (and at most `maxDamage`, when set) breaks it. */
  | PartBase & { readonly kind: 'seal-stone'; readonly minDamage: number; readonly maxDamage?: number }
  /** Standing in it refills MP. */
  | PartBase & { readonly kind: 'mana-well'; readonly rect: TileRect; readonly manaPerSecond: number }
  /** Covers chasm/lava/deep water while `when` holds. */
  | PartBase & { readonly kind: 'bridge'; readonly rect: TileRect; readonly when: PartCondition }
  /** Shot or plate cycles the room level high → mid → low → high. */
  | PartBase & { readonly kind: 'water-valve'; readonly room: string; readonly initial: WaterLevel }
  /** Pushes the player along (dx, dy) by `pxPerSecond`; doubled while levitating. */
  | PartBase & { readonly kind: 'current'; readonly rect: TileRect; readonly dx: -1 | 0 | 1; readonly dy: -1 | 0 | 1; readonly pxPerSecond: number }
  /** Like a current; Gale passes straight through it. */
  | PartBase & { readonly kind: 'wind-vent'; readonly rect: TileRect; readonly dx: -1 | 0 | 1; readonly dy: -1 | 0 | 1; readonly pxPerSecond: number }
  /** Telegraphs then strikes the tiles in `rect` on a fixed rhythm; Shield blocks it. */
  | PartBase & { readonly kind: 'storm-ring'; readonly rect: TileRect; readonly periodTicks: number; readonly warningTicks: number; readonly damage: number }
  /** Touch: checkpoint plus a full MP refill. */
  | PartBase & { readonly kind: 'attunement-shrine' }
  /** Opens only from the side named by `insideDy`/`insideDx` (the player must stand there). */
  | PartBase & { readonly kind: 'shortcut-door'; readonly insideDx: -1 | 0 | 1; readonly insideDy: -1 | 0 | 1 }
  /** Opens when `when` holds. `latch` keeps it open afterwards. */
  | PartBase & { readonly kind: 'door'; readonly when: PartCondition; readonly latch: boolean }
  /** Tops a bag item up to `topUpTo` on touch. */
  | PartBase & { readonly kind: 'supply-cache'; readonly resource: 'cloth-mask' | 'arrow'; readonly topUpTo: number }
  /** The sanctum altar that grants the temple's reward once the boss is down. */
  | PartBase & { readonly kind: 'reward-altar' }
  /** Leave the instance and return to the temple door outside. */
  | PartBase & { readonly kind: 'temple-exit' };

export type WaterLevel = 'high' | 'mid' | 'low';
export const WATER_LEVELS: readonly WaterLevel[] = ['high', 'mid', 'low'];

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
 * | water-valve       | level 'high' / 'mid' / 'low'                                        |
 * | current, wind-vent| — (definition only)                                                 |
 * | storm-ring        | nextStrikeTick, warning (telegraph showing)                         |
 * | attunement-shrine | attuned (this is the player's last shrine)                          |
 * | shortcut-door     | open                                                                |
 * | door              | open                                                                |
 * | supply-cache      | — (definition only)                                                 |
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
  | { kind: 'water-valve'; level: WaterLevel }
  | { kind: 'current' }
  | { kind: 'wind-vent' }
  | { kind: 'storm-ring'; nextStrikeTick: number; warning: boolean }
  | { kind: 'attunement-shrine'; attuned: boolean }
  | { kind: 'shortcut-door'; open: boolean }
  | { kind: 'door'; open: boolean }
  | { kind: 'supply-cache' }
  | { kind: 'reward-altar'; claimed: boolean }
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
