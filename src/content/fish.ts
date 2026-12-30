import type { AreaThemeId, FishId } from '../simulation/state';

/**
 * The Phase 1 catch (fishing-and-cooking-plan.md). Every species bites in
 * every danger state; Phase 2 adds the conditional ones beside these.
 *
 * Which fish bites is never a hidden roll: `pickBite` hashes the place and the
 * player's cast counter, then walks `spawnWeight` among the species eligible
 * for that water. A catch is lost only through the player's own reeling.
 */
export const FISH_IDS = [
  'reed-minnow', 'brook-perch', 'mudgill', 'stonebass',
  'thicket-pike', 'silverfall-trout', 'lantern-carp', 'bramble-eel',
] as const satisfies readonly FishId[];

/**
 * How a hooked fish pulls, fixed per species so it can be learned.
 * - gentle: a light steady pull.
 * - steady: a firmer steady pull.
 * - darting: short sharp spikes every second and a half.
 * - surging: long heavy runs, telegraphed half a second early by a splash.
 */
export type FishPattern = 'gentle' | 'steady' | 'darting' | 'surging';

export interface FishDefinition {
  readonly id: FishId;
  readonly label: string;
  /** Shown in the journal before the first catch. */
  readonly hint: string;
  /** Area themes whose water holds it. */
  readonly themes: readonly AreaThemeId[];
  /** Specific areas whose water holds it regardless of theme. */
  readonly areaKeys?: readonly string[];
  /** Relative share among the species eligible for a water. */
  readonly spawnWeight: number;
  /** Bag weight in hundredths. */
  readonly weightHundredths: number;
  readonly sellPrice: number;
  readonly minMm: number;
  readonly maxMm: number;
  readonly pattern: FishPattern;
}

const ALL_THEMES: readonly AreaThemeId[] = ['elaris', 'forest', 'mountain', 'meadow', 'thicket', 'marsh'];
/** Silverfall Heights; its lake is the trout's only home. */
export const SILVERFALL_AREA_KEY = '0,-1';

export const FISH_DEFINITIONS: Readonly<Record<FishId, FishDefinition>> = {
  'reed-minnow': {
    id: 'reed-minnow', label: 'Reed Minnow', hint: 'Bites in almost any water, even in Elaris.',
    themes: ALL_THEMES, spawnWeight: 30, weightHundredths: 25, sellPrice: 3, minMm: 40, maxMm: 110, pattern: 'gentle',
  },
  'brook-perch': {
    id: 'brook-perch', label: 'Brook Perch', hint: 'Forest and meadow streams.',
    themes: ['forest', 'meadow'], spawnWeight: 24, weightHundredths: 50, sellPrice: 6, minMm: 120, maxMm: 300, pattern: 'gentle',
  },
  mudgill: {
    id: 'mudgill', label: 'Mudgill', hint: 'Lurks in marsh water.',
    themes: ['marsh'], spawnWeight: 24, weightHundredths: 75, sellPrice: 8, minMm: 180, maxMm: 420, pattern: 'steady',
  },
  stonebass: {
    id: 'stonebass', label: 'Stonebass', hint: 'Cold mountain water.',
    themes: ['mountain'], spawnWeight: 24, weightHundredths: 100, sellPrice: 10, minMm: 220, maxMm: 520, pattern: 'steady',
  },
  'thicket-pike': {
    id: 'thicket-pike', label: 'Thicket Pike', hint: 'Darts through thicket rivers.',
    themes: ['thicket'], spawnWeight: 18, weightHundredths: 100, sellPrice: 14, minMm: 300, maxMm: 760, pattern: 'darting',
  },
  'silverfall-trout': {
    id: 'silverfall-trout', label: 'Silverfall Trout', hint: 'Only in the lake at Silverfall Heights.',
    themes: [], areaKeys: [SILVERFALL_AREA_KEY], spawnWeight: 40, weightHundredths: 75, sellPrice: 18, minMm: 250, maxMm: 640, pattern: 'darting',
  },
  'lantern-carp': {
    id: 'lantern-carp', label: 'Lantern Carp', hint: 'Calm meadow ponds and the waters of Elaris.',
    themes: ['meadow', 'elaris'], spawnWeight: 14, weightHundredths: 125, sellPrice: 12, minMm: 260, maxMm: 700, pattern: 'steady',
  },
  'bramble-eel': {
    id: 'bramble-eel', label: 'Bramble Eel', hint: 'Thicket and marsh water. It pulls in long runs.',
    themes: ['thicket', 'marsh'], spawnWeight: 10, weightHundredths: 75, sellPrice: 20, minMm: 400, maxMm: 1100, pattern: 'surging',
  },
};

export function fishDefinition(id: FishId): FishDefinition {
  return FISH_DEFINITIONS[id];
}

/** Species whose water this is, in catalogue order so walks are reproducible. */
export function fishForWater(theme: AreaThemeId, areaKey: string): readonly FishDefinition[] {
  return FISH_IDS.map((id) => FISH_DEFINITIONS[id])
    .filter((fish) => fish.themes.includes(theme) || (fish.areaKeys?.includes(areaKey) ?? false));
}

export function isFishId(id: string): id is FishId {
  return (FISH_IDS as readonly string[]).includes(id);
}

/** A whole-record helper so every per-item table can spread the catch in once. */
export function fishRecord<T>(value: () => T): Record<FishId, T> {
  return Object.fromEntries(FISH_IDS.map((id) => [id, value()])) as Record<FishId, T>;
}
