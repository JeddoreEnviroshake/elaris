import { createElementalTempleState } from '../content/temples';
import { createElarisPublicStorage } from './elarisStorage';
import type { PlayerArrowFlightState } from './playerArrows';
import { createDefaultGameBalance, GARDEN_BED_GROWTH_STEP_TICKS, WOODLOT_GROWTH_STEP_TICKS, type StrikeTarget } from '../config/balance';
import type { AreaTier } from '../config/areaGates';
import { WORLD_PX } from '../config/platform';
import type { NpcId } from '../content/npcs';
import type { AreaSpellId } from '../content/spells';
import type { EquipmentBalance } from '../content/equipment';
import type { GlyphBalance } from '../content/glyphs';
import { blueprintsGrantedAtLevel } from '../content/blueprintGates';
import { fishRecord } from '../content/fish';
import { townSupplyRecord, type TownSupplyId } from '../content/townSupplies';
import { createCivicProgressState, type CivicProgressState } from '../content/civicBuild';
import { createTownServicesState, type TownServicesState } from '../content/townServices';
import { createOpeningChapter, type OpeningChapterState } from '../content/onboarding';
import { createRestorationState, type RestorationState } from '../content/restoration';
import { generateResourceNodes } from './worldGeneration';
import { generateAreaContainers, generateWildCreatures, generateOpeningTuftle } from './worldGeneration';

export type Facing = 'up' | 'down' | 'left' | 'right';
export type TraversalMode = 'foot' | 'boat';
export type BoundaryEdge = 'north' | 'east' | 'south' | 'west';
export type EnvironmentKind = 'indoor' | 'paddock' | 'workYard';
/**
 * One attribute per promise. Health, Stamina, Mana, their regenerations, and
 * Carry Weight used to be bundled three-to-an-attribute (Vitality, Endurance,
 * Intelligence), which meant a point bought things the player had not asked
 * for and no single row could ever be tuned on its own.
 */
export type AttributeId =
  | 'strength' | 'dexterity' | 'magic' | 'luck' | 'speed'
  | 'health' | 'healthRegen'
  | 'stamina' | 'staminaRegen'
  | 'carryWeight'
  | 'mana' | 'manaRegen';
export type PlayerAttributes = Record<AttributeId, number>;

/** Only NPC facts that cannot be reconstructed from the rest of GameState. */
export interface NpcMemoryState {
  visits: Partial<Record<NpcId, number>>;
  seenMomentIds: string[];
}

export function createNpcMemoryState(): NpcMemoryState {
  return { visits: {}, seenMomentIds: [] };
}

export interface NpcDeathRecord {
  tick: number;
  areaKey: string;
  x: number;
  y: number;
  weapon: string;
  afterFall: boolean;
  order: number;
}
export interface NpcConsequencesState {
  lives: Partial<Record<NpcId, { hp: number; hostile: boolean; nextAttackTick: number }>>;
  deaths: Partial<Record<NpcId, NpcDeathRecord>>;
  seenGhosts: NpcId[];
}
export function createNpcConsequencesState(): NpcConsequencesState {
  return { lives: {}, deaths: {}, seenGhosts: [] };
}

export interface PlayerState {
  /** World position in source pixels. */
  x: number;
  y: number;
  facing: Facing;
  /** Foot travel is the default; boat travel is entered explicitly at a shoreline. */
  traversalMode?: TraversalMode;
  /** Feet above the ground in milliblocks (1000 = one block). Absent means on the ground. */
  elevation?: number;
  /** Milliblocks per tick; positive is rising. */
  verticalVelocity?: number;
  /** Levitation's target height while it is active. */
  hoverElevation?: number;
  hp: number;
  maxHp: number;
  stamina: number;
  maxStamina: number;
  mana: number;
  maxMana: number;
  level: number;
  xp: number;
  attributePoints: number;
  attributes: PlayerAttributes;
}

export type PlayerDefeatCause = 'exposure' | 'raider' | 'creature' | 'arcane-storm' | 'npc';

/** Durable defeat state; reloading cannot skip the respawn decision or loss. */
export interface PendingRespawnState {
  cause: PlayerDefeatCause;
  lostItemCount: number;
  defeatedAreaKey: string;
  defeatedAreaName: string;
  defeatedAreaX: number;
  defeatedAreaY: number;
  defeatedX: number;
  defeatedY: number;
  defeatedAtTick: number;
}

/**
 * Everything the bag was carrying, waiting where the player fell.
 *
 * Defeat used to destroy resources and tools outright. It now leaves them in
 * one cache on the ground with a deadline: the loss is the run back, not the
 * items, and the beacon on the map is what makes that run a decision — go now
 * and risk whatever killed you, or write the bag off.
 *
 * There is exactly one, and a second death replaces it. Two caches would let a
 * player bank losses indefinitely, and the map beacon would stop meaning "the
 * place you have to get to before the timer runs out".
 */
export interface DeathCacheState {
  id: string;
  /** Where it lies — the beacon reads all four so it can point across regions. */
  areaKey: string;
  areaName: string;
  areaX: number;
  areaY: number;
  x: number;
  y: number;
  /** Sparse: only resources actually lost appear, each a positive whole amount. */
  resources: Partial<Record<ResourceId, number>>;
  tools: ToolInstance[];
  equipment?: import('./equipment').EquipmentInstance[];
  createdAtTick: number;
  /** Absolute tick when the cache is gone for good. Never null: nothing waits forever. */
  expiresAtTick: number;
}

export type BasicResourceId = 'wood' | 'stone' | 'fiber';
/** Resources a node can yield: the only ids gathered, smelted, or stored in boxes. */
export type GatherableResourceId = BasicResourceId | 'iron-ore' | 'iron-ingot';
/** Handcrafted supplies. They live in the Bag exactly like gathered resources. */
export type CraftedSupplyId =
  | 'taming-snare' | 'reinforced-snare' | 'berry' | 'arrow' | 'cloth-mask'
  /** Bought from Elowen only; spent automatically to survive a defeat intact. */
  | 'safeguard-charm'
  /**
   * Salvage from scrapping a blueprint at a workbench. The one material that
   * cannot be gathered, grown, or smelted — it only ever comes from a duplicate
   * a player chose to destroy.
   */
  | 'draft-parchment';
/**
 * Materials that only a defeated creature yields. Nothing gathers, grows, or
 * smelts these, which is the whole point: they are the one supply line that
 * requires fighting, and the Reinforced Snare recipe wants one of each.
 */
export type CreatureTrophyId =
  | 'tuftle-down' | 'craghopper-shell' | 'stag-antler' | 'snarlfox-pelt'
  /** The homestead-defence roster's trophies; see CREATURE_DEFINITIONS. */
  | 'masonmole-claw' | 'boar-tusk' | 'quillfinch-quill' | 'mistmoth-scale' | 'slingtail-stone';
/**
 * Salvage: the material family found only in the field, at guarded sites that
 * refill (see content/sites). Nothing at a base produces any of these — no
 * facility, worker or expedition — which is the whole reason to leave.
 * Sealed Satchel, Vault Key and Recall Flare are unused until later phases.
 */
export type SalvageId =
  | 'scrap-iron' | 'clockwork' | 'lens' | 'arcane-dust' | 'construct-core' | 'ancient-alloy'
  | 'sealed-satchel' | 'vault-key' | 'recall-flare';
/** Caught with a rod at the water (content/fish.ts, fishing-and-cooking-plan.md). */
export type FishId =
  | 'reed-minnow' | 'brook-perch' | 'mudgill' | 'stonebass'
  | 'thicket-pike' | 'silverfall-trout' | 'lantern-carp' | 'bramble-eel';
/** Elarium and potions (content/townSupplies.ts, shared-elaris-plan.md). */
export type { TownSupplyId } from '../content/townSupplies';
export type ResourceId = GatherableResourceId | CraftedSupplyId | CreatureTrophyId | SalvageId | FishId | TownSupplyId;
export type BagItemId = ResourceId;
export type MaterialId = GatherableResourceId | 'iron';
export type ResourceNodeKind = 'tree' | 'stone' | 'metal' | 'plant' | 'berry-bush';

/** One species' journal line. Sizes are whole millimetres. */
export interface FishJournalEntry {
  caught: number;
  bestMm: number;
}

/**
 * An active cast. `waiting` until the bite tick, then `bite` for the hook
 * window, then `fight` while the player reels. Every number is a whole tick,
 * pixel or basis point so the session survives canonicalisation and reloads.
 */
export interface FishingSession {
  stage: 'waiting' | 'bite' | 'fight';
  /** The area cast in; any crossing ends the session. */
  areaKey: string;
  /** Where the player stood when casting; moving off it ends the session. */
  startX: number;
  startY: number;
  hpAtStart: number;
  bobberX: number;
  bobberY: number;
  /** Decided at the cast from the place and the cast counter. */
  fishId: FishId;
  sizeMm: number;
  biteAtTick: number;
  hookUntilTick: number;
  /** Fight state: 0..10_000 each. */
  tensionBps: number;
  progressBps: number;
  /** Ticks spent at zero tension; the fish slips free at the limit. */
  slackTicks: number;
  /** Ticks since the hook set, which drives the species' pull pattern. */
  fightTicks: number;
  /** The player's reel button, held or released. */
  reeling: boolean;
}

export interface FishingState {
  /** Fish landed or lost after hooking; the input to every species pick. */
  castIndex: number;
  session: FishingSession | null;
  journal: Partial<Record<FishId, FishJournalEntry>>;
}

export interface InventoryState extends Record<FishId, number>, Record<TownSupplyId, number> {
  wood: number;
  stone: number;
  fiber: number;
  'iron-ore': number;
  'iron-ingot': number;
  'taming-snare': number;
  /** Trophy-built snare; the encounter spends one of these before a basic snare. */
  'reinforced-snare': number;
  berry: number;
  arrow: number;
  /** Stackable filters spent one at a time by poison-fog exposure. */
  'cloth-mask': number;
  'safeguard-charm': number;
  'draft-parchment': number;
  'tuftle-down': number;
  'craghopper-shell': number;
  'stag-antler': number;
  'snarlfox-pelt': number;
  'masonmole-claw': number;
  'boar-tusk': number;
  'quillfinch-quill': number;
  'mistmoth-scale': number;
  'slingtail-stone': number;
  'scrap-iron': number;
  'clockwork': number;
  'lens': number;
  'arcane-dust': number;
  'construct-core': number;
  'ancient-alloy': number;
  'sealed-satchel': number;
  'vault-key': number;
  'recall-flare': number;
}

