import type { GameState } from './state';
import type { AreaSpellId } from '../content/spells';

/**
 * Lingering spell state for the current area: statuses on enemies and ground
 * spells still in their telegraph. Kept off RaiderState / WildCreatureState so
 * a status never has to be migrated onto every enemy record, and small enough
 * to read from raids.ts and creatureCombat.ts without an import cycle.
 *
 * Statuses (spell-modifiers-plan.md, Phase 2). All integer countdowns:
 * - burn: damage every SPELL_BURN_PULSE_TICKS.
 * - stun: no movement or attacks.
 * - root: no movement, can still attack.
 * - chill: moves at SPELL_CHILL_SPEED_BPS of its speed.
 * - shove: knockback or pull, `dx`/`dy` pixels a tick, stopped by walls.
 * - soak, shock: no effect of their own; reactions read them (Phase 4).
 * - mark: the next hit from any source deals SPELL_MARK_DAMAGE_BPS.
 * - weaken: deals SPELL_WEAKEN_DAMAGE_BPS of its damage.
 * - stagger (Earth, Phase 4): breaks a wind-up; moves at SPELL_STAGGER_SPEED_BPS
 *   and takes SPELL_STAGGER_DAMAGE_BPS from every fresh hit.
 * - blind (the Steam reaction, Phase 4): has lost its target, so its attacks deal nothing.
 */
/** `dummy`: a practice dummy (practiceDummies.ts), which shows statuses but nothing obeys them. */
export type SpellTargetKind = 'raider' | 'creature' | 'dummy';

export const SPELL_STATUS_KINDS = ['burn', 'stun', 'root', 'chill', 'shove', 'soak', 'shock', 'mark', 'weaken', 'stagger', 'blind'] as const;
export type SpellStatusKind = typeof SPELL_STATUS_KINDS[number];

export interface SpellStatusEffect {
  target: SpellTargetKind;
  id: string;
  kind: SpellStatusKind;
  untilTick: number;
  /** Burns: next pulse tick. Everything else: 0. */
  nextTick: number;
  /** Burns: HP per pulse. Everything else: 0. */
  damage: number;
  /** Shoves: whole pixels moved each tick, signed. */
  dx?: number;
  dy?: number;
}

export interface PendingSpellImpact {
  id: number;
  /** A ground spell, or any spell's Cluster bomblet. */
  spell: AreaSpellId | import('./spellPacket').PacketSpell;
  x: number;
  y: number;
  castAtTick: number;
  landsAtTick: number;
  radiusPx: number;
  damage: number;
  /** What the cast's modifiers add on landing; absent on saves before modifiers (spell-modifiers-plan.md). */
  payload?: import('./spellPacket').PacketPayload;
  /** A Cluster bomblet: a small blast that hits at most CLUSTER_MAX_TARGETS. */
  cluster?: true;
}

/**
 * A cast waiting to go off by itself (spell-modifiers-plan.md, Phase 5): an
 * Echo replaying the whole cast, or a Carry casting the next rune-bar spell
 * where its carrier ended. It is cast from (x, y) along (aimX, aimY), in
 * thousandths, for no MP: the player paid when the first spell went off.
 */
export interface SpellDeferredCast {
  id: number;
  /** `double`: a Double Shot, fired from where the player stands when it is due. */
  from: 'echo' | 'carry' | 'double';
  spell: import('./spellPacket').PacketSpell;
  /** A Fireball's hit, snapshot from the MP it was paid with. */
  hp?: number;
  atTick: number;
  x: number;
  y: number;
  aimX: number;
  aimY: number;
  /** Whole degrees, signed. */
  pitch: number;
  /** Bodies the carrier already struck, which a carried projectile flies through. */
  skip?: string[];
  /** The combo it was cast with, so changing slots never changes a cast already paid for; absent on older saves. */
  combo?: string;
  /** Double Shot: the runes the first shot had, its share of the damage, and what it was locked on. */
  runes?: Array<{ id: import('../content/runes').RuneId; level: number }>;
  damageBps?: number;
  lock?: { kind: string; id: string };
}

/** A spell laid as a trap (Mine): armed after `armTick`, gone at `untilTick`. */
export interface SpellMine {
  id: number;
  spell: import('./spellPacket').PacketSpell;
  hp?: number;
  x: number;
  y: number;
  radiusPx: number;
  armTick: number;
  untilTick: number;
  /** The combo it was laid with, so changing slots never changes a mine already laid; absent on older saves. */
  combo?: string;
  /** Laid by a carried spell: Carry's share of the damage it goes off at. */
  damageBps?: number;
}

/** Linger: a patch of ground that strikes again on a pulse (spell-modifiers-plan.md, Phase 3). */
export interface SpellZone {
  id: number;
  x: number;
  y: number;
  radiusPx: number;
  /** HP each pulse deals to every enemy inside. */
  damage: number;
  nextTick: number;
  untilTick: number;
  pulseTicks: number;
  payload: import('./spellPacket').PacketPayload;
  /** A Steam cloud (Phase 4) rather than a Linger zone: drawn as steam, deals nothing, blinds. */
  reaction?: 'steam';
}

export interface SpellFieldState {
  area: string;
  nextId: number;
  effects: SpellStatusEffect[];
  impacts: PendingSpellImpact[];
  /** Linger zones, oldest first; absent when there are none. */
  zones?: SpellZone[];
  /** Echoes and carried spells waiting to go off; absent when there are none. */
  casts?: SpellDeferredCast[];
  /** Mines waiting for an enemy, oldest first; absent when there are none. */
  mines?: SpellMine[];
}

