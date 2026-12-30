import type { ResidentId } from './residentRestoration';
import type { NpcId } from './npcs';
import { PURIFIER_SITE, SHIELD_SITE, WALLS_SITE, type ProtectionId, type ProtectionSite } from './elarisProtections';
import { GLOBE_KEY_SITE } from './keeperChapter';

/**
 * The civic rebuild of Elaris (shared-elaris-plan.md). After the fall, the
 * core town's buildings are rebuilt in stages from authored outlines. Each
 * stage is one "lay": a large amount of one material plus one Elarium.
 *
 * Single player first: the save is the ledger, a "day" is a survival cycle,
 * and every stage needs one lay. The shared version multiplies lays per stage
 * and swaps where progress comes from; nothing here depends on that number.
 */

export const CIVIC_STAGE_IDS = ['clear', 'foundation', 'walls', 'roof'] as const;
export type CivicStageId = typeof CIVIC_STAGE_IDS[number];
export type CivicMaterialId = 'fiber' | 'wood' | 'stone' | 'iron-ingot';

/** Bulk cost of one lay, by material. Much dearer than any personal building part. */
export const CIVIC_MATERIAL_AMOUNTS: Readonly<Record<CivicMaterialId, number>> = {
  fiber: 30, wood: 30, stone: 40, 'iron-ingot': 15,
};
export const CORNERSTONES_PER_LAY = 1;
/** Lays one builder may make per day (a survival cycle in single player). */
export const CIVIC_LAYS_PER_DAY = 3;
/** Days a filled stage cures before the next one opens. */
export const CIVIC_CURE_DAYS = 1;
/** Lays each stage needs. Single player: one. */
export const CIVIC_LAYS_PER_STAGE = 1;
/** How close (in tiles) to a building's outline a builder must stand. */
export const CIVIC_REACH_TILES = 2;

export interface CivicStageDefinition {
  readonly id: CivicStageId;
  /** What the outline sign and the action call this stage. */
  readonly label: string;
  readonly material: CivicMaterialId;
}

/**
 * Districts (shared-elaris-plan.md, Phase 4–6): specialist towns built after
 * the core, each around its patron resident's refuge, spread across the map.
 * They open in order: the first when Elaris's core is rebuilt, each next one
 * when the one before it is complete.
 */
export const DISTRICT_IDS = ['cinderpost', 'ironwatch', 'stillwater', 'sylvaren', 'hollowmarch', 'fallowmere', 'kestrel', 'verdant'] as const;
export type DistrictId = typeof DISTRICT_IDS[number];

export interface DistrictDefinition {
  readonly id: DistrictId;
  readonly name: string;
  readonly areaKey: string;
  /** The Elaris resident whose craft the district specialises in. */
  readonly patron: NpcId;
  readonly craft: string;
}

export const DISTRICTS: readonly DistrictDefinition[] = [
  { id: 'cinderpost', name: 'Cinderpost', areaKey: '-3,0', patron: 'mara-smith', craft: 'Forge district: iron tools, upgrades and Melee Damage' },
  { id: 'ironwatch', name: 'Ironwatch', areaKey: '0,-3', patron: 'garrick-armourer', craft: 'Armoury district: finer armour, packs, Health and Weight' },
  { id: 'stillwater', name: 'Stillwater', areaKey: '-1,3', patron: 'elowen-caretaker', craft: 'Sanctuary district: greater stamina potions, beacon blessings and a full Rest' },
  { id: 'sylvaren', name: 'Sylvaren', areaKey: '2,0', patron: 'lyra-apprentice', craft: 'Arcane district: greater mana potions and Mana' },
  { id: 'hollowmarch', name: 'Hollowmarch', areaKey: '-2,-2', patron: 'kael-arena-master', craft: 'Arena district: Stamina, Movement Speed and bow tuning' },
  { id: 'fallowmere', name: 'Fallowmere', areaKey: '1,2', patron: 'bram-innkeeper', craft: 'Guild district: a larger commission board and cheaper rumours' },
  { id: 'kestrel', name: 'Kestrel Crossing', areaKey: '2,-2', patron: 'tavi-trader', craft: 'Merchant district: fishing gear, supplies and a second buyer' },
  { id: 'verdant', name: 'Verdant Reach', areaKey: '1,0', patron: 'orin-stockkeeper', craft: 'Stockyards district: expedition saddlebags and snares' },
];

