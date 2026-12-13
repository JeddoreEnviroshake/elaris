import { leveledCreatureDefinition, TICKS_PER_SECOND } from '../config/balance';
import { companionAbility, creatureBondLevel } from '../content/companionAbilities';
import { isCreatureAway } from './expeditions';
import { recordAbilityUse, recordCompanionWin } from './questTracking';
import type { GameState, SpeciesId } from './state';

export interface CompanionAttack {
  damage: number;
  message: string;
  speciesId: SpeciesId | null;
}

/** Called only after a player attack has found a valid enemy, before applying damage. */
export function prepareCompanionAttack(state: GameState, targetHp: number, playerDamage: number): CompanionAttack {
  const idle: CompanionAttack = { damage: 0, message: '', speciesId: null };
  if (playerDamage <= 0 || targetHp <= playerDamage || state.pendingRespawn || state.player.hp <= 0) return idle;
  const creature = state.ownedCreatures.find(candidate => candidate.id === state.battleCompanionId);
  if (!creature || creature.role !== 'follow' || isCreatureAway(state, creature.id)
    || state.tick < (creature.nextBattleAbilityTick ?? 0)) return idle;
  const ability = companionAbility(creature.speciesId, creature.selectedBattleAbilityId);
  if (!ability || creatureBondLevel(creature) < ability.unlockBondLevel) return idle;
  const profile = leveledCreatureDefinition(state, { speciesId: creature.speciesId, level: creature.level ?? 1 }).encounter;
  const damage = Math.max(1, Math.floor(profile.attackPower * ability.damageMultiplierBps / 10_000));
  creature.nextBattleAbilityTick = state.tick + ability.cooldownSeconds * TICKS_PER_SECOND;
  creature.bondXp += 1;
  recordAbilityUse(state, ability.id);
  return { damage, message: ` · ${creature.name}: ${ability.displayName} (+${damage} damage)`, speciesId: creature.speciesId };
}

export function finishCompanionAttack(state: GameState, attack: CompanionAttack, killed: boolean): void {
  if (killed) recordCompanionWin(state, attack.speciesId);
}
