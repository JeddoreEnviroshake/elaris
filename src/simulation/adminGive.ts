import { gameToolDefinition } from '../config/balance';
import { equipmentDefinition } from '../content/equipment';
import { glyphForRecipe, isGlyphRecipeId } from '../content/glyphs';
import { isModifierPageId, modifierForPage } from '../content/modifierPages';
import { SPELL_LEVEL_XP, SPELL_MAX_LEVEL } from '../content/spellLevels';
import { isSpellModifierId, modifierDefinition, type SpellModifierId } from '../content/spellModifiers';
import { isMasterySpell } from '../content/spellPaths';
import { SPELL_SCROLL_FOR, isSpellScrollId } from '../content/spells';
import type { AdminDraft, AdminUpdateResult } from './admin';
import { BLUEPRINT_ITEM_IDS, knowsBlueprint, learnBlueprint, type BlueprintItemId } from './blueprintKnowledge';
import { spareEquipment } from './equipment';
import { magicAbility, unlockMagic, type MagicAbility } from './magicStatus';
import { grantSpellXp, spellLevel, spellMastery } from './spellMastery';
import { knowsModifier, learnModifier } from './spellModifierSlots';
import type { GameState, ResourceId, ToolDefinitionId } from './state';
import { grantWand } from './wands';
import { dropSpellFromSlots, runeLevel } from './runes';
import { RUNES, RUNE_LEVEL_XP, RUNE_MAX_LEVEL, type RuneId } from '../content/runes';

/**
 * Admin → Give: changes that land on the running game at once, unlike the
 * staged Local Values. Bag limits never refuse a grant, matching Local Values.
 */
export type AdminGrant =
  | { kind: 'item'; id: ResourceId }
  | { kind: 'coins' }
  | { kind: 'tool'; id: ToolDefinitionId }
  | { kind: 'gear'; id: string }
  | { kind: 'blueprint'; id: BlueprintItemId }
  | { kind: 'spell'; id: MagicAbility }
  | { kind: 'spell-level'; id: MagicAbility }
  | { kind: 'rune'; id: RuneId }
  | { kind: 'modifier'; id: SpellModifierId }
  | { kind: 'wand' };

export type AdminGiveMode = 'give' | 'take';

/** The same ceiling the staged number fields use. */
const MAX_AMOUNT = 999_999_999;
/** Tools, gear and wands are separate objects in the save, so one tap adds at most this many. */
export const MAX_OBJECTS_PER_GRANT = 10;

/** Recipes only: scrolls, glyph recipes and modifier pages are given as the magic they teach. */
export const GIVEABLE_BLUEPRINT_IDS: readonly BlueprintItemId[] = BLUEPRINT_ITEM_IDS
  .filter(id => !isSpellScrollId(id) && !isGlyphRecipeId(id) && !isModifierPageId(id));

/** How many the player has. Known things count 1; a spell level counts its level. */
export function adminHeld(state: GameState, grant: AdminGrant): number {
  switch (grant.kind) {
    case 'item': return state.inventory[grant.id];
    case 'coins': return state.coins;
    case 'tool': return state.tools.filter(tool => tool.definitionId === grant.id).length;
    case 'gear': return state.equipment.filter(item => item.definitionId === grant.id).length;
    case 'blueprint': return Number(knowsBlueprint(state, grant.id));
    case 'spell': return Number(state.unlockedMagic.includes(grant.id));
    case 'spell-level': return state.unlockedMagic.includes(grant.id) ? spellLevel(state, grant.id) : 0;
    case 'rune': return runeLevel(state, grant.id);
    case 'modifier': return Number(knowsModifier(state, grant.id));
    case 'wand': return state.wands.length;
  }
}

const ok = (message: string): AdminUpdateResult => ({ ok: true, message });
const no = (message: string): AdminUpdateResult => ({ ok: false, message });

export function applyAdminGrant(state: GameState, grant: AdminGrant, amount = 1, mode: AdminGiveMode = 'give'): AdminUpdateResult {
  if (!Number.isSafeInteger(amount) || amount < 1) return no('Amount must be a positive whole number');
  return mode === 'give' ? give(state, grant, amount) : take(state, grant, amount);
}