/** Cinderpost then Ironwatch open in a fixed order; the charter vote orders the rest. */
export const FIXED_DISTRICT_IDS = ['cinderpost', 'ironwatch'] as const;
export type CharterDistrictId = Exclude<DistrictId, typeof FIXED_DISTRICT_IDS[number]>;
export const CHARTER_DISTRICT_IDS = DISTRICT_IDS.filter(id => !(FIXED_DISTRICT_IDS as readonly string[]).includes(id)) as readonly CharterDistrictId[];

export function isCharterDistrictId(value: unknown): value is CharterDistrictId {
  return typeof value === 'string' && (CHARTER_DISTRICT_IDS as readonly string[]).includes(value);
}

/**
 * The charter vote (shared-elaris-plan.md, Phase 6). Once Ironwatch is
 * complete, a charter stone for each unopened district stands in the Elaris
 * square. Elarium pledged at a stone counts toward that charter; the first
 * to reach the target opens next, and pledges at the others carry over.
 * Single player: a small target, since the player is the whole town.
 */
export const CHARTER_PLEDGE_TARGET = 3;
/** The ring of charter stones, north of the Ward in the core square (tile coordinates). */
export const CHARTER_STONES_SITE = { x: 81.5, y: 81.2, radius: 1.8 } as const;
/** How close (in tiles) to the ring's centre a voter must stand. */
export const CHARTER_REACH_TILES = 3.2;

export function districtDefinition(id: DistrictId): DistrictDefinition {
  return DISTRICTS.find(district => district.id === id)!;
}

export type CoreCivicBuildingId = 'weaponsmith' | 'market' | 'church' | 'armoury' | 'magic-shop' | 'tavern' | 'arena';
export type DistrictCivicBuildingId =
  | 'cinderpost-waystone' | 'cinderpost-forgeworks' | 'cinderpost-proving-hall'
  | 'ironwatch-waystone' | 'ironwatch-armour-hall' | 'ironwatch-quartermaster'
  | 'stillwater-waystone' | 'stillwater-infirmary' | 'stillwater-cloister'
  | 'sylvaren-waystone' | 'sylvaren-apothecary' | 'sylvaren-lyceum'
  | 'hollowmarch-waystone' | 'hollowmarch-training-yard' | 'hollowmarch-fencing-hall'
  | 'fallowmere-waystone' | 'fallowmere-guild-hall' | 'fallowmere-map-room'
  | 'kestrel-waystone' | 'kestrel-outfitters' | 'kestrel-caravanserai'
  | 'verdant-waystone' | 'verdant-stockyards' | 'verdant-feed-barn';
/** The reunion projects (elaris-protections-plan.md): each restores one town protection. */
export type ProtectionCivicBuildingId = 'elaris-walls' | 'elaris-purifier' | 'elaris-shield';
/** Town projects that are neither shops nor protections (snow-globe-plan.md Phase 6). */
export type ProjectCivicBuildingId = 'globe-key';
export type CivicBuildingId = CoreCivicBuildingId | DistrictCivicBuildingId | ProtectionCivicBuildingId | ProjectCivicBuildingId;

export interface CivicBuildingDefinition {
  /** The ledger key. Core ids are the Elaris placements' blueprint ids. */
  readonly id: CivicBuildingId;
  readonly areaKey: string;
  readonly name: string;
  /** The keeper who comes home (core) or arrives (district) when it is complete; null for a waystone. */
  readonly npcId: NpcId | null;
  /** The resident chapter tied to this building, or 'mara' for the forge. */
  readonly chapter: ResidentId | 'mara' | null;
  /** Null for the core town. */
  readonly district: DistrictId | null;
  /** A waystone has no town building; its outline is this tile rectangle. */
  readonly waystone?: { readonly tileX: number; readonly tileY: number; readonly tilesWide: number; readonly tilesHigh: number };
  /** A reunion project: which protection it restores, and its outline in Elaris. Not a core shop. */
  readonly protection?: ProtectionId;
  readonly site?: ProtectionSite;
  /** A story project opened by a questline, not a shop or a protection: the Globe Key. */
  readonly project?: 'globe-key';
  readonly stages: readonly CivicStageDefinition[];
}

