import type { RaiderKindId, ResourceId } from '../simulation/state';

export const DRIFTER_WINDUP_TICKS = 45;
export const DRIFTER_OPEN_TICKS = 75;

/** Body dimensions in tiles, shared by art, aiming and swept projectile hits. */
export const RAIDER_BODY = {
  scavenger: { radius: .25, top: .74, chest: .46 },
  breaker: { radius: .78, top: 3.55, chest: 2.02 },
  stalker: { radius: .36, top: 1.85, chest: 1.02 },
  spitter: { radius: .42, top: 1.18, chest: .74 },
  drifter: { radius: .3, top: 1.6, chest: .78 },
  poacher: { radius: .3, top: 1.6, chest: .96 },
  sentinel: { radius: .7, top: 2.45, chest: 1.6 },
  watcher: { radius: .42, top: 1.75, chest: 1.28 },
} as const satisfies Record<RaiderKindId, { radius: number; top: number; chest: number }>;

/**
 * Raid-night raider catalog. Raiders are hostile, real-time, and never enter
 * the turn-based encounter system, so they carry a much smaller profile than a
 * CreatureDefinition: walk, break what blocks them, hit what they reach.
 *
 * `speedPxPerTick` is deliberately a whole number. Raider positions live in
 * GameState, and canonicalizeGameState rejects non-integer numbers, so a
 * fractional speed would break the state hash the moment a raid started.
 */
export interface RaiderDefinition {
  kindId: RaiderKindId;
  displayName: string;
  maxHp: number;
  speedPxPerTick: number;
  /**
   * Admin speed in tenths of a pixel per tick, for Hollow slower than 1 px/tick.
   * Positions stay whole pixels: the walk is spread over ticks (5 = a 1 px step
   * every other tick). Absent means `speedPxPerTick` × 10, so older saves move
   * exactly as before. See `raiderStepPx` in simulation/raids.ts.
   */
  speedTenthsPerTick?: number;
  /**
   * Damage per landed hit against a wall or facility. Deliberately low: a
   * player who sits out the raid behind a sealed wall should lose some
   * structure health, not their base. Fighting is meant to be worth doing, not
   * mandatory — see `raiderBounty` for the other half of that trade.
   */
  damage: number;
  /**
   * Damage per landed hit against the player, kept independent of `damage` so
   * softening what raiders do to buildings never quietly makes them harmless in
   * a fight. This is the number that makes stepping outside a real decision.
   */
  playerDamage: number;
  attackCooldownTicks: number;
  /**
   * Telegraph before a hit on the player, in ticks (combat-feel-plan.md).
   * Absent or 0 keeps the old instant contact hit. With a wind-up the raider
   * stops, marks the player's spot, and strikes it at impact — step off the
   * mark and it misses.
   */
  windupTicks?: number;
  /** After a dodged swing, how long a player hit counts as a counter. */
  openTicks?: number;
  /**
   * Whole percent applied to damage against boundary parts; 100 leaves it
   * unchanged. A percent rather than a multiplier so the Admin panel can tune
   * it without ever producing a fractional damage number.
   */
  wallDamagePercent: number;
  /** First raid night this kind can appear in, counting raids rather than cycles. */
  unlockCycle: number;
  /**
   * How close this kind notices an unsheltered player and gives chase, in world
   * pixels; 0 means never. Roamers use it in the overworld; wave raiders are
   * already committed to the base and divert by the separate raid rule.
   */
  aggroRangePx: number;
  /**
   * How much of the base stats each level past the first adds, in basis points.
   * Health and damage only — see leveledRaiderDefinition.
   */
  levelMultiplierBps: number;
  /**
   * A hostile that lives in the world instead of arriving with a wave. Roamers
   * never join a raid roster and never target buildings; they notice a passing
   * player, chase within a leash, and go home. They are what gives a sword and
   * a bow something to do on the other twenty-three hours of the cycle.
   */
  roaming?: boolean;
  /**
   * What the body leaves behind, on top of the coin bounty. Fighting should
   * feed the supply line rather than only the purse.
   */
  loot?: Readonly<Partial<Record<ResourceId, number>>>;
  /**
   * A built Warden guard (heat-and-vaults-plan.md). Constructs stand only at
   * Warden Vaults: they never join a raid wave or the ambient roamer quota.
   */
  construct?: boolean;
}