function give(state: GameState, grant: AdminGrant, amount: number): AdminUpdateResult {
  const objects = Math.min(amount, MAX_OBJECTS_PER_GRANT);
  switch (grant.kind) {
    case 'item': {
      const before = state.inventory[grant.id];
      state.inventory[grant.id] = Math.max(before, Math.min(MAX_AMOUNT, before + amount));
      return ok(`Gave ${state.inventory[grant.id] - before}`);
    }
    case 'coins': {
      const before = state.coins;
      state.coins = Math.max(before, Math.min(MAX_AMOUNT, before + amount));
      return ok(`Gave ${state.coins - before} coins`);
    }
    case 'tool': {
      const { maxDurability, displayName } = gameToolDefinition(state, grant.id);
      for (let index = 0; index < objects; index += 1) {
        state.tools.push({ instanceId: `tool-${state.nextEntityId}`, definitionId: grant.id,
          durability: maxDurability, maxDurability, powerRank: 0, speedRank: 0, durabilityRank: 0 });
        state.nextEntityId += 1;
      }
      return ok(`Gave ${objects} × ${displayName}`);
    }
    case 'gear': {
      const { name } = equipmentDefinition(grant.id);
      for (let index = 0; index < objects; index += 1) {
        state.equipment.push({ instanceId: `equipment-${state.nextEntityId}`, definitionId: grant.id });
        state.nextEntityId += 1;
      }
      return ok(`Gave ${objects} × ${name}`);
    }
    case 'blueprint': return learnBlueprint(state, grant.id) ? ok('Blueprint learned') : no('Already known');
    case 'spell': return unlockMagic(state, grant.id) ? ok(`Learned ${magicAbility(grant.id).label}`) : no('Already known');
    case 'spell-level': {
      const { label } = magicAbility(grant.id);
      if (!isMasterySpell(grant.id)) return no(`${label} has no levels`);
      if (!state.unlockedMagic.includes(grant.id)) return no(`Learn ${label} first`);
      const level = spellLevel(state, grant.id);
      if (level >= SPELL_MAX_LEVEL) return no(`${label} is already level ${SPELL_MAX_LEVEL}`);
      const next = Math.min(SPELL_MAX_LEVEL, level + amount);
      grantSpellXp(state, grant.id, SPELL_LEVEL_XP[next - 1]! - spellMastery(state, grant.id).xp);
      return ok(`${label} is now level ${next}`);
    }
    case 'rune': {
      const level = runeLevel(state, grant.id), next = Math.min(RUNE_MAX_LEVEL, level + amount);
      if (next === level) return no(`${RUNES[grant.id].label} is already level ${RUNE_MAX_LEVEL}`);
      state.runeBook.learned[grant.id] = RUNE_LEVEL_XP[next - 1]!;
      return ok(`${RUNES[grant.id].label} is now level ${next}`);
    }
    case 'modifier': {
      // File its paper too, so the world stops offering a page for something known.
      const paper = BLUEPRINT_ITEM_IDS.find(id => paperModifier(id) === grant.id);
      if (paper) learnBlueprint(state, paper);
      return learnModifier(state, grant.id) ? ok(`Learned ${modifierDefinition(grant.id).label}`) : no('Already known');
    }
    case 'wand': {
      const found: string[] = [];
      for (let index = 0; index < objects; index += 1) found.push(grantWand(state));
      return ok(`Gave ${found.at(-1)}${found.length > 1 ? ` and ${found.length - 1} more` : ''}`);
    }
  }
}