const stages = (clear: string, foundation: string, walls: string, wallMaterial: CivicMaterialId,
  roof: string, roofMaterial: CivicMaterialId): readonly CivicStageDefinition[] => [
  { id: 'clear', label: clear, material: 'fiber' },
  { id: 'foundation', label: foundation, material: 'stone' },
  { id: 'walls', label: walls, material: wallMaterial },
  { id: 'roof', label: roof, material: roofMaterial },
];

/** Every district raises its waystone first: travel to a district is one jump once it stands. */
const waystoneStages: readonly CivicStageDefinition[] = [
  { id: 'foundation', label: 'Set the waystone footing', material: 'stone' },
  { id: 'walls', label: 'Raise and attune the waystone', material: 'iron-ingot' },
];
/**
 * District waystones stand beside the refuge's door road, inside its dry
 * precinct: south-east of a refuge whose buildings fill rows 70-75, in the gap
 * between the buildings of the two towns that fill rows 76-81 (Sylvaren, Verdant Reach), and
 * south-east of Hollowmarch's tall arena.
 */
const DISTRICT_WAYSTONE_SITE = { tileX: 84, tileY: 76, tilesWide: 2, tilesHigh: 2 } as const;
const GAP_WAYSTONE_SITE = { tileX: 84, tileY: 78, tilesWide: 2, tilesHigh: 2 } as const;
const ARENA_WAYSTONE_SITE = { tileX: 88, tileY: 79, tilesWide: 2, tilesHigh: 2 } as const;