/** Persisted resource-stack boundaries. Totals remain authoritative in inventory. */
export type InventoryStackState = Record<ResourceId, number[]>;

export type BasicInventoryState = Pick<InventoryState, BasicResourceId>;

/** Save-backed container contents. Optional supply fields read legacy saves safely. */
export interface StorageInventoryState extends BasicInventoryState, Partial<Record<FishId, number>>, Partial<Record<TownSupplyId, number>> {
  'iron-ore'?: number;
  'iron-ingot'?: number;
  'taming-snare'?: number;
  'reinforced-snare'?: number;
  berry?: number;
  arrow?: number;
  'cloth-mask'?: number;
  'safeguard-charm'?: number;
  'draft-parchment'?: number;
  'tuftle-down'?: number;
  'craghopper-shell'?: number;
  'stag-antler'?: number;
  'snarlfox-pelt'?: number;
  'masonmole-claw'?: number;
  'boar-tusk'?: number;
  'quillfinch-quill'?: number;
  'mistmoth-scale'?: number;
  'slingtail-stone'?: number;
  'scrap-iron'?: number;
  'clockwork'?: number;
  'lens'?: number;
  'arcane-dust'?: number;
  'construct-core'?: number;
  'ancient-alloy'?: number;
  'sealed-satchel'?: number;
  'vault-key'?: number;
  'recall-flare'?: number;
}

/** Lifetime gathered resources; progression remains complete after spending. */
export interface ResourceCollectionState {
  wood: number;
  stone: number;
  fiber: number;
  'iron-ore': number;
  'iron-ingot': number;
}

/**
 * Lifetime event totals used by the expanded quest log. Values that can be
 * derived safely (current buildings, unlock ownership, rating, tools, bond)
 * deliberately stay out of this ledger.
 */
export interface QuestProgressState {
  crafted: Record<string, number>;
  buildingsPlaced: Record<string, number>;
  buildingsRemoved: Record<string, number>;
  renovationWoodPlaced: number;
  creatureEncounters: Record<SpeciesId, number>;
  creatureDefeats: Record<SpeciesId, number>;
  companionWins: Record<SpeciesId, number>;
  abilityUses: Record<string, number>;
  gatheredWithFollower: Record<SpeciesId, ResourceCollectionState>;
  areaKeysVisited: string[];
  areaThemesVisited: AreaThemeId[];
  areaKeysVisitedWithFollower: Record<SpeciesId, string[]>;
  resourcesSold: ResourceCollectionState;
  gardenFiberHarvested: number;
  woodlotWoodHarvested: number;
  storageDeposits: number;
  furnaceQueuePeak: number;
  upgradesPurchased: Record<string, number>;
  farmOrders: Record<SpeciesId, number>;
  rolesAssigned: Record<CreatureRole, number>;
  criticalIronRepairCandidates: string[];
  ironToolsRestoredFromCritical: number;
}

export interface RegionalContractProgressState {
  cycleIndex: number;
  progress: number;
  completed: boolean;
}

/** Durable exploration rewards and the current-cycle state of regional work. */
export interface RegionalProgressState {
  /** One shared repair per world. Older saves have no accepted job. */
  windmill?: 'searching' | 'belt' | 'repaired';
  discoveredLandmarkIds: string[];
  contracts: Record<string, RegionalContractProgressState>;
  /** Lifetime completed cycles per regional contract, used for mastery. */
  contractCompletionCounts: Record<string, number>;
}

export function createRegionalProgressState(): RegionalProgressState {
  return { discoveredLandmarkIds: [], contracts: {}, contractCompletionCounts: {} };
}

const emptyResourceTotals = (): ResourceCollectionState => ({
  wood: 0, stone: 0, fiber: 0, 'iron-ore': 0, 'iron-ingot': 0,
});

const emptySpeciesTotals = (): Record<SpeciesId, number> => ({
  tuftle: 0, craghopper: 0, 'glade-stag': 0, snarlfox: 0,
  masonmole: 0, 'bulwark-boar': 0, quillfinch: 0, mistmoth: 0, slingtail: 0,
});

export function createQuestProgressState(): QuestProgressState {
  return {
    crafted: {},
    buildingsPlaced: {},
    buildingsRemoved: {},
    renovationWoodPlaced: 0,
    creatureEncounters: emptySpeciesTotals(),
    creatureDefeats: emptySpeciesTotals(),
    companionWins: emptySpeciesTotals(),
    abilityUses: {},
    gatheredWithFollower: {
      tuftle: emptyResourceTotals(), craghopper: emptyResourceTotals(),
      'glade-stag': emptyResourceTotals(), snarlfox: emptyResourceTotals(),
      masonmole: emptyResourceTotals(), 'bulwark-boar': emptyResourceTotals(),
      quillfinch: emptyResourceTotals(), mistmoth: emptyResourceTotals(),
      slingtail: emptyResourceTotals(),
    },
    areaKeysVisited: ['0,0'],
    areaThemesVisited: ['elaris'],
    areaKeysVisitedWithFollower: {
      tuftle: [], craghopper: [], 'glade-stag': [], snarlfox: [],
      masonmole: [], 'bulwark-boar': [], quillfinch: [], mistmoth: [], slingtail: [],
    },
    resourcesSold: emptyResourceTotals(),
    gardenFiberHarvested: 0,
    woodlotWoodHarvested: 0,
    storageDeposits: 0,
    furnaceQueuePeak: 0,
    upgradesPurchased: {},
    farmOrders: emptySpeciesTotals(),
    rolesAssigned: { rest: 0, follow: 0, work: 0 },
    criticalIronRepairCandidates: [],
    ironToolsRestoredFromCritical: 0,
  };
}

/** A resource yield that could not fit in the player's inventory. */
export interface GroundDropState {
  /** Stable, persisted entity ID allocated from nextEntityId. */
  id: string;
  resource: ResourceId;
  amount: number;
  x: number;
  y: number;
  /** Absolute simulation tick when this drop disappears; null means persistent. */
  expiresAtTick: number | null;
}

/**
 * One scheduled arcane strike: a place, a deadline, and whether it pays.
 *
 * Strikes are saved rather than derived because the target is the player's own
 * position at the moment the marker appeared — a reload has no way to
 * recompute where they were standing three seconds ago. Coordinates are tile
 * centres so they stay whole pixels, which canonicalizeGameState requires.
 */
export interface ArcaneStrikeState {
  /** Stable, persisted entity ID allocated from nextEntityId. */
  id: string;
  /** Survival cycle this strike belongs to; strikes never outlive their storm. */
  cycleIndex: number;
  /** Position in the storm's fixed schedule, counting from zero. */
  strikeIndex: number;
  /** Area the marker was placed in. Leaving that area dodges the strike. */
  areaKey: string;
  x: number;
  y: number;
  telegraphAtTick: number;
  impactAtTick: number;
  /** Iron ore this strike drops where it lands; zero for ordinary strikes. */
  rewardIronOre: number;
  /**
   * When the impact was applied, or null while pending. Recorded before any
   * side effect, so no reload can bill the damage or pay the ore twice, and
   * both renderers can play a short aftermath before the record is pruned.
   */
  resolvedAtTick: number | null;
}

export interface ArcaneStormState {
  /** Cycle the schedule below belongs to; null when no storm is running. */
  cycleIndex: number | null;
  /**
   * Next slot in the fixed schedule. Slots are consumed even when suppressed
   * (sanctuary, pending respawn, an encounter), so a storm always spends
   * exactly its seven, and a reload cannot re-create one already spent.
   */
  nextStrikeIndex: number;
  strikes: ArcaneStrikeState[];
}

export function createArcaneStormState(): ArcaneStormState {
  return { cycleIndex: null, nextStrikeIndex: 0, strikes: [] };
}

/**
 * Findable world containers. Unlike resource nodes these never renew: a cache
 * is a discovery, and a discovery that respawns is a farm. Contents are not
 * persisted — they are derived at open time from the container's stable id, so
 * a save carries one boolean per container rather than a loot table.
 */
export type WorldContainerKind = 'hollow-log' | 'supply-cache' | 'collapsed-cellar' | 'storm-cache' | 'dungeon-treasure' | 'boss-treasure' | 'crypt-treasure' | 'bastion-treasure';

export interface WorldContainerState {
  /** Stable, seed-derived identifier; also the seed for its contents. */
  id: string;
  kind: WorldContainerKind;
  x: number;
  y: number;
  /** One-shot: an opened container stays in the world as an empty prop. */
  opened: boolean;
}

export interface ResourceNodeState {
  /** Stable, seed-derived identifier. */
  id: string;
  kind: ResourceNodeKind;
  x: number;
  y: number;
  /** Integer hit points. Zero means depleted and persists across reloads. */
  hp: number;
  maxHp: number;
  /** Absolute fixed-step tick when a depleted node renews; null while live. */
  respawnAtTick: number | null;
}

export type AreaThemeId = 'elaris' | 'forest' | 'mountain' | 'meadow' | 'thicket' | 'marsh';

export interface AreaDescriptor {
  /** Undefined until surveyed, null if both banks must stay clear. */
  verdantMill?: import('../content/verdantMill').MillSite | null;
  /** Disposable Frostmere practice session only. */
  previewBridge?: boolean;
  key: string;
  x: number;
  y: number;
  name: string;
  theme: AreaThemeId;
  seed: number;
  /** Sparse migration/player-made land clearings over deterministic terrain. */
  landClearingTiles?: string[];
}

/** Mutable, local entities preserved while the player visits another region. */
export interface AreaSnapshot extends AreaDescriptor {
  resourceNodes: ResourceNodeState[];
  wildCreatures: WildCreatureState[];
  groundDrops: GroundDropState[];
  containers: WorldContainerState[];
  buildings: BuildingState[];
  /** Resting resident roamers and site guards; wave raiders are never saved here. */
  raiders: RaiderState[];
}

/**
 * Phase 1's original species, then the homestead-defence roster.
 *
 * The first four are gatherers: their Work role produces or protects. The five
 * that follow exist because a base could be prepared but never *kept* — every
 * one of them spends its Work shift on the walls, the turrets, the air, or
 * whatever is walking at the base. See CREATURE_WORK_PASSIVES.
 *
 * Wild entities are seed-derived until tamed.
 */
export type SpeciesId =
  | 'tuftle' | 'craghopper' | 'glade-stag' | 'snarlfox'
  | 'masonmole' | 'bulwark-boar' | 'quillfinch' | 'mistmoth' | 'slingtail';