export const RAIDER_DEFINITIONS: readonly RaiderDefinition[] = [
  {
    // The baseline body of a wave: cheap, slow, dangerous only in numbers.
    kindId: 'scavenger',
    displayName: 'Scavenger',
    maxHp: 30,
    speedPxPerTick: 1,
    damage: 2,
    playerDamage: 6,
    attackCooldownTicks: 45,
    // Phase 1 of combat-feel-plan.md: half a second to read, 0.75 s to punish.
    windupTicks: 30,
    openTicks: 45,
    wallDamagePercent: 100,
    unlockCycle: 0,
    aggroRangePx: 96,
    levelMultiplierBps: 2_500,
  },
  {
    // Slow and tough, but tears through walls — the reason a base needs turrets
    // covering its perimeter rather than just thicker boundaries.
    kindId: 'breaker',
    displayName: 'Breaker',
    maxHp: 90,
    speedPxPerTick: 1,
    damage: 3,
    playerDamage: 10,
    attackCooldownTicks: 60,
    // Slow and heavy: a long read, and a long opening for whoever steps aside.
    windupTicks: 50,
    openTicks: 70,
    wallDamagePercent: 300,
    unlockCycle: 3,
    aggroRangePx: 80,
    levelMultiplierBps: 2_500,
  },
  {
    // Fast hunter: detects farther out and approaches the player from a flank.
    kindId: 'stalker',
    displayName: 'Stalker',
    maxHp: 45,
    speedPxPerTick: 2,
    damage: 4,
    playerDamage: 12,
    attackCooldownTicks: 30,
    windupTicks: 24,
    openTicks: 36,
    wallDamagePercent: 100,
    unlockCycle: 6,
    aggroRangePx: 128,
    levelMultiplierBps: 2_500,
  },
  {
    kindId: 'spitter',
    displayName: 'Spitter',
    maxHp: 38,
    speedPxPerTick: 1,
    damage: 0,
    playerDamage: 9,
    attackCooldownTicks: 150,
    windupTicks: 48,
    openTicks: 42,
    wallDamagePercent: 0,
    unlockCycle: 8,
    aggroRangePx: 256,
    levelMultiplierBps: 2_500,
  },
  {
    // The first thing that ever fights back. Weak, slow, and common enough that
    // an early player meets one long before their first raid night.
    kindId: 'drifter',
    displayName: 'Drifter',
    maxHp: 24,
    speedPxPerTick: 1,
    damage: 0,
    playerDamage: 4,
    attackCooldownTicks: 60,
    // Time to react on the movement pad, then step back in and swing.
    windupTicks: DRIFTER_WINDUP_TICKS,
    openTicks: DRIFTER_OPEN_TICKS,
    wallDamagePercent: 0,
    unlockCycle: 0,
    // Short zone: a Drifter is something a new player can walk past and choose
    // to fight, which is the whole point of the kind.
    aggroRangePx: 96,
    levelMultiplierBps: 2_500,
    roaming: true,
    loot: { fiber: 4, wood: 2 },
  },
  {
    // Faster and meaner, and carries arrows — killing one is how a bow keeps
    // firing without a trip back to the workbench.
    kindId: 'poacher',
    displayName: 'Poacher',
    maxHp: 40,
    speedPxPerTick: 2,
    damage: 0,
    playerDamage: 7,
    attackCooldownTicks: 45,
    windupTicks: 28,
    openTicks: 40,
    wallDamagePercent: 0,
    unlockCycle: 0,
    // Wider than a Drifter's, and it moves twice as fast: a Poacher is the one
    // roamer that picks the fight rather than waiting to be picked.
    aggroRangePx: 144,
    levelMultiplierBps: 2_500,
    roaming: true,
    loot: { arrow: 6, fiber: 2, 'cloth-mask': 1 },
  },
  {
    // A Warden construct: slow, three Breakers of health, and a slam you see
    // coming. Step off the mark during the long wind-up and punish the opening.
    kindId: 'sentinel',
    displayName: 'Sentinel',
    maxHp: 270,
    speedPxPerTick: 1,
    // 0.6 px a tick: you can always walk away from one.
    speedTenthsPerTick: 6,
    damage: 0,
    playerDamage: 20,
    attackCooldownTicks: 90,
    windupTicks: 54,
    openTicks: 60,
    wallDamagePercent: 0,
    unlockCycle: 0,
    aggroRangePx: 96,
    levelMultiplierBps: 2_500,
    construct: true,
    loot: { 'construct-core': 1 },
  },
  {
    // The vault's eye: fragile and fast, it sees far, and when it spots the
    // player every guard of its vault wakes with it.
    kindId: 'watcher',
    displayName: 'Watcher',
    maxHp: 28,
    speedPxPerTick: 2,
    damage: 0,
    playerDamage: 6,
    attackCooldownTicks: 36,
    windupTicks: 22,
    openTicks: 34,
    wallDamagePercent: 0,
    unlockCycle: 0,
    aggroRangePx: 224,
    levelMultiplierBps: 2_500,
    construct: true,
    loot: { clockwork: 2, 'arcane-dust': 1 },
  },
];

/**
 * Coins paid for putting a raider down, as half its health rounded down.
 *
 * The bounty is what pays for the risk of unsealing the door, and pricing it
 * off health means a tougher raider is automatically worth more without a second table to keep in sync.
 *
 * Takes the effective definition rather than a kind id so an Admin-edited maxHp
 * moves the bounty with it.
 */
export function raiderBounty(definition: Pick<RaiderDefinition, 'maxHp'>): number {
  return Math.max(0, Math.floor(definition.maxHp / 2));
}

export function raiderDefinition(kindId: RaiderKindId): RaiderDefinition {
  const definition = RAIDER_DEFINITIONS.find((candidate) => candidate.kindId === kindId);
  if (!definition) throw new Error(`unknown raider ${kindId}`);
  return definition;
}

export const RAIDER_KIND_IDS: readonly RaiderKindId[] = RAIDER_DEFINITIONS.map(
  (definition) => definition.kindId,
);

export function isRaiderKindId(value: unknown): value is RaiderKindId {
  return typeof value === 'string' && (RAIDER_KIND_IDS as readonly string[]).includes(value);
}