export const CIVIC_BUILDINGS: readonly CivicBuildingDefinition[] = [
  { id: 'weaponsmith', areaKey: '0,0', name: 'Forge', npcId: 'mara-smith', chapter: 'mara', district: null,
    stages: stages('Haul out the ash', 'Reset the hearth stones', 'Raise the forge walls', 'stone', 'Roof the forge in iron', 'iron-ingot') },
  { id: 'market', areaKey: '0,0', name: 'Market', npcId: 'tavi-trader', chapter: 'tavi', district: null,
    stages: stages('Clear the fallen stalls', 'Pave the market floor', 'Frame the stalls', 'wood', 'Weave the awning', 'fiber') },
  { id: 'church', areaKey: '0,0', name: 'Chapel', npcId: 'elowen-caretaker', chapter: 'elowen', district: null,
    stages: stages('Clear the nave', 'Reset the threshold', 'Raise the chapel walls', 'stone', 'Timber the roof', 'wood') },
  { id: 'armoury', areaKey: '0,0', name: 'Armoury', npcId: 'garrick-armourer', chapter: 'garrick', district: null,
    stages: stages('Clear the broken racks', 'Lay the armoury floor', 'Raise the stone walls', 'stone', 'Roof it in iron', 'iron-ingot') },
  { id: 'magic-shop', areaKey: '0,0', name: 'Magic Shop', npcId: 'lyra-apprentice', chapter: null, district: null,
    stages: stages('Sweep out the shattered glass', 'Reset the foundation runes', 'Raise the shop walls', 'stone', 'Timber the roof', 'wood') },
  { id: 'tavern', areaKey: '0,0', name: 'Tavern', npcId: 'bram-innkeeper', chapter: 'bram', district: null,
    stages: stages('Clear the common room', 'Reset the hearth', 'Frame the tavern', 'wood', 'Roof the tavern', 'wood') },
  { id: 'arena', areaKey: '0,0', name: 'Arena', npcId: 'kael-arena-master', chapter: 'kael', district: null,
    stages: stages('Clear the ring', 'Level the stone footing', 'Raise the rails', 'wood', 'Hang the banners', 'fiber') },
  // Cinderpost, the forge district (patron Mara).
  // The reunion projects (elaris-protections-plan.md). Open once every shop above stands.
  { id: 'elaris-walls', areaKey: '0,0', name: 'Elaris Walls', npcId: null, chapter: null, district: null, protection: 'walls', site: WALLS_SITE,
    stages: stages('Clear the breach rubble', 'Reset the fence footings', 'Raise the palisade', 'wood', 'Hang the gates', 'iron-ingot') },
  { id: 'elaris-purifier', areaKey: '0,0', name: 'Great Purifier', npcId: null, chapter: null, district: null, protection: 'purifier', site: PURIFIER_SITE,
    stages: stages('Clear the choked vents', 'Reset the plinth', 'Rebuild the filter column', 'stone', 'Fit the bellows', 'iron-ingot') },
  { id: 'elaris-shield', areaKey: '0,0', name: 'Ward of Elaris', npcId: null, chapter: null, district: null, protection: 'shield', site: SHIELD_SITE,
    stages: stages('Sweep the shattered ward', 'Set the ward footing', 'Raise the ward pylon', 'iron-ingot', 'Crown the pylon', 'stone') },
  // The Globe Key (snow-globe-plan.md Phase 6): opened by Selene's "Letters on the Pane".
  { id: 'globe-key', areaKey: '0,0', name: 'Globe Key', npcId: null, chapter: null, district: null, project: 'globe-key', site: GLOBE_KEY_SITE,
    stages: stages('Clear the frozen shaft', 'Reset the stone collar', 'Forge the key stem', 'iron-ingot', 'Fit the bow and wind the key', 'iron-ingot') },
  { id: 'cinderpost-waystone', areaKey: '-3,0', name: 'Cinderpost Waystone', npcId: null, chapter: null, district: 'cinderpost',
    waystone: DISTRICT_WAYSTONE_SITE, stages: waystoneStages },
  { id: 'cinderpost-forgeworks', areaKey: '-3,0', name: 'Cinderpost Forgeworks', npcId: 'dorran-forgemaster', chapter: null, district: 'cinderpost',
    stages: stages('Clear the slag heaps', 'Lay the forge floor', 'Raise the furnace walls', 'stone', 'Roof the works in iron', 'iron-ingot') },
  { id: 'cinderpost-proving-hall', areaKey: '-3,0', name: 'Cinderpost Proving Hall', npcId: 'hesta-drillmaster', chapter: null, district: 'cinderpost',
    stages: stages('Clear the yard', 'Pave the proving floor', 'Frame the hall', 'wood', 'Roof the hall', 'wood') },
  // Ironwatch, the armoury district (patron Garrick).
  { id: 'ironwatch-waystone', areaKey: '0,-3', name: 'Ironwatch Waystone', npcId: null, chapter: null, district: 'ironwatch',
    waystone: DISTRICT_WAYSTONE_SITE, stages: waystoneStages },
  { id: 'ironwatch-armour-hall', areaKey: '0,-3', name: 'Ironwatch Armour Hall', npcId: 'brannoc-armourer', chapter: null, district: 'ironwatch',
    stages: stages('Clear the old barracks', 'Lay the hall floor', 'Raise the stone walls', 'stone', 'Roof the hall in iron', 'iron-ingot') },
  { id: 'ironwatch-quartermaster', areaKey: '0,-3', name: 'Ironwatch Quartermaster', npcId: 'sefa-quartermaster', chapter: null, district: 'ironwatch',
    stages: stages('Clear the supply yard', 'Lay the store floor', 'Frame the store', 'wood', 'Thatch the roof', 'fiber') },
  // Stillwater, the sanctuary district (patron Elowen).
  { id: 'stillwater-waystone', areaKey: '-1,3', name: 'Stillwater Waystone', npcId: null, chapter: null, district: 'stillwater',
    waystone: DISTRICT_WAYSTONE_SITE, stages: waystoneStages },
  { id: 'stillwater-infirmary', areaKey: '-1,3', name: 'Stillwater Infirmary', npcId: 'maelis-infirmarian', chapter: null, district: 'stillwater',
    stages: stages('Clear the overgrown beds', 'Reset the threshold stones', 'Raise the infirmary walls', 'stone', 'Timber the roof', 'wood') },
  { id: 'stillwater-cloister', areaKey: '-1,3', name: 'Stillwater Cloister', npcId: 'ondine-contemplative', chapter: null, district: 'stillwater',
    stages: stages('Clear the cloister walk', 'Lay the cloister floor', 'Raise the colonnade', 'stone', 'Thatch the roof', 'fiber') },
  // Sylvaren, the arcane district (patron Lyra; Selene already teaches there).
  { id: 'sylvaren-waystone', areaKey: '2,0', name: 'Sylvaren Waystone', npcId: null, chapter: null, district: 'sylvaren',
    waystone: GAP_WAYSTONE_SITE, stages: waystoneStages },
  { id: 'sylvaren-apothecary', areaKey: '2,0', name: 'Sylvaren Apothecary', npcId: 'ithren-alchemist', chapter: null, district: 'sylvaren',
    stages: stages('Clear the briar', 'Set the stillroom floor', 'Raise the apothecary walls', 'wood', 'Roof it in slate', 'stone') },
  { id: 'sylvaren-lyceum', areaKey: '2,0', name: 'Sylvaren Lyceum', npcId: 'vaela-lector', chapter: null, district: 'sylvaren',
    stages: stages('Clear the fallen boughs', 'Reset the rune floor', 'Raise the lyceum walls', 'stone', 'Timber the roof', 'wood') },
  // Hollowmarch, the arena district (patron Kael).
  { id: 'hollowmarch-waystone', areaKey: '-2,-2', name: 'Hollowmarch Waystone', npcId: null, chapter: null, district: 'hollowmarch',
    waystone: ARENA_WAYSTONE_SITE, stages: waystoneStages },
  { id: 'hollowmarch-training-yard', areaKey: '-2,-2', name: 'Hollowmarch Training Yard', npcId: 'corvin-champion', chapter: null, district: 'hollowmarch',
    stages: stages('Drain the yard', 'Lay the stone footing', 'Raise the yard walls', 'wood', 'Hang the awning', 'fiber') },
  { id: 'hollowmarch-fencing-hall', areaKey: '-2,-2', name: 'Hollowmarch Fencing Hall', npcId: 'isolde-fencer', chapter: null, district: 'hollowmarch',
    stages: stages('Clear the reeds', 'Lay the fencing floor', 'Raise the hall walls', 'stone', 'Timber the roof', 'wood') },
  // Fallowmere, the guild district (patron Bram).
  { id: 'fallowmere-waystone', areaKey: '1,2', name: 'Fallowmere Waystone', npcId: null, chapter: null, district: 'fallowmere',
    waystone: DISTRICT_WAYSTONE_SITE, stages: waystoneStages },
  { id: 'fallowmere-guild-hall', areaKey: '1,2', name: 'Fallowmere Guild Hall', npcId: 'wren-guildmistress', chapter: null, district: 'fallowmere',
    stages: stages('Clear the old granary', 'Lay the hall floor', 'Frame the guild hall', 'wood', 'Roof the hall', 'wood') },
  { id: 'fallowmere-map-room', areaKey: '1,2', name: 'Fallowmere Map Room', npcId: 'pell-cartographer', chapter: null, district: 'fallowmere',
    stages: stages('Clear the ruined loft', 'Reset the footing', 'Raise the walls', 'stone', 'Thatch the roof', 'fiber') },
  // Kestrel Crossing, the merchant district (patron Tavi).
  { id: 'kestrel-waystone', areaKey: '2,-2', name: 'Kestrel Crossing Waystone', npcId: null, chapter: null, district: 'kestrel',
    waystone: DISTRICT_WAYSTONE_SITE, stages: waystoneStages },
  { id: 'kestrel-outfitters', areaKey: '2,-2', name: 'Kestrel Outfitters', npcId: 'juno-outfitter', chapter: null, district: 'kestrel',
    stages: stages('Clear the bramble', 'Pave the shop floor', 'Frame the stalls', 'wood', 'Weave the awning', 'fiber') },
  { id: 'kestrel-caravanserai', areaKey: '2,-2', name: 'Kestrel Caravanserai', npcId: 'marek-caravan-master', chapter: null, district: 'kestrel',
    stages: stages('Clear the wagon yard', 'Pave the yard', 'Raise the warehouse walls', 'stone', 'Roof the warehouse', 'wood') },
  // Verdant Reach, the stockyards district (patron Orin).
  { id: 'verdant-waystone', areaKey: '1,0', name: 'Verdant Reach Waystone', npcId: null, chapter: null, district: 'verdant',
    waystone: GAP_WAYSTONE_SITE, stages: waystoneStages },
  { id: 'verdant-stockyards', areaKey: '1,0', name: 'Verdant Stockyards', npcId: 'hollis-drover', chapter: null, district: 'verdant',
    stages: stages('Clear the old pens', 'Level the yard', 'Frame the stock barn', 'wood', 'Thatch the roof', 'fiber') },
  { id: 'verdant-feed-barn', areaKey: '1,0', name: 'Verdant Feed Barn', npcId: 'tamsin-trapper', chapter: null, district: 'verdant',
    stages: stages('Clear the rotten hay', 'Lay the barn floor', 'Frame the barn', 'wood', 'Roof the barn', 'wood') },
];

