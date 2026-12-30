import {
  MAGIC_BAR_MAX_XP, MAGIC_SLOTS, RUNES, RUNES_PER_SLOT, RUNE_CHOICE_XP, RUNE_IDS, RUNE_LEVEL_XP, RUNE_MAX_LEVEL, RUNE_MAX_XP,
  createDefaultRuneBalance, runeChoicesForXp, runeFits, runeLevelForXp, runeName, type RuneBalance, type RuneId,
} from '../content/runes';
import type { MagicAbility } from './magicStatus';
import type { GameState } from './state';

/**
 * Runes (runes-plan.md): the four magic slots, the runes in them, and how
 * runes are unlocked and levelled. What a rune does to a cast is
 * `applyRunes` in spellPacket.ts.
 */

/** One hotbar slot: a spell and at most RUNES_PER_SLOT different runes. */
export interface MagicSlot { spell: MagicAbility; runes: RuneId[] }
export interface RuneBook {
  /** XP from every spell, toward the next rune choice. */
  xp: number;
  /** Choices already spent. */
  chosen: number;
  /** Unlocked runes and the XP each has earned. */
  learned: Partial<Record<RuneId, number>>;
}
export interface ActiveRune { readonly id: RuneId; readonly level: number }
type Result = { ok: boolean; message: string };

export const createRuneBook = (): RuneBook => ({ xp: 0, chosen: 0, learned: {} });
export const emptyMagicSlots = (): (MagicSlot | null)[] => Array.from({ length: MAGIC_SLOTS }, () => null);

let shipped: RuneBalance | null = null;
export function runeBalance(state: GameState): RuneBalance {
  return state.gameBalance.runes ?? (shipped ??= createDefaultRuneBalance());
}

/* Learning and levels ------------------------------------------------------ */

export function knowsRune(state: GameState, id: RuneId): boolean {
  return state.runeBook.learned[id] !== undefined;
}
/** 1 to RUNE_MAX_LEVEL, or 0 while locked. */
export function runeLevel(state: GameState, id: RuneId): number {
  const xp = state.runeBook.learned[id];
  return xp === undefined ? 0 : runeLevelForXp(xp);
}
/** XP into this level and what the next one needs; null while locked or at the top. */
export function runeProgress(state: GameState, id: RuneId): { into: number; needed: number } | null {
  const level = runeLevel(state, id);
  if (level === 0 || level >= RUNE_MAX_LEVEL) return null;
  const start = RUNE_LEVEL_XP[level - 1]!;
  return { into: state.runeBook.learned[id]! - start, needed: RUNE_LEVEL_XP[level]! - start };
}
/** Choices waiting to be spent; never more than the runes still locked. */
export function runeChoices(state: GameState): number {
  const locked = RUNE_IDS.filter(id => !knowsRune(state, id)).length;
  return Math.max(0, Math.min(locked, runeChoicesForXp(state.runeBook.xp) - state.runeBook.chosen));
}
/** The magic bar toward the next choice; null once every rune is unlocked or every choice earned. */
export function magicBarProgress(state: GameState): { into: number; needed: number } | null {
  if (RUNE_IDS.every(id => knowsRune(state, id))) return null;
  const earned = runeChoicesForXp(state.runeBook.xp);
  if (earned >= RUNE_CHOICE_XP.length) return null;
  const start = earned === 0 ? 0 : RUNE_CHOICE_XP[earned - 1]!;
  return { into: state.runeBook.xp - start, needed: RUNE_CHOICE_XP[earned]! - start };
}

/** Unlock a rune without spending a choice (Vaela, Admin). False when already known. */
export function learnRune(state: GameState, id: RuneId): boolean {
  if (knowsRune(state, id)) return false;
  state.runeBook.learned[id] = 0;
  return true;
}
/** Spend a choice on a rune. */
export function chooseRune(state: GameState, id: RuneId): Result {
  if (knowsRune(state, id)) return { ok: false, message: `${RUNES[id].label} is already unlocked` };
  if (runeChoices(state) <= 0) return { ok: false, message: 'Use your spells to fill the magic bar first' };
  learnRune(state, id);
  state.runeBook.chosen += 1;
  return { ok: true, message: `${RUNES[id].label} rune unlocked · put it in a spell slot` };
}

export type RuneEvent = { kind: 'choice' } | { kind: 'level'; rune: RuneId; level: number };
const events = new WeakMap<GameState, RuneEvent[]>();
/** Choices earned and rune levels reached since the last read. Presentation only. */
export function takeRuneEvents(state: GameState): RuneEvent[] {
  const list = events.get(state) ?? [];
  events.delete(state);
  return list;
}
function tell(state: GameState, event: RuneEvent): void {
  const list = events.get(state) ?? [];
  events.set(state, list);
  list.push(event);
}

