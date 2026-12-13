import type { GameState } from './state';
import { fireFireball, fireLightningBolt } from './playerArrows';
import {
  boltBalance, inCombat, isLevitating, isMagicUnlocked, levitationPayment, magicShieldActive, selectedMagic, spellBalance, type MagicAbility,
} from './magicStatus';
import { areaSpellDefinition, castAreaSpell } from './spellAreas';
import {
  BLOOD_HP_PER_MP, ECHO_BLOOD_HP_PER_MP, ECHO_BLOOD_MAX_MP, ECHO_WARD_REARM_TICKS, ECHO_WARD_SHIELD_TICKS, WARD_REARM_TICKS,
  WARD_SHIELD_TICKS,
} from '../content/glyphs';
import { GALE, isAreaSpell } from '../content/spells';
import { glyphPower, healCaster, recordSpellUse, shieldHealOnCast } from './spellMastery';

/** The MP one cast costs, for the spells Blood can pay for; null for the rest. */
function castManaCost(state: GameState, ability: MagicAbility): number | null {
  if (ability === 'lightning') return boltBalance(state).manaCost;
  if (ability === 'shield') return spellBalance(state).shield.manaCost;
  if (ability === 'gale') return GALE.manaCost;
  if (isAreaSpell(ability)) return areaSpellDefinition(state, ability).manaCost;
  return null;
}

/**
 * `lock` is the target a Bolt or Fireball curves toward, and the first arc of
 * Chain Lightning. Glyphs that act on the cast itself wrap it here: Blood pays
 * a shortfall in HP (refunded if the cast does not go off), Ward shields the
 * caster after a cast. A signature colour's echo does a smaller version.
 */
export function castSelectedMagic(state: GameState, aim: { x: number; y: number }, pitchDegrees = 0,
  lock?: { kind: string; id: string } | null): { ok: boolean; message: string } {
  if (state.pendingRespawn) return { ok: false, message: 'Cannot cast while defeated' };
  const ability = selectedMagic(state);
  let blood = { mana: 0, hp: 0 };
  const bloodPower = glyphPower(state, ability, 'blood');
  const cost = bloodPower ? castManaCost(state, ability) : null;
  if (cost !== null && state.player.mana < cost && isMagicUnlocked(state, ability)) {
    const mana = cost - state.player.mana, hp = mana * (bloodPower === 'full' ? BLOOD_HP_PER_MP : ECHO_BLOOD_HP_PER_MP);
    const covered = bloodPower === 'full' || mana <= ECHO_BLOOD_MAX_MP;
    if (covered && state.player.hp > hp) { blood = { mana, hp }; state.player.mana += mana; state.player.hp -= hp; }
  }
  const result = castSpell(state, ability, aim, pitchDegrees, lock);
  if (!result.ok && blood.mana > 0) { state.player.mana -= blood.mana; state.player.hp += blood.hp; }
  const ward = result.ok ? glyphPower(state, ability, 'ward') : null;
  if (ward) {
    const rearm = ward === 'full' ? WARD_REARM_TICKS : ECHO_WARD_REARM_TICKS;
    if (state.magicShieldUntilTick === undefined || state.tick >= state.magicShieldUntilTick + rearm) {
      state.magicShieldUntilTick = state.tick + (ward === 'full' ? WARD_SHIELD_TICKS : ECHO_WARD_SHIELD_TICKS);
    }
  }
  return result.ok && blood.mana > 0 ? { ok: true, message: `${result.message} · paid ${blood.hp} HP` } : result;
}

function castSpell(state: GameState, ability: MagicAbility, aim: { x: number; y: number }, pitchDegrees: number,
  lock?: { kind: string; id: string } | null): { ok: boolean; message: string } {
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
  if (ability === 'gale') return castGale(state, aim);
  if (ability === 'shield' && magicShieldActive(state)) return { ok: false, message: 'Shield already active' };
  const spells = spellBalance(state);
  const cost = ability === 'shield' ? spells.shield.manaCost : levitationPayment(state).mana;
  if (state.player.mana < cost) return { ok: false, message: 'Not enough MP' };
  state.player.mana -= cost;
  if (ability === 'shield') {
    state.magicShieldUntilTick = state.tick + spells.shield.durationTicks;
    healCaster(state, shieldHealOnCast(state));
    // Shield masters by being raised when it matters.
    if (inCombat(state)) recordSpellUse(state, 'shield');
  }
  else state.levitationPaidUntilTick = state.tick + levitationPayment(state).ticks;
  state.actionCooldownUntilTick = state.tick + (ability === 'shield' ? spells.shield.cooldownTicks : spells.levitation.cooldownTicks);
  return { ok: true, message: ability === 'shield'
    ? `Shield active for ${Math.round(spells.shield.durationTicks / 60 * 10) / 10} seconds`
    : `Levitating · ${spells.levitation.manaPerSecond} MP/sec · cast again to land` };
}

/** Gale: a five-tile dash where the player aims. commands.ts carries it out. */
function castGale(state: GameState, aim: { x: number; y: number }): { ok: boolean; message: string } {
  if ((state.player.traversalMode ?? 'foot') !== 'foot') return { ok: false, message: 'Gale needs your feet under you' };
  const length = Math.hypot(aim.x, aim.y);
  if (!Number.isFinite(length) || length === 0) return { ok: false, message: 'Choose a direction to dash' };
  if (state.player.mana < GALE.manaCost) return { ok: false, message: 'Not enough MP' };
  state.player.mana -= GALE.manaCost;
  state.galeDash = { originX: state.player.x, originY: state.player.y, dx: Math.round(aim.x / length * 1000), dy: Math.round(aim.y / length * 1000),
    // The step after the cast is the dash's first; the last lands on startTick + ticks.
    startTick: state.tick, untilTick: state.tick + GALE.ticks + 1 };
  state.actionCooldownUntilTick = state.tick + GALE.cooldownTicks;
  recordSpellUse(state, 'gale');
  return { ok: true, message: 'Gale' };
}
