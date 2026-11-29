import type { GameState } from './state';
import { fireFireball, fireLightningBolt } from './playerArrows';
import { isLevitating, isMagicUnlocked, levitationPayment, magicShieldActive, selectedMagic, spellBalance } from './magicStatus';
import { castAreaSpell } from './spellAreas';
import { isAreaSpell } from '../content/spells';

/** `lock` is the target a Bolt or Fireball curves toward, and the first arc of Chain Lightning. */
export function castSelectedMagic(state: GameState, aim: { x: number; y: number }, pitchDegrees = 0,
  lock?: { kind: string; id: string } | null): { ok: boolean; message: string } {
  if (state.pendingRespawn) return { ok: false, message: 'Cannot cast while defeated' };
  const ability = selectedMagic(state);
  // No spells are usable until earned, including the initial Bolt placeholder.
  if (!isMagicUnlocked(state, ability)) return { ok: false, message: 'That spell has not been earned yet' };
  if (ability === 'lightning') return fireLightningBolt(state, aim, pitchDegrees, lock);
  if (ability === 'fireball') return fireFireball(state, aim, pitchDegrees, lock);
  if (isAreaSpell(ability)) return castAreaSpell(state, ability, aim, pitchDegrees, lock);
  if (ability === 'levitation' && isLevitating(state)) {
    state.levitationPaidUntilTick = 0;
    return { ok: true, message: 'Levitation ended' };
  }
  if (state.tick < state.actionCooldownUntilTick) return { ok: false, message: 'Not ready yet' };
  if (ability === 'shield' && magicShieldActive(state)) return { ok: false, message: 'Shield already active' };
  const spells = spellBalance(state);
  const cost = ability === 'shield' ? spells.shield.manaCost : levitationPayment(state).mana;
  if (state.player.mana < cost) return { ok: false, message: 'Not enough MP' };
  state.player.mana -= cost;
  if (ability === 'shield') state.magicShieldUntilTick = state.tick + spells.shield.durationTicks;
  else state.levitationPaidUntilTick = state.tick + levitationPayment(state).ticks;
  state.actionCooldownUntilTick = state.tick + (ability === 'shield' ? spells.shield.cooldownTicks : spells.levitation.cooldownTicks);
  return { ok: true, message: ability === 'shield'
    ? `Shield active for ${Math.round(spells.shield.durationTicks / 60 * 10) / 10} seconds`
    : `Levitating · ${spells.levitation.manaPerSecond} MP/sec · cast again to land` };
}