export type CreatureRole = 'rest' | 'follow' | 'work';
export type CompanionAbilityId =
  | 'tuftle-guard' | 'tuftle-heal' | 'tuftle-recover' | 'tuftle-push'
  | 'craghopper-guard' | 'craghopper-fracture' | 'craghopper-tremor' | 'craghopper-slam'
  | 'glade-stag-forward' | 'glade-stag-withdraw' | 'glade-stag-veil' | 'glade-stag-charge'
  | 'snarlfox-flank' | 'snarlfox-harass' | 'snarlfox-pursue' | 'snarlfox-feint'
  | 'masonmole-brace' | 'masonmole-shore-up' | 'masonmole-burrow' | 'masonmole-collapse'
  | 'bulwark-boar-bulwark' | 'bulwark-boar-gore' | 'bulwark-boar-stand' | 'bulwark-boar-charge'
  | 'quillfinch-volley' | 'quillfinch-pin' | 'quillfinch-dart' | 'quillfinch-barb'
  | 'mistmoth-veil' | 'mistmoth-filter' | 'mistmoth-dust' | 'mistmoth-lull'
  | 'slingtail-lob' | 'slingtail-sling' | 'slingtail-stagger' | 'slingtail-barrage';

/**
 * A wild creature as a live world entity. Health used to exist only inside an
 * encounter, which meant a creature the player had worn down was restored to
 * full the moment the battle screen closed. It lives here now, so damage,
 * capture chance, and hostility all persist in the world the player is standing
 * in. Every field is an integer: creature positions feed the canonical hash.
 */
export interface WildCreatureState {
  id: string;
  speciesId: SpeciesId;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  /**
   * Difficulty rank, from 1. Stamped at spawn from how far the spawn point sits
   * from town, and never recomputed afterwards: the level a player read off the
   * plate before the fight has to be the level they fight, even if an Admin
   * edit moves the bands underneath it. See simulation/enemyLevels.
   */
  level: number;
  /** Spawn point the creature leashes back to and regenerates at. */
  homeX: number;
  homeY: number;
  /** Tick until which the creature stays hostile; 0 while it is placid. */
  aggroUntilTick: number;
  nextAttackTick: number;
  /** Where and when a dungeon boss's warned slam will land. */
  bossSlam?: { x: number; y: number; impactTick: number; core?: true };
  /** Skittish species only: tick until which it runs from the player. */
  fleeUntilTick: number;
  /** Tame chance accumulated by offering food, in basis points. Halved by a missed snare. */
  captureBonusBps: number;
  encounterCooldownUntilTick: number;
  /**
   * Tame-chance state (taming-chance-plan.md). Optional so a creature that has
   * never been touched carries none of it; absent means 0. Never set to
   * `undefined` — canonicalizeGameState rejects it.
   */
  /** Tick until which it is staggered: no movement, no attacks, a tame bonus. */
  staggerUntilTick?: number;
  /** 1 once this creature has staggered; a creature staggers once per life. */
  staggerSpent?: number;
  /** Tick until which it is eating an offer, back to the player. */
  eatingUntilTick?: number;
  /** Failed snare throws at this creature; each adds a pity bonus. */
  snareMisses?: number;
  /** Tick until which a creature the player hit chases past its leash. Refreshed by every hit. */
  provokedUntilTick?: number;
  /**
   * Telegraphed attack (simulation/enemyWindup), the same fields a raider has.
   * Absent unless it is winding up or open after a miss.
   */
  windupStartTick?: number;
  impactTick?: number;
  /** Where the player stood when the wind-up began, in whole world pixels. */
  strikeX?: number;
  strikeY?: number;
  /** Until this tick the next player hit is a counter. */
  openUntilTick?: number;
}

/**
 * Danger-minute raiders. Unlike wild creatures these are hostile, real-time,
 * and never enter the turn-based encounter system: they walk at the nearest
 * purified base and break whatever stands between them and its facilities.
 * Every field is an integer so the canonical state hash stays valid mid-raid.
 */
export type RaiderKindId = 'scavenger' | 'breaker' | 'stalker' | 'spitter' | 'drifter' | 'poacher' | 'sentinel' | 'watcher';

export interface HollowShard {
  id: number;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  firedAtTick: number;
  damage: number;
  /** Fired by a Spitter guarding a ruin: it outlives the raid-night sweep. */
  field?: true;
}

/** A saved, finite wave entry; no hostile exists until its ground warning finishes. */
export interface RaidEmergenceState {
  id: string;
  areaKey: string;
  cycleIndex: number;
  kindId: RaiderKindId;
  x: number;
  y: number;
  level: number;
  warningAtTick: number;
  emergesAtTick: number;
}

export interface RaiderState {
  siegeStrike?: { target: string; tick: number };
  id: string;
  kindId: RaiderKindId;
  /** Integer world pixels. Raiders move whole pixels per tick, never fractions. */
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  /** Difficulty rank, from 1. Stamped at spawn; see WildCreatureState.level. */
  level: number;
  /** The structure currently being attacked; null while still walking. */
  targetBuildingId: string | null;
  nextAttackTick: number;
  /** Ground-rise animation starts here; absent on legacy enemies and roamers. */
  emergedAtTick?: number;
  /** A short-lived navigation waypoint around authored obstacles. */
  raidWaypoint?: { x: number; y: number; untilTick: number };
  /**
   * Set on hostiles that live in the world rather than arriving with a raid.
   * Roamers ignore buildings entirely, return home after the player escapes, and
   * survive the cycle-boundary sweep that clears a finished raid wave.
   */
  roaming?: boolean;
  /** A detected player stays a target until they escape the player-relative leash. */
  chasingPlayer?: boolean;
  /** Spawn point a roamer returns to once it loses interest; absent on raiders. */
  homeX?: number;
  homeY?: number;
  /**
   * Present on site guards: the derived site this roamer stands watch over.
   * Guards post at the site, leash at `outlands.guardLeashTiles`, sit outside
   * the roamer quota, and a kill counts toward that site's `guardsDefeated`.
   */
  siteId?: string;
  /**
   * Which encounter pays this Hollow's hunt reward (simulation/hollowHunts.ts):
   * a regional site guard, or a live raid wave. Absent on everything else,
   * bosses and scripted fights included, and those pay no hunt reward.
   */
  encounter?: 'regional' | 'wave';
  /** A Hollow Lieutenant sent by an area at top Heat: hunts without a leash, drops a Vault Key. */
  lieutenant?: boolean;
  /** Tick until which a roamer the player hit chases past its leash. Refreshed by every hit. */
  provokedUntilTick?: number;
  /**
   * Telegraphed attack (simulation/enemyWindup). While `impactTick` is set the
   * raider stands still and winds up; at that tick it strikes the marked spot
   * `strikeX`/`strikeY`, where the player stood when the wind-up began.
   */
  windupStartTick?: number;
  impactTick?: number;
  strikeX?: number;
  strikeY?: number;
  /** A charge uses the strike mark as its endpoint and the impact tick as its launch. */
  chargeOriginX?: number;
  chargeOriginY?: number;
  /** After a dodged swing: a player hit before this tick is a counter. */
  openUntilTick?: number;
  /** Reeling from a counter: no steps and no new wind-up before this tick. */
  staggerUntilTick?: number;
}

/** Present only on Turrets. Ammunition is arrows loaded by the player. */
export interface TurretState {
  ammo: number;
  nextFireTick: number;
}

/** Owned creatures deliberately have allocated IDs, separate from their spawn. */
export interface OwnedCreatureState {
  guard?: import('./siege').GuardPost;
  id: string;
  speciesId: SpeciesId;
  name: string;
  role: CreatureRole;
  /** Null means resting; an assigned Tuftle harvests that resource into a Storage Box (small). */
  assignment: GatherableResourceId | null;
  /** Stable building ID while working; null for rest/follow and legacy saves. */
  worksiteId: string | null;
  /** Absolute fixed-step tick when this creature may next perform work. */
  nextWorkTick: number;
  /** Stable Pen/Barn ID reserved by this creature; null when it is unhoused. */
  housingId?: string | null;
  /** Eligible producer time carried between online/offline settlement windows. */
  workRemainderMs?: number;
  /** Deterministic relationship progress; ability unlocks are derived from it. */
  bondXp: number;
  selectedBattleAbilityId: CompanionAbilityId;
  /** Shared across abilities; absent on older creatures means ready. */
  nextBattleAbilityTick?: number;
  /**
   * The level the creature was tamed at. Carried over rather than reset so
   * hunting down a high-level specimen is worth the trip — a tamed level 4
   * Snarlfox keeps the health and hitting power it had in the wild.
   *
   * Optional for the same reason `housingId` is: every roster creature that
   * predates levelling reads as level 1, and nothing has to rewrite a save to
   * say so.
   */
  level?: number;
}

export type ExpeditionRouteId = 'short-forage' | 'long-haul' | 'deep-survey';

/**
 * One creature sent out to work while the player is elsewhere — including
 * closed. Contents are not stored: the payout is derived from `rollIndex` and
 * the route, so a save cannot be edited to reroll a trip that is already under
 * way, and the same dispatch always brings back the same goods.
 */
export interface ExpeditionState {
  id: string;
  creatureId: string;
  routeId: ExpeditionRouteId;
  /** Whole milliseconds of travel left; zero means home with goods waiting. */
  remainingMs: number;
  /** Fixed at dispatch, so each trip pays differently but reproducibly. */
  rollIndex: number;
}

export type ToolDefinitionId =
  | 'wooden-axe' | 'wooden-pick' | 'wooden-sickle'
  | 'stone-axe' | 'stone-pick' | 'stone-sickle'
  | 'iron-axe' | 'iron-pick' | 'iron-sickle'
  | 'wooden-sword' | 'stone-sword' | 'iron-sword'
  | 'bow' | 'magic-staff'
  /** Bought from Tavi; casts at water instead of striking. */
  | 'willow-rod'
  | VariantToolDefinitionId;

/**
 * The field-only variant tools.
 *
 * Three grades above Iron, one per blueprint quality, for every tool kind. They
 * are never gated by level and never sold: the only way to make one is to find,
 * draft, or trade its blueprint and carry it home, which is what the whole
 * blueprint system exists to be for.
 */
export type VariantToolQuality = 'reinforced' | 'masterwork' | 'ancient';
export type VariantToolKind = 'axe' | 'pick' | 'sickle' | 'sword' | 'bow';
export type VariantToolDefinitionId = `${VariantToolQuality}-${VariantToolKind}`;

