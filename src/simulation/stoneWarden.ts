import { TILE_SIZE } from '../config/platform';
import type { StoneWardenState, TempleLayout } from '../content/temples';

/**
 * The Stone Warden, Earth's boss. A huge golem that cannot be hurt head-on.
 *
 *   idle (1 s) → windup (1.2 s, turning to face the player)
 *     → charge (straight line, fast) → slams into a wall → stunned (4 s)
 *     → recover (1 s) → idle …
 *
 * While stunned the three glowing seams on its back are exposed: one arrow
 * cracks one seam (one per stun). Three seams and it falls. A charge that
 * reaches the player hurts badly and ends in recover instead of a stun.
 *
 * Every 20 seconds it slams the floor: a 2 s telegraph, then the arena's fog
 * vents erupt for 6 s. Only a Cloth Mask or the clean-air rings keep you safe,
 * and two Pebble-mites crawl out (at most four alive).
 */
export const WARDEN = {
  radiusPx: 19,
  idleTicks: 60,
  windupTicks: 72,
  /** The last part of the windup no longer turns: the tell the player dodges. */
  lockTicks: 18,
  chargePxPerTick: 4,
  maxChargeTicks: 180,
  stunTicks: 240,
  recoverTicks: 60,
  chargeDamage: 34,
  seams: 3,
  slamPeriodTicks: 1200,
  slamWarningTicks: 120,
  slamFogTicks: 360,
  addsPerSlam: 2,
  maxAdds: 4,
} as const;

export function createStoneWarden(layout: TempleLayout): StoneWardenState {
  const boss = layout.boss;
  const start = boss && 'start' in boss ? boss.start : layout.spawn;
  return {
    x: (start.x + .5) * TILE_SIZE, y: (start.y + .5) * TILE_SIZE, phase: 'idle', phaseUntilTick: 0,
    dirX: 0, dirY: 1000, seamsBroken: 0, seamHitThisStun: false,
    nextSlamTick: 0, slamAtTick: null, fogUntilTick: null, awake: false,
  };
}

export interface WardenTickInput {
  tick: number;
  playerX: number;
  playerY: number;
  /** The player stands inside the arena rectangle. */
  playerInArena: boolean;
  /** Is this pixel position blocked for the warden's body (walls, closed doors)? */
  solidAt: (x: number, y: number) => boolean;
  /** Pebble-mites currently alive. */
  addsAlive: number;
}
export interface WardenTickResult {
  changed: boolean;
  /** Damage to the player from a charge this tick (before Shield). */
  playerDamage: number;
  addsToSpawn: number;
}

function aim(warden: StoneWardenState, x: number, y: number): void {
  const dx = x - warden.x, dy = y - warden.y;
  const length = Math.sqrt(dx * dx + dy * dy);
  if (length < 1) return;
  warden.dirX = Math.round(dx / length * 1000); warden.dirY = Math.round(dy / length * 1000);
}

export function advanceStoneWarden(warden: StoneWardenState, input: WardenTickInput): WardenTickResult {
  const result: WardenTickResult = { changed: false, playerDamage: 0, addsToSpawn: 0 };
  if (warden.phase === 'defeated') return result;
  const { tick } = input;
  if (!warden.awake) {
    if (!input.playerInArena) return result;
    warden.awake = true; warden.phase = 'idle'; warden.phaseUntilTick = tick + WARDEN.idleTicks;
    warden.nextSlamTick = tick + WARDEN.slamPeriodTicks; result.changed = true;
  }
  // The slam: telegraph, then fog. Never interrupts a charge in progress.
  if (warden.slamAtTick === null && tick >= warden.nextSlamTick && warden.phase !== 'charge') {
    warden.slamAtTick = tick + WARDEN.slamWarningTicks; result.changed = true;
  }
  if (warden.slamAtTick !== null && tick >= warden.slamAtTick) {
    warden.slamAtTick = null; warden.fogUntilTick = tick + WARDEN.slamFogTicks;
    warden.nextSlamTick = tick + WARDEN.slamPeriodTicks;
    result.addsToSpawn = Math.max(0, Math.min(WARDEN.addsPerSlam, WARDEN.maxAdds - input.addsAlive));
    result.changed = true;
  }
  if (warden.fogUntilTick !== null && tick >= warden.fogUntilTick) { warden.fogUntilTick = null; result.changed = true; }

  switch (warden.phase) {
    case 'idle':
      if (tick >= warden.phaseUntilTick) {
        warden.phase = 'windup'; warden.phaseUntilTick = tick + WARDEN.windupTicks;
        aim(warden, input.playerX, input.playerY); result.changed = true;
      }
      break;
    case 'windup':
      if (tick < warden.phaseUntilTick - WARDEN.lockTicks) aim(warden, input.playerX, input.playerY);
      if (tick >= warden.phaseUntilTick) {
        warden.phase = 'charge'; warden.phaseUntilTick = tick + WARDEN.maxChargeTicks; result.changed = true;
      }
      break;
    case 'charge': {
      const nextX = warden.x + Math.round(warden.dirX * WARDEN.chargePxPerTick / 1000);
      const nextY = warden.y + Math.round(warden.dirY * WARDEN.chargePxPerTick / 1000);
      const frontX = nextX + Math.round(warden.dirX * WARDEN.radiusPx / 1000);
      const frontY = nextY + Math.round(warden.dirY * WARDEN.radiusPx / 1000);
      result.changed = true;
      if (input.solidAt(frontX, frontY) || tick >= warden.phaseUntilTick) {
        // Stuck in the wall: the seams are exposed.
        warden.phase = 'stunned'; warden.phaseUntilTick = tick + WARDEN.stunTicks; warden.seamHitThisStun = false;
        break;
      }
      warden.x = nextX; warden.y = nextY;
      const dx = input.playerX - warden.x, dy = input.playerY - warden.y;
      const reach = WARDEN.radiusPx + 5;
      if (dx * dx + dy * dy <= reach * reach) {
        result.playerDamage = WARDEN.chargeDamage;
        warden.phase = 'recover'; warden.phaseUntilTick = tick + WARDEN.recoverTicks;
      }
      break;
    }
    case 'stunned':
      if (tick >= warden.phaseUntilTick) {
        warden.phase = 'recover'; warden.phaseUntilTick = tick + WARDEN.recoverTicks; result.changed = true;
      }
      break;
    case 'recover':
      if (tick >= warden.phaseUntilTick) {
        warden.phase = 'idle'; warden.phaseUntilTick = tick + WARDEN.idleTicks; result.changed = true;
      }
      break;
  }
  return result;
}

export type WardenHit = 'seam' | 'defeated' | 'armored' | 'seam-already-cracked' | 'arrows-only';
/** A projectile reached the warden's body. */
export function hitStoneWarden(warden: StoneWardenState, projectile: 'arrow' | 'lightning' | 'fireball', tick: number): WardenHit {
  if (warden.phase !== 'stunned') return 'armored';
  if (projectile !== 'arrow') return 'arrows-only';
  if (warden.seamHitThisStun) return 'seam-already-cracked';
  warden.seamsBroken += 1; warden.seamHitThisStun = true;
  if (warden.seamsBroken >= WARDEN.seams) {
    warden.phase = 'defeated'; warden.phaseUntilTick = tick; warden.slamAtTick = null; warden.fogUntilTick = null;
    return 'defeated';
  }
  return 'seam';
}

/** Arena fog is erupting this tick. */
export function wardenFogActive(warden: StoneWardenState | null, tick: number): boolean {
  return !!warden && warden.fogUntilTick !== null && tick < warden.fogUntilTick;
}
