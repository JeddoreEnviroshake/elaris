import { isModifierPageId } from './modifierPages';
import type { ResourceAmounts } from './buildingParts';
import { isSpellScrollId } from './spells';
import type { MasterySpellId } from './spellPaths';

/**
 * Glyphs and spell signatures (magic-and-tools-plan.md, Phase 3b).
 *
 * A glyph is a small rule socketed into a spell. Its recipe is found paper
 * (carried like a blueprint, registered at a Workbench); the glyph itself is
 * crafted at a Workbench from salvage and trophies and kept in a glyph stash,
 * not the bag. A spell opens one glyph slot per rank-up: none at Rank I, one at
 * Rank II, two at Rank III. Glyphs can be swapped at a Workbench out of combat.
 */
export type GlyphId = 'siphon' | 'ward' | 'blood' | 'quiet' | 'reach';
export type GlyphRecipeId = `${GlyphId}-glyph`;

export interface GlyphDefinition {
  readonly id: GlyphId;
  readonly label: string;
  /** Shipped cost; the live one is `gameBalance.glyphs[id].cost`. Its text is `glyphSummary`. */
  readonly cost: ResourceAmounts;
  /** Spells the glyph does something for; the spellbook offers it only there. */
  readonly fits: readonly MasterySpellId[];
}

const DAMAGE_SPELLS: readonly MasterySpellId[] = ['lightning', 'chain-lightning', 'fireball', 'flame-nova', 'meteor'];

export const GLYPHS: Readonly<Record<GlyphId, GlyphDefinition>> = {
  siphon: {
    id: 'siphon', label: 'Siphon',
    cost: { 'arcane-dust': 3, 'mistmoth-scale': 1 }, fits: DAMAGE_SPELLS,
  },
  ward: {
    id: 'ward', label: 'Ward',
    cost: { 'arcane-dust': 2, 'craghopper-shell': 2 }, fits: ['chain-lightning', 'flame-nova', 'meteor'],
  },
  blood: {
    id: 'blood', label: 'Blood',
    cost: { 'arcane-dust': 2, 'boar-tusk': 2 }, fits: ['lightning', 'chain-lightning', 'flame-nova', 'meteor', 'shield'],
  },
  quiet: {
    id: 'quiet', label: 'Quiet',
    cost: { 'arcane-dust': 2, 'snarlfox-pelt': 2 }, fits: DAMAGE_SPELLS,
  },
  reach: {
    id: 'reach', label: 'Reach',
    cost: { 'arcane-dust': 2, lens: 1, 'quillfinch-quill': 1 }, fits: ['lightning', 'chain-lightning', 'fireball', 'meteor'],
  },
};

export const GLYPH_IDS = Object.keys(GLYPHS) as GlyphId[];
export const GLYPH_RECIPE_IDS: readonly GlyphRecipeId[] = GLYPH_IDS.map(id => `${id}-glyph` as GlyphRecipeId);
/** Most of one glyph the stash holds. */
export const GLYPH_STASH_CAP = 9;
export const WARD_SHIELD_TICKS = 30;
export const WARD_REARM_TICKS = 180;
export const SIPHON_MANA_PER_DEFEAT = 2;
export const BLOOD_HP_PER_MP = 2;
export const REACH_RANGE_BPS = 12_500;
/** Coins to re-attune a spell, per path it has picked. */
export const REATTUNE_COINS_PER_PATH = 30;

/*
 * Echoes: every signature colour carries a small version of one glyph. A
 * socketed glyph of the same kind replaces its echo; they never stack.
 */