export interface EditableToolBalance {
  /** Full records keep the persisted shape stable and easy to validate. */
  craftCost: Record<GatherableResourceId, number>;
  maxDurability: number;
  actionTicks: number;
  wearPerHit: number;
  /** Reach in world pixels; for the Bow this is how far it can shoot. */
  rangePx: number;
  /** What one arrow deals before bonuses and multipliers. Bows only, and every bow has one. */
  shotDamage?: number;
  damageByTarget: Record<StrikeTarget, number>;
  /** Target scaling in basis points: 10,000 = 1×. Applied after stat bonuses. */
  damageMultiplierBpsByTarget: Record<StrikeTarget, number>;
  wearMultiplierByTarget: Record<StrikeTarget, number>;
}

export interface EditableResourceBalance {
  maxHp: number;
  yieldMin: number;
  yieldMax: number;
  /** Fixed yield used by creature workers. */
  yieldAmount: number;
  resource: GatherableResourceId;
  respawnTicks: number;
  hardness: number;
  minimumToolTier: number;
  berryYield: number;
}

/**
 * One raider kind's fighting profile. `speedPxPerTick` is deliberately whole
 * pixels: raider positions live in GameState and canonicalizeGameState rejects
 * non-integer numbers, so a fractional speed would break the state hash the
 * moment a raid started. Wall damage is a whole percent for the same reason.
 */
/**
 * What one Hollow kind goes for first. 'facilities' is the shipped raid
 * (facilities inside sheltered rooms, breaking walls on the way, turning on
 * a player it notices); 'player' always hunts the player; each part kind
 * walks to the nearest such part and breaks it, falling back to 'facilities'
 * once none are left.
 */
export type RaiderTargetPriority = 'player' | 'wall' | 'fence' | 'ceiling' | 'door' | 'pillar' | 'facilities';

export interface EditableRaiderBalance {
  maxHp: number;
  /** Admin: what this kind goes for first. Absent means 'facilities', the shipped raid. */
  targetPriority?: RaiderTargetPriority;
  speedPxPerTick: number;
  /**
   * Admin speed in tenths of a pixel per tick, for Hollow slower than 1 px/tick.
   * Positions stay whole pixels: the walk is spread over ticks (5 = a 1 px step
   * every other tick). Absent means `speedPxPerTick` × 10, so older saves move
   * exactly as before. See `raiderStepPx` in simulation/raids.ts.
   */
  speedTenthsPerTick?: number;
  /** Damage per landed hit against a wall or facility. */
  damage: number;
  /** Damage per landed hit against the player, tuned independently of `damage`. */
  playerDamage: number;
  attackCooldownTicks: number;
  /**
   * Telegraph before a hit on the player, in ticks; 0 hits instantly. Optional
   * so older saves fall back to the shipped value through gameRaiderDefinition.
   */
  windupTicks?: number;
  /** How long a dodged swing leaves this kind open to a counter, in ticks. */
  openTicks?: number;
  /** Whole percent applied to damage against walls and fences; 100 is unchanged. */
  wallDamagePercent: number;
  /** First raid night this kind can appear in, counting raids rather than cycles. */
  unlockCycle: number;
  /**
   * How close this kind notices an unsheltered player and gives chase, in world
   * pixels; 0 means never. Per kind rather than one number for every roamer so
   * a Drifter can be something you walk past and a Poacher something that
   * hunts you, and it matches the field wild creatures already carry.
   */
  aggroRangePx: number;
  /**
   * Level multiplier in basis points: 2500 is the 0.25x per level the Admin
   * panel shows. Basis points because every balance value has to stay a whole
   * number — canonicalizeGameState rejects fractions anywhere in state.
   */
  levelMultiplierBps: number;
}

/**
 * What a wave walks toward first. `purifier-last` exists because aiming the
 * whole wave at the Air Purifier ends shelter — and therefore the player's
 * life — before the base has lost anything else.
 *
 * `player-first` is the odd one out: it ranks the player above every building,
 * so a wave ignores the base and comes for them from anywhere on the map,
 * falling back to the building order only once the player is sealed in or down.
 */
export type RaidTargetPriority = 'purifier-first' | 'purifier-last' | 'nearest' | 'player-first';

/**
 * What a danger phase brings. The rotation and the player-facing names live in
 * content/dangerThreats.ts; the type is here because balance is keyed by it.
 */
export type DangerThreat = 'fog' | 'raid' | 'storm';

/** Raid cadence, wave composition, and the danger-minute exposure rule. */
export interface EditableRaidBalance {
  safePhaseSeconds: number;
  /**
   * How long the danger phase runs, per danger element. Separate values because
   * the two nights ask for different things: fog is survived by sitting still in
   * a purified room, so a long one is only a long wait, while a raid is played
   * out and wants room to breathe. The cycle length therefore varies with which
   * threat a cycle brings — see survivalCycle.
   */
  dangerPhaseSecondsByThreat: Record<DangerThreat, number>;
  /** Warning window: seconds into the danger phase before raiders appear. */
  spawnDelaySeconds: number;
  /** Seconds outside shelter before exposure starts draining health. */
  graceSeconds: number;
  /** Drain during the first second of exposure. */
  exposureDamagePerSecond: number;
  /** Added to the drain for every further exposed second; 0 keeps it flat. */
  exposureRampPerSecond: number;
  /** Ceiling the ramp climbs to, so exposure stays survivable-but-urgent. */
  exposureMaxDamagePerSecond: number;
  waveBaseSize: number;
  waveMaxSize: number;
  /** Extra raiders per completed raid, in fixed-point tenths. */
  waveGrowthTenths: number;
  /** Extra raiders per point of Homestead Rating, in fixed-point tenths. */
  waveRatingTenths: number;
  targetPriority: RaidTargetPriority;
}

/**
 * The Arcane Storm's cadence and bite. Kept separate from EditableRaidBalance
 * because nothing here is shared with a raid: the storm has no waves, no
 * shelter rule, and no exposure ramp — only a metronome and a radius.
 */
export interface EditableArcaneStormBalance {
  /** Seconds into the danger phase before the first impact lands. */
  firstImpactSeconds: number;
  /** Seconds between impacts thereafter. */
  intervalSeconds: number;
  /** How long a marker is visible before it lands — the whole dodge window. */
  telegraphSeconds: number;
  /** Radius of the damaging area, in tiles, measured from the marker centre. */
  impactRadiusTiles: number;
  /** Damage a caught player takes per impact. */
  playerDamage: number;
  /** Every Nth strike carries ore; 3 pays on strikes 3 and 6 of seven. */
  rewardEveryStrikes: number;
  /** Iron ore a rewarding strike leaves at its centre until the storm ends. */
  rewardIronOre: number;
}

/** Turret and player-bow numbers — everything that shoots back at a raid. */
export interface EditableDefenseBalance {
  turretDamage: number;
  turretCooldownTicks: number;
  turretRangeTiles: number;
  turretAmmoCapacity: number;
  /** Shots an idle turret contributes when its base is raided off-screen. */
  turretAbsentRoundShots: number;
  playerShotCooldownTicks: number;
  /** How close an unsheltered player must be before raiders come for them instead. */
  raiderAggroRangeTiles: number;
  /** How far a roamer will chase from its spawn before giving up and walking home. */
  roamerLeashTiles: number;
  /** Live roamers an area is kept stocked with. */
  roamersPerArea: number;
  /** Ticks between top-ups when an area is under its roamer quota. */
  roamerRespawnTicks: number;
}

export type WallMaterialId = 'wood' | 'thatch' | 'stone' | 'metal';
/** Every building that carries a health pool and can be reduced to rubble. */
export type StructureFacilityId =
  | 'field-cache' | 'workbench' | 'furnace' | 'bed' | 'air-purifier'
  | 'garden-bed' | 'woodlot-planter' | 'farm-counter' | 'small-pen' | 'barn'
  | 'stone-yard' | 'cart-dock'
  | 'warehouse' | 'logistics-hub'
  | 'war-table' | 'turret' | 'environment-marker';

export interface EditableStructureBalance {
  wallHp: Record<WallMaterialId, number>;
  facilityHp: Record<StructureFacilityId, number>;
}

/** A wild creature's battle profile; identity and abilities stay in content. */
export interface EditableCreatureBalance {
  maxHp: number;
  attackPower: number;
  defense: number;
  tameEaseBps: number;
  dodgeBps: number;
  moveSpeed: number;
  attackRange: number;
  /** Overworld profile. See CreatureDefinition.encounter for what each means. */
  speedPxPerTick: number;
  attackRangePx: number;
  attackIntervalTicks: number;
  /** Warning before each hit, inside the interval; 0 hits at once. */
  windupTicks: number;
  /** How long a dodged attack leaves it open to a counter. */
  openTicks: number;
  aggroRangePx: number;
  leashPx: number;
  preferredRangePx: number;
  /** Level multiplier in basis points; see EditableRaiderBalance. */
  levelMultiplierBps: number;
}

/**
 * How the world hands out levels, and how thickly it is populated.
 *
 * Levels are a function of distance from town rather than of player level: an
 * area the player cleared at level 3 stays a level 3 area, so travelling
 * further out is the thing that raises the stakes. See simulation/enemyLevels.
 */
export interface EditableWorldBalance {
  /** Tiles of distance from the town centre that buy one extra level. */
  levelBandTiles: number;
  /** Levels added for each ring of areas away from the home area. */
  levelsPerAreaRing: number;
  /** Ceiling no spawn passes, however far out it generates. */
  maxEnemyLevel: number;
  /** Wild creatures a freshly generated area is populated with. */
  creaturesPerArea: number;
}

