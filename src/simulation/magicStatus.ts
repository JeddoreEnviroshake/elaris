import type { EditableSpellBalance, GameState } from './state';
import { createDefaultSpellBalance } from '../content/spells';
import { survivalSchedule } from './survivalCycle';
import { applyBoltPaths, applySpellPaths, grantCastXp, spellLevelBalance } from './spellMastery';
import { GALE, SPELL_SCROLL_FOR } from '../content/spells';
import { MAGIC_SLOTS, runeFits } from '../content/runes';
import { activeSlotIndex, castingRunes, fillEmptySlot, knowsRune, learnRune } from './runes';
import { packetManaCost } from './spellPacket';

export type MagicElement = 'arcane' | 'earth' | 'fire' | 'water' | 'air';

export const MAGIC_ABILITIES = [
  { id: 'lightning', label: 'Bolt', icon: '⚡', element: 'arcane', description: 'Bolt · hold to repeat' },
  { id: 'chain-lightning', label: 'Chain Lightning', icon: '🌩', element: 'arcane', description: 'Arcs from the first enemy hit to up to three more nearby · stuns briefly · 6 MP' },
  { id: 'levitation', label: 'Levitation', icon: '🪶', element: 'fire', description: 'Toggle floating about two blocks up · over water, low walls and onto roofs · 5 MP/sec' },
  { id: 'fireball', label: 'Fireball', icon: '🔥', element: 'earth', description: 'Spend all current MP · deal that much damage on impact' },
  { id: 'flame-nova', label: 'Flame Nova', icon: '💥', element: 'fire', description: 'Burst of fire around you · sets nearby enemies burning · 10 MP' },
  { id: 'meteor', label: 'Meteor', icon: '☄', element: 'fire', description: 'Call a meteor where you aim · lands after a second · heavy damage and burning · 15 MP' },
  { id: 'shield', label: 'Shield', icon: '🛡', element: 'water', description: 'Invincible for 5 seconds · 10 MP' },
  { id: 'gale', label: 'Gale', icon: '🌪', element: 'air', description: 'Dash 5 tiles where you aim · through wind walls and vents, over gaps · 15 MP' },
] as const;
export type MagicAbility = typeof MAGIC_ABILITIES[number]['id'];
export const MAGIC_ABILITY_IDS: readonly MagicAbility[] = MAGIC_ABILITIES.map(ability => ability.id);
/** Magic slots on the hotbar; other spells wait in the spellbook. */
export const MAGIC_LOADOUT_SLOTS = MAGIC_SLOTS;
/** Players learn their first spell from Lyra; other runes come from temples. */
export const STARTER_MAGIC: readonly MagicAbility[] = [];
/** Shown on a locked rune; the temple order is Earth → Fire → Water → Air. */
export const MAGIC_UNLOCK_SOURCE: Readonly<Record<MagicAbility, string | null>> = {
  lightning: 'Learned by talking to Lyra', fireball: 'Earned at the Earth Temple', levitation: 'Earned at the Fire Temple', shield: 'Earned at the Water Temple',
  gale: 'Earned at the Air Temple',
  'chain-lightning': 'Taught by Vaela in Sylvaren, or found as a scroll in glitter drifts and site strongboxes',
  'flame-nova': 'Taught by Kael once he is home, or found as a scroll on raiders and in the mountains',
  meteor: 'Found as a scroll on raiders and in glitter drifts',
};
const seconds = (ticks: number): string => `${Math.round(ticks / 6) / 10}`;

/**
 * The rune's one-line description with the numbers it plays at now, read from
 * Admin → Global Values, so a retuned cost or duration never leaves the
 * spellbook and rune bar quoting the shipped value.
 */