/** A cast was put to use: XP for the magic bar and for every rune the cast carried. */
export function grantRuneXp(state: GameState, amount: number, runes: readonly RuneId[]): void {
  const xp = Math.floor(amount);
  if (xp <= 0) return;
  const book = state.runeBook;
  const waiting = runeChoices(state);
  book.xp = Math.min(MAGIC_BAR_MAX_XP, book.xp + xp);
  if (runeChoices(state) > waiting) tell(state, { kind: 'choice' });
  for (const id of runes) {
    const before = book.learned[id];
    if (before === undefined || before >= RUNE_MAX_XP) continue;
    const after = book.learned[id] = Math.min(RUNE_MAX_XP, before + xp);
    const level = runeLevelForXp(after);
    if (level > runeLevelForXp(before)) tell(state, { kind: 'level', rune: id, level });
  }
}

/* Slots -------------------------------------------------------------------- */

/** The slot in hand: the selected one while it still holds the selected spell, else the first that does. -1 when none does. */
export function activeSlotIndex(state: GameState): number {
  const wanted = state.selectedMagic ?? 'lightning';
  // Same fallback as selectedMagic: a spell not learned yet gives way to the first slot.
  const spell = state.unlockedMagic.includes(wanted) ? wanted : state.magicSlots.find(slot => slot !== null)?.spell;
  if (spell === undefined) return -1;
  const chosen = state.selectedMagicSlot ?? 0;
  return state.magicSlots[chosen]?.spell === spell ? chosen : state.magicSlots.findIndex(slot => slot?.spell === spell);
}

/** Runes acting in a slot, in table order, with their levels. */
export function slotRunes(state: GameState, index: number): ActiveRune[] {
  const slot = state.magicSlots[index];
  if (!slot) return [];
  return RUNE_IDS.filter(id => slot.runes.includes(id) && knowsRune(state, id) && runeFits(id, slot.spell))
    .map(id => ({ id, level: runeLevel(state, id) }));
}

/** Runes the next cast of this spell carries: those of the slot in hand, if it holds that spell. */
export function castingRunes(state: GameState, spell: string): ActiveRune[] {
  const index = activeSlotIndex(state);
  return state.magicSlots[index]?.spell === spell ? slotRunes(state, index) : [];
}

export function runeSlotBlockedReason(state: GameState, index: number, id: RuneId): string | null {
  if (state.pendingRespawn) return 'Cannot change runes while defeated';
  const slot = state.magicSlots[index];
  if (!slot) return 'Put a spell in this slot first';
  if (!knowsRune(state, id)) return `${RUNES[id].label} is not unlocked yet`;
  if (!runeFits(id, slot.spell)) return `${RUNES[id].label} does nothing for this spell`;
  if (slot.runes.includes(id)) return `${RUNES[id].label} is already in this slot`;
  if (id === 'gravity' && slot.runes.includes('knockback')) return 'Gravity and Knockback undo each other · take out Knockback first';
  if (id === 'knockback' && slot.runes.includes('gravity')) return 'Gravity and Knockback undo each other · take out Gravity first';
  return slot.runes.length >= RUNES_PER_SLOT ? 'All three rune spaces are full · take one out first' : null;
}

/** Runes move anywhere, mid-fight included: a change acts from the next cast and never touches a running cooldown. */
export function addRune(state: GameState, index: number, id: RuneId): Result {
  const blocked = runeSlotBlockedReason(state, index, id);
  if (blocked) return { ok: false, message: blocked };
  state.magicSlots[index]!.runes.push(id);
  return { ok: true, message: `${runeName(id, runeLevel(state, id))} added to slot ${index + 6}` };
}
export function removeRune(state: GameState, index: number, id: RuneId): Result {
  if (state.pendingRespawn) return { ok: false, message: 'Cannot change runes while defeated' };
  const slot = state.magicSlots[index];
  if (!slot?.runes.includes(id)) return { ok: false, message: 'That rune is not in this slot' };
  slot.runes = slot.runes.filter(rune => rune !== id);
  return { ok: true, message: `${RUNES[id].label} taken out of slot ${index + 6}` };
}

/** Take a spell out of every slot (Admin un-learning it). */
export function dropSpellFromSlots(state: GameState, keep: (spell: MagicAbility) => boolean): void {
  state.magicSlots = state.magicSlots.map(slot => slot && keep(slot.spell) ? slot : null);
}
/** Put a newly learned spell in the first empty slot, if there is one. */
export function fillEmptySlot(state: GameState, spell: MagicAbility): void {
  const index = state.magicSlots.indexOf(null);
  if (index >= 0) state.magicSlots[index] = { spell, runes: [] };
}

/** The cooldown of a spell cast without a packet (Shield, Levitation), with Speed in. */
export function runeCooldown(state: GameState, spell: string, ticks: number): number {
  const speed = castingRunes(state, spell).find(rune => rune.id === 'speed');
  return speed ? speedTicks(runeBalance(state), speed.level, ticks) : ticks;
}
export function speedTicks(N: RuneBalance, level: number, ticks: number): number {
  return Math.max(1, Math.round(ticks * (10_000 - Math.min(9_000, level * N.speed.perLevelBps)) / 10_000));
}
/** A range with the slot in hand's Range rune in, for aiming before the cast. */
export function runeRangePx(state: GameState, spell: string, px: number): number {
  const range = castingRunes(state, spell).find(rune => rune.id === 'range');
  return range ? Math.round(px * (10_000 + range.level * runeBalance(state).range.perLevelBps) / 10_000) : px;
}
