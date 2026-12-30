import {
  ELEMENT_MODIFIERS, SPELL_MODIFIER_IDS, modifierDefinition, type SpellModifierId,
} from '../content/spellModifiers';
import { isMasterySpell, type MasterySpellId } from '../content/spellPaths';
import { isMagicUnlocked, magicAbility, type MagicAbility } from './magicStatus';
import { spellMastery, spellSlots } from './spellMastery';
import { levelForSlot } from '../content/spellLevels';
import type { GameState } from './state';

/**
 * Learned modifiers and the slots they sit in (spell-modifiers-plan.md, Phase 3).
 *
 * A modifier is learned once and fits every spell it suits. A spell's level
 * opens its slots: one to start, a second at level 3, a third at level 6. Slots can
 * be changed anywhere, even mid-fight: a change applies from the next cast
 * and never touches a recovery already running, so swapping is never a way
 * to skip a cooldown.
 */

type Result = { ok: boolean; message: string };

export function knowsModifier(state: GameState, id: SpellModifierId): boolean {
  return (state.learnedModifiers ?? []).includes(id);
}

/** Learn a modifier for good. Returns false when it was already known. */
export function learnModifier(state: GameState, id: SpellModifierId): boolean {
  if (knowsModifier(state, id)) return false;
  state.learnedModifiers = SPELL_MODIFIER_IDS.filter(known => known === id || (state.learnedModifiers ?? []).includes(known));
  return true;
}

export function modifierSlots(state: GameState, spell: MasterySpellId): number {
  return spellSlots(state, spell);
}

export function slottedModifiers(state: GameState, spell: MasterySpellId): readonly SpellModifierId[] {
  return spellMastery(state, spell).modifiers ?? [];
}

/** Learned modifiers that do something for this spell, in book order. */
export function modifiersFor(state: GameState, spell: MasterySpellId): SpellModifierId[] {
  return (state.learnedModifiers ?? []).filter(id => modifierDefinition(id).fits.includes(spell));
}

function setSlots(state: GameState, spell: MasterySpellId, modifiers: SpellModifierId[]): void {
  state.spellMastery ??= {};
  const next: import('./state').SpellMasteryState = { ...spellMastery(state, spell), modifiers };
  if (!modifiers.length) delete next.modifiers;
  state.spellMastery[spell] = next;
}

export function slotModifierBlockedReason(state: GameState, spell: MasterySpellId, id: SpellModifierId): string | null {
  if (state.pendingRespawn) return 'Cannot change spells while defeated';
  if (!isMagicUnlocked(state, spell as MagicAbility)) return 'You have not learned that spell';
  const definition = modifierDefinition(id);
  if (!knowsModifier(state, id)) return `${definition.label} is not learned yet`;
  if (!definition.fits.includes(spell)) return `${definition.label} does nothing for ${magicAbility(spell as MagicAbility).label}`;
  const slotted = slottedModifiers(state, spell);
  if (slotted.includes(id)) return `${definition.label} is already in this spell`;
  if (ELEMENT_MODIFIERS.has(id)) {
    const other = slotted.find(existing => ELEMENT_MODIFIERS.has(existing));
    if (other) return `One element per spell · take out ${modifierDefinition(other).label} first`;
  }
  const slots = modifierSlots(state, spell);
  if (slotted.length >= slots) return slots >= 3 ? 'Every slot is full' : `Every slot is full · level ${levelForSlot(slots)} opens another`;
  return null;
}

/** Put a learned modifier in a spell. Works anywhere, mid-fight included. */
export function slotModifier(state: GameState, spell: MasterySpellId, id: SpellModifierId): Result {
  const blocked = slotModifierBlockedReason(state, spell, id);
  if (blocked) return { ok: false, message: blocked };
  setSlots(state, spell, [...slottedModifiers(state, spell), id]);
  return { ok: true, message: `${modifierDefinition(id).label} added to ${magicAbility(spell as MagicAbility).label} · from the next cast` };
}

export function unslotModifier(state: GameState, spell: MasterySpellId, id: SpellModifierId): Result {
  if (state.pendingRespawn) return { ok: false, message: 'Cannot change spells while defeated' };
  if (!slottedModifiers(state, spell).includes(id)) return { ok: false, message: 'That modifier is not in this spell' };
  setSlots(state, spell, slottedModifiers(state, spell).filter(existing => existing !== id));
  return { ok: true, message: `${modifierDefinition(id).label} taken out of ${magicAbility(spell as MagicAbility).label}` };
}

/** Why a whole combo cannot go into its spell right now, or null (the Grimoire's Use button). */
export function slotComboBlockedReason(state: GameState, spell: MasterySpellId, modifiers: readonly SpellModifierId[]): string | null {
  if (state.pendingRespawn) return 'Cannot change spells while defeated';
  if (!isMagicUnlocked(state, spell as MagicAbility)) return `${magicAbility(spell as MagicAbility).label} is not learned yet`;
  const unknown = modifiers.filter(id => !knowsModifier(state, id));
  if (unknown.length) return `Not learned yet: ${unknown.map(id => modifierDefinition(id).label).join(', ')}`;
  return modifiers.length > modifierSlots(state, spell) ? `Needs level ${levelForSlot(modifiers.length - 1)}` : null;
}

/** Swap a spell's slots for a combo from the Grimoire. Anywhere, like any other change. */
export function slotCombo(state: GameState, spell: MasterySpellId, modifiers: readonly SpellModifierId[]): Result {
  const blocked = slotComboBlockedReason(state, spell, modifiers);
  if (blocked) return { ok: false, message: blocked };
  setSlots(state, spell, [...modifiers]);
  return { ok: true, message: `${magicAbility(spell as MagicAbility).label}: ${modifiers.map(id => modifierDefinition(id).label).join(', ') || 'no modifiers'} · from the next cast` };
}

/** Whether a spell has this modifier slotted (glyph rules read this). */
export function hasModifier(state: GameState, spell: string, id: SpellModifierId): boolean {
  return isMasterySpell(spell) && slottedModifiers(state, spell).includes(id);
}

/**
 * Slots past the spell's level (an Admin reset, say) stay set but do
 * nothing: only the first slotted modifiers act.
 */
export function activeModifiers(state: GameState, spell: MasterySpellId): readonly SpellModifierId[] {
  return slottedModifiers(state, spell).slice(0, modifierSlots(state, spell));
}