export function magicDescription(state: GameState, id: MagicAbility): string {
  const spells = spellBalance(state);
  switch (id) {
    case 'lightning': return `Bolt · hold to repeat · ${packetManaCost(state, 'lightning')} MP`;
    case 'fireball': {
      const perMana = spells.fireball.damagePerManaBps * spells.fireball.enemyDamageBps / 100_000_000;
      return `Spend all current MP · deal ${perMana === 1 ? 'that much' : `${perMana}× that much`} damage to an enemy, plus gear and staff`;
    }
    case 'levitation': {
      const blocks = spells.levitation.liftMilliblocks / 1000;
      const cost = spells.levitation.manaPerSecond > 0 ? `${spells.levitation.manaPerSecond} MP/sec` : 'free';
      return `Toggle floating ${blocks} block${blocks === 1 ? '' : 's'} up · over water, low walls and onto roofs · ${cost}`;
    }
    case 'shield': return `Invincible for ${seconds(spells.shield.durationTicks)} seconds · ${spells.shield.manaCost} MP`;
    case 'gale': return `Dash ${GALE.distancePx / 16} tiles where you aim · through wind walls and vents, over gaps · ${GALE.manaCost} MP`;
    case 'chain-lightning': {
      const spell = spells.area['chain-lightning'];
      const hops = Math.max(0, spell.maxTargets - 1);
      return `Arcs from the first enemy hit to up to ${hops} more nearby${spell.stunTicks > 0 ? ' · stuns briefly' : ''} · ${packetManaCost(state, 'chain-lightning')} MP`;
    }
    case 'flame-nova': {
      const spell = spells.area['flame-nova'];
      return `Burst of fire around you${spell.burnDamage > 0 && spell.burnPulses > 0 ? ' · sets nearby enemies burning' : ''} · ${packetManaCost(state, 'flame-nova')} MP`;
    }
    case 'meteor': {
      const spell = spells.area.meteor;
      const burn = spell.burnDamage > 0 && spell.burnPulses > 0 ? ' and burning' : '';
      return `Call a meteor where you aim · lands after ${seconds(spell.delayTicks)}s · heavy damage${burn} · ${packetManaCost(state, 'meteor')} MP`;
    }
  }
}

export function magicAbility(id: MagicAbility): typeof MAGIC_ABILITIES[number] {
  return MAGIC_ABILITIES.find(entry => entry.id === id)!;
}
export function isMagicUnlocked(state: GameState, ability: MagicAbility): boolean {
  return (state.unlockedMagic ?? STARTER_MAGIC).includes(ability);
}
/** The different spells on the magic bar, in slot order. */
export function equippedMagic(state: GameState): readonly MagicAbility[] {
  return [...new Set(state.magicSlots.flatMap(slot => slot && isMagicUnlocked(state, slot.spell) ? [slot.spell] : []))];
}
export function isMagicEquipped(state: GameState, ability: MagicAbility): boolean {
  return equippedMagic(state).includes(ability);
}
/** Prefer an earned rune; the Bolt placeholder stays locked when no runes are earned. */
export function selectedMagic(state: GameState): MagicAbility {
  const selected = state.selectedMagic ?? 'lightning';
  return isMagicUnlocked(state, selected) ? selected : equippedMagic(state)[0] ?? state.unlockedMagic?.[0] ?? 'lightning';
}
/** The wand in hand, or null (wands.ts). */
export function drawnWand(state: GameState): import('../content/wands').SpellWand | null {
  return state.drawnWandId === null ? null : state.wands.find(wand => wand.id === state.drawnWandId) ?? null;
}
/** What the magic button casts now: the drawn wand's spell, else the selected rune. */
export function castingMagic(state: GameState): MagicAbility {
  return drawnWand(state)?.spell ?? selectedMagic(state);
}
export function selectMagic(state: GameState, ability: MagicAbility): { ok: boolean; message: string } {
  if (!isMagicUnlocked(state, ability)) {
    return { ok: false, message: `${magicAbility(ability).label} is locked · ${MAGIC_UNLOCK_SOURCE[ability] ?? 'not yet earned'}` };
  }
  state.selectedMagic = ability;
  const slot = state.magicSlots.findIndex(entry => entry?.spell === ability);
  if (slot >= 0) state.selectedMagicSlot = slot;
  // Choosing a spell puts a drawn wand away.
  state.drawnWandId = null;
  return { ok: true, message: `${magicAbility(ability).label} selected` };
}