/** A district's buildings, or with null the core Elaris shops (never the reunion projects). */
export function civicBuildingsInDistrict(district: DistrictId | null): readonly CivicBuildingDefinition[] {
  return CIVIC_BUILDINGS.filter(building => building.district === district && !building.protection && !building.project);
}

/** The seven core shops whose rebuilding brings every resident home. */
export const CORE_CIVIC_BUILDINGS: readonly CivicBuildingDefinition[] = CIVIC_BUILDINGS.filter(building => building.district === null && !building.protection && !building.project);

export function protectionCivicBuilding(id: ProtectionId): CivicBuildingDefinition {
  return CIVIC_BUILDINGS.find(building => building.protection === id)!;
}

export function districtWaystone(district: DistrictId): CivicBuildingDefinition {
  return CIVIC_BUILDINGS.find(building => building.district === district && building.waystone)!;
}

export const CIVIC_BUILDING_IDS = CIVIC_BUILDINGS.map(building => building.id) as readonly CivicBuildingId[];

export function isCivicBuildingId(value: unknown): value is CivicBuildingId {
  return typeof value === 'string' && (CIVIC_BUILDING_IDS as readonly string[]).includes(value);
}

export function civicBuilding(id: CivicBuildingId): CivicBuildingDefinition {
  const definition = CIVIC_BUILDINGS.find(building => building.id === id);
  if (!definition) throw new Error(`unknown civic building ${id}`);
  return definition;
}

