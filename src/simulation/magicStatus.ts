import type { GameState } from './state';

export const MAGIC_ABILITIES = [
  { id: 'lightning', label: 'Lightning', icon: '⚡', description: 'Lightning bolt · hold to repeat' },
  { id: 'levitation', label: 'Levitation', icon: '🪶', description: 'Toggle floating one block above ground · 5 MP/sec' },
  { id: 'fireball', label: 'Fireball', icon: '🔥', description: 'Spend all current MP · deal that much damage on impact' },
  { id: 'shield', label: 'Shield', icon: '🛡', description: 'Invincible for 5 seconds · 10 MP' },
] as const;
export type MagicAbility = typeof MAGIC_ABILITIES[number]['id'];
export function selectedMagic(state: GameState): MagicAbility { return state.selectedMagic ?? 'lightning'; }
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
