/**
 * Spell mastery and paths (magic-and-tools-plan.md, "Spell upgrades").
 *
 * A spell ranks up from use: hits on real enemies for damage spells, casts in
 * combat for Shield, seconds aloft for Levitation. A rank is not power. It is a
 * choice: at Rank II and Rank III the player picks one path, at a workbench,
 * and the pick changes how the spell behaves. Every pick is a trade-off.
 *
 * Paths are data. `applySpellPaths` (simulation/spellMastery.ts) folds the
 * chosen mods into the spell's published balance, so every caster, the rune
 * bar and the spellbook read the same numbers. All maths is integer: basis
 * points for scales, whole pixels, ticks and HP for additions.
 *
 * Fireball's paths never lower its damage per MP: the Fire Temple is tuned to
 * crack the Colossus core with Fireballs at 40 max MP.
 */

/** Spell ids, spelled out here so content never imports the simulation. */
export type MasterySpellId =
  | 'lightning' | 'chain-lightning' | 'fireball' | 'flame-nova' | 'meteor' | 'levitation' | 'shield';

/** Every number a path may move. Scales are basis points (10,000 = unchanged). */
export interface SpellPathMods {
  readonly manaCostAdd?: number;
  readonly manaCostBps?: number;
  readonly cooldownBps?: number;
  readonly rangeBps?: number;
  readonly radiusBps?: number;
  /** Scales base damage and the Magic bonus together. */
  readonly damageBps?: number;
  readonly baseDamageAdd?: number;
  readonly maxTargetsAdd?: number;
  readonly maxTargetsSet?: number;
  readonly hopFalloffSet?: number;
  readonly delayBps?: number;
  readonly burnDamageBps?: number;
  readonly burnPulsesBps?: number;
  readonly burnOff?: boolean;
  readonly stunBps?: number;
  readonly stunSet?: number;
  readonly speedBps?: number;
  readonly damagePerManaBps?: number;
  readonly durationBps?: number;
  readonly durationAdd?: number;
  readonly liftAdd?: number;
  readonly liftBps?: number;
  readonly manaPerSecondAdd?: number;
  /** Meteor: how many meteors one cast calls down, scattered around the aim. */
  readonly meteorCount?: number;
  /** Flame Nova: HP back per enemy the burst touches. */
  readonly healPerHit?: number;
  /** Shield: HP back the moment it is raised. */
  readonly healOnCast?: number;
}

export interface SpellPathOption {
  readonly id: string;
  readonly label: string;
  /** One line, trade-off first: what you gain · what it costs. */
  readonly summary: string;
  readonly mods: SpellPathMods;
}

export interface SpellMasteryDefinition {
  readonly spell: MasterySpellId;
  /** What earned a use, before spells had XP. */
  readonly useLabel: string;
  /** Uses that made Rank II and Rank III; only save migrations read it now (content/spellLevels.ts). */
  readonly rankUses: readonly [number, number];
  /** Choices at Rank II, then Rank III. */
  readonly ranks: readonly [readonly SpellPathOption[], readonly SpellPathOption[]];
}

/** Ranks are I, II and III; Rank I is the spell as learned. */
export const SPELL_MAX_RANK = 3;
export const RANK_NUMERALS: readonly string[] = ['I', 'II', 'III'];