/** Keys 6-9: take the spell and runes of one slot in hand. */
export function selectMagicSlot(state: GameState, index: number): { ok: boolean; message: string } {
  const slot = state.magicSlots[index];
  if (!slot) return { ok: false, message: `Slot ${index + 6} is empty` };
  const result = selectMagic(state, slot.spell);
  if (result.ok) state.selectedMagicSlot = index;
  return result;
}

/**
 * Why the loadout cannot change right now, or null. Swapping is a choice made
 * before a fight, never a way to carry every spell into one.
 */
export function loadoutLockedReason(state: GameState): string | null {
  if (state.pendingRespawn) return 'Cannot change spells while defeated';
  if (survivalSchedule(state).phase === 'danger') return 'Spells cannot be changed during a danger phase';
  if (inCombat(state)) return 'Spells cannot be changed in combat';
  return null;
}

/** A raider is chasing the player or a wild creature is angry at them. */
export function inCombat(state: GameState): boolean {
  return state.raiders.some(raider => raider.chasingPlayer)
    || state.wildCreatures.some(creature => creature.aggroUntilTick > state.tick);
}

/**
 * Put an earned spell in a slot (the first empty one by default). The same
 * spell may fill several slots, each with its own runes. Runes already there
 * stay if they work on the new spell.
 */
export function equipMagic(state: GameState, ability: MagicAbility, slot?: number): { ok: boolean; message: string } {
  if (!isMagicUnlocked(state, ability)) return { ok: false, message: `${magicAbility(ability).label} has not been earned yet` };
  const locked = loadoutLockedReason(state);
  if (locked) return { ok: false, message: locked };
  const target = slot ?? state.magicSlots.indexOf(null);
  if (target < 0) return { ok: false, message: 'All four slots are full · clear one first' };
  if (!Number.isInteger(target) || target >= MAGIC_LOADOUT_SLOTS) return { ok: false, message: 'There is no such slot' };
  const held = activeSlotIndex(state);
  state.magicSlots[target] = { spell: ability, runes: (state.magicSlots[target]?.runes ?? []).filter(rune => runeFits(rune, ability)) };
  // The slot in hand changed, or nothing was in hand: hold what is there now.
  if (held === target || held < 0) { state.selectedMagic = ability; state.selectedMagicSlot = target; }
  return { ok: true, message: `${magicAbility(ability).label} is in slot ${target + 6}` };
}

/** Empty a slot. Its runes go back to the collection. */
export function clearMagicSlot(state: GameState, index: number): { ok: boolean; message: string } {
  const locked = loadoutLockedReason(state);
  if (locked) return { ok: false, message: locked };
  if (!state.magicSlots[index]) return { ok: false, message: `Slot ${index + 6} is already empty` };
  const held = activeSlotIndex(state) === index;
  state.magicSlots[index] = null;
  if (held) {
    const next = state.magicSlots.findIndex(slot => slot !== null);
    if (next >= 0) { state.selectedMagic = state.magicSlots[next]!.spell; state.selectedMagicSlot = next; }
  }
  return { ok: true, message: `Slot ${index + 6} cleared` };
}

