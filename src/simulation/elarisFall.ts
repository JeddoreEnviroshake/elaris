import {
  CORE_CIVIC_BUILDINGS, protectionCivicBuilding,
  CIVIC_LAYS_PER_STAGE, DISTRICT_IDS, civicBuilding, isCharterDistrictId, civicBuildingTotalLays, civicBuildingsInDistrict, districtDefinition,
  isCivicBuildingId, type CivicBuildingId, type DistrictId,
} from '../content/civicBuild';
import { npcDefinition } from '../content/npcs';
import {
  townBuildingsInArea,
  type TownBuildingDefinition,
} from '../content/townBuildings';
import { isElaris } from './areas';
import { PROTECTION_IDS, type ProtectionId } from '../content/elarisProtections';
import type { GameState } from './state';
import { npcIsDead } from './npcConsequences';

/**
 * The last level that still gets a safe town. Elaris exists to carry a new
 * character through their first hours; past this level it stops being a place
 * to hide and becomes a ruin, and every service it held must be found again in
 * the field.
 */
export const ELARIS_LAST_SAFE_LEVEL = 7;

/**
 * A recorded fall persists independently of levels. The threshold also handles
 * a level earned before the next reconciliation, including legacy saves.
 */
export function hasElarisFallen(state: GameState): boolean {
  return state.restoration.fallenAtTick !== null || state.player.level > ELARIS_LAST_SAFE_LEVEL;
}

export function isMaraForgeLit(state: GameState): boolean {
  return !npcIsDead(state, 'mara-smith') && (!hasElarisFallen(state) || state.restoration.maraStage === 'returned');
}

/**
 * Every resident is home: each core Elaris shop stands in the civic ledger.
 * This opens the three reunion quests (elaris-protections-plan.md).
 */
export function isElarisCoreRebuilt(state: GameState): boolean {
  return hasElarisFallen(state) && CORE_CIVIC_BUILDINGS.every(building => isCivicRebuilt(state, building.id));
}

/** A reunion project is complete, so its protection is back for everyone. */
export function isElarisProtectionRebuilt(state: GameState, id: ProtectionId): boolean {
  return isCivicRebuilt(state, protectionCivicBuilding(id).id);
}

/**
 * One of Elaris's three protections holds here: the walls (raids), the Great
 * Purifier (poison fog) or the Ward (Arcane Storm). Each holds while the town
 * stands, falls with it, and comes back on its own when the town rebuilds
 * that project. Safety checks ask this rather than `isElaris`, so the ruins
 * never shelter anyone from a threat the town has not answered yet.
 */
export function elarisProtectionHolds(state: GameState, id: ProtectionId): boolean {
  return isElaris(state) && (!hasElarisFallen(state) || isElarisProtectionRebuilt(state, id));
}

/** All three protections hold: the town is a full sanctuary again. */
export function isElarisSanctuary(state: GameState): boolean {
  return PROTECTION_IDS.every(id => elarisProtectionHolds(state, id));
}

/**
 * What the player should be told this place is called. The stored area name
 * stays 'Elaris' — it is written into every area snapshot and shared by every
 * player — so the ruin is a presentation-time rename.
 */
export function areaDisplayName(state: GameState): string {
  return isElaris(state) && hasElarisFallen(state) ? 'Ruins of Elaris' : state.currentArea.name;
}

/** Placements in the current area whose doors open and whose NPC is present. */
export function servingTownBuildings(state: GameState): readonly TownBuildingDefinition[] {
  return townBuildingsInArea(state.currentArea.key).filter((building) => isTownBuildingServing(state, building));
}

/** Reopening a shop never restores municipal protection; only the reunion projects do. */
export function isTownBuildingServing(state: GameState, building: TownBuildingDefinition): boolean {
  return isTownBuildingStanding(state, building) && !npcIsDead(state, building.npcId);
}

/**
 * The civic rebuild owns which Elaris buildings stand after the fall
 * (shared-elaris-plan.md): the ledger, not a personal chapter. Read straight
 * from content so this module never imports the civic sim.
 */
export function isCivicRebuilt(state: GameState, id: string): boolean {
  if (!isCivicBuildingId(id)) return false;
  return (state.civic?.lays[id] ?? 0) >= civicBuildingTotalLays(civicBuilding(id));
}

export function isDistrictComplete(state: GameState, district: DistrictId): boolean {
  return civicBuildingsInDistrict(district).every(building => isCivicRebuilt(state, building.id));
}

/** The charter stones stand once Ironwatch, the last fixed district, is complete. */
export function isCharterVoteOpen(state: GameState): boolean {
  return hasElarisFallen(state) && isDistrictComplete(state, 'ironwatch');
}

/**
 * Districts open in order (shared-elaris-plan.md): Cinderpost when every core
 * Elaris building stands, then Ironwatch. After that the charter vote decides:
 * a chartered district opens once every district chartered before it is complete.
 */
