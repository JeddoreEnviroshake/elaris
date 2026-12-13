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
  readonly summary: string;
  readonly cost: ResourceAmounts;
  /** Spells the glyph does something for; the spellbook offers it only there. */
  readonly fits: readonly MasterySpellId[];
}

const DAMAGE_SPELLS: readonly MasterySpellId[] = ['lightning', 'chain-lightning', 'fireball', 'flame-nova', 'meteor'];

export const GLYPHS: Readonly<Record<GlyphId, GlyphDefinition>> = {
  siphon: {
    id: 'siphon', label: 'Siphon', summary: '+2 MP back for every enemy the spell defeats',
    cost: { 'arcane-dust': 3, 'mistmoth-scale': 1 }, fits: DAMAGE_SPELLS,
  },
  ward: {
    id: 'ward', label: 'Ward', summary: 'Casting shields you for half a second · at most once every 3 seconds',
    cost: { 'arcane-dust': 2, 'craghopper-shell': 2 }, fits: ['chain-lightning', 'flame-nova', 'meteor'],
  },
  blood: {
    id: 'blood', label: 'Blood', summary: 'Short of MP, pay the rest in HP at 2 HP each · never below 1 HP',
    cost: { 'arcane-dust': 2, 'boar-tusk': 2 }, fits: ['lightning', 'chain-lightning', 'flame-nova', 'meteor', 'shield'],
  },
  quiet: {
    id: 'quiet', label: 'Quiet', summary: 'Hits never anger wild creatures',
    cost: { 'arcane-dust': 2, 'snarlfox-pelt': 2 }, fits: DAMAGE_SPELLS,
  },
  reach: {
    id: 'reach', label: 'Reach', summary: '25% more range',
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
  return isSpellScrollId(id) || isGlyphRecipeId(id);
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
  /** The glyph this colour echoes. */
  readonly echo: GlyphId;
  readonly echoSummary: string;
}
export const SIGNATURE_TINTS: Readonly<Record<SignatureTintId, SignatureTint>> = {
  verdant: { id: 'verdant', label: 'Verdant', color: 0x7ee07a, unlock: 'Defeat the Earth Temple guardian',
    echo: 'ward', echoSummary: 'Echo of Ward: casting shields you for a fifth of a second · at most once every 6 seconds' },
  ember: { id: 'ember', label: 'Ember', color: 0xff5a1f, unlock: 'Defeat the Fire Temple guardian',
    echo: 'blood', echoSummary: 'Echo of Blood: up to 2 MP short, pay the rest at 3 HP each' },
  frost: { id: 'frost', label: 'Frost', color: 0x8fd8ff, unlock: 'Defeat the Water Temple guardian',
    echo: 'quiet', echoSummary: 'Echo of Quiet: hits don\'t anger wild creatures more than 4 tiles away' },
  storm: { id: 'storm', label: 'Storm', color: 0xc9a6ff, unlock: 'Defeat the Air Temple guardian',
    echo: 'reach', echoSummary: 'Echo of Reach: 10% more range' },
  gilded: { id: 'gilded', label: 'Gilded', color: 0xffd24a, unlock: 'Bring any spell to Rank III',
    echo: 'siphon', echoSummary: 'Echo of Siphon: +1 MP back for every enemy the spell defeats' },
};
export const SIGNATURE_TINT_IDS = Object.keys(SIGNATURE_TINTS) as SignatureTintId[];
export function isSignatureTintId(id: string): id is SignatureTintId {
  return Object.prototype.hasOwnProperty.call(SIGNATURE_TINTS, id);
}
/** A spell's custom name: letters, digits, spaces, apostrophes and hyphens, 1–20 characters. */
export const SPELL_NAME_MAX = 20;
export const SPELL_NAME_PATTERN = /^[A-Za-z0-9' -]{1,20}$/;