export function civicBuildingForChapter(chapter: ResidentId | 'mara'): CivicBuildingDefinition | null {
  return CIVIC_BUILDINGS.find(building => building.chapter === chapter) ?? null;
}

/** Total lays a building needs: one per stage in single player. */
export function civicBuildingTotalLays(building: CivicBuildingDefinition): number {
  return building.stages.length * CIVIC_LAYS_PER_STAGE;
}

/**
 * Where Elarium comes from. Counters, never rolls: every source is a
 * player action that already exists. Tuned so an ordinary session earns about
 * one day's cap.
 */
export const CORNERSTONE_REWARDS = {
  /** The chapter step just before a resident's rebuild step. */
  chapterReport: 1,
  chapterComplete: 3,
  commissionReport: 1,
  strongbox: 1,
  templeComplete: 5,
  /** Kael's trial, the first one reported each day. */
  trialDaily: 1,
} as const;
/**
 * Kills per Elarium under the shared rule the Spitter hunts replaced
 * (content/hollowHunts.ts). Only a save already partway there still counts.
 */
export const CORNERSTONE_RAIDER_KILLS = 25;

export interface CivicProgressState {
  /** Lays made into each building, monotonic. Stage completion is derived. */
  lays: Record<CivicBuildingId, number>;
  /** Lays this player made into each building (the whole town in single player). */
  yourLays: Record<CivicBuildingId, number>;
  /** The day a building's most recent stage filled; null before its first. */
  filledOnDay: Record<CivicBuildingId, number | null>;
  /** The day `laysToday` counts, and how many lays were made in it. */
  day: number;
  laysToday: number;
  /** Kills toward the one Elarium an older save is still owed; 0 once settled, and in every new world. */
  raiderKills: number;
  /** Elarium pledged at each district's charter stone (the charter vote). */
  charterPledges: Record<CharterDistrictId, number>;
  /** Charters in the order they filled: the order those districts open. */
  charterOrder: CharterDistrictId[];
}

export function createCivicProgressState(): CivicProgressState {
  const zeros = () => Object.fromEntries(CIVIC_BUILDING_IDS.map(id => [id, 0])) as Record<CivicBuildingId, number>;
  return {
    lays: zeros(),
    yourLays: zeros(),
    filledOnDay: Object.fromEntries(CIVIC_BUILDING_IDS.map(id => [id, null])) as Record<CivicBuildingId, number | null>,
    day: 0,
    laysToday: 0,
    raiderKills: 0,
    charterPledges: Object.fromEntries(CHARTER_DISTRICT_IDS.map(id => [id, 0])) as Record<CharterDistrictId, number>,
    charterOrder: [],
  };
}