/** Save-backed tuning edited by the in-game Admin panel. */
export interface GameBalanceState {
  /** Values shared by every character; starting values apply on creation. */
  characterDefaults: {
    startingHp: number;
    startingStamina: number;
    startingMana: number;
    startingAttributePoints: number;
    /**
     * Base recovery per second, in hundredths of a point so the saved document
     * stays whole-numbered while the Admin panel edits it as a decimal: 25 is
     * a quarter of a point per second. Used both by the overworld pulse and by
     * a battle turn.
     */
    hpRegenBaseHundredths: number;
    staminaRegenBaseHundredths: number;
    manaRegenBaseHundredths: number;
    /** Base pixels/second before per-character Speed and mount bonuses. */
    walkSpeed: number;
    /**
     * Sprint speed as tenths of the walking speed, so the published document
     * stays whole-numbered: 15 is the shipped 1.5x.
     */
    sprintSpeedTenths: number;
    /** Stamina spent for each full second of sprinting. */
    sprintStaminaPerSecond: number;
  };
  /**
   * What one point in an attribute buys. Every number the character sheet
   * promises per point lives here, so the whole progression curve is retunable
   * without a build. The `Max` entries cap a bonus no matter how many points go
   * in; without them a per-point change past a handful of points is invisible.
   *
   * Maximums derived at spend time — health, stamina, mana — are not
   * retroactive: raising `healthMaxHp` grows the next point spent, not the
   * ones already spent, the same way a published Walk Speed applies live while
   * a stored Max HP does not.
   *
   * Values whose key ends in `Hundredths` are fixed point: the number stored
   * is a hundredth of the value the player is promised, so a knob can be tuned
   * in decimals without putting a fraction into saved state.
   */
  attributeGains: {
    /** Strength: melee attack power, and damage per hit against resources. */
    strengthMeleeDamage: number;
    strengthGatherDamage: number;
    dexterityRangedDamage: number;
    magicDamage: number;
    /** Luck, in basis points where 10000 is 100%. */
    luckHitChanceBps: number;
    luckHitChanceMaxBps: number;
    luckDodgeChanceBps: number;
    luckDodgeChanceMaxBps: number;
    luckTamingChanceBps: number;
    luckTamingChanceMaxBps: number;
    luckDoubleDropChanceBps: number;
    luckDoubleDropChanceMaxBps: number;
    /** Speed: overworld pixels/second, and battle movement tiles. */
    speedWalkPxPerSecond: number;
    speedBattleTiles: number;
    speedBattleTilesMax: number;
    healthMaxHp: number;
    /** Health Regeneration: HP per second, in hundredths. 25 is 0.25 HP/s. */
    healthRegenHundredths: number;
    staminaMaxStamina: number;
    /** Stamina Regeneration: SP per second, in hundredths. */
    staminaRegenHundredths: number;
    /** Carry weight in hundredths, matching `bagWeight`. */
    carryWeightHundredths: number;
    manaMaxMana: number;
    /** Mana Regeneration: MP per second, in hundredths. */
    manaRegenHundredths: number;
  };
  /** Rewards applied once for every character level gained. */
  levelUp: {
    /** Points automatically added to every attribute. */
    attributePointsPerStat: number;
    /** Unassigned points the player can distribute from the character sheet. */
    spendableAttributePoints: number;
    /** Coins added to the purse. */
    coins: number;
  };
  /** Bag capacity and per-unit item weights, stored in hundredths for exact saves. */
  bagWeight: {
    capacityHundredths: number;
    itemHundredths: Record<BagItemId, number>;
  };
  /**
   * How the 3D overworld camera frames the character, in tenths of a degree so
   * the published document stays whole-numbered. Shared by every client: an
   * angle that stops one player feeling sick is the angle the game is shot at.
   */
  camera: {
    yawTenths: number;
    pitchTenths: number;
  };
  hands: {
    actionTicks: number;
    /** Bare-hand reach; also the reach of a bow used as a club. */
    rangePx: number;
    damageByTarget: Record<StrikeTarget, number>;
    /** Target scaling in basis points: 10,000 = 1×. Applied after stat bonuses. */
    damageMultiplierBpsByTarget: Record<StrikeTarget, number>;
  };
  lightning: {
    manaCost: number;
    cooldownTicks: number;
    rangePx: number;
    speedPxPerSecond: number;
    damageByTarget: Record<StrikeTarget, number>;
    /** Target scaling in basis points: 10,000 = 1×. Applied after stat bonuses. */
    damageMultiplierBpsByTarget: Record<StrikeTarget, number>;
  };
  /** Every spell other than Bolt (which keeps `lightning` above). */
  spells: EditableSpellBalance;
  /** Every equipment piece's bonuses (and crafted pieces' costs), keyed by definition id. */
  equipment: EquipmentBalance;
  /** Glyph numbers plus glyph costs. */
  glyphs: GlyphBalance;
  /** Every core spell modifier's numbers and the MP it adds (spell-modifiers-plan.md). */
  modifiers: import('../content/spellModifiers').ModifierBalance;
  /** What each rune does per level (content/runes.ts). */
  runes: import('../content/runes').RuneBalance;
  /** Each Masterwork's bonus (content/masterworks.ts). */
  masterworks: import('../content/masterworks').MasterworkBalance;
  /** Wand charges and how often wands turn up (content/wands.ts). */
  wands: import('../content/wands').WandBalance;
  /** What a spell level adds and how XP is earned (content/spellLevels.ts). */
  spellLevels: import('../content/spellLevels').SpellLevelBalance;
  objects: Record<ResourceNodeKind, EditableResourceBalance>;
  tools: Record<ToolDefinitionId, EditableToolBalance>;
  raiders: Record<RaiderKindId, EditableRaiderBalance>;
  raid: EditableRaidBalance;
  storm: EditableArcaneStormBalance;
  defense: EditableDefenseBalance;
  structures: EditableStructureBalance;
  creatures: Record<SpeciesId, EditableCreatureBalance>;
  world: EditableWorldBalance;
  blueprints: EditableBlueprintBalance;
  outlands: EditableOutlandsBalance;
}

/**
 * One area spell's numbers. The shape (chain, self, ground) stays content in
 * content/spells.ts; a field a shape does not use is kept but ignored, so the
 * document has one schema for all three. Zero switches burn and stun off.
 */
export interface EditableAreaSpellBalance {
  manaCost: number;
  cooldownTicks: number;
  /** Chain: reach to the first target. Ground: farthest aim point. Self: unused. */
  rangePx: number;
  /** Blast radius for self and ground spells; hop distance for chains. */
  radiusPx: number;
  baseDamage: number;
  /** Multiplier on the Magic bonus, in basis points: 10,000 = 1×. */
  bonusScaleBps: number;
  maxTargets: number;
  /** Ground spells: telegraph ticks between the cast and the impact. */
  delayTicks: number;
  /** Chains: each hop keeps this share of the previous hop's damage. */
  hopFalloffBps: number;
  burnDamage: number;
  burnPulses: number;
  stunTicks: number;
}

export interface EditableSpellBalance {
  fireball: {
    cooldownTicks: number;
    rangePx: number;
    speedPxPerSecond: number;
    /** Damage per MP spent, in basis points: 10,000 = 1 damage per MP. */
    damagePerManaBps: number;
    /**
     * Multiplier on that figure against living enemies only, before gear and
     * staff: temple seals and cores keep reading the plain per-MP figure.
     */
    enemyDamageBps: number;
  };
  levitation: {
    /** Whole MP drained per second while floating; 0 floats for free. */
    manaPerSecond: number;
    /** Float height above the cast point, in thousandths of a block. */
    liftMilliblocks: number;
    cooldownTicks: number;
  };
  shield: {
    manaCost: number;
    durationTicks: number;
    cooldownTicks: number;
  };
  area: Record<AreaSpellId, EditableAreaSpellBalance>;
}

/**
 * How often blueprints are found, and how good they are when they are.
 *
 * Every number a player could feel about the drop system lives here rather than
 * in module constants, because this is the one part of the game where "how long
 * until the next one" is the entire experience. A find that arrives twice as
 * often is a different game, and finding that out should not need a build.
 */
/** Field sites: refill rhythm, search times and guards. See content/sites. */
export interface EditableOutlandsBalance {
  /** Survival cycles between refills. */
  restockCycles: number;
  /** Ordinary sites generated per area. */
  sitesPerArea: number;
  /** Ticks to search an ordinary container. */
  searchTicks: number;
  /** Ticks to search a site's strongbox. */
  strongboxSearchTicks: number;
  /** Guards posted at an ordinary site. */
  guardsPerSite: number;
  /** How far, in tiles, a guard chases from its post. */
  guardLeashTiles: number;
  /** Basis-point chance a strongbox carries a blueprint this refill. */
  strongboxBlueprintBps: number;
  /** Extra uncommon loot entries when a container is searched in a danger phase. */
  dangerBonusRolls: number;
  /* Hollow Heat (heat-and-vaults-plan.md): what warms an area, and how fast it cools. */
  heatPerCrate: number;
  heatPerStrongbox: number;
  heatPerVaultDoor: number;
  heatPerGuardKill: number;
  heatPerRoamerKill: number;
  heatPerRecall: number;
  /** Ticks for an area to lose one point of heat. */
  heatDecayTicksPerPoint: number;
  /** Heat removed when a Hollow Lieutenant falls. */
  heatLieutenantCooling: number;
  /* Warden Vaults and the Recall Flare. */
  vaultGuards: number;
  vaultDoorSearchTicks: number;
  /** Strongboxes searched per Vault Key, jittered like a blueprint counter. 0 switches it off. */
  strongboxesPerVaultKey: number;
  recallChannelTicks: number;
  recallRadiusTiles: number;
  recallAlertTiles: number;
}

/** How stirred up one area is. Current heat decays lazily from `atTick`. */
export interface RegionHeatRecord {
  /** 0–100 at `atTick`. */
  heat: number;
  atTick: number;
}

/** A lit Recall Flare: stay within reach of it until the channel completes. */
export interface ActiveRecall {
  areaKey: string;
  x: number;
  y: number;
  completesAtTick: number;
}

export interface SiteProgress {
  /** The refill this record describes. */
  restockIndex: number;
  /** Container indices searched this refill, ascending. */
  searched: number[];
  /** Guards killed this refill. */
  guardsDefeated: number;
  /** The region's own Hollow is one of them, so it stays gone until the refill. */
  regionalDefeated?: true;
}

/** Records behind the regional hunts and their raid-night share (simulation/hollowHunts.ts). */
export interface HollowHuntState {
  /** The survival cycle `raidPaid` belongs to; null before any wave has paid. */
  raidCycle: number | null;
  /** Kinds whose first wave defeat has paid this cycle, in the order they fell. */
  raidPaid: RaiderKindId[];
  /** Rewarded Spitters toward the next Elarium: 0 or 1. */
  spitters: number;
  /** Ruins an older save left guarded or half cleared: they keep that roster for this refill. */
  legacySites?: { restockIndex: number; siteIds: string[] };
}

export function createHollowHuntState(): HollowHuntState {
  return { raidCycle: null, raidPaid: [], spitters: 0 };
}

export interface ActiveSearch {
  siteId: string;
  containerIndex: number;
  /** Whole pixels where the search began; moving more than 4 px cancels it. */
  startX: number;
  startY: number;
  hpAtStart: number;
  completesAtTick: number;
}

