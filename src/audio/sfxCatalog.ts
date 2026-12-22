/**
 * Every recorded sound effect the game plays, keyed by a semantic cue. Files
 * live under `public/audio/` (sources and licenses in public/audio/CREDITS.md);
 * a cue with several files plays a random one each time so repeats don't
 * sound mechanical. Swapping a sound means editing this table only.
 */
export type SfxCue =
  | 'ui-click'
  | 'footstep-grass'
  | 'footstep-wood'
  | 'footstep-stone'
  | 'gather-wood'
  | 'gather-stone'
  | 'gather-fiber'
  | 'strike-melee'
  | 'strike-magic'
  | 'strike-ranged'
  | 'swing-whiff'
  | 'swing-whiff-tool'
  | SpellCue
  | 'impact-meteor'
  | 'impact-fireball'
  | 'burn-tick'
  | 'stone-break'
  | 'fish-cast'
  | 'fish-bite'
  | 'fish-landed'
  | 'temple-shift'
  | 'respawn'
  | 'player-hurt'
  | HurtGruntCue
  | 'enemy-windup'
  | 'hollow-shard'
  | 'dodge'
  | 'counter'
  | 'coins'
  | 'level-up'
  | 'quest-claim'
  | 'forge-reopened'
  | 'blueprint'
  | 'tamed'
  | 'defeat'
  | 'globe-shake'
  | 'globe-settle';

/** The player's pained voice, by how much one hit took (HaelDB, CC0). */
export type HurtGruntCue = 'grunt-light' | 'grunt-medium' | 'grunt-heavy';

/** One cast sound per spell (Elemental Forces pack, CC0). */
export const SPELL_CUES = {
  lightning: 'spell-lightning',
  'chain-lightning': 'spell-chain-lightning',
  fireball: 'spell-fireball',
  'flame-nova': 'spell-flame-nova',
  meteor: 'spell-meteor',
  shield: 'spell-shield',
  levitation: 'spell-levitation',
} as const;
export type SpellCue = typeof SPELL_CUES[keyof typeof SPELL_CUES];

export interface SfxCueDefinition {
  readonly files: readonly string[];
  /** Linear gain, 0–1, before the master volume. */
  readonly volume: number;
  /** Minimum gap between two plays of this cue; extra requests are dropped. */
  readonly cooldownMs: number;
  /** Random spread per play, as fractions: 0.06 pitch means ±6% playback rate. */
  readonly vary?: { readonly pitch: number; readonly volume: number };
  /** Low-pass cutoff in Hz; softens the click so the sound sits under the mix. */
  readonly lowpassHz?: number;
  /**
   * Repeats that arrive within `gapMs` of the last play count as one run; after
   * the first `accent` plays of a run the gain drops to `to`.
   */
  readonly settle?: { readonly gapMs: number; readonly accent: number; readonly to: number };
  /** Base playback rate before `vary`; below 1 lowers the pitch for a heavier sound. */
  readonly pitch?: number;
  /**
   * Loudness follows pace: a play `slowMs` or more after the last one keeps the
   * base volume, one `fastMs` or less after it is multiplied by `fastGain`.
   * Footsteps use it so a walk is barely there and a sprint lands heavier.
   */
  readonly pace?: { readonly slowMs: number; readonly fastMs: number; readonly fastGain: number };
}

/**
 * Footsteps in the survival-game style: low, dull, earthy thuds tucked under the
 * ambience rather than clicks on top of it. Pitched down and darkly filtered so
 * only the body of the step remains, varied enough never to repeat, constant
 * while walking (no accent on the first steps), and heavier only when sprinting.
 */
const FOOTSTEP_FEEL = {
  cooldownMs: 250,
  pitch: 0.9,
  vary: { pitch: 0.08, volume: 0.25 },
  pace: { slowMs: 470, fastMs: 340, fastGain: 1.7 },
} as const;

const KENNEY = '/audio/kenney';
/** artisticdude's Swishes Sound Pack (CC0): real cloth-and-air swing swishes. */
const SWISHES = '/audio/swishes';

function swishes(...takes: number[]): string[] {
  return takes.map((take) => `${SWISHES}/swish-${take}.wav`);
}
const ELEMENTAL = '/audio/elemental-forces';
/** Fantozzi's recorded single steps (CC0), left and right foot. */
const FANTOZZI = '/audio/fantozzi';

function fantozzi(surface: 'sand' | 'stone'): string[] {
  return ['l1', 'l2', 'l3', 'r1', 'r2', 'r3'].map((step) => `${FANTOZZI}/${surface}${step}.ogg`);
}

