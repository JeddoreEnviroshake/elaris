import { TILE_SIZE } from '../config/platform';
import type { CinderColossusBoss, CinderColossusState } from '../content/temples';

/**
 * The Cinder Colossus, Fire's boss. An armoured furnace that cannot be hurt
 * while its shell is closed.
 *
 *   armored: it plods after the player; touching it burns. Every 5 s a slag
 *     ring is telegraphed under the player and lands 1.25 s later.
 *   Light all three arena braziers → overheated: the shell opens for 10 s and
 *     it stands still, glowing. A Fireball of at least 30 cracks its core.
 *   A crack, or the shell closing again, quenches the braziers and two ember
 *     imps crawl out (at most four). Imps that reach a lit brazier smother it.
 *   Three cracks and it falls.
 *
 * Fireball spends every point of MP, so the fight is a loop: light, strike,
 * refill at the well, light again. At the minimum 40 max MP, three Bolts (6 MP)
 * still leave 34 for the strike.
 */
export const COLOSSUS = {
  radiusPx: 22,
  /** One pixel of movement every this many ticks (1.25 tiles a second): slower than walking. */
  stepEveryTicks: 3,
  contactDamage: 20,
  contactCooldownTicks: 60,
  openTicks: 600,
  coreMinDamage: 30,
  cracks: 3,
  slagPeriodTicks: 300,
  slagWarningTicks: 75,
  slagRadiusTiles: 1.5,
  slagDamage: 18,
  impsPerQuench: 2,
  maxImps: 4,
  /** An imp this close to a lit arena brazier smothers it. */
  impSmotherPx: 20,
} as const;

export function createCinderColossus(boss: CinderColossusBoss): CinderColossusState {
  return {
    kind: 'cinder-colossus',
    x: (boss.start.x + .5) * TILE_SIZE, y: (boss.start.y + .5) * TILE_SIZE,
    phase: 'armored', phaseUntilTick: 0, cracks: 0, awake: false,
    nextSlagTick: 0, slag: [], contactReadyTick: 0,
  };
}

export interface ColossusTickInput {
  tick: number;
  playerX: number;
  playerY: number;
  playerInArena: boolean;
  /** Every arena brazier is lit right now. */
  braziersLit: boolean;
  /** Is this pixel position blocked for the colossus's body? */
  solidAt: (x: number, y: number) => boolean;
  impsAlive: number;
}
export interface ColossusTickResult {
  changed: boolean;
  /** Damage to the player this tick (before Shield and armour): slag plus contact. */
  playerDamage: number;
  /** The shell closed again: put the arena braziers out. */
  quench: boolean;
  impsToSpawn: number;
}

function impsFor(impsAlive: number): number {
  return Math.max(0, Math.min(COLOSSUS.impsPerQuench, COLOSSUS.maxImps - impsAlive));
}

export function advanceCinderColossus(colossus: CinderColossusState, input: ColossusTickInput): ColossusTickResult {
  const result: ColossusTickResult = { changed: false, playerDamage: 0, quench: false, impsToSpawn: 0 };
  if (colossus.phase === 'defeated') return result;
  const { tick } = input;
  if (!colossus.awake) {
    if (!input.playerInArena) return result;
    colossus.awake = true; colossus.nextSlagTick = tick + COLOSSUS.slagPeriodTicks; result.changed = true;
  }

  // Slag rings: telegraphed under the player, then they land.
  if (tick >= colossus.nextSlagTick) {
    colossus.slag.push({ x: input.playerX, y: input.playerY, impactAtTick: tick + COLOSSUS.slagWarningTicks });
    colossus.nextSlagTick = tick + COLOSSUS.slagPeriodTicks; result.changed = true;
  }
  const landing = colossus.slag.filter(ring => ring.impactAtTick <= tick);
  if (landing.length) {
    colossus.slag = colossus.slag.filter(ring => ring.impactAtTick > tick); result.changed = true;
    const reach = COLOSSUS.slagRadiusTiles * TILE_SIZE;
    for (const ring of landing) {
      if (Math.hypot(ring.x - input.playerX, ring.y - input.playerY) <= reach) result.playerDamage += COLOSSUS.slagDamage;
    }
  }

  if (colossus.phase === 'armored') {
    if (input.braziersLit) {
      colossus.phase = 'overheated'; colossus.phaseUntilTick = tick + COLOSSUS.openTicks; result.changed = true;
      return result;
    }
    const dx = input.playerX - colossus.x, dy = input.playerY - colossus.y;
    const distance = Math.hypot(dx, dy);
    if (distance > COLOSSUS.radiusPx && tick % COLOSSUS.stepEveryTicks === 0) {
      const stepX = Math.abs(dx) >= Math.abs(dy) ? Math.sign(dx) : 0, stepY = stepX === 0 ? Math.sign(dy) : 0;
      const frontX = colossus.x + stepX * (COLOSSUS.radiusPx + 1), frontY = colossus.y + stepY * (COLOSSUS.radiusPx + 1);
      if (!input.solidAt(frontX, frontY)) { colossus.x += stepX; colossus.y += stepY; result.changed = true; }
    }
    if (distance <= COLOSSUS.radiusPx + 6 && tick >= colossus.contactReadyTick) {
      result.playerDamage += COLOSSUS.contactDamage;
      colossus.contactReadyTick = tick + COLOSSUS.contactCooldownTicks; result.changed = true;
    }
    return result;
  }

  // Overheated: still and glowing until the shell closes again.
  if (tick >= colossus.phaseUntilTick) {
    colossus.phase = 'armored'; colossus.phaseUntilTick = 0;
    result.quench = true; result.impsToSpawn = impsFor(input.impsAlive); result.changed = true;
  }
  return result;
}

export type ColossusHit = 'crack' | 'defeated' | 'shell-closed' | 'too-weak' | 'fire-only';
/**
 * A projectile reached the colossus. A crack closes the shell at once (the
 * caller quenches the braziers and spawns imps, as when the shell times out).
 */
export function hitCinderColossus(colossus: CinderColossusState, projectile: 'arrow' | 'lightning' | 'fireball', damage: number, tick: number): ColossusHit {
  if (colossus.phase !== 'overheated') return 'shell-closed';
  if (projectile !== 'fireball') return 'fire-only';
  if (damage < COLOSSUS.coreMinDamage) return 'too-weak';
  colossus.cracks += 1;
  if (colossus.cracks >= COLOSSUS.cracks) {
    colossus.phase = 'defeated'; colossus.phaseUntilTick = tick; colossus.slag = [];
    return 'defeated';
  }
  colossus.phase = 'armored'; colossus.phaseUntilTick = 0;
  return 'crack';
}

export function colossusImpsAfterCrack(impsAlive: number): number {
  return impsFor(impsAlive);
}
