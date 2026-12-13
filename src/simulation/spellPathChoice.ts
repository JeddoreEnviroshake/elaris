import { RANK_NUMERALS, type MasterySpellId } from '../content/spellPaths';
import { canRegisterHere } from './carriedBlueprints';
import type { MagicAbility } from './magicStatus';
import { pendingPathPicks, rankOptions, spellMastery } from './spellMastery';
import type { GameState } from './state';

/**
 * Picking a spell path (magic-and-tools-plan.md, "Spell upgrades"). Kept apart
 * from spellMastery.ts, which every caster imports, because the workbench check
 * pulls in the building commands.
 */

/** Why a path cannot be picked right now, or null. */
export function pathChoiceBlockedReason(state: GameState, spell: MasterySpellId): string | null {
  if (!state.unlockedMagic.includes(spell as MagicAbility)) return 'You have not learned that spell';
  if (pendingPathPicks(state, spell) <= 0) return 'No rank waiting for a path';
  if (state.pendingRespawn) return 'Cannot study while defeated';
  if (!canRegisterHere(state)) return 'Study at a Workbench to choose a path';
  return null;
}

/** Spend the next waiting rank on one of its paths. One-way until re-attuning ships. */
export function chooseSpellPath(state: GameState, spell: MasterySpellId, optionIndex: number): { ok: boolean; message: string } {
  const blocked = pathChoiceBlockedReason(state, spell);
  if (blocked) return { ok: false, message: blocked };
  const current = spellMastery(state, spell);
  const rank = current.paths.length + 2;
  const option = rankOptions(spell, rank)[optionIndex];
  if (!Number.isInteger(optionIndex) || !option) return { ok: false, message: 'Unknown path' };
  state.spellMastery ??= {};
  state.spellMastery[spell] = { ...current, paths: [...current.paths, optionIndex] };
  return { ok: true, message: `Rank ${RANK_NUMERALS[rank - 1]}: ${option.label} — your spell has changed` };
}
