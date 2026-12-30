import { TILE_SIZE } from '../config/platform';
import type { StormSovereignBoss, StormSovereignState } from '../content/temples';

/**
 * The Storm Sovereign, Air's boss: every earlier lesson, one phase at a time.
 * It hovers over the central island and cannot be hurt until the last phase.
 *
 *   storm   (phase 1): lightning strikes are telegraphed under the player.
 *     Bolt the four conduit pylons so they are all charged at once (each holds
 *     8 s) and the storm grounds: Shield and Lightning.
 *   islands (phase 2): the arena floor falls away, leaving islands and wind
 *     vents between them. Bolt the storm anchor on each of the three outer
 *     islands: Levitation, riding the vents.
 *   fog     (phase 3): it breathes fog from its earth lung over the middle of
 *     the arena. Light the three braziers around it (Bolt or Fireball) with a
 *     mask on: the fire burns the fog off and leaves it stuck for 8 s.
 *   stuck: an arrow in its eye ends it. If it breaks free, the braziers die
 *     and the fog comes back.
 *
 * Strikes fall in every phase but `stuck`; Shield stops one. Tuned for the
 * minimum 60 max MP (30 + 10 from each earlier temple).
 */
export const SOVEREIGN = {
  radiusPx: 22,
  strikeWarningTicks: 60,
  strikeRadiusTiles: 1.75,
  strikeDamage: 25,
  /** Ticks between strikes, by phase: gentler while you are crossing gaps or masked. */
  strikePeriodTicks: { storm: 150, islands: 210, fog: 240 },
  firstStrikeTicks: 120,
  stuckTicks: 480,
  maxStrikes: 6,
} as const;

export function createStormSovereign(boss: StormSovereignBoss): StormSovereignState {
  return {
    kind: 'storm-sovereign', x: (boss.center.x + .5) * TILE_SIZE, y: (boss.center.y + .5) * TILE_SIZE, phase: 'storm', awake: false,
    anchors: boss.anchors.map(() => false), stuckUntilTick: 0, nextStrikeTick: 0, strikes: [],
  };
}

export interface SovereignStep {
  changed: boolean;
  playerDamage: number;
  /** grounded: the pylons ended phase 1 (the caller discharges them). unstuck: it broke free (the caller quenches the braziers). */
  event: 'grounded' | 'stuck' | 'unstuck' | null;
}

export function advanceStormSovereign(s: StormSovereignState, boss: StormSovereignBoss, input: {
  tick: number; playerX: number; playerY: number; playerInArena: boolean; pylonsCharged: boolean; braziersLit: boolean;
}): SovereignStep {
  const { tick } = input;
  const step: SovereignStep = { changed: false, playerDamage: 0, event: null };
  if (s.phase === 'defeated') {
    if (s.strikes.length) { s.strikes = []; step.changed = true; }
    return step;
  }
  if (!s.awake) {
    if (!input.playerInArena) return step;
    s.awake = true; s.nextStrikeTick = tick + SOVEREIGN.firstStrikeTicks; step.changed = true;
  }
  // Strikes: telegraphed under the player, landing later.
  if (s.phase !== 'stuck' && input.playerInArena && tick >= s.nextStrikeTick) {
    if (s.strikes.length < SOVEREIGN.maxStrikes) s.strikes.push({ x: input.playerX, y: input.playerY, impactAtTick: tick + SOVEREIGN.strikeWarningTicks });
    s.nextStrikeTick = tick + SOVEREIGN.strikePeriodTicks[s.phase];
    step.changed = true;
  }
  const due = s.strikes.filter(strike => strike.impactAtTick <= tick);
  if (due.length) {
    s.strikes = s.strikes.filter(strike => strike.impactAtTick > tick);
    step.changed = true;
    const radius = SOVEREIGN.strikeRadiusTiles * TILE_SIZE;
    if (due.some(strike => Math.hypot(strike.x - input.playerX, strike.y - input.playerY) <= radius)) step.playerDamage = SOVEREIGN.strikeDamage;
  }
  if (s.phase === 'storm' && input.pylonsCharged) {
    s.phase = 'islands'; s.anchors = boss.anchors.map(() => false); s.strikes = [];
    s.nextStrikeTick = tick + SOVEREIGN.strikePeriodTicks.islands;
    step.changed = true; step.event = 'grounded';
  } else if (s.phase === 'islands' && s.anchors.length > 0 && s.anchors.every(Boolean)) {
    s.phase = 'fog'; s.strikes = []; s.nextStrikeTick = tick + SOVEREIGN.strikePeriodTicks.fog;
    step.changed = true;
  } else if (s.phase === 'fog' && input.braziersLit) {
    s.phase = 'stuck'; s.stuckUntilTick = tick + SOVEREIGN.stuckTicks; s.strikes = [];
    step.changed = true; step.event = 'stuck';
  } else if (s.phase === 'stuck' && tick >= s.stuckUntilTick) {
    s.phase = 'fog'; s.nextStrikeTick = tick + SOVEREIGN.strikePeriodTicks.fog;
    step.changed = true; step.event = 'unstuck';
  }
  return step;
}

/** Bolt on an outer island's storm anchor (islands phase only). */
export function strikeSovereignAnchor(s: StormSovereignState, index: number): 'anchored' | 'already' | 'not-now' {
  if (s.phase !== 'islands' || index < 0 || index >= s.anchors.length) return 'not-now';
  if (s.anchors[index]) return 'already';
  s.anchors[index] = true; return 'anchored';
}

export type SovereignHit = 'charged' | 'anchored' | 'hidden' | 'arrows-only' | 'defeated';
/** A projectile reaching its body. Only an arrow while it is stuck does anything. */
export function hitStormSovereign(s: StormSovereignState, projectile: 'arrow' | 'lightning' | 'fireball'): SovereignHit {
  if (s.phase === 'stuck') {
    if (projectile !== 'arrow') return 'arrows-only';
    s.phase = 'defeated'; s.strikes = []; return 'defeated';
  }
  return s.phase === 'storm' ? 'charged' : s.phase === 'islands' ? 'anchored' : 'hidden';
}
