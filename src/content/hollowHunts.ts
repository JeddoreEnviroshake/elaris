import type { RaiderKindId, ResourceId } from '../simulation/state';
import { AUTHORED_WORLD_AREAS } from './world';

/**
 * Which Hollow guards the ruins of which named regions, and what it carries
 * (docs/building-materials-and-hollow-hunts.md).
 *
 * The one table behind the guard roster, the drops, the map, the Codex and
 * every hint, so none of them can disagree about where to hunt.
 */
export const HOLLOW_HUNT_KINDS = ['scavenger', 'stalker', 'breaker', 'spitter'] as const satisfies readonly RaiderKindId[];
export type HollowHuntKind = (typeof HOLLOW_HUNT_KINDS)[number];

export interface HollowHunt {
  readonly kindId: HollowHuntKind;
  readonly name: string;
  /** Area keys of the two regions whose ruins it guards. */
  readonly regions: readonly [string, string];
  /** Left on the ground by every rewarded kill. Fixed: a higher level never pays more. */
  readonly drop: { readonly resource: Extract<ResourceId, 'scrap-iron' | 'lens' | 'clockwork' | 'arcane-dust'>; readonly amount: number };
  /** Where the material comes from without a fight. */
  readonly quietSource: string;
  /** Also leaves one Elarium on every Nth rewarded kill. */
  readonly elariumEvery?: number;
}

export const HOLLOW_HUNTS: readonly HollowHunt[] = [
  { kindId: 'scavenger', name: 'Scavenger', regions: ['1,0', '1,2'], drop: { resource: 'scrap-iron', amount: 2 },
    quietSource: 'Ruined Homestead and Collapsed Workshop chests hold Scrap Iron, and a Workbench gives some back for old tools.' },
  { kindId: 'stalker', name: 'Stalker', regions: ['2,0', '2,-2'], drop: { resource: 'lens', amount: 1 },
    quietSource: 'Drowned Shrine chests sometimes hold a Glass Lens.' },
  { kindId: 'breaker', name: 'Breaker', regions: ['-3,0', '0,-3'], drop: { resource: 'clockwork', amount: 1 },
    quietSource: 'Ruined Homestead and Collapsed Workshop chests sometimes hold Clockwork.' },
  { kindId: 'spitter', name: 'Spitter', regions: ['-2,-2', '-1,3'], drop: { resource: 'arcane-dust', amount: 1 }, elariumEvery: 2,
    quietSource: 'Drowned Shrine chests hold Arcane Dust.' },
];

/** Rewarded Spitters per Elarium. */
export const SPITTERS_PER_ELARIUM = HOLLOW_HUNTS.find((hunt) => hunt.kindId === 'spitter')!.elariumEvery!;

export function isHollowHuntKind(value: unknown): value is HollowHuntKind {
  return (HOLLOW_HUNT_KINDS as readonly unknown[]).includes(value);
}

export function hollowHunt(kindId: HollowHuntKind): HollowHunt {
  return HOLLOW_HUNTS.find((hunt) => hunt.kindId === kindId)!;
}

/** The hunt whose Hollow guards this region's ruins, if it is one of the eight. */
export function hollowHuntInArea(areaKey: string): HollowHunt | null {
  return HOLLOW_HUNTS.find((hunt) => hunt.regions.includes(areaKey)) ?? null;
}

/** The hunt that supplies a material. Elarium comes from Spitters. */
export function hollowHuntFor(resource: ResourceId): HollowHunt | null {
  return HOLLOW_HUNTS.find((hunt) => hunt.drop.resource === resource || (resource === 'cornerstone' && hunt.elariumEvery !== undefined)) ?? null;
}

/** "Cinderpost (−3, 0)", the way maps and residents write a region. */
export function huntRegionLabel(areaKey: string): string {
  const area = AUTHORED_WORLD_AREAS.find((candidate) => candidate.key === areaKey)!;
  return `${area.name} (${`${area.x}, ${area.y}`.replaceAll('-', '−')})`;
}

/** Codex line for a hunted material: who carries it and where they stand. */
export function huntCodexNote(kindId: HollowHuntKind): string {
  const hunt = hollowHunt(kindId);
  return `${hunt.name}s guarding the ruins of ${huntPlaces(hunt)} drop ${hunt.drop.amount} each.`;
}

/** "Cinderpost (−3, 0) or Ironwatch (0, −3)" */
export function huntPlaces(hunt: HollowHunt): string {
  return hunt.regions.map(huntRegionLabel).join(' or ');
}