export const ECHO_WARD_SHIELD_TICKS = 12;
export const ECHO_WARD_REARM_TICKS = 360;
export const ECHO_SIPHON_MANA_PER_DEFEAT = 1;
export const ECHO_BLOOD_HP_PER_MP = 3;
/** The most MP a Blood echo will cover; a bigger shortfall still fails the cast. */
export const ECHO_BLOOD_MAX_MP = 2;
export const ECHO_REACH_RANGE_BPS = 11_000;
/** A Quiet echo leaves calm creatures alone only when they are farther than this. */
export const ECHO_QUIET_MIN_TILES = 4;
/** Spells each echo can act on: what a cast or a hit of that spell can do. */
export const ECHO_FITS: Readonly<Record<GlyphId, readonly MasterySpellId[]>> = {
  siphon: DAMAGE_SPELLS,
  ward: ['lightning', 'chain-lightning', 'fireball', 'flame-nova', 'meteor', 'shield', 'levitation'],
  blood: ['lightning', 'chain-lightning', 'flame-nova', 'meteor', 'shield'],
  quiet: DAMAGE_SPELLS,
  reach: ['lightning', 'chain-lightning', 'fireball', 'meteor'],
};

/*
 * Live glyph tuning (Admin → Global Values → Glyphs). The constants above are
 * the shipped defaults; the simulation and the spellbook read this record, so
 * every number a glyph or its echo uses, and each glyph's cost, can be tuned
 * and published without a deploy. What a glyph does, and which spells it fits,
 * stays in code.
 */
export interface GlyphBalance {
  siphon: { cost: Record<string, number>; manaPerDefeat: number; echoManaPerDefeat: number };
  ward: { cost: Record<string, number>; shieldTicks: number; rearmTicks: number; echoShieldTicks: number; echoRearmTicks: number };
  blood: { cost: Record<string, number>; hpPerMp: number; echoHpPerMp: number; echoMaxMp: number };
  quiet: { cost: Record<string, number>; echoMinTiles: number };
  reach: { cost: Record<string, number>; rangeBps: number; echoRangeBps: number };
}
export function createDefaultGlyphBalance(): GlyphBalance {
  const cost = (glyph: GlyphId) => ({ ...GLYPHS[glyph].cost }) as Record<string, number>;
  return {
    siphon: { cost: cost('siphon'), manaPerDefeat: SIPHON_MANA_PER_DEFEAT, echoManaPerDefeat: ECHO_SIPHON_MANA_PER_DEFEAT },
    ward: { cost: cost('ward'), shieldTicks: WARD_SHIELD_TICKS, rearmTicks: WARD_REARM_TICKS, echoShieldTicks: ECHO_WARD_SHIELD_TICKS, echoRearmTicks: ECHO_WARD_REARM_TICKS },
    blood: { cost: cost('blood'), hpPerMp: BLOOD_HP_PER_MP, echoHpPerMp: ECHO_BLOOD_HP_PER_MP, echoMaxMp: ECHO_BLOOD_MAX_MP },
    quiet: { cost: cost('quiet'), echoMinTiles: ECHO_QUIET_MIN_TILES },
    reach: { cost: cost('reach'), rangeBps: REACH_RANGE_BPS, echoRangeBps: ECHO_REACH_RANGE_BPS },
  };
}
/** Ticks as the player reads them: "0.5 s", "3 s". */
function glyphSeconds(ticks: number): string {
  return `${Math.round(ticks / 6) / 10} s`;
}
function morePercent(bps: number): string {
  const percent = Math.round((bps - 10_000) / 10) / 10;
  return percent >= 0 ? `${percent}% more range` : `${-percent}% less range`;
}
/** A glyph's rule with its live numbers. */
export function glyphSummary(balance: GlyphBalance, glyph: GlyphId): string {
  switch (glyph) {
    case 'siphon': return `+${balance.siphon.manaPerDefeat} MP back for every enemy the spell defeats`;
    case 'ward': return `Casting shields you for ${glyphSeconds(balance.ward.shieldTicks)} · at most once every ${glyphSeconds(balance.ward.rearmTicks)}`;
    case 'blood': return `Short of MP, pay the rest in HP at ${balance.blood.hpPerMp} HP each · never below 1 HP`;
    case 'quiet': return 'Hits never anger wild creatures';
    case 'reach': return morePercent(balance.reach.rangeBps);
  }
}
/** A signature colour's echo with its live numbers. */
export function echoSummary(balance: GlyphBalance, glyph: GlyphId): string {
  switch (glyph) {
    case 'siphon': return `Echo of Siphon: +${balance.siphon.echoManaPerDefeat} MP back for every enemy the spell defeats`;
    case 'ward': return `Echo of Ward: casting shields you for ${glyphSeconds(balance.ward.echoShieldTicks)} · at most once every ${glyphSeconds(balance.ward.echoRearmTicks)}`;
    case 'blood': return `Echo of Blood: up to ${balance.blood.echoMaxMp} MP short, pay the rest at ${balance.blood.echoHpPerMp} HP each`;
    case 'quiet': return `Echo of Quiet: hits don't anger wild creatures more than ${balance.quiet.echoMinTiles} tiles away`;
    case 'reach': return `Echo of Reach: ${morePercent(balance.reach.echoRangeBps)}`;
  }
}

