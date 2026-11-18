import type { GameState } from './state';
import { fireFireball, fireLightningBolt } from './playerArrows';
import { isLevitating, isMagicUnlocked, magicShieldActive, selectedMagic } from './magicStatus';

export function castSelectedMagic(state: GameState, aim: { x: number; y: number }, pitchDegrees = 0): { ok: boolean; message: string } {
  if (state.pendingRespawn) return { ok: false, message: 'Cannot cast while defeated' };
  const ability = selectedMagic(state);
  // selectedMagic already falls back to Lightning; this guards a direct caller.
  if (!isMagicUnlocked(state, ability)) return { ok: false, message: 'That spell has not been earned yet' };
  if (ability === 'lightning') return fireLightningBolt(state, aim, pitchDegrees);
  if (ability === 'fireball') return fireFireball(state, aim, pitchDegrees);
  if (ability === 'levitation' && isLevitating(state)) {
    state.levitationPaidUntilTick = 0;
    return { ok: true, message: 'Levitation ended' };
  }
  if (state.tick < state.actionCooldownUntilTick) return { ok: false, message: 'Not ready yet' };
  if (ability === 'shield' && magicShieldActive(state)) return { ok: false, message: 'Shield already active' };
  const cost = ability === 'shield' ? 10 : 1;
  if (state.player.mana < cost) return { ok: false, message: 'Not enough MP' };
  state.player.mana -= cost;
  if (ability === 'shield') state.magicShieldUntilTick = state.tick + 300;
  else state.levitationPaidUntilTick = state.tick + 12;
  state.actionCooldownUntilTick = state.tick + 30;
  return { ok: true, message: ability === 'shield' ? 'Shield active for 5 seconds' : 'Levitating · 5 MP/sec · cast again to land' };
}
