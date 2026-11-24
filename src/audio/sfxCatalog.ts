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
  | 'player-hurt'
  | 'coins'
  | 'level-up'
  | 'quest-claim'
  | 'blueprint'
  | 'tamed'
  | 'defeat';

export interface SfxCueDefinition {
  readonly files: readonly string[];
  /** Linear gain, 0–1, before the master volume. */
  readonly volume: number;
  /** Minimum gap between two plays of this cue; extra requests are dropped. */
  readonly cooldownMs: number;
}

const KENNEY = '/audio/kenney';

function numbered(folder: string, stem: string, from: number, to: number, pad = 3): string[] {
  const files: string[] = [];
  for (let index = from; index <= to; index += 1) files.push(`${KENNEY}/${folder}/${stem}${String(index).padStart(pad, '0')}.ogg`);
  return files;
}

export const SFX_CATALOG: Readonly<Record<SfxCue, SfxCueDefinition>> = {
  'ui-click': { files: numbered('interface-sounds', 'click_', 1, 5), volume: 0.3, cooldownMs: 40 },
  'footstep-grass': { files: numbered('impact-sounds', 'footstep_grass_', 0, 4), volume: 0.22, cooldownMs: 120 },
  'footstep-wood': { files: numbered('impact-sounds', 'footstep_wood_', 0, 4), volume: 0.24, cooldownMs: 120 },
  'footstep-stone': { files: numbered('impact-sounds', 'footstep_concrete_', 0, 4), volume: 0.22, cooldownMs: 120 },
  'gather-wood': { files: [`${KENNEY}/rpg-audio/chop.ogg`, ...numbered('impact-sounds', 'impactPlank_medium_', 0, 4)], volume: 0.45, cooldownMs: 120 },
  'gather-stone': { files: numbered('impact-sounds', 'impactMining_', 0, 4), volume: 0.45, cooldownMs: 120 },
  'gather-fiber': { files: numbered('rpg-audio', 'cloth', 1, 4, 1), volume: 0.45, cooldownMs: 120 },
  'strike-melee': { files: numbered('impact-sounds', 'impactPunch_medium_', 0, 4), volume: 0.45, cooldownMs: 80 },
  // Placeholder until the elemental spell pack lands (docs/audio-sourcing.md).
  'strike-magic': { files: numbered('impact-sounds', 'impactGlass_light_', 0, 4), volume: 0.35, cooldownMs: 80 },
  'strike-ranged': { files: numbered('rpg-audio', 'drawKnife', 1, 3, 1), volume: 0.4, cooldownMs: 80 },
  'player-hurt': { files: numbered('impact-sounds', 'impactPunch_heavy_', 0, 4), volume: 0.45, cooldownMs: 400 },
  coins: { files: [`${KENNEY}/rpg-audio/handleCoins.ogg`, `${KENNEY}/rpg-audio/handleCoins2.ogg`], volume: 0.45, cooldownMs: 150 },
  'level-up': { files: [`${KENNEY}/music-jingles/pizzicato/jingles_PIZZI04.ogg`], volume: 0.4, cooldownMs: 1_500 },
  'quest-claim': { files: [`${KENNEY}/music-jingles/pizzicato/jingles_PIZZI00.ogg`], volume: 0.4, cooldownMs: 1_000 },
  blueprint: { files: [`${KENNEY}/music-jingles/steel/jingles_STEEL02.ogg`], volume: 0.4, cooldownMs: 1_000 },
  tamed: { files: [`${KENNEY}/music-jingles/pizzicato/jingles_PIZZI07.ogg`], volume: 0.4, cooldownMs: 1_000 },
  defeat: { files: [`${KENNEY}/music-jingles/pizzicato/jingles_PIZZI13.ogg`], volume: 0.4, cooldownMs: 2_000 },
};

/** Every distinct file the catalog can play, for warming the decode cache. */
export function allSfxFiles(): string[] {
  return [...new Set(Object.values(SFX_CATALOG).flatMap((definition) => definition.files))];
}