export function isGlyphId(id: string): id is GlyphId {
  return Object.prototype.hasOwnProperty.call(GLYPHS, id);
}
export function isGlyphRecipeId(id: string): id is GlyphRecipeId {
  return id.endsWith('-glyph') && isGlyphId(id.slice(0, -'-glyph'.length));
}
export function glyphForRecipe(id: GlyphRecipeId): GlyphId {
  return id.slice(0, -'-glyph'.length) as GlyphId;
}
/**
 * Magic paper (spell scrolls and glyph recipes) is found, never drafted, sold,
 * fetched by an expedition or handed out by a fallback pool.
 */
export function isFoundOnlyMagicPaper(id: string): boolean {
  return isSpellScrollId(id) || isGlyphRecipeId(id) || isModifierPageId(id);
}

/**
 * Spell signatures: a colour for the spell (projectile, rings, arcs, shield
 * shell, hover glow), unlocked by deeds. Each colour also carries the echo of
 * one glyph.
 */
export type SignatureTintId = 'verdant' | 'ember' | 'frost' | 'storm' | 'gilded';
export interface SignatureTint {
  readonly id: SignatureTintId;
  readonly label: string;
  readonly color: number;
  /** Shown while locked. */
  readonly unlock: string;
  /** The glyph this colour echoes; its text is `echoSummary(balance, echo)`. */
  readonly echo: GlyphId;
}
export const SIGNATURE_TINTS: Readonly<Record<SignatureTintId, SignatureTint>> = {
  verdant: { id: 'verdant', label: 'Verdant', color: 0x7ee07a, unlock: 'Defeat the Earth Temple guardian',
    echo: 'ward' },
  ember: { id: 'ember', label: 'Ember', color: 0xff5a1f, unlock: 'Defeat the Fire Temple guardian',
    echo: 'blood' },
  frost: { id: 'frost', label: 'Frost', color: 0x8fd8ff, unlock: 'Defeat the Water Temple guardian',
    echo: 'quiet' },
  storm: { id: 'storm', label: 'Storm', color: 0xc9a6ff, unlock: 'Defeat the Air Temple guardian',
    echo: 'reach' },
  gilded: { id: 'gilded', label: 'Gilded', color: 0xffd24a, unlock: 'Bring any spell to Rank III',
    echo: 'siphon' },
};
export const SIGNATURE_TINT_IDS = Object.keys(SIGNATURE_TINTS) as SignatureTintId[];
export function isSignatureTintId(id: string): id is SignatureTintId {
  return Object.prototype.hasOwnProperty.call(SIGNATURE_TINTS, id);
}
/** A spell's custom name: letters, digits, spaces, apostrophes and hyphens, 1–20 characters. */
export const SPELL_NAME_MAX = 20;
export const SPELL_NAME_PATTERN = /^[A-Za-z0-9' -]{1,20}$/;
