import { RUNES, runeSummary } from '../content/runes';
import { runeBalance, type RuneEvent } from '../simulation/runes';
import { SPELL_MAX_LEVEL } from '../content/spellLevels';
import { MASTERY_SPELL_IDS, type MasterySpellId } from '../content/spellPaths';
import { magicAbility } from '../simulation/magicStatus';
import { spellLevel, spellLevelBalance, type SpellLevelUp } from '../simulation/spellMastery';
import type { GameState } from '../simulation/state';

const percent = (bps: number) => `${Math.round(bps / 10) / 10}%`;

/** What the spell's levels have added so far ("+20% damage"), or null at level 1. */
export function spellLevelBonus(state: GameState, spell: MasterySpellId, level = spellLevel(state, spell)): string | null {
  const gained = level - 1, numbers = spellLevelBalance(state);
  if (gained <= 0) return null;
  if (spell === 'shield') return numbers.shieldPerLevelBps ? `lasts ${percent(gained * numbers.shieldPerLevelBps)} longer` : null;
  if (spell === 'levitation') return numbers.liftPerLevelBps ? `floats ${percent(gained * numbers.liftPerLevelBps)} higher` : null;
  return numbers.damagePerLevelBps ? `+${percent(gained * numbers.damagePerLevelBps)} damage` : null;
}

/** The level-up banner: the headline, then what it brought. */
export function spellLevelUpText(state: GameState, { spell, level }: SpellLevelUp): { title: string; detail: string } {
  const name = magicAbility(spell).label;
  return { title: `${name} reached level ${level}${level >= SPELL_MAX_LEVEL ? ' · mastered' : ''}`,
    detail: spellLevelBonus(state, spell, level) ?? '' };
}

/** The banner for a rune level, or for a rune choice waiting in the menu. */
export function runeEventText(state: GameState, event: RuneEvent): { title: string; detail: string } {
  if (event.kind === 'choice') return { title: 'You can unlock a new rune', detail: 'Choose it in Menu → Magic → Runes' };
  return { title: `${RUNES[event.rune].label} rune reached level ${event.level}`, detail: runeSummary(runeBalance(state), event.rune, event.level) };
}

/** Whether XP is earned by damage; Shield and Levitation earn it by use. */
export const XP_SOURCE: Readonly<Record<MasterySpellId, string>> = Object.fromEntries(MASTERY_SPELL_IDS.map(id => [id,
  id === 'shield' ? 'XP from raising it in combat' : id === 'levitation' ? 'XP from time aloft' : 'XP from damage and defeats'])) as Record<MasterySpellId, string>;