export const SPELL_MASTERY: Readonly<Record<MasterySpellId, SpellMasteryDefinition>> = {
  lightning: {
    spell: 'lightning', useLabel: 'enemy hits', rankUses: [40, 150],
    ranks: [[
      { id: 'rapid', label: 'Rapid', summary: '30% faster casting · 20% less damage', mods: { cooldownBps: 7_000, damageBps: 8_000 } },
      { id: 'heavy', label: 'Heavy', summary: '40% more damage · 40% slower casting', mods: { damageBps: 14_000, cooldownBps: 14_000 } },
    ], [
      { id: 'thrifty', label: 'Thrifty', summary: '1 MP cheaper · 20% shorter reach', mods: { manaCostAdd: -1, rangeBps: 8_000 } },
      { id: 'far-reaching', label: 'Far-reaching', summary: '50% longer reach · 1 MP dearer', mods: { rangeBps: 15_000, manaCostAdd: 1 } },
    ]],
  },
  'chain-lightning': {
    spell: 'chain-lightning', useLabel: 'enemy hits', rankUses: [40, 150],
    ranks: [[
      { id: 'forked', label: 'Forked', summary: 'Arcs to 2 more enemies · each hop loses 40%', mods: { maxTargetsAdd: 2, hopFalloffSet: 6_000 } },
      { id: 'focused', label: 'Focused', summary: 'Grows 30% stronger each hop · only 2 enemies', mods: { maxTargetsSet: 2, hopFalloffSet: 13_000 } },
    ], [
      { id: 'static', label: 'Static', summary: 'Stuns twice as long · 2 less damage', mods: { stunBps: 20_000, baseDamageAdd: -2 } },
      { id: 'surge', label: 'Surge', summary: '4 more damage · no stun, 2 MP dearer', mods: { baseDamageAdd: 4, stunSet: 0, manaCostAdd: 2 } },
    ]],
  },
  fireball: {
    spell: 'fireball', useLabel: 'enemy hits', rankUses: [20, 75],
    ranks: [[
      { id: 'swift', label: 'Swift', summary: 'Flies 50% faster · same reach', mods: { speedBps: 15_000 } },
      { id: 'long', label: 'Long', summary: 'Reaches 50% farther · same speed', mods: { rangeBps: 15_000 } },
    ], [
      { id: 'volatile', label: 'Volatile', summary: '20% more damage per MP · 50% longer recovery', mods: { damagePerManaBps: 12_000, cooldownBps: 15_000 } },
      { id: 'ready', label: 'Ready', summary: 'Recovers twice as fast · same damage', mods: { cooldownBps: 5_000 } },
    ]],
  },
  'flame-nova': {
    spell: 'flame-nova', useLabel: 'enemy hits', rankUses: [40, 150],
    ranks: [[
      { id: 'wide', label: 'Wide', summary: '50% wider ring · 30% less damage', mods: { radiusBps: 15_000, damageBps: 7_000 } },
      { id: 'inferno', label: 'Inferno', summary: 'Burns twice as hot · 25% smaller ring', mods: { burnDamageBps: 20_000, radiusBps: 7_500 } },
    ], [
      { id: 'phoenix', label: 'Phoenix', summary: 'Heals you 2 HP per enemy hit · same cost', mods: { healPerHit: 2 } },
      { id: 'quickfire', label: 'Quickfire', summary: 'Ready twice as often · 4 MP dearer', mods: { cooldownBps: 5_000, manaCostAdd: 4 } },
    ]],
  },
  meteor: {
    spell: 'meteor', useLabel: 'enemy hits', rankUses: [40, 150],
    ranks: [[
      { id: 'shower', label: 'Shower', summary: 'Three smaller meteors scattered round the aim · 45% damage each', mods: { meteorCount: 3, damageBps: 4_500, radiusBps: 7_000 } },
      { id: 'cataclysm', label: 'Cataclysm', summary: '50% bigger, 25% harder · lands 50% later, 5 MP dearer', mods: { radiusBps: 15_000, damageBps: 12_500, delayBps: 15_000, manaCostAdd: 5 } },
      { id: 'swift', label: 'Swift', summary: 'Lands in half the time · 25% smaller', mods: { delayBps: 5_000, radiusBps: 7_500 } },
    ], [
      { id: 'molten', label: 'Molten', summary: 'Burns twice as long · same impact', mods: { burnPulsesBps: 20_000 } },
      { id: 'impact', label: 'Impact', summary: 'Stuns what it hits · no burning', mods: { burnOff: true, stunSet: 45 } },
    ]],
  },
  levitation: {
    spell: 'levitation', useLabel: 'seconds aloft', rankUses: [60, 240],
    ranks: [[
      { id: 'light', label: 'Light', summary: '2 MP/sec cheaper · same height', mods: { manaPerSecondAdd: -2 } },
      { id: 'high', label: 'High', summary: 'Floats 35% higher · same cost', mods: { liftBps: 13_500 } },
    ], [
      { id: 'nimble', label: 'Nimble', summary: 'Take off and land again at once · same cost', mods: { cooldownBps: 2_000 } },
      { id: 'soar', label: 'Soar', summary: 'Another half block higher · 1 MP/sec dearer', mods: { liftAdd: 500, manaPerSecondAdd: 1 } },
    ]],
  },
  shield: {
    spell: 'shield', useLabel: 'casts in combat', rankUses: [15, 50],
    ranks: [[
      { id: 'lasting', label: 'Lasting', summary: 'Lasts 60% longer · 5 MP dearer', mods: { durationBps: 16_000, manaCostAdd: 5 } },
      { id: 'light', label: 'Light', summary: '40% cheaper · 30% shorter', mods: { manaCostBps: 6_000, durationBps: 7_000 } },
    ], [
      { id: 'mending', label: 'Mending', summary: 'Heals 10 HP when raised · same cost', mods: { healOnCast: 10 } },
      { id: 'steadfast', label: 'Steadfast', summary: '2 more seconds · 3 MP dearer', mods: { durationAdd: 120, manaCostAdd: 3 } },
    ]],
  },
};

export const MASTERY_SPELL_IDS = Object.keys(SPELL_MASTERY) as MasterySpellId[];

export function isMasterySpell(id: string): id is MasterySpellId {
  return Object.prototype.hasOwnProperty.call(SPELL_MASTERY, id);
}

/** Meteor Shower scatters its meteors evenly round the aim, this many tiles out. */
export const METEOR_SHOWER_SPREAD_TILES = 1;