function take(state: GameState, grant: AdminGrant, amount: number): AdminUpdateResult {
  const held = adminHeld(state, grant);
  if (held === 0) return no(grant.kind === 'blueprint' || grant.kind === 'rune' || grant.kind === 'modifier' || grant.kind === 'spell' ? 'Not known' : 'None to take');
  switch (grant.kind) {
    case 'item': state.inventory[grant.id] -= Math.min(held, amount); return ok(`Took ${Math.min(held, amount)}`);
    case 'coins': state.coins -= Math.min(held, amount); return ok(`Took ${Math.min(held, amount)} coins`);
    case 'tool': {
      const gone = new Set(state.tools.filter(tool => tool.definitionId === grant.id && tool.instanceId !== state.equippedToolId)
        .slice(-amount).map(tool => tool.instanceId));
      if (!gone.size) return no('That one is in your hand. Put it away first');
      state.tools = state.tools.filter(tool => !gone.has(tool.instanceId));
      return ok(`Took ${gone.size}`);
    }
    case 'gear': {
      const gone = new Set(spareEquipment(state).filter(item => item.definitionId === grant.id).slice(-amount).map(item => item.instanceId));
      if (!gone.size) return no('You are wearing that. Take it off first');
      state.equipment = state.equipment.filter(item => !gone.has(item.instanceId));
      return ok(`Took ${gone.size}`);
    }
    case 'blueprint': state.unlockedItemIds = state.unlockedItemIds.filter(id => id !== grant.id); return ok('Blueprint forgotten');
    case 'spell': {
      state.unlockedMagic = state.unlockedMagic.filter(id => id !== grant.id);
      dropSpellFromSlots(state, spell => spell !== grant.id);
      const scroll = SPELL_SCROLL_FOR[grant.id];
      if (scroll) state.unlockedItemIds = state.unlockedItemIds.filter(id => id !== scroll);
      return ok(`Forgot ${magicAbility(grant.id).label}`);
    }
    case 'spell-level': {
      const { label } = magicAbility(grant.id);
      if (!isMasterySpell(grant.id) || held <= 1) return no(`${label} is already level 1`);
      const next = Math.max(1, held - amount);
      state.spellMastery[grant.id] = { ...spellMastery(state, grant.id), xp: SPELL_LEVEL_XP[next - 1]! };
      return ok(`${label} is now level ${next}`);
    }
    case 'rune': {
      const next = held - amount;
      if (next > 0) {
        state.runeBook.learned[grant.id] = RUNE_LEVEL_XP[next - 1]!;
        return ok(`${RUNES[grant.id].label} is now level ${next}`);
      }
      delete state.runeBook.learned[grant.id];
      for (const slot of state.magicSlots) if (slot) slot.runes = slot.runes.filter(id => id !== grant.id);
      return ok(`Forgot ${RUNES[grant.id].label}`);
    }
    case 'modifier': {
      state.learnedModifiers = state.learnedModifiers.filter(id => id !== grant.id);
      state.unlockedItemIds = state.unlockedItemIds.filter(id => paperModifier(id) !== grant.id);
      for (const mastery of Object.values(state.spellMastery)) {
        if (!mastery.modifiers) continue;
        mastery.modifiers = mastery.modifiers.filter(id => id !== grant.id);
        if (!mastery.modifiers.length) delete mastery.modifiers;
      }
      return ok(`Forgot ${modifierDefinition(grant.id).label}`);
    }
    case 'wand': return no('Break wands from the spellbook');
  }
}

function paperModifier(id: string): SpellModifierId | null {
  const modifier = isGlyphRecipeId(id) ? glyphForRecipe(id) : isModifierPageId(id) ? modifierForPage(id) : null;
  return modifier && isSpellModifierId(modifier) ? modifier : null;
}

/** What a staged draft holds that an instant admin action can change. */
export interface DraftFieldsSnapshot {
  player: GameState['player'];
  inventory: GameState['inventory'];
  coins: number;
  items: string[];
  magic: MagicAbility[];
}

export function snapshotDraftFields(state: GameState): DraftFieldsSnapshot {
  return {
    player: structuredClone(state.player), inventory: { ...state.inventory }, coins: state.coins,
    items: state.unlockedItemIds.slice(), magic: state.unlockedMagic.slice(),
  };
}

/**
 * Carry what an instant action changed into a staged draft, so a later push
 * neither undoes it nor loses an edit the draft already held.
 */
export function carryIntoDraft(draft: AdminDraft, before: DraftFieldsSnapshot, state: GameState): void {
  for (const id of Object.keys(state.inventory) as ResourceId[]) {
    const change = state.inventory[id] - before.inventory[id];
    if (change) draft.inventory[id] = Math.max(0, draft.inventory[id] + change);
  }
  draft.coins = Math.max(0, draft.coins + state.coins - before.coins);
  draft.unlockedItemIds = carry(draft.unlockedItemIds, before.items, state.unlockedItemIds);
  draft.unlockedMagic = carry(draft.unlockedMagic, before.magic, state.unlockedMagic);
  const player = draft.player as unknown as Record<string, unknown>;
  const now = state.player as unknown as Record<string, unknown>;
  const was = before.player as unknown as Record<string, unknown>;
  for (const key of new Set([...Object.keys(now), ...Object.keys(was)])) {
    if (JSON.stringify(now[key]) === JSON.stringify(was[key])) continue;
    if (now[key] === undefined) delete player[key];
    else player[key] = structuredClone(now[key]);
  }
}

/**
 * Apply a grant while Local Values holds staged edits. The grant's own change
 * is carried into the draft, so a later push neither undoes it nor loses an edit.
 */
export function applyAdminGrantWithDraft(
  state: GameState, draft: AdminDraft, grant: AdminGrant, amount = 1, mode: AdminGiveMode = 'give',
): AdminUpdateResult {
  const before = snapshotDraftFields(state);
  const result = applyAdminGrant(state, grant, amount, mode);
  carryIntoDraft(draft, before, state);
  return result;
}

function carry<T>(draft: readonly T[], before: readonly T[], after: readonly T[]): T[] {
  const kept = draft.filter(id => !before.includes(id) || after.includes(id));
  return [...new Set([...kept, ...after.filter(id => !before.includes(id))])];
}