/** A commission taken from a board. Parameters are fixed at accept time. */
export interface ActiveCommission {
  /** `${restockIndex}:${slot}`, unique per offer. */
  key: string;
  type: 'recover' | 'cull' | 'deliver' | 'survey';
  areaKey: string;
  siteId: string | null;
  /** Deliver only: what to hand in. */
  resource: ResourceId | null;
  target: number;
  progress: number;
  rewardCoins: number;
  rewardStanding: number;
  rewardResource: ResourceId | null;
  rewardAmount: number;
}

/** Board commissions and the reputation they earn. See simulation/commissions. */
export interface CommissionsState {
  standing: number;
  /** The refill `resolvedOfferKeys` belongs to; an older one reads as empty. */
  rotationIndex: number;
  /** Offers accepted, reported or abandoned this rotation, so they leave the board. */
  resolvedOfferKeys: string[];
  active: ActiveCommission[];
  /** Lifetime commissions reported. */
  completed: number;
}

export interface EditableBlueprintBalance {
  /**
   * Nodes of each kind depleted per blueprint, before jitter. The counter is
   * per node kind *per area theme*, so these are the same everywhere: a biome
   * changes what a find is worth, never how long it takes.
   */
  nodeTargets: Record<ResourceNodeKind, number>;
  /** Raiders defeated per blueprint, before jitter. */
  raiderTarget: number;
  /** Defeats of one species per blueprint from that species, before jitter. */
  creatureTarget: number;
  /**
   * How far a target may wander from its base, in basis points: 2000 spreads a
   * 20-target over 16–24. Zero makes every counter exact and countable, which
   * is precisely the feeling this number exists to prevent.
   */
  jitterBps: number;
  /**
   * Odds a node find comes out Rare rather than Common, by region. This is the
   * risk dial: a marsh find is worth six of a meadow one, and it is the only
   * reason to gather anywhere unpleasant.
   */
  rareShareBpsByTheme: Record<AreaThemeId, number>;
  /**
   * Multiplier applied to the rare share while poison fog is up, in basis
   * points where 10000 is unchanged. Working outside in fog is the risk; better
   * paper is what it buys.
   */
  fogRareMultiplierBps: number;
  /** Ceiling the fog multiplier climbs to, so a find never becomes reliably Rare. */
  rareShareMaxBps: number;
  /** Relative tier weights for a raider drop. Members of a tier split its share. */
  raiderTierWeights: { common: number; rare: number; epic: number };
  /** Relative tier weights for a storm cache's blueprint. */
  stormCacheTierWeights: { rare: number; epic: number; legendary: number };
  /** Caches the arcane storm scatters across the area it starts in. */
  stormCachesPerStorm: number;
  /**
   * Odds one of those caches holds a blueprint at all. Below 10000 on purpose:
   * a cache that always pays is a checklist, and the walk through a storm has
   * to be a gamble to be worth telling anyone about.
   */
  stormCacheBlueprintBps: number;
}

export interface ToolInstance {
  instanceId: string;
  definitionId: ToolDefinitionId;
  durability: number;
  maxDurability: number;
  /** Independent Weaponsmith contract ranks. Rank zero is the crafted tool. */
  powerRank: number;
  speedRank: number;
  durabilityRank: number;
  /** Bows only: Isolde's Draw ranks, each adding arrow damage. Absent means 0. */
  drawRank?: number;
}

export type BuildingDefinitionId =
  | 'thatch-ceiling' | 'wood-ceiling' | 'stone-ceiling' | 'metal-ceiling'
  // Player surfaces — the cells that define environment area.
  | 'thatch-floor' | 'wood-floor' | 'stone-floor' | 'metal-floor'
  | 'thatch-ground' | 'wood-ground' | 'stone-ground' | 'metal-ground'
  // Boundary parts — walls/doors close floors; fences/gates close ground.
  | 'thatch-wall' | 'wood-wall' | 'thatch-door' | 'wood-door'
  | 'thatch-fence' | 'wood-fence' | 'thatch-gate' | 'wood-gate'
  | 'stone-wall' | 'metal-wall' | 'stone-door' | 'metal-door'
  | 'stone-fence' | 'metal-fence' | 'stone-gate' | 'metal-gate'
  // Landscaping tiles — persisted build pieces that override local terrain.
  | 'wood-bridge' | 'stone-bridge' | 'water'
  // Structures you can climb.
  | 'wood-stairs'
  // One-storey columns that hold up ceilings away from walls.
  | 'wood-pillar' | 'stone-pillar'
  // The marker that anchors a named environment; its ID is the environment ID.
  | 'environment-marker'
  // Facilities.
  | 'field-cache' | 'workbench' | 'furnace' | 'bed' | 'air-purifier'
  | 'woodlot-planter' | 'garden-bed' | 'farm-counter' | 'small-pen' | 'barn'
  | 'stone-yard' | 'cart-dock'
  | 'warehouse' | 'logistics-hub'
  // Defence facilities, used by the danger-minute raid.
  | 'war-table' | 'turret'
  // A spell target that never falls (practiceDummies.ts).
  | 'practice-dummy';

export type ProcessingRecipeId = 'iron-ingot';

export interface FurnaceQueueItem {
  recipe: ProcessingRecipeId;
  /** Whole milliseconds remaining; zero means output is waiting to collect. */
  remainingWorkMs: number;
  /** Inputs are removed atomically on enqueue and remain visible in the save. */
  reservedInputs: Readonly<Partial<Record<GatherableResourceId, number>>>;
  /** Completed units retained at the Furnace, never an invisible backlog. */
  completedOutput: number;
  /** Persisted presentation/diagnostic flag, updated by every queue settlement. */
  blocked: boolean;
}

export interface FurnaceState {
  queue: FurnaceQueueItem[];
}

/** Finite producer output retained by one Pen/Barn until explicitly collected. */
export interface WorkerHousingState {
  bin: {
    fiber: number;
    berry: number;
  };
}

export function createWorkerHousingState(): WorkerHousingState {
  return { bin: { fiber: 0, berry: 0 } };
}

/** Finite output retained by a dedicated worker facility such as a Stone Yard. */
export interface WorkerProducerState {
  bin: { stone: number };
}

export function createWorkerProducerState(): WorkerProducerState {
  return { bin: { stone: 0 } };
}

/** Stable Cart Dock link plus entry-edge bookkeeping and player-facing feedback. */
export interface CartDockState {
  linkedStorageId: string | null;
  playerInside: boolean;
  lastTransferMessage: string | null;
}

export function createCartDockState(): CartDockState {
  return { linkedStorageId: null, playerInside: false, lastTransferMessage: null };
}

/** One stable, ordered automation link owned by a Logistics Hub. */
export interface LogisticsRouteState {
  sourceWorkerId: string;
  destinationContainerIds: string[];
}

export interface LogisticsHubState {
  routes: LogisticsRouteState[];
  lastRoutingMessage: string | null;
}

export function createLogisticsHubState(): LogisticsHubState {
  return { routes: [], lastRoutingMessage: null };
}

/**
 * Deterministic Garden Bed growth bookkeeping. Integer ticks only; environment
 * validity is always re-derived from wall geometry, never persisted here.
 */
export interface GardenBedState {
  /** Fixed-step ticks of valid growth accumulated toward the next batch. */
  progressTicks: number;
  /** Grown fiber waiting in the bed until the player harvests it. */
  readyFiber: number;
  /** Absolute tick when growth may next advance; prevents double-granting. */
  nextGrowthTick: number;
}

export function createGardenBedState(tick: number): GardenBedState {
  return { progressTicks: 0, readyFiber: 0, nextGrowthTick: tick + GARDEN_BED_GROWTH_STEP_TICKS };
}

export interface WoodlotPlanterState {
  progressTicks: number;
  readyWood: number;
  nextGrowthTick: number;
}

export function createWoodlotPlanterState(tick: number): WoodlotPlanterState {
  return { progressTicks: 0, readyWood: 0, nextGrowthTick: tick + WOODLOT_GROWTH_STEP_TICKS };
}

/**
 * A blueprint lying in the world — dropped on death, or put down deliberately
 * to hand to another player. Both cases use the same rules, because a trade
 * handoff should be its own tense moment rather than a safe one.
 */
export interface BlueprintGroundDrop {
  id: string;
  blueprintId: string;
  x: number;
  y: number;
  /** Absolute tick when it is gone for good. Never null: nothing waits forever. */
  expiresAtTick: number;
}

/**
 * A tool lying in the world after being put down from the Bag.
 *
 * The whole instance travels with the drop rather than just its definition id:
 * a tool's wear and its three contract ranks are what make it that tool, and a
 * player who puts down a rank-3 axe at half durability must pick up the same
 * axe, not a fresh one.
 */
export interface ToolGroundDrop {
  id: string;
  tool: ToolInstance;
  x: number;
  y: number;
  /** Absolute tick when it is gone for good. Never null: nothing waits forever. */
  expiresAtTick: number;
}

/**
 * One physical blueprint in the bag. Instances are distinct so duplicates can
 * be carried, sold, traded, or scrapped one at a time — the id says which
 * recipe, the instanceId says which piece of paper.
 */
export interface CarriedBlueprint {
  instanceId: string;
  blueprintId: string;
}

export type StairFacing = 'north' | 'east' | 'south' | 'west';