/** Re-stunning or re-rooting the same body waits this long after the last one ended. */
export const SPELL_CONTROL_IMMUNITY_TICKS = 180;
/** A chilled body moves at 60% of its speed. */
export const SPELL_CHILL_SPEED_BPS = 6_000;
/** A weakened body deals 75% of its damage. */
export const SPELL_WEAKEN_DAMAGE_BPS = 7_500;
/** A staggered body moves at 80% and takes 120% from every fresh hit while it lasts. */
export const SPELL_STAGGER_SPEED_BPS = 8_000;
export const SPELL_STAGGER_DAMAGE_BPS = 12_000;
/** A marked body takes 130% from the next hit, then the mark is spent. */
export const SPELL_MARK_DAMAGE_BPS = 13_000;
/** A knockback or pull plays out over a tenth of a second. */
export const SPELL_SHOVE_TICKS = 6;

/** The field for the area the player is in; anything left behind in another area is gone. */
export function currentSpellField(state: GameState): SpellFieldState | null {
  const field = state.spellField;
  return field && field.area === state.currentArea.key ? field : null;
}

function activeEffect(state: GameState, target: SpellTargetKind, id: string, kind: SpellStatusKind): SpellStatusEffect | undefined {
  const field = currentSpellField(state);
  return field?.effects.find(effect => effect.kind === kind && effect.target === target && effect.id === id && effect.untilTick > state.tick);
}

export function hasSpellStatus(state: GameState, target: SpellTargetKind, id: string, kind: SpellStatusKind): boolean {
  return activeEffect(state, target, id, kind) !== undefined;
}

export function isSpellStunned(state: GameState, target: SpellTargetKind, id: string): boolean {
  return hasSpellStatus(state, target, id, 'stun');
}

export function isSpellBurning(state: GameState, target: SpellTargetKind, id: string): boolean {
  return hasSpellStatus(state, target, id, 'burn');
}

/**
 * How far a body may walk this tick. Rooted or mid-shove: nowhere. Chilled:
 * 60% of its speed, spread over ticks so a 1 px/tick walker still slows
 * (it skips two ticks in five) and the average is exact.
 */
export function spellMoveStep(state: GameState, target: SpellTargetKind, id: string, speedPxPerTick: number): number {
  const field = currentSpellField(state);
  if (!field || !field.effects.length) return speedPxPerTick;
  if (hasSpellStatus(state, target, id, 'root') || hasSpellStatus(state, target, id, 'shove')) return 0;
  let bps = 10_000;
  if (hasSpellStatus(state, target, id, 'chill')) bps = bps * SPELL_CHILL_SPEED_BPS / 10_000;
  if (hasSpellStatus(state, target, id, 'stagger')) bps = bps * SPELL_STAGGER_SPEED_BPS / 10_000;
  if (bps === 10_000) return speedPxPerTick;
  const at = (tick: number) => Math.floor(speedPxPerTick * tick * bps / 10_000);
  return at(state.tick + 1) - at(state.tick);
}

/** The damage a body deals after Weaken: three quarters, never below 1 for a hit that would land. Blinded: nothing. */
export function spellWeakenedDamage(state: GameState, target: SpellTargetKind, id: string, damage: number): number {
  if (damage > 0 && hasSpellStatus(state, target, id, 'blind')) return 0;
  if (damage <= 0 || !hasSpellStatus(state, target, id, 'weaken')) return damage;
  return Math.max(1, Math.floor(damage * SPELL_WEAKEN_DAMAGE_BPS / 10_000));
}

/** A hit on a marked body lands harder and spends the mark; a staggered body takes more from every hit. */
export function spendSpellMark(state: GameState, target: SpellTargetKind, id: string, damage: number): number {
  if (damage <= 0) return damage;
  if (hasSpellStatus(state, target, id, 'stagger')) damage = Math.floor(damage * SPELL_STAGGER_DAMAGE_BPS / 10_000);
  const mark = activeEffect(state, target, id, 'mark');
  if (!mark) return damage;
  mark.untilTick = state.tick;
  return Math.floor(damage * SPELL_MARK_DAMAGE_BPS / 10_000);
}

/** Every status on a body right now, in SPELL_STATUS_KINDS order (presentation). */
export function spellStatusesOn(state: GameState, target: SpellTargetKind, id: string): SpellStatusKind[] {
  const field = currentSpellField(state);
  if (!field) return [];
  return SPELL_STATUS_KINDS.filter(kind => field.effects.some(effect => effect.kind === kind && effect.target === target
    && effect.id === id && effect.untilTick > state.tick));
}

/** Every body carrying at least one status, each once, in field order (presentation). */
export function spellStatusTargets(state: GameState): Array<{ target: SpellTargetKind; id: string; statuses: SpellStatusKind[] }> {
  const field = currentSpellField(state);
  if (!field) return [];
  const seen = new Set<string>();
  const result: Array<{ target: SpellTargetKind; id: string; statuses: SpellStatusKind[] }> = [];
  for (const effect of field.effects) {
    const key = `${effect.target}:${effect.id}`;
    if (effect.untilTick <= state.tick || seen.has(key)) continue;
    seen.add(key);
    result.push({ target: effect.target, id: effect.id, statuses: spellStatusesOn(state, effect.target, effect.id) });
  }
  return result;
}

/** Ground spells still counting down, for the telegraph ring. */
export function pendingSpellImpacts(state: GameState): readonly PendingSpellImpact[] {
  return currentSpellField(state)?.impacts ?? [];
}
