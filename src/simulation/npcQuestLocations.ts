import { INTERACTION_RANGE_PX } from '../config/balance';
import { TILE_SIZE } from '../config/platform';
import { townInteriorDefinition } from '../content/interiors';
import { npcDefinition, type NpcId } from '../content/npcs';
import type { RestorationTarget } from '../content/residentRestoration';
import { TOWN_BUILDINGS } from '../content/townBuildings';
import { LYRA_ELARIS, LYRA_SHOP_REBUILD, LYRA_SHOP_RETURN, LYRA_SYLVAREN, LYRA_TEMPLE_STEPS } from '../content/lyraTempleChapter';
import { CIVIC_BUILDINGS } from '../content/civicBuild';
import { hasElarisFallen, isCivicRebuilt } from './elarisFall';
import { npcIsDead } from './npcConsequences';
import type { GameState } from './state';

/** Death pauses a personal story until the fall; the ghost then carries the same progress. */
export function npcCanGiveMissions(state: GameState, id: NpcId): boolean {
  return !npcIsDead(state, id) || hasElarisFallen(state);
}

const GHOST_TARGETS = new Map<NpcId, RestorationTarget>();
const HOME_TARGETS = new Map<NpcId, RestorationTarget>();
/** Every town NPC's service counter, in whichever region their building stands. */
const COUNTER_TARGETS = new Map<NpcId, RestorationTarget>();
for (const building of TOWN_BUILDINGS) {
  const interior = townInteriorDefinition(building);
  const hotspot = interior.hotspots.find(point => point.kind === 'service' && point.npcId === building.npcId);
  if (!hotspot) continue;
  const at = { areaKey: building.areaKey, tileX: Math.floor(building.footprint.tileX + hotspot.x), tileY: Math.floor(building.footprint.tileY + hotspot.y) };
  if (!COUNTER_TARGETS.has(building.npcId)) COUNTER_TARGETS.set(building.npcId, { ...at, label: `${npcDefinition(building.npcId).name} at the ${building.displayName}` });
  if (building.areaKey !== '0,0') continue;
  GHOST_TARGETS.set(building.npcId, { ...at, label: `${npcDefinition(building.npcId).name}’s ghost in Elaris` });
  HOME_TARGETS.set(building.npcId, { ...at, label: `${npcDefinition(building.npcId).name} in Elaris` });
}

/** An NPC's counter in their own building (any region), for quests that send you to them. */
export function npcCounterTarget(id: NpcId): RestorationTarget | null {
  return COUNTER_TARGETS.get(id) ?? null;
}

/** Whether a living resident has come home because the town rebuilt their building. */
export function npcHomeInElaris(state: GameState, id: NpcId): boolean {
  const civic = CIVIC_BUILDINGS.find(building => building.npcId === id);
  return !!civic && hasElarisFallen(state) && isCivicRebuilt(state, civic.id) && !npcIsDead(state, id);
}

/**
 * One destination resolver for a resident's conversations: the ghost's Elaris
 * counter, the rebuilt Elaris counter once the town brought them home, or
 * their living refuge.
 */
export function npcMissionConversationTarget(state: GameState, id: NpcId, living: RestorationTarget): RestorationTarget {
  if (npcIsDead(state, id)) return GHOST_TARGETS.get(id) ?? living;
  return npcHomeInElaris(state, id) ? HOME_TARGETS.get(id) ?? living : living;
}

/**
 * Where an NPC's shop counter is right now, for quests that send you to trade
 * with them: their Elaris counter while the town stands or once they are home
 * again; null while they are away or dead.
 */
export function npcServiceTarget(state: GameState, id: NpcId): RestorationTarget | null {
  if (npcIsDead(state, id)) return null;
  return !hasElarisFallen(state) || npcHomeInElaris(state, id) ? HOME_TARGETS.get(id) ?? null : null;
}

export function nearNpcMissionTarget(state: GameState, target: RestorationTarget): boolean {
  return state.currentArea.key === target.areaKey
    && Math.hypot(state.player.x - (target.tileX + .5) * TILE_SIZE, state.player.y - (target.tileY + .5) * TILE_SIZE) <= INTERACTION_RANGE_PX;
}

export function lyraMissionTarget(state: GameState, index: number): RestorationTarget | null {
  const step = LYRA_TEMPLE_STEPS[index];
  if (!step) return null;
  if (step.id === LYRA_SHOP_REBUILD && !hasElarisFallen(state)) return null;
  return step.target === 'lyra' ? npcMissionConversationTarget(state, 'lyra-apprentice', hasElarisFallen(state) ? LYRA_SYLVAREN : LYRA_ELARIS) : step.target;
}
export function lyraMissionObjective(state: GameState, index: number): string {
  const step = LYRA_TEMPLE_STEPS[index];
  if (step?.id === LYRA_SHOP_REBUILD && !hasElarisFallen(state)) return 'The Elaris Magic Shop still stands. Its restoration opens after the fall of Elaris.';
  if (step?.id === LYRA_SHOP_RETURN && npcIsDead(state, 'lyra-apprentice')) return 'Dedicate the rebuilt shop with Lyra’s ghost in Elaris.';
  return step?.target === 'lyra' && npcIsDead(state, 'lyra-apprentice')
    ? `Speak to Lyra’s ghost in the old Elaris magic shop about “${step.title}”.` : step?.objective ?? '';
}