export interface BuildingState {
  defenseSupply?: boolean;
  fitting?: import('./siege').Fitting;
  triggerTick?: number;
  /** Stable, persisted entity ID allocated from nextEntityId. */
  id: string;
  definitionId: BuildingDefinitionId;
  /** Top-left footprint position in whole world tiles. */
  tileX: number;
  tileY: number;
  /** Exactly two orientations: the catalog orientation and 90 degrees clockwise. */
  rotated?: boolean;
  /** Boundary parts occupy this edge of the anchor cell, never the cell. */
  boundaryEdge?: BoundaryEdge;
  /** Short fences only: edges covered when fewer than the catalog length (always 1). */
  span?: number;
  /** Wall block's vertical index; absent means the original ground-level block. */
  wallLevel?: number;
  /** Ceiling height in wall blocks above ground. */
  ceilingLevel?: number;
  /** Stairs only: the direction you walk to climb them. */
  stairFacing?: StairFacing;
  /** Stairs only: the roof height (in wall blocks) they stand on; absent means the ground. */
  stairLevel?: number;
  /** Present only on Environment Markers; the marker declares the region kind. */
  environmentKind?: EnvironmentKind;
  /** Present only on Storage Boxes (small). Kept on the building so contents persist. */
  storage?: StorageInventoryState;
  /** Explicit stack boundaries for its six inventory spaces. */
  storageStacks?: Partial<InventoryStackState>;
  /** Non-stackable tools stored in this box. */
  storedTools?: ToolInstance[];
  storedEquipment?: import('./equipment').EquipmentInstance[];
  /** Unregistered blueprints stashed here; each one keeps radiating raider heat. */
  storedBlueprints?: CarriedBlueprint[];
  /** Present only on Garden Beds. Growth state persists on the building. */
  garden?: GardenBedState;
  /** Present only on Woodlot Planters. Sapling growth persists on the building. */
  woodlot?: WoodlotPlanterState;
  /** Present only on Furnaces. */
  furnace?: FurnaceState;
  /** Present only on Small Pens and Barns. */
  housing?: WorkerHousingState;
  /** Present only on Stone Yards. */
  producer?: WorkerProducerState;
  /** Present only on Cart Docks. */
  cartDock?: CartDockState;
  /** Present only on Logistics Hubs. */
  logistics?: LogisticsHubState;
  /** Present only on Turrets. Loaded ammunition persists between raids. */
  turret?: TurretState;
  /**
   * Facility level, 2 or 3, bought with salvage. Absent means level 1, the
   * same convention `hp` uses, so older saves need no rewrite. See
   * simulation/facilityLevels for every effect a level has.
   */
  level?: number;
  /**
   * Structural health, written only once a wall has actually been damaged.
   * Absent means undamaged, so older saves read as full health without a
   * migration and an untouched wall costs nothing to persist.
   */
  hp?: number;
}

/**
 * One blueprint source's progress toward its next find.
 *
 * `cycle` is not a statistic — it is the seed input that makes each payout's
 * jittered target a different number, so a player who has just watched a
 * counter pay at 17 trees cannot conclude the next one is also 17.
 */
export interface BlueprintProgress {
  /** Nodes depleted, or enemies defeated, since this source last paid. */
  struck: number;
  /** How many times this source has already paid. */
  cycle: number;
}

/**
 * The single serializable authoritative game state. Resource HP, inventory,
 * tools, and cooldowns live here so gathering is deterministic and reload-safe.
 */
/** One spell's mastery: uses toward the next rank, and the modifiers slotted in it. */
export interface SpellMasteryState {
  /** XP earned by this spell; its level comes from it (content/spellLevels.ts). */
  xp: number;
  /** Retired mastery paths (spell-modifiers-plan.md): always empty since save 150. */
  paths: number[];
  /** Slotted modifiers, at most one per slot its level opens (spell-modifiers-plan.md, Phase 3). */
  modifiers?: import('../content/spellModifiers').SpellModifierId[];
}

export interface GameState {
  /** Optional authored surface-adventure progress; absent means undiscovered. */
  silverfall?: import('./silverfall').SilverfallProgress;
  /** Permanent field-guide discoveries, independent of current possessions. */
  codex: { resources: ResourceId[]; creatures: SpeciesId[] };
  restoration: RestorationState;
  /** The civic rebuild's ledger: lays per building, cure days, today's count. */
  civic: CivicProgressState;
  /** Potion cooldown and Kael's records (shared-elaris-plan.md, Phase 3). */
  townServices: TownServicesState;
  onboarding: OpeningChapterState;
  seed: number;
  rngState: number;
  tick: number;
  /** First unsafe tick in this danger phase; cleared outright by reaching shelter. */
  dangerExposureStartedAtTick: number | null;
  /** Non-null from defeat until the player explicitly chooses a destination. */
  pendingRespawn: PendingRespawnState | null;
  /** Brief protection after awakening, principally to prevent a raider spawn loop. */
  respawnProtectionUntilTick: number | null;
  /** The bag left where the player last fell, or null once recovered or expired. */
  deathCache: DeathCacheState | null;
  player: PlayerState;
  /** A workbench-crafted portable rowboat. Ownership is durable and unique. */
  rowboatOwned?: boolean;
  /**
   * A workbench-crafted bow. Arrows are inert without it: every shot — the
   * raid-night shot and the ranged encounter action alike — asks for this
   * first, so ammunition alone never makes the player a shooter.
   */
  /**
   * First tick at which the worn Cloth Mask's filter has run out, or null when
   * none is worn. A mask is drawn from the stack automatically the moment
   * poison fog would otherwise start draining health.
   */
  clothMaskActiveUntilTick: number | null;
  currentArea: AreaDescriptor;
  visitedAreas: Record<string, AreaSnapshot>;
  inventory: InventoryState;
  /** Explicit stack boundaries created by Split Stack. */
  inventoryStacks: InventoryStackState;
  /**
   * Permanent Reinforced Pack ranks bought from Garrick. Kept out of
   * `gameBalance.bagWeight` deliberately: that record is Admin-tunable, and a
   * retune must never silently erase something the player paid coins for.
   */
  packRanks: number;
  /** Arcane Study purchases from Selene; each one raises the price of the next. */
  arcaneStudyPurchases: number;
  /**
   * Stable definition IDs of every blueprint the player knows. Grown only by
   * `learnBlueprint` — core level/quest grants and workbench registration.
   */
  unlockedItemIds: string[];
  /**
   * Core blueprints earned but not yet collected. A level-up drops its grants
   * here rather than straight into the known set, so the Blueprints tab can
   * hold the `????` until the player taps the banner and sees the reveal.
   */
  pendingBlueprintGrantIds: string[];
  /**
   * Supplementary blueprints found in the field and not yet registered. These
   * are the losable ones: they sit in the bag taking a slot each, they draw
   * raiders, and they only become knowledge at a workbench.
   */
  carriedBlueprints: CarriedBlueprint[];
  /** Blueprints lying in the world, each on its own expiry. */
  blueprintDrops: BlueprintGroundDrop[];
  /** Tools put down from the Bag, each on its own expiry. */
  toolDrops: ToolGroundDrop[];
  /**
   * How close each blueprint source is to paying out. See simulation/blueprintFinds.
   *
   * Sparse: a key appears the first time that source is worked, so a save
   * carries counters for the regions the player has actually been to rather
   * than a full matrix of every theme against every node kind.
   */
  blueprintProgress: Record<string, BlueprintProgress>;
  /**
   * Per-site search and guard records, keyed by derived site id. Sparse: a
   * record appears when the player first comes within range of a site, which
   * is also what marks the site discovered. A record whose `restockIndex` is
   * behind the current one describes a refill that has already turned over.
   */
  siteProgress: Record<string, SiteProgress>;
  /** Regional hunt rewards: raid-night cap, Spitter pair and guard hand-over. */
  hollowHunts: HollowHuntState;
  /** The container search under way, or null. Cancelled by movement or damage. */
  activeSearch: ActiveSearch | null;
  /** Hollow Heat per area key. Sparse; see simulation/regionHeat. */
  regionHeat: Record<string, RegionHeatRecord>;
  /** The Recall Flare being channelled, or null. */
  activeRecall: ActiveRecall | null;
  /** Board commissions, standing and the current rotation. */
  commissions: CommissionsState;
  /** Repeatable lost-cart runs. See simulation/supplyRuns. */
  supplyRuns: import('./supplyRuns').SupplyRunsState;
  /** Rod fishing: the cast counter, any active session and the fish journal. */
  fishing: FishingState;
  /** Timed quest challenges: the one running, those won, and the last result card. */
  questChallenges: import('./questChallenges').QuestChallengeState;
  /** The first walk through the Ruins of Elaris (simulation/ruinsArrival.ts). */
  ruinsArrival: import('./ruinsArrival').RuinsArrivalState;
  /** Selene's "Letters on the Pane" questline (simulation/keeperChapter.ts). */
  keeper: import('./keeperChapter').KeeperState;
  /** Single fixed-point Phase 1 currency. One integer unit is one coin. */
  coins: number;
  /** Lifetime units sold, used by economy objectives and diagnostics. */
  resourcesSold: number;
  /** Sticky discovery: trained copies may only be ordered after a first tame. */
  firstTamedSpeciesIds: SpeciesId[];
  resourcesCollected: ResourceCollectionState;
  /** Fixed-point deterministic-yield carry, one remainder per resource. */
  yieldRemainderByResource: Record<GatherableResourceId, number>;
  /** Number of successful repair commands, used by the tutorial milestone. */
  repairsMade: number;
  /** Durable quest history; predicates are still re-evaluated on every load. */
  completedQuestIds: string[];
  claimedQuestRewardIds: string[];
  /** Minimal durable memory for authored conversations and one-time moments. */
  npcMemory: NpcMemoryState;
  npcConsequences: NpcConsequencesState;
  /** Non-derivable lifetime counters for optional and mastery quests. */
  questProgress: QuestProgressState;
  /** Landmark discoveries and cycle-scoped regional gathering contracts. */
  regionalProgress: RegionalProgressState;
  /** Lifetime resources delivered by creature work, even after cache withdrawal. */
  workerResourcesProduced: number;
  groundDrops: GroundDropState[];
  /** Findable one-shot containers in the current area. */
  containers: WorldContainerState[];
  buildings: BuildingState[];
  /**
   * The public Storage Box in front of the Elaris Market: one box in the
   * street, but each player's own contents (elarisStorage.ts).
   */
  publicStorage: BuildingState;
  /** Highest valid enclosed area tier ever reached; never decreases. */
  highestAreaTierEver: AreaTier | 0;
  /**
   * Highest Homestead Rating ever reached, in fixed-point tenths so the
   * canonical state stays integer-only. Sticky: demolition never lowers it.
   */
  highestRatingEverTenths: number;
  resourceNodes: ResourceNodeState[];
  wildCreatures: WildCreatureState[];
  /** Live wave raiders, resident roamers/guards, and chasers carried across a border. */
  raiders: RaiderState[];
  /** Arrows in flight, in fixed-point thousandths; null before the first shot. */
  /** Optional for saves created before selectable magic. */
  selectedMagic?: import('./magicStatus').MagicAbility;
  /**
   * Spells this player has earned, in rune-bar order. Bolt is taught by Lyra;
   * Fireball, Levitation and Shield are earned at the elemental temples.
   */
  unlockedMagic: import('./magicStatus').MagicAbility[];
  /** The magic hotbar: exactly four slots, each a spell with its own runes, or empty (runes.ts). */
  magicSlots: (import('./runes').MagicSlot | null)[];
  /** The slot in hand; it counts only while it holds `selectedMagic`. */
  selectedMagicSlot?: number;
  /** Unlocked runes, their XP, and the magic bar that unlocks them (runes.ts). */
  runeBook: import('./runes').RuneBook;
  /**
   * Spell mastery (magic-and-tools-plan.md, "Spell upgrades"): per spell, the
   * uses counted toward its next rank and the path picked at each rank so far
   * (index into that rank's options). Absent spells have no uses yet.
   */
  spellMastery: Partial<Record<import('./magicStatus').MagicAbility, SpellMasteryState>>;
  /** Crafted glyphs not socketed into any spell, by glyph (Phase 3b). */
  glyphStash: Partial<Record<import('../content/glyphs').GlyphId, number>>;
  /** Modifiers learned for good, in SPELL_MODIFIER_IDS order (spell-modifiers-plan.md). */
  learnedModifiers: import('../content/spellModifiers').SpellModifierId[];
  /** Every combo cast, and the Masterworks found (grimoire.ts). */
  grimoire: import('./grimoire').GrimoireState;
  /** The wand belt, at most MAX_WANDS, oldest first (wands.ts). */
  wands: import('../content/wands').SpellWand[];
  /** The wand in hand; null casts the selected rune. */
  drawnWandId: string | null;
  /** Wands ever found; decides what the next one holds. */
  wandsFound: number;
  /** Burns, stuns and ground spells mid-telegraph in the current area; null before the first area spell. */
  spellField: import('./spellStatus').SpellFieldState | null;
  /** Per-player temple progress and Lyra's temple chapter (durable). */
  elementalTemples: import('../content/temples').ElementalTempleState;
  /**
   * The temple interior the player is inside, or null. Instance state only:
   * puzzle parts, the boss and their clocks. Player progress lives above.
   */
  templeInstance: import('../content/temples').TempleInstanceState | null;
  levitationPaidUntilTick?: number;
  magicShieldUntilTick?: number;
  /** A Gale dash under way: from the origin along (dx, dy) thousandths, ending at untilTick. */
  galeDash?: { originX: number; originY: number; dx: number; dy: number; startTick: number; untilTick: number };
  playerArrowFlight: PlayerArrowFlightState | null;
  /** Scheduled arcane strikes for the storm currently running, if any. */
  arcaneStorm: ArcaneStormState;
  /** Survival cycle index the raid bookkeeping below belongs to; null before any raid. */
  /** Optional for saves written before staggered ground emergence. */
  raidEmergences?: RaidEmergenceState[];
  hollowShards?: HollowShard[];
  raidCycleIndex: number | null;
  /**
   * Area keys already settled this cycle, live or abstractly. An area the
   * player defended in person is recorded the moment its wave spawns, so the
   * end-of-round absent-base pass can never bill the same base twice.
   */
  homesteadDefense?: import('./homesteadDefense').HomesteadDefense;
  raidSettledAreaKeys: string[];
  ownedCreatures: OwnedCreatureState[];
  /** Creatures currently away on a route; they are unavailable until they return. */
  expeditions: ExpeditionState[];
  /** Lifetime dispatches; also the roll index handed to the next expedition. */
  expeditionsDispatched: number;
  /** One active follower may support ordinary encounters. */
  battleCompanionId: string | null;
  tools: ToolInstance[];
  equippedToolId: string | null;
  equipment: import('./equipment').EquipmentInstance[];
  equippedEquipment: import('./equipment').EquippedEquipment;
  equipmentDrops: import('./equipment').EquipmentDrop[];
  nextEntityId: number;
  actionCooldownUntilTick: number;
  /** Authoritative, per-save gameplay tuning; Admin updates persist here. */
  gameBalance: GameBalanceState;
}

