import type { ResourceId } from '../simulation/state';
import type { BlueprintItemId } from '../simulation/blueprintKnowledge';

import { BUILDABLES } from './buildingParts';

/**
 * Which blueprints a character is handed for reaching a level.
 *
 * These are the *core* blueprints: they arrive by growing, they are never an
 * item, and nothing can take them away. Everything not named here is
 * supplementary — found in the field, dropped by raiders, bought, or traded —
 * and can be lost with the bag that carried it.
 *
 * Every gate names exact ids. The three construction sets are written once, in
 * MATERIAL_SETS, and shared by the level grant and the Workbench lesson, so the
 * two can never teach different parts.
 */

export interface BlueprintGate {
  readonly level: number;
  /** Named blueprints, granted exactly at this level. */
  readonly items: readonly BlueprintItemId[];
}

export type MaterialSetId = 'wood' | 'stone' | 'metal';

/**
 * One construction material: the parts it teaches, the level that grants them
 * free, and the salvage a Workbench takes to teach them sooner
 * (docs/building-materials-and-hollow-hunts.md).
 */
export interface MaterialSet {
  readonly id: MaterialSetId;
  readonly label: string;
  readonly parts: readonly BlueprintItemId[];
  /** The level that queues every missing part as a free claim. */
  readonly freeLevel: number;
  readonly lesson: {
    readonly level: number;
    readonly resource: Extract<ResourceId, 'scrap-iron' | 'lens' | 'clockwork'>;
    /** Price of the whole set. Known parts bring it down. */
    readonly amount: number;
  };
}

export const MATERIAL_SETS: readonly MaterialSet[] = [
  {
    id: 'wood', label: 'Wood construction', freeLevel: 6,
    lesson: { level: 4, resource: 'scrap-iron', amount: 4 },
    parts: ['wood-floor', 'wood-wall', 'wood-door', 'wood-ceiling', 'wood-ground', 'wood-fence', 'wood-gate'],
  },
  {
    id: 'stone', label: 'Stone construction', freeLevel: 12,
    lesson: { level: 8, resource: 'lens', amount: 2 },
    parts: ['stone-floor', 'stone-wall', 'stone-door', 'stone-ceiling', 'stone-ground', 'stone-fence', 'stone-gate', 'stone-pillar'],
  },
  {
    id: 'metal', label: 'Metal construction', freeLevel: 18,
    lesson: { level: 14, resource: 'clockwork', amount: 2 },
    parts: ['metal-floor', 'metal-wall', 'metal-door', 'metal-ceiling', 'metal-ground', 'metal-fence', 'metal-gate'],
  },
];

export function materialSet(id: MaterialSetId): MaterialSet {
  return MATERIAL_SETS.find((set) => set.id === id)!;
}

/**
 * Every facility, by id.
 *
 * Most facilities are not needed to progress, so they are earned the same way
 * the Magic and Utility recipes are: quests, raiders during a danger phase, and
 * field finds. A facility joins a gate only by being named in one.
 *
 * Derived rather than listed so a new facility joins the found pool by
 * existing, without anyone having to remember this file.
 */
export const FACILITY_BLUEPRINT_IDS: ReadonlySet<string> = new Set(
  BUILDABLES.filter((def) => def.footprintKind === 'facility').map((def) => def.id),
);

export const BLUEPRINT_GATES: readonly BlueprintGate[] = [
  // Level 1 is everything a character needs to work at all: the three gathering
  // tools and a roof. The Door ships with the Wall because a floor ringed in
  // walls is a room you cannot enter — shelter is only shelter once you can get
  // inside it. None of it is ever earned, so the opening minutes are never
  // spent waiting on a gate.
  {
    level: 1,
    items: [
      'thatch-floor', 'thatch-wall', 'thatch-door', 'thatch-ceiling', 'wood-stairs', 'wood-pillar',
      'wooden-axe', 'wooden-sickle', 'wooden-pick',
    ],
  },
  // The first real gate is survival gear rather than more reach: danger phases
  // start early, and these are the only two answers to poison fog.
  { level: 2, items: ['cloth-mask', 'air-purifier'] },
  { level: 3, items: ['thatch-ground', 'thatch-fence', 'thatch-gate'] },
  // The Workbench is named rather than left to be found because it is where
  // blueprints are registered and lessons are taken.
  // The Practice Dummy arrives with the first weapons, so every build can be tried before a fight.
  { level: 4, items: ['wooden-sword', 'field-cache', 'workbench', 'bow', 'arrow', 'practice-dummy'] },
  { level: 6, items: materialSet('wood').parts },
  // The Stone Pick opens metal deposits one level before the Furnace that
  // smelts them, so iron never waits on a lucky find.
  { level: 7, items: ['bed', 'taming-snare', 'stone-pick'] },
  { level: 8, items: ['furnace'] },
  { level: 10, items: ['wood-bridge'] },
  { level: 12, items: materialSet('stone').parts },
  { level: 15, items: ['stone-bridge', 'stone-axe', 'stone-sickle', 'stone-sword'] },
  { level: 18, items: materialSet('metal').parts },
  { level: 20, items: ['iron-axe', 'iron-pick', 'iron-sickle', 'iron-sword'] },
];

/** Every id any gate hands out, so callers can tell core from supplementary. */
export const CORE_BLUEPRINT_IDS: ReadonlySet<string> = new Set(
  BLUEPRINT_GATES.flatMap((gate) => gate.items),
);

/** The blueprints earned by reaching exactly `level`. No id sits in two gates. */
export function blueprintsGrantedAtLevel(level: number): readonly BlueprintItemId[] {
  return BLUEPRINT_GATES.find((gate) => gate.level === level)?.items ?? [];
}

/** Everything a character of this level should know, for grants and migration. */
export function blueprintsGrantedUpToLevel(level: number): readonly BlueprintItemId[] {
  return BLUEPRINT_GATES.filter((gate) => gate.level <= level).flatMap((gate) => gate.items);
}
