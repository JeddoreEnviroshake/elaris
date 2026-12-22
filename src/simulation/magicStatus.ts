import type { EditableSpellBalance, GameState } from './state';
import { createDefaultSpellBalance } from '../content/spells';
import { survivalSchedule } from './survivalCycle';
import { applyBoltPaths, applySpellPaths, grantSpellXp, spellLevelBalance } from './spellMastery';
import { GALE, SPELL_SCROLL_FOR } from '../content/spells';
import { knowsModifier, learnModifier, slotModifier } from './spellModifierSlots';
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
/** Runes on the bar at once; the rest wait in the spellbook. */
export const MAGIC_LOADOUT_SLOTS = 4;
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
/** The rune bar: earned spells the player chose to carry, at most four. */
export function equippedMagic(state: GameState): readonly MagicAbility[] {
  return (state.equippedMagic ?? []).filter(id => isMagicUnlocked(state, id)).slice(0, MAGIC_LOADOUT_SLOTS);
}
export function isMagicEquipped(state: GameState, ability: MagicAbility): boolean {
  return equippedMagic(state).includes(ability);
}
/** Prefer an earned rune; the Bolt placeholder stays locked when no runes are earned. */
export function selectedMagic(state: GameState): MagicAbility {
  const selected = state.selectedMagic ?? 'lightning';
  return isMagicUnlocked(state, selected) ? selected : equippedMagic(state)[0] ?? state.unlockedMagic?.[0] ?? 'lightning';
}
/** The rune a 6–9 key press means: keys count loadout slots, in bar order. */
export function magicForRuneKey(state: GameState, keyIndex: number): MagicAbility | null {
  return equippedMagic(state)[keyIndex] ?? null;
}
export function runeKeyForMagic(state: GameState, ability: MagicAbility): number | null {
  const index = equippedMagic(state).indexOf(ability);
  return index < 0 ? null : index;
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
  // Choosing a rune puts a drawn wand away.
  state.drawnWandId = null;
  return { ok: true, message: `${magicAbility(ability).label} selected` };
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

/** Put an earned spell on the bar; slot defaults to the first free one. */
export function equipMagic(state: GameState, ability: MagicAbility, slot?: number): { ok: boolean; message: string } {
  if (!isMagicUnlocked(state, ability)) return { ok: false, message: `${magicAbility(ability).label} has not been earned yet` };
  const locked = loadoutLockedReason(state);
  if (locked) return { ok: false, message: locked };
  const loadout = [...equippedMagic(state)];
  if (loadout.includes(ability)) {
    if (slot === undefined) return { ok: true, message: `${magicAbility(ability).label} is already on the bar` };
    loadout.splice(loadout.indexOf(ability), 1);
  }
  const target = slot === undefined ? loadout.length : Math.max(0, Math.min(MAGIC_LOADOUT_SLOTS - 1, Math.floor(slot)));
  if (slot === undefined && loadout.length >= MAGIC_LOADOUT_SLOTS) return { ok: false, message: 'The rune bar is full · remove a spell first' };
  if (target < loadout.length) loadout[target] = ability; else loadout.push(ability);
  state.equippedMagic = loadout.slice(0, MAGIC_LOADOUT_SLOTS);
  if (!isMagicEquipped(state, selectedMagic(state))) state.selectedMagic = ability;
  return { ok: true, message: `${magicAbility(ability).label} added to the rune bar` };
}

export function unequipMagic(state: GameState, ability: MagicAbility): { ok: boolean; message: string } {
  const locked = loadoutLockedReason(state);
  if (locked) return { ok: false, message: locked };
  if (!isMagicEquipped(state, ability)) return { ok: false, message: `${magicAbility(ability).label} is not on the bar` };
  state.equippedMagic = equippedMagic(state).filter(id => id !== ability);
  if (state.selectedMagic === ability) state.selectedMagic = state.equippedMagic[0] ?? ability;
  return { ok: true, message: `${magicAbility(ability).label} returned to the spellbook` };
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
  const loadout = equippedMagic(state);
  if (loadout.length < MAGIC_LOADOUT_SLOTS) state.equippedMagic = [...loadout, ability];
  return true;
}
/**
 * Chain Lightning is retired as a spell of its own (spell-modifiers-plan.md):
 * every way of learning it (Vaela, its scroll, an Admin grant) teaches Bolt
 * plus the Chain and Storm modifiers and slots them into Bolt where there is
 * room, so it plays as it did. Returns whether anything new was learned.
 */
function teachChainLightning(state: GameState): boolean {
  const scroll = SPELL_SCROLL_FOR['chain-lightning'];
  if (scroll && !state.unlockedItemIds.includes(scroll)) state.unlockedItemIds.push(scroll);
  const bolt = unlockMagic(state, 'lightning');
  const chain = learnModifier(state, 'chain'), storm = learnModifier(state, 'storm');
  if (chain) slotModifier(state, 'lightning', 'chain');
  if (storm) slotModifier(state, 'lightning', 'storm');
  return bolt || chain || storm;
}
/** Whether a spell's teaching is already known; Chain Lightning lives on as Bolt's Chain and Storm. */
export function spellTaught(state: GameState, ability: MagicAbility): boolean {
  return ability === 'chain-lightning' ? knowsModifier(state, 'chain') && knowsModifier(state, 'storm') : isMagicUnlocked(state, ability);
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
    if (Math.floor(state.tick / 60) !== Math.floor((state.tick - payment.ticks) / 60)) grantSpellXp(state, 'levitation', spellLevelBalance(state).xpPerSecondAloft);
    state.levitationPaidUntilTick = state.tick + payment.ticks;
  }
  return true;
}