/** Idempotent: a replayed temple reward never duplicates the rune. A free bar slot takes it at once. */
export function unlockMagic(state: GameState, ability: MagicAbility): boolean {
  if (ability === 'chain-lightning') return teachChainLightning(state);
  if (isMagicUnlocked(state, ability)) return false;
  const order = MAGIC_ABILITY_IDS;
  state.unlockedMagic = [...state.unlockedMagic, ability].sort((a, b) => order.indexOf(a) - order.indexOf(b));
  // A spell learned any way marks its scroll as known, so no pool hands over a scroll for it.
  const scroll = SPELL_SCROLL_FOR[ability];
  if (scroll && !state.unlockedItemIds.includes(scroll)) state.unlockedItemIds.push(scroll);
  fillEmptySlot(state, ability);
  return true;
}
/**
 * Chain Lightning is retired as a spell of its own: every way of learning it
 * (Vaela, an old scroll, an Admin grant) teaches Bolt and the Ricochet rune.
 * Returns whether anything new was learned.
 */
function teachChainLightning(state: GameState): boolean {
  const scroll = SPELL_SCROLL_FOR['chain-lightning'];
  if (scroll && !state.unlockedItemIds.includes(scroll)) state.unlockedItemIds.push(scroll);
  const bolt = unlockMagic(state, 'lightning');
  return learnRune(state, 'ricochet') || bolt;
}
/** Whether a spell's teaching is already known; Chain Lightning lives on as the Ricochet rune. */
export function spellTaught(state: GameState, ability: MagicAbility): boolean {
  return ability === 'chain-lightning' ? knowsRune(state, 'ricochet') && isMagicUnlocked(state, 'lightning') : isMagicUnlocked(state, ability);
}
export function isLevitating(state: GameState): boolean {
  return !state.pendingRespawn && (state.levitationPaidUntilTick ?? 0) > state.tick;
}
/** Mid-Gale: the dash carries the player and nothing else moves them. */
export function galeDashing(state: GameState): boolean {
  return !state.pendingRespawn && !!state.galeDash && state.galeDash.untilTick > state.tick;
}
export function magicShieldActive(state: GameState): boolean {
  return !state.pendingRespawn && (state.magicShieldUntilTick ?? 0) > state.tick;
}
/**
 * The spell numbers this player plays at: Admin → Global Values → Spells (or
 * the shipped numbers on a document that predates them) with their chosen
 * mastery paths folded in. Admin edits read `state.gameBalance.spells` raw.
 */
export function spellBalance(state: GameState): EditableSpellBalance {
  return applySpellPaths(state, state.gameBalance.spells ?? defaultSpellBalance());
}
let shippedSpellBalance: EditableSpellBalance | null = null;
function defaultSpellBalance(): EditableSpellBalance {
  return shippedSpellBalance ??= createDefaultSpellBalance();
}
/** Bolt's numbers with its mastery paths folded in. */
export function boltBalance(state: GameState): GameState['gameBalance']['lightning'] {
  return applyBoltPaths(state, state.gameBalance.lightning);
}

/**
 * Levitation prepays one MP per slice of a second, so the accounting stays
 * whole-numbered at 60 Hz: 5 MP/s is one MP every 12 ticks. Free levitation
 * still re-arms once a second, charging nothing.
 */
export function levitationPayment(state: GameState): { mana: number; ticks: number } {
  const perSecond = spellBalance(state).levitation.manaPerSecond;
  return perSecond > 0 ? { mana: 1, ticks: Math.max(1, Math.round(60 / perSecond)) } : { mana: 0, ticks: 60 };
}

export function advanceMagic(state: GameState): boolean {
  if (!state.levitationPaidUntilTick || state.tick < state.levitationPaidUntilTick) return false;
  const payment = levitationPayment(state);
  if (state.pendingRespawn || state.player.mana < payment.mana) state.levitationPaidUntilTick = 0;
  else {
    state.player.mana -= payment.mana;
    // Levitation earns XP by time aloft, once per whole second crossed.
    if (Math.floor(state.tick / 60) !== Math.floor((state.tick - payment.ticks) / 60)) grantCastXp(state, 'levitation', spellLevelBalance(state).xpPerSecondAloft,
      castingRunes(state, 'levitation').map(rune => rune.id));
    state.levitationPaidUntilTick = state.tick + payment.ticks;
  }
  return true;
}
