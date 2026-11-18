import type { GameState } from './state';

export const MAGIC_ABILITIES = [
  { id: 'lightning', label: 'Bolt', icon: '⚡', description: 'Bolt · hold to repeat' },
  { id: 'levitation', label: 'Levitation', icon: '🪶', description: 'Toggle floating about two blocks up · over water, low walls and onto roofs · 5 MP/sec' },
  { id: 'fireball', label: 'Fireball', icon: '🔥', description: 'Spend all current MP · deal that much damage on impact' },
  { id: 'shield', label: 'Shield', icon: '🛡', description: 'Invincible for 5 seconds · 10 MP' },
] as const;
export type MagicAbility = typeof MAGIC_ABILITIES[number]['id'];
/** Players learn their first spell from Lyra; other runes come from temples. */
export const STARTER_MAGIC: readonly MagicAbility[] = [];
/** Shown on a locked rune; the temple order is Earth → Fire → Water → Air. */
export const MAGIC_UNLOCK_SOURCE: Readonly<Record<MagicAbility, string | null>> = {
  lightning: 'Learned by talking to Lyra', fireball: 'Earned at the Earth Temple', levitation: 'Earned at the Fire Temple', shield: 'Earned at the Water Temple',
};
export function isMagicUnlocked(state: GameState, ability: MagicAbility): boolean {
  return (state.unlockedMagic ?? STARTER_MAGIC).includes(ability);
}
/** Prefer an earned rune; the Bolt placeholder stays locked when no runes are earned. */
export function selectedMagic(state: GameState): MagicAbility {
  const selected = state.selectedMagic ?? 'lightning';
  return isMagicUnlocked(state, selected) ? selected : state.unlockedMagic?.[0] ?? 'lightning';
}
/** The rune a 6–9 key press means: keys count unlocked runes only, in bar order. */
export function magicForRuneKey(state: GameState, keyIndex: number): MagicAbility | null {
  return MAGIC_ABILITIES.map(ability => ability.id).filter(id => isMagicUnlocked(state, id))[keyIndex] ?? null;
}
export function runeKeyForMagic(state: GameState, ability: MagicAbility): number | null {
  const index = MAGIC_ABILITIES.map(entry => entry.id).filter(id => isMagicUnlocked(state, id)).indexOf(ability);
  return index < 0 ? null : index;
}
export function selectMagic(state: GameState, ability: MagicAbility): { ok: boolean; message: string } {
  if (!isMagicUnlocked(state, ability)) {
    const label = MAGIC_ABILITIES.find(entry => entry.id === ability)!.label;
    return { ok: false, message: `${label} is locked · ${MAGIC_UNLOCK_SOURCE[ability] ?? 'not yet earned'}` };
  }
  state.selectedMagic = ability;
  return { ok: true, message: `${MAGIC_ABILITIES.find(entry => entry.id === ability)!.label} selected` };
}
/** Idempotent: a replayed temple reward never duplicates the rune. */
export function unlockMagic(state: GameState, ability: MagicAbility): boolean {
  if (isMagicUnlocked(state, ability)) return false;
  const order = MAGIC_ABILITIES.map(entry => entry.id);
  state.unlockedMagic = [...state.unlockedMagic, ability].sort((a, b) => order.indexOf(a) - order.indexOf(b));
  return true;
}
export function isLevitating(state: GameState): boolean {
  return !state.pendingRespawn && (state.levitationPaidUntilTick ?? 0) > state.tick;
}
export function magicShieldActive(state: GameState): boolean {
  return !state.pendingRespawn && (state.magicShieldUntilTick ?? 0) > state.tick;
}
/** Prepay one MP per fifth of a second; integer accounting at 60 Hz. */
export function advanceMagic(state: GameState): boolean {
  if (!state.levitationPaidUntilTick || state.tick < state.levitationPaidUntilTick) return false;
  if (state.pendingRespawn || state.player.mana < 1) state.levitationPaidUntilTick = 0;
  else { state.player.mana--; state.levitationPaidUntilTick = state.tick + 12; }
  return true;
}
