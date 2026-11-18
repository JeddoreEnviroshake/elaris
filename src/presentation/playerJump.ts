/**
 * The main-world jump: a presentation-only hop in blocks (1 block = 1 metre).
 *
 * The world simulation is flat, so a jump never changes collision, saves or
 * the canonical state hash. Walls, water and raid defences stay exactly as
 * solid as before; the hop is felt in the body and the first-person camera.
 * Values match The Broken Courtyard so both places feel the same.
 */
export const JUMP_SPEED_BLOCKS_PER_SECOND = 5.5;
export const JUMP_GRAVITY_BLOCKS_PER_SECOND_SQ = 18;
/** Time from take-off to landing. */
export const JUMP_DURATION_MS = (2 * JUMP_SPEED_BLOCKS_PER_SECOND / JUMP_GRAVITY_BLOCKS_PER_SECOND_SQ) * 1000;
/** A press this close before landing is remembered and fires on touchdown. */
export const JUMP_BUFFER_MS = 140;

/** Height above the ground `elapsedMs` after take-off; 0 before and after. */
export function jumpHeightAt(elapsedMs: number): number {
  if (!(elapsedMs > 0) || elapsedMs >= JUMP_DURATION_MS) return 0;
  const t = elapsedMs / 1000;
  return Math.max(0, JUMP_SPEED_BLOCKS_PER_SECOND * t - JUMP_GRAVITY_BLOCKS_PER_SECOND_SQ * t * t / 2);
}

export class PlayerJump {
  private startedAt: number | null = null;
  private bufferedAt: number | null = null;

  /** Ask for a jump; it starts now if grounded, or on landing if pressed just before. */
  request(now: number, canJump: boolean): boolean {
    if (!canJump) { this.bufferedAt = null; return false; }
    if (this.airborne(now)) { this.bufferedAt = now; return false; }
    this.startedAt = now;
    this.bufferedAt = null;
    return true;
  }

  airborne(now: number): boolean {
    return this.startedAt !== null && now - this.startedAt < JUMP_DURATION_MS;
  }

  /** Current height in blocks. Lands early (drops to 0) when jumping stops being allowed. */
  height(now: number, canJump: boolean): number {
    if (!canJump) { this.cancel(); return 0; }
    if (this.startedAt !== null && now - this.startedAt >= JUMP_DURATION_MS) {
      const landedAt = this.startedAt + JUMP_DURATION_MS;
      this.startedAt = null;
      if (this.bufferedAt !== null && landedAt - this.bufferedAt <= JUMP_BUFFER_MS) this.startedAt = landedAt;
      this.bufferedAt = null;
    }
    return this.startedAt === null ? 0 : jumpHeightAt(now - this.startedAt);
  }

  cancel(): void { this.startedAt = null; this.bufferedAt = null; }
}
