import { TILE_SIZE } from '../config/platform';
import type { TideSerpentBoss, TideSerpentState } from '../content/temples';

/**
 * The Tide Serpent, Water's boss. It cannot be hurt under the water.
 *
 *   submerged: it swims a circuit around its basin and spits a water-jet at
 *     the player every 4 s: a ring telegraphed under them that lands 1.25 s later.
 *   Shoot the arena sluice → the basin drains for 12 s → stranded: it lies
 *     where it was, thrashing (a ring around its body, telegraphed for 1 s,
 *     every 3 s). An arrow splits its gill plate; then a Fireball of at least
 *     20 wounds it. A wound floods the basin again at once (the caller sets
 *     the sluice back to high), and the serpent dives.
 *   Three wounds and it falls.
 *
 * At the minimum 50 max MP the loop is: shoot the sluice, arrow the gill, walk
 * within Fireball's 3 tiles, strike, refill at a well while it swims.
 */
export const SERPENT = {
  radiusPx: 20,
  /** One pixel along its circuit per tick: 3.75 tiles a second. */
  swimPxPerTick: 1,
  jetPeriodTicks: 240,
  jetWarningTicks: 75,
  jetRadiusTiles: 1.5,
  jetDamage: 16,
  /** While stranded the first thrash is telegraphed this long after it beaches. */
  thrashFirstTicks: 90,
  thrashPeriodTicks: 180,
  thrashWarningTicks: 60,
  thrashRadiusTiles: 2.5,
  thrashDamage: 20,
  woundMinDamage: 20,
  wounds: 3,
} as const;

export function createTideSerpent(boss: TideSerpentBoss): TideSerpentState {
  const start = circuitPoint(boss, 0);
  return {
    kind: 'tide-serpent', x: start.x, y: start.y, phase: 'submerged', wounds: 0, gillOpen: false, awake: false,
    circuitPx: 0, nextJetTick: 0, jets: [], nextThrashTick: 0, thrashAtTick: null,
  };
}

/** A point on the circuit's perimeter (tile centres), `distance` pixels clockwise from its north-west corner. */
export function circuitPoint(boss: TideSerpentBoss, distance: number): { x: number; y: number } {
  const c = boss.circuit;
  const left = c.x * TILE_SIZE + TILE_SIZE / 2, top = c.y * TILE_SIZE + TILE_SIZE / 2;
  const width = (c.w - 1) * TILE_SIZE, height = (c.h - 1) * TILE_SIZE;
  const perimeter = 2 * (width + height);
  let d = ((distance % perimeter) + perimeter) % perimeter;
  if (d < width) return { x: left + d, y: top };
  d -= width;
  if (d < height) return { x: left + width, y: top + d };
  d -= height;
  if (d < width) return { x: left + width - d, y: top + height };
  d -= width;
  return { x: left, y: top + height - d };
}

export interface SerpentTickInput {
  tick: number;
  playerX: number;
  playerY: number;
  playerInArena: boolean;
  /** The basin is drained right now (its sluice is below high water). */
  basinDry: boolean;
}
export interface SerpentTickResult {
  changed: boolean;
  /** Damage to the player this tick (before Shield and armour): jets plus thrashing. */
  playerDamage: number;
}

export function advanceTideSerpent(serpent: TideSerpentState, boss: TideSerpentBoss, input: SerpentTickInput): SerpentTickResult {
  const result: SerpentTickResult = { changed: false, playerDamage: 0 };
  if (serpent.phase === 'defeated') return result;
  const { tick } = input;
  if (!serpent.awake) {
    if (!input.playerInArena) return result;
    serpent.awake = true; serpent.nextJetTick = tick + SERPENT.jetPeriodTicks; result.changed = true;
  }

  // The water decides the phase.
  if (input.basinDry && serpent.phase === 'submerged') {
    serpent.phase = 'stranded'; serpent.gillOpen = false; serpent.thrashAtTick = null;
    serpent.nextThrashTick = tick + SERPENT.thrashFirstTicks; result.changed = true;
  } else if (!input.basinDry && serpent.phase === 'stranded') {
    serpent.phase = 'submerged'; serpent.gillOpen = false; serpent.thrashAtTick = null;
    serpent.nextJetTick = Math.max(serpent.nextJetTick, tick + SERPENT.jetWarningTicks); result.changed = true;
  }

  // Water-jets already in the air still land.
  const landing = serpent.jets.filter(jet => jet.impactAtTick <= tick);
  if (landing.length) {
    serpent.jets = serpent.jets.filter(jet => jet.impactAtTick > tick); result.changed = true;
    const reach = SERPENT.jetRadiusTiles * TILE_SIZE;
    for (const jet of landing) if (Math.hypot(jet.x - input.playerX, jet.y - input.playerY) <= reach) result.playerDamage += SERPENT.jetDamage;
  }

  if (serpent.phase === 'submerged') {
    serpent.circuitPx += SERPENT.swimPxPerTick;
    const point = circuitPoint(boss, serpent.circuitPx);
    serpent.x = point.x; serpent.y = point.y; result.changed = true;
    if (tick >= serpent.nextJetTick) {
      serpent.jets.push({ x: input.playerX, y: input.playerY, impactAtTick: tick + SERPENT.jetWarningTicks });
      serpent.nextJetTick = tick + SERPENT.jetPeriodTicks;
    }
    return result;
  }

  // Stranded: thrashing around its body on a rhythm.
  if (serpent.thrashAtTick === null && tick >= serpent.nextThrashTick) {
    serpent.thrashAtTick = tick + SERPENT.thrashWarningTicks; result.changed = true;
  } else if (serpent.thrashAtTick !== null && tick >= serpent.thrashAtTick) {
    if (Math.hypot(serpent.x - input.playerX, serpent.y - input.playerY) <= SERPENT.thrashRadiusTiles * TILE_SIZE) result.playerDamage += SERPENT.thrashDamage;
    serpent.thrashAtTick = null; serpent.nextThrashTick = tick + SERPENT.thrashPeriodTicks; result.changed = true;
  }
  return result;
}

export type SerpentHit = 'submerged' | 'gill' | 'gill-already-open' | 'gill-closed' | 'too-weak' | 'wound' | 'defeated' | 'bolt';
/**
 * A projectile reached the serpent. A wound (or the killing blow) means the
 * caller floods the basin again: the sluice goes back to high.
 */
export function hitTideSerpent(serpent: TideSerpentState, projectile: 'arrow' | 'lightning' | 'fireball', damage: number): SerpentHit {
  if (serpent.phase !== 'stranded') return 'submerged';
  if (projectile === 'lightning') return 'bolt';
  if (projectile === 'arrow') {
    if (serpent.gillOpen) return 'gill-already-open';
    serpent.gillOpen = true; return 'gill';
  }
  if (!serpent.gillOpen) return 'gill-closed';
  if (damage < SERPENT.woundMinDamage) return 'too-weak';
  serpent.wounds += 1; serpent.gillOpen = false; serpent.thrashAtTick = null;
  if (serpent.wounds >= SERPENT.wounds) {
    serpent.phase = 'defeated'; serpent.jets = [];
    return 'defeated';
  }
  return 'wound';
}