export function isDistrictOpen(state: GameState, district: DistrictId): boolean {
  if (!hasElarisFallen(state)) return false;
  if (!isCharterDistrictId(district)) {
    const before = district === 'cinderpost' ? civicBuildingsInDistrict(null) : civicBuildingsInDistrict('cinderpost');
    return before.every(building => isCivicRebuilt(state, building.id));
  }
  if (!isDistrictComplete(state, 'ironwatch')) return false;
  const order = state.civic?.charterOrder ?? [];
  const at = order.indexOf(district);
  return at >= 0 && order.slice(0, at).every(earlier => isDistrictComplete(state, earlier));
}

/** What a locked district is waiting for, as the sign reads it. */
export function districtOpensWhen(state: GameState, district: DistrictId): string {
  if (district === DISTRICT_IDS[0]) return 'Elaris is rebuilt';
  if (!isCharterDistrictId(district)) return `${districtDefinition(DISTRICT_IDS[DISTRICT_IDS.indexOf(district) - 1]!).name} is complete`;
  const order = state.civic?.charterOrder ?? [];
  const at = order.indexOf(district);
  if (at < 0) return isDistrictComplete(state, 'ironwatch') ? 'its charter is filled in the Elaris square' : 'Ironwatch is complete and its charter is filled';
  const waiting = order.slice(0, at).find(earlier => !isDistrictComplete(state, earlier));
  return waiting ? `${districtDefinition(waiting).name} is complete` : 'Ironwatch is complete';
}

export function civicStagesDone(state: GameState, id: CivicBuildingId): number {
  return Math.min(civicBuilding(id).stages.length, Math.floor((state.civic?.lays[id] ?? 0) / CIVIC_LAYS_PER_STAGE));
}

/**
 * Physical restoration survives the keeper's death. An empty shop still has its roof.
 * A rebuilt Elaris building brings its keeper home, and their refuge copy closes.
 */
export function isTownBuildingStanding(state: GameState, building: TownBuildingDefinition): boolean {
  // A district building stands once the ledger completes it, fall or not.
  if (building.district && building.civicId) return isCivicRebuilt(state, building.civicId);
  if (isCivicBuildingId(building.id)) {
    const rebuilt = isCivicRebuilt(state, building.id);
    if (building.areaKey === '0,0') return !hasElarisFallen(state) || rebuilt;
    // Sylvaren is Selene's own home, not a refuge copy that empties.
    if (building.id === 'magic-shop') return true;
    return hasElarisFallen(state) && !rebuilt;
  }
  return !building.requiresElarisStanding || !hasElarisFallen(state);
}

/** A shop the town raised again after the fall, and shows it. */
export function isTownBuildingMended(state: GameState, building: TownBuildingDefinition): boolean {
  return building.areaKey === '0,0' && isCivicBuildingId(building.id) && hasElarisFallen(state) && isCivicRebuilt(state, building.id);
}

export function townBuildingStatusLabel(state: GameState, building: TownBuildingDefinition): string {
  if (npcIsDead(state, building.npcId)) return `${building.displayName} · ${townBuildingHasGhost(state, building) ? 'Haunted' : 'Keeper dead — closed'}`;
  if (building.district && building.civicId) {
    const civic = civicBuilding(building.civicId);
    if (isCivicRebuilt(state, civic.id)) return building.displayName;
    if (!isDistrictOpen(state, building.district)) return `${civic.name} · Opens when ${districtOpensWhen(state, building.district)}`;
    return civicStagesDone(state, civic.id) === 0 ? `${civic.name} · Lay its first stone` : `${civic.name} · Being built`;
  }
  if (isCivicBuildingId(building.id) && hasElarisFallen(state)) {
    const civic = civicBuilding(building.id);
    const keeper = civic.npcId ? npcDefinition(civic.npcId).name : civic.name;
    if (building.areaKey !== '0,0') {
      if (!isTownBuildingServing(state, building)) return `${building.displayName} · ${keeper} is in Elaris`;
    } else if (isCivicRebuilt(state, building.id)) {
      return `${keeper}’s ${civic.name} · Restored`;
    } else {
      const done = civicStagesDone(state, building.id);
      // The 3D label is baked when the area builds, so it names the phase; the
      // Rebuild Elaris panel and the walk-up action show the exact stage.
      return done === 0 ? `${civic.name} (ruined) · Rebuild it` : `${civic.name} · Being rebuilt`;
    }
  }
  return isTownBuildingServing(state, building) ? building.displayName : `${building.displayName} (ruined)`;
}

/** Placements in the current area left standing as rubble. */
export function ruinedTownBuildings(state: GameState): readonly TownBuildingDefinition[] {
  if (!hasElarisFallen(state)) return [];
  return townBuildingsInArea(state.currentArea.key).filter((building) => building.requiresElarisStanding && !isTownBuildingStanding(state, building));
}

/** Returning residents haunt their original Elaris shop, never a duplicate at their refuge. */
export function townBuildingHasGhost(state: GameState, building: TownBuildingDefinition): boolean {
  return hasElarisFallen(state) && npcIsDead(state, building.npcId) && (building.areaKey === '0,0'
    || building.npcId === 'orin-stockkeeper' || building.npcId === 'selene-arcanist');
}
