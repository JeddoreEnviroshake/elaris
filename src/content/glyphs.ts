import { isModifierPageId } from './modifierPages';
import type { ResourceAmounts } from './buildingParts';
import { isSpellScrollId } from './spells';
import type { MasterySpellId } from './spellPaths';

/**
 * Glyphs (magic-and-tools-plan.md, Phase 3b).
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
 * Live glyph tuning (Admin → Global Values → Glyphs). The constants above are
 * the shipped defaults; the simulation and the spellbook read this record, so
 * every number a glyph uses, and each glyph's cost, can be tuned
 * and published without a deploy. What a glyph does, and which spells it fits,
 * stays in code.
 */
export interface GlyphBalance {
  siphon: { cost: Record<string, number>; manaPerDefeat: number };
  ward: { cost: Record<string, number>; shieldTicks: number; rearmTicks: number };
  blood: { cost: Record<string, number>; hpPerMp: number };
  quiet: { cost: Record<string, number> };
  reach: { cost: Record<string, number>; rangeBps: number };
}
export function createDefaultGlyphBalance(): GlyphBalance {
  const cost = (glyph: GlyphId) => ({ ...GLYPHS[glyph].cost }) as Record<string, number>;
  return {
    siphon: { cost: cost('siphon'), manaPerDefeat: SIPHON_MANA_PER_DEFEAT },
    ward: { cost: cost('ward'), shieldTicks: WARD_SHIELD_TICKS, rearmTicks: WARD_REARM_TICKS },
    blood: { cost: cost('blood'), hpPerMp: BLOOD_HP_PER_MP },
    quiet: { cost: cost('quiet') },
    reach: { cost: cost('reach'), rangeBps: REACH_RANGE_BPS },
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