function elemental(...names: string[]): string[] {
  return names.map((name) => `${ELEMENTAL}/${name}.wav`);
}

function hurtGrunts(tier: 'light' | 'medium' | 'heavy'): string[] {
  return [1, 2, 3].map(n => `/audio/hurt/grunt-${tier}-${n}.wav`);
}

function numbered(folder: string, stem: string, from: number, to: number, pad = 3): string[] {
  const files: string[] = [];
  for (let index = from; index <= to; index += 1) files.push(`${KENNEY}/${folder}/${stem}${String(index).padStart(pad, '0')}.ogg`);
  return files;
}

export const SFX_CATALOG: Readonly<Record<SfxCue, SfxCueDefinition>> = {
  'ui-click': { files: numbered('interface-sounds', 'click_', 1, 5), volume: 0.3, cooldownMs: 40 },
  // Grass is the softest and the most walked; wood and stone keep a little more knock.
  // Grass and stone are real field recordings (Fantozzi's sand doubles as earth
  // and grass); their gains are matched to the Kenney clips they replaced.
  'footstep-grass': { files: fantozzi('sand'), volume: 0.037, lowpassHz: 1_400, ...FOOTSTEP_FEEL },
  'footstep-wood': { files: numbered('impact-sounds', 'footstep_wood_', 0, 4), volume: 0.06, lowpassHz: 1_500, ...FOOTSTEP_FEEL },
  'footstep-stone': { files: fantozzi('stone'), volume: 0.03, lowpassHz: 2_000, ...FOOTSTEP_FEEL },
  'gather-wood': { files: [`${KENNEY}/rpg-audio/chop.ogg`, ...numbered('impact-sounds', 'impactPlank_medium_', 0, 4)], volume: 0.45, cooldownMs: 120 },
  'gather-stone': { files: numbered('impact-sounds', 'impactMining_', 0, 4), volume: 0.45, cooldownMs: 120 },
  'gather-fiber': { files: numbered('rpg-audio', 'cloth', 1, 4, 1), volume: 0.45, cooldownMs: 120 },
  'strike-melee': { files: numbered('impact-sounds', 'impactPunch_medium_', 0, 4), volume: 0.45, cooldownMs: 80 },
  // A staff swing; spells play their own cast sound below.
  'strike-magic': { files: numbered('impact-sounds', 'impactGlass_light_', 0, 4), volume: 0.35, cooldownMs: 80 },
  'strike-ranged': { files: numbered('rpg-audio', 'drawKnife', 1, 3, 1), volume: 0.4, cooldownMs: 80 },
  // A swing that hit nothing. Bare fists get the pack's four light, quick swishes;
  // a held tool gets the fuller ones. Both are recorded swishes, not pitched wind,
  // and the recordings run hot, so the gains sit well under the old wind whiff.
  'swing-whiff': { files: swishes(10, 11, 12, 13), volume: 0.16, cooldownMs: 150, lowpassHz: 7_000, vary: { pitch: 0.06, volume: 0.15 } },
  'swing-whiff-tool': { files: swishes(1, 2, 3, 4, 5, 6, 7, 8, 9), volume: 0.16, cooldownMs: 150, lowpassHz: 6_000, pitch: 0.95, vary: { pitch: 0.06, volume: 0.15 } },
  // Wind-015 pitched +6% and −6%; the user picked these two by ear over the unshifted original.
  'spell-lightning': { files: elemental('bolt-2', 'bolt-3'), volume: 0.4, cooldownMs: 90 },
  'spell-chain-lightning': { files: [`${ELEMENTAL}/chain-lightning.wav`], volume: 0.45, cooldownMs: 200 },
  'spell-fireball': { files: [`${ELEMENTAL}/fireball-1.wav`, `${ELEMENTAL}/fireball-2.wav`], volume: 0.5, cooldownMs: 200 },
  'spell-flame-nova': { files: [`${ELEMENTAL}/flame-nova.wav`], volume: 0.5, cooldownMs: 300 },
  'spell-meteor': { files: [`${ELEMENTAL}/meteor.wav`], volume: 0.55, cooldownMs: 300 },
  'spell-shield': { files: [`${ELEMENTAL}/shield.wav`], volume: 0.45, cooldownMs: 300 },
  'spell-levitation': { files: [`${ELEMENTAL}/levitation.wav`], volume: 0.4, cooldownMs: 300 },
  'impact-meteor': { files: elemental('meteor-impact-1', 'meteor-impact-2'), volume: 0.6, cooldownMs: 300 },
  'impact-fireball': { files: elemental('fireball-impact-1', 'fireball-impact-2'), volume: 0.5, cooldownMs: 150 },
  'burn-tick': { files: elemental('burn-tick'), volume: 0.25, cooldownMs: 250 },
  // A rock or ore node breaking; each swing before that is gather-stone.
  'stone-break': { files: elemental('stone-break-1', 'stone-break-2'), volume: 0.5, cooldownMs: 300 },
  'fish-cast': { files: elemental('fish-cast'), volume: 0.4, cooldownMs: 300 },
  'fish-bite': { files: elemental('fish-bite'), volume: 0.5, cooldownMs: 300 },
  'fish-landed': { files: elemental('fish-landed'), volume: 0.45, cooldownMs: 300 },
  'temple-shift': { files: elemental('temple-shift'), volume: 0.5, cooldownMs: 600 },
  respawn: { files: elemental('respawn'), volume: 0.5, cooldownMs: 2_000 },
  'player-hurt': { files: numbered('impact-sounds', 'impactPunch_heavy_', 0, 4), volume: 0.45, cooldownMs: 400 },
  // One voice (HaelDB voice 1) at three strengths, played over the thud. The
  // long cooldowns keep a steady drain from turning into constant grunting.
  'grunt-light': { files: hurtGrunts('light'), volume: 0.32, cooldownMs: 1_200, vary: { pitch: 0.04, volume: 0.15 } },
  'grunt-medium': { files: hurtGrunts('medium'), volume: 0.42, cooldownMs: 1_000, vary: { pitch: 0.04, volume: 0.12 } },
  'grunt-heavy': { files: hurtGrunts('heavy'), volume: 0.52, cooldownMs: 700, vary: { pitch: 0.03, volume: 0.1 } },
  // Telegraphed attacks (combat-feel-plan.md): the tell, the whiff, the punish.
  'enemy-windup': { files: elemental('windup-1', 'windup-2', 'windup-3'), volume: 0.55, cooldownMs: 150 },
  'hollow-shard': { files: numbered('impact-sounds', 'impactGlass_light_', 0, 4), volume: 0.46, cooldownMs: 100 },
  // Wind-015 pitched down 15%: the same family as Bolt but heavier.
  dodge: { files: elemental('dodge'), volume: 0.45, cooldownMs: 150 },
  counter: { files: numbered('impact-sounds', 'impactMetal_heavy_', 0, 4), volume: 0.55, cooldownMs: 150 },
  coins: { files: [`${KENNEY}/rpg-audio/handleCoins.ogg`, `${KENNEY}/rpg-audio/handleCoins2.ogg`], volume: 0.45, cooldownMs: 150 },
  'level-up': { files: [`${KENNEY}/music-jingles/pizzicato/jingles_PIZZI04.ogg`], volume: 0.4, cooldownMs: 1_500 },
  'quest-claim': { files: [`${KENNEY}/music-jingles/pizzicato/jingles_PIZZI00.ogg`], volume: 0.4, cooldownMs: 1_000 },
  'forge-reopened': { files: [`${KENNEY}/impact-sounds/impactMetal_medium_002.ogg`], volume: 0.55, cooldownMs: 1_000 },
  blueprint: { files: [`${KENNEY}/music-jingles/steel/jingles_STEEL02.ogg`], volume: 0.4, cooldownMs: 1_000 },
  tamed: { files: [`${KENNEY}/music-jingles/pizzicato/jingles_PIZZI07.ogg`], volume: 0.4, cooldownMs: 1_000 },
  defeat: { files: [`${KENNEY}/music-jingles/pizzicato/jingles_PIZZI13.ogg`], volume: 0.4, cooldownMs: 2_000 },
  // The snow globe's Shake (scripts/globe-sounds.mjs): the glass rolls as it
  // starts, and glitter chimes as it settles.
  'globe-shake': { files: ['/audio/globe/glass-rumble.wav'], volume: 0.5, cooldownMs: 5_000 },
  'globe-settle': { files: ['/audio/globe/settle-chimes.wav'], volume: 0.32, cooldownMs: 5_000 },
};

/** Every distinct file the catalog can play, for warming the decode cache. */
export function allSfxFiles(): string[] {
  return [...new Set(Object.values(SFX_CATALOG).flatMap((definition) => definition.files))];
}