export function createInitialState(seed: number, suppliedBalance?: GameBalanceState): GameState {
  const gameBalance = structuredClone(suppliedBalance ?? createDefaultGameBalance());
  return {
    codex: { resources: [], creatures: [] },
    onboarding: createOpeningChapter(seed),
    restoration: createRestorationState(),
    questChallenges: { active: null, won: [], lastResult: null },
    ruinsArrival: { step: 0 },
    keeper: { step: 0 },
    civic: createCivicProgressState(),
    townServices: createTownServicesState(),
    seed,
    rngState: seed >>> 0,
    tick: 0,
    dangerExposureStartedAtTick: null,
    pendingRespawn: null,
    respawnProtectionUntilTick: null,
    deathCache: null,
    player: createPlayerState(gameBalance),
    rowboatOwned: false,
    clothMaskActiveUntilTick: null,
    currentArea: { key: '0,0', x: 0, y: 0, name: 'Elaris', theme: 'elaris', seed },
    visitedAreas: {},
    inventory: {
      wood: 0, stone: 0, fiber: 0, 'iron-ore': 0, 'iron-ingot': 0,
      'taming-snare': 0, 'reinforced-snare': 0, berry: 2, arrow: 5, 'cloth-mask': 0,
      'safeguard-charm': 0, 'draft-parchment': 0,
      'tuftle-down': 0, 'craghopper-shell': 0, 'stag-antler': 0, 'snarlfox-pelt': 0,
      'masonmole-claw': 0, 'boar-tusk': 0, 'quillfinch-quill': 0, 'mistmoth-scale': 0,
      'slingtail-stone': 0,
      'scrap-iron': 0, 'clockwork': 0, 'lens': 0, 'arcane-dust': 0, 'construct-core': 0, 'ancient-alloy': 0, 'sealed-satchel': 0, 'vault-key': 0, 'recall-flare': 0,
      ...fishRecord(() => 0),
      ...townSupplyRecord(() => 0),
    },
    inventoryStacks: {
      wood: [], stone: [], fiber: [], 'iron-ore': [], 'iron-ingot': [],
      'taming-snare': [], 'reinforced-snare': [], berry: [2], arrow: [5], 'cloth-mask': [],
      'safeguard-charm': [], 'draft-parchment': [],
      'tuftle-down': [], 'craghopper-shell': [], 'stag-antler': [], 'snarlfox-pelt': [],
      'masonmole-claw': [], 'boar-tusk': [], 'quillfinch-quill': [], 'mistmoth-scale': [],
      'slingtail-stone': [],
      'scrap-iron': [], 'clockwork': [], 'lens': [], 'arcane-dust': [], 'construct-core': [], 'ancient-alloy': [], 'sealed-satchel': [], 'vault-key': [], 'recall-flare': [],
      ...fishRecord((): number[] => []),
      ...townSupplyRecord((): number[] => []),
    },
    packRanks: 0,
    arcaneStudyPurchases: 0,
    // The level-1 gate is knowledge a character starts with, not something they
    // collect from a banner they never saw earned.
    unlockedItemIds: [...blueprintsGrantedAtLevel(1)],
    pendingBlueprintGrantIds: [],
    carriedBlueprints: [],
    blueprintDrops: [],
    toolDrops: [],
    blueprintProgress: {},
    siteProgress: {},
    hollowHunts: createHollowHuntState(),
    activeSearch: null,
    regionHeat: {},
    activeRecall: null,
    supplyRuns: { completed: 0, route: 0, active: null, readyAtTick: 0, lastAreaKey: null },
    commissions: { standing: 0, rotationIndex: 0, resolvedOfferKeys: [], active: [], completed: 0 },
    fishing: { castIndex: 0, session: null, journal: {} },
    coins: 0,
    resourcesSold: 0,
    firstTamedSpeciesIds: [],
    resourcesCollected: { wood: 0, stone: 0, fiber: 0, 'iron-ore': 0, 'iron-ingot': 0 },
    yieldRemainderByResource: { wood: 0, stone: 0, fiber: 0, 'iron-ore': 0, 'iron-ingot': 0 },
    repairsMade: 0,
    completedQuestIds: [],
    claimedQuestRewardIds: [],
    npcMemory: createNpcMemoryState(),
    npcConsequences: createNpcConsequencesState(),
    questProgress: createQuestProgressState(),
    regionalProgress: createRegionalProgressState(),
    workerResourcesProduced: 0,
    groundDrops: [],
    containers: generateAreaContainers(seed, '', true, { x: 0, y: 0, theme: 'elaris' }, seed, '0,0'),
    buildings: [],
    publicStorage: createElarisPublicStorage(),
    highestAreaTierEver: 0,
    highestRatingEverTenths: 0,
    resourceNodes: generateResourceNodes(seed, gameBalance.objects),
    wildCreatures: [...generateWildCreatures(seed, '', true, undefined, seed, '0,0', gameBalance.world), generateOpeningTuftle(seed)],
    raiders: [],
    playerArrowFlight: null,
    unlockedMagic: [],
    magicSlots: [null, null, null, null],
    runeBook: { xp: 0, chosen: 0, learned: {} },
    spellMastery: {},
    glyphStash: {},
    learnedModifiers: [],
    grimoire: { combos: {}, masterworks: [] },
    wands: [],
    drawnWandId: null,
    wandsFound: 0,
    spellField: null,
    elementalTemples: createElementalTempleState(),
    templeInstance: null,
    arcaneStorm: createArcaneStormState(),
    raidEmergences: [],
    raidCycleIndex: null,
    raidSettledAreaKeys: [],
    ownedCreatures: [],
    expeditions: [],
    expeditionsDispatched: 0,
    battleCompanionId: null,
    tools: [],
    equippedToolId: null,
    equipment: [],
    equippedEquipment: {},
    equipmentDrops: [],
    nextEntityId: 1,
    actionCooldownUntilTick: 0,
    gameBalance,
  };
}

/** Create one character from the current global starting-value configuration. */
export function createPlayerState(gameBalance: GameBalanceState): PlayerState {
  const defaults = gameBalance.characterDefaults;
  return {
    x: WORLD_PX / 2,
    y: WORLD_PX / 2,
    facing: 'down',
    traversalMode: 'foot',
    hp: defaults.startingHp,
    maxHp: defaults.startingHp,
    stamina: defaults.startingStamina,
    maxStamina: defaults.startingStamina,
    mana: defaults.startingMana,
    maxMana: defaults.startingMana,
    level: 1,
    xp: 0,
    attributePoints: defaults.startingAttributePoints,
    attributes: {
      strength: 0,
      dexterity: 0,
      magic: 0,
      luck: 0,
      speed: 0,
      health: 0,
      healthRegen: 0,
      stamina: 0,
      staminaRegen: 0,
      carryWeight: 0,
      mana: 0,
      manaRegen: 0,
    },
  };
}
