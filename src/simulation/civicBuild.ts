import {
  CIVIC_BUILDINGS, CIVIC_CURE_DAYS, CIVIC_LAYS_PER_DAY, CIVIC_LAYS_PER_STAGE, CIVIC_MATERIAL_AMOUNTS,
  CIVIC_REACH_TILES, CORNERSTONE_RAIDER_KILLS, CORNERSTONES_PER_LAY, civicBuilding, civicBuildingTotalLays,
  type CivicBuildingDefinition, type CivicBuildingId, type CivicStageDefinition,
} from '../content/civicBuild';
import { BAG_ITEM_LABELS } from '../config/balance';
import { TILE_SIZE } from '../config/platform';
import { TOWN_BUILDINGS, type TileFootprint } from '../content/townBuildings';
import { districtWaystone, districtDefinition } from '../content/civicBuild';
import { KEEPER_KEY_STEP } from '../content/keeperChapter';
import { districtOpensWhen, hasElarisFallen, isCharterVoteOpen, isCivicRebuilt, isDistrictComplete, isDistrictOpen, isElarisCoreRebuilt } from './elarisFall';
import { CHARTER_DISTRICT_IDS, CHARTER_PLEDGE_TARGET, CHARTER_REACH_TILES, CHARTER_STONES_SITE, type CharterDistrictId } from '../content/civicBuild';
import { effectiveBuildingDimensions } from './buildingGeometry';
import { addGroundDrop, tryAddResource } from './gameplayCommands';
import { reconcileResourceStacks } from './inventoryStacks';
import { reconcileRestoration } from './restoration';
import { survivalCycleIndex } from './survivalCycle';
import type { GameState } from './state';

/**
 * The civic rebuild (shared-elaris-plan.md, single player first). The save's
 * `state.civic` is the ledger: lays per building, the day each stage filled,
 * and today's lay count. Stage completion, cure clocks and building
 * completion are all derived from it, so the shared version only has to
 * replace the numbers.
 */

export interface CivicProgress {
  readonly building: CivicBuildingDefinition;
  readonly laid: number;
  readonly total: number;
  /** Stages fully laid. */
  readonly stagesDone: number;
  /** The stage the next lay goes into, or null once complete. */
  readonly nextStage: CivicStageDefinition | null;
  readonly complete: boolean;
  /** The day the next stage opens, when it is still curing; else null. */
  readonly curesOnDay: number | null;
}

export interface CivicResult { ok: boolean; message: string }

/** Single player's day: the survival cycle. The server will use UTC days. */
export function civicDay(state: GameState): number {
  return survivalCycleIndex(state.tick, state.gameBalance.raid);
}

export function civicProgress(state: GameState, id: CivicBuildingId): CivicProgress {
  const building = civicBuilding(id);
  const total = civicBuildingTotalLays(building);
  const laid = Math.min(total, state.civic.lays[id] ?? 0);
  const stagesDone = Math.floor(laid / CIVIC_LAYS_PER_STAGE);
  const complete = laid >= total;
  const filled = state.civic.filledOnDay[id];
  // A stage cures only when it has just filled and the next has not started.
  const atBoundary = laid > 0 && laid % CIVIC_LAYS_PER_STAGE === 0 && !complete;
  const opens = atBoundary && filled !== null ? filled + CIVIC_CURE_DAYS : null;
  return {
    building, laid, total, stagesDone, complete,
    nextStage: complete ? null : building.stages[stagesDone]!,
    curesOnDay: opens !== null && civicDay(state) < opens ? opens : null,
  };
}

export function isCivicBuildingComplete(state: GameState, id: CivicBuildingId): boolean {
  return (state.civic.lays[id] ?? 0) >= civicBuildingTotalLays(civicBuilding(id));
}

/** Lays left today after rolling the day over. Read-only. */
export function civicLaysLeftToday(state: GameState): number {
  return state.civic.day === civicDay(state) ? Math.max(0, CIVIC_LAYS_PER_DAY - state.civic.laysToday) : CIVIC_LAYS_PER_DAY;
}

export interface CivicLayCost { material: CivicStageDefinition['material']; amount: number; cornerstones: number }

export function civicLayCost(stage: CivicStageDefinition): CivicLayCost {
  return { material: stage.material, amount: CIVIC_MATERIAL_AMOUNTS[stage.material], cornerstones: CORNERSTONES_PER_LAY };
}

/** The same cost as a resource map, for carried-over-required copy (ui/costs.ts). */
export function civicLayCostAmounts(stage: CivicStageDefinition): Partial<Record<CivicStageDefinition['material'] | 'cornerstone', number>> {
  const cost = civicLayCost(stage);
  return { [cost.material]: cost.amount, cornerstone: cost.cornerstones };
}

/** A civic building's outline: its town building's footprint, or a waystone's or reunion project's rectangle. */
export function civicFootprint(building: CivicBuildingDefinition): TileFootprint | null {
  if (building.waystone) return building.waystone;
  if (building.site) return building.site;
  return TOWN_BUILDINGS.find(candidate => candidate.civicId === building.id)?.footprint ?? null;
}

/** Whether Selene's questline has opened the Globe Key for this player (snow-globe-plan.md Phase 6). */
function civicProjectOpen(state: GameState): boolean {
  return hasElarisFallen(state) && state.keeper.step >= KEEPER_KEY_STEP;
}

/** The core needs the fall; a district needs to be open; a reunion project needs every resident home; the Globe Key needs Selene's questline. */
export function isCivicBuildingAvailable(state: GameState, building: CivicBuildingDefinition): boolean {
  if (building.protection) return isElarisCoreRebuilt(state);
  if (building.project) return civicProjectOpen(state);
  return building.district ? isDistrictOpen(state, building.district) : hasElarisFallen(state);
}

/** The civic building whose outline the player stands beside, if any. */
export function nearbyCivicBuilding(state: GameState): CivicBuildingDefinition | null {
  const tileX = state.player.x / TILE_SIZE, tileY = state.player.y / TILE_SIZE;
  let best: CivicBuildingDefinition | null = null, bestDistance = CIVIC_REACH_TILES;
  for (const building of CIVIC_BUILDINGS) {
    if (building.areaKey !== state.currentArea.key) continue;
    if (!building.district && !hasElarisFallen(state)) continue;
    if (building.protection && !isElarisCoreRebuilt(state)) continue;
    if (building.project && !civicProjectOpen(state)) continue;
    const f = civicFootprint(building);
    if (!f) continue;
    const dx = Math.max(f.tileX - tileX, 0, tileX - (f.tileX + f.tilesWide));
    const dy = Math.max(f.tileY - tileY, 0, tileY - (f.tileY + f.tilesHigh));
    const distance = Math.hypot(dx, dy);
    if (distance <= bestDistance) { best = building; bestDistance = distance; }
  }
  return best;
}

export interface CivicWorksite { id: CivicBuildingId; label: string; hint: string; x: number; y: number }

/**
 * The walk-up target for an unfinished civic building beside the player: the
 * nearest point of its outline, with a one-line hint for the action button.
 */
export function nearbyCivicWorksite(state: GameState): CivicWorksite | null {
  const building = nearbyCivicBuilding(state);
  if (!building || !isCivicBuildingAvailable(state, building)) return null;
  const progress = civicProgress(state, building.id);
  if (progress.complete) return null;
  const f = civicFootprint(building)!;
  const x = Math.max(f.tileX * TILE_SIZE, Math.min((f.tileX + f.tilesWide) * TILE_SIZE, state.player.x));
  const y = Math.max(f.tileY * TILE_SIZE, Math.min((f.tileY + f.tilesHigh) * TILE_SIZE, state.player.y));
  const hint = progress.curesOnDay !== null ? `${building.name} · mortar setting`
    : `${building.name} · ${progress.nextStage!.label} (${progress.stagesDone}/${progress.building.stages.length})`;
  return { id: building.id, label: `${building.name} worksite`, hint, x: Math.round(x), y: Math.round(y) };
}

/** Why a lay into this building cannot happen now, or null when it can. */
export function civicLayBlockedReason(state: GameState, id: CivicBuildingId): string | null {
  const building = civicBuilding(id);
  if (state.pendingRespawn) return 'Recover before building.';
  const progress = civicProgress(state, id);
  if (progress.complete) return `The ${building.name} is complete.`;
  if (building.district) {
    const district = districtDefinition(building.district);
    if (!isDistrictOpen(state, building.district)) return `${district.name} opens when ${districtOpensWhen(state, building.district)}.`;
    const waystone = districtWaystone(building.district);
    if (!building.waystone && !isCivicRebuilt(state, waystone.id)) return `Raise the ${waystone.name} first.`;
  } else if (!hasElarisFallen(state)) return `${building.name} still stands.`;
  else if (building.protection && !isElarisCoreRebuilt(state)) return `The ${building.name} can be rebuilt once every Elaris resident is home.`;
  else if (building.project && !civicProjectOpen(state)) return `Selene at the Sylvaren Arcanum knows what the ${building.name} is for.`;
  if (progress.curesOnDay !== null) return `The mortar is still setting. “${progress.nextStage!.label}” opens after the next danger phase.`;
  if (civicLaysLeftToday(state) <= 0) return `You have laid ${CIVIC_LAYS_PER_DAY} pieces today. More after the next danger phase.`;
  // Normal construction cannot claim a town footprint, but legacy or imported
  // property may sit there. Never build over it; ask the player to move it.
  const outline = civicFootprint(building);
  if (outline && building.areaKey === state.currentArea.key) {
    const f = outline;
    if (state.buildings.some(owned => {
      const d = effectiveBuildingDimensions(owned);
      return owned.tileX < f.tileX + f.tilesWide && owned.tileX + d.tilesWide > f.tileX
        && owned.tileY < f.tileY + f.tilesHigh && owned.tileY + d.tilesHigh > f.tileY;
    })) return `Your construction overlaps the old ${building.name}. Move it clear before rebuilding; your property has been preserved.`;
  }
  const cost = civicLayCost(progress.nextStage!);
  const label = BAG_ITEM_LABELS[cost.material];
  if (state.inventory[cost.material] < cost.amount || state.inventory.cornerstone < cost.cornerstones)
    return `Needs ${cost.amount} ${label} and ${cost.cornerstones} Elarium.`;
  return null;
}

/** Where Elarium comes from, in one line (all counters, see CORNERSTONE_REWARDS). */
export const ELARIUM_SOURCES_TEXT = `Earn Elarium from commissions, strongboxes, temples, finished questlines, Kael’s daily trial and every ${CORNERSTONE_RAIDER_KILLS} Hollow defeated.`;

/**
 * The one next thing a player does for an unfinished civic building, written
 * as a quest objective: what to lay, where (X, Y), what it costs written
 * carried/required, and — when it cannot happen yet — why and when it opens.
 * Quests that wait on a whole building show this instead of a bare count, so
 * "2/4 rebuilt" always comes with the move that makes it 3/4.
 */
export function civicNextAction(state: GameState, id: CivicBuildingId): string {
  const progress = civicProgress(state, id);
  const building = progress.building;
  if (progress.complete) return `The ${building.name} is finished.`;
  const stage = progress.nextStage!;
  const count = `${progress.stagesDone}/${building.stages.length} stages built`;
  const f = civicFootprint(building);
  const where = f
    ? `at the ${building.name} worksite${building.areaKey === '0,0' ? ' in Elaris' : ` (region ${building.areaKey})`}, X ${f.tileX + Math.floor(f.tilesWide / 2)}, Y ${f.tileY + f.tilesHigh}`
    : `at the ${building.name} worksite`;
  const next = `Next: lay “${stage.label}” (stage ${progress.stagesDone + 1}/${building.stages.length}) ${where}`;
  const blocked = civicLayBlockedReason(state, id);
  if (blocked && !blocked.startsWith('Needs')) return `${building.name}: ${count}. ${next}. ${blocked}`;
  const cost = civicLayCost(stage);
  const material = BAG_ITEM_LABELS[cost.material];
  const needs = `Needs ${state.inventory[cost.material]}/${cost.amount} ${material} and ${state.inventory.cornerstone}/${cost.cornerstones} Elarium.`;
  const elariumShort = state.inventory.cornerstone < cost.cornerstones ? ` ${ELARIUM_SOURCES_TEXT}` : '';
  return `${building.name}: ${count}. ${next}. ${needs}${elariumShort}`;
}

/**
 * Lay one piece into a building: spend the stage's material and a
 * Elarium, record the lay, and start the cure clock when a stage fills.
 * Reach is the caller's check (the walk-up action or a chapter worksite).
 */
export function layCivicPiece(state: GameState, id: CivicBuildingId): CivicResult {
  const blocked = civicLayBlockedReason(state, id);
  if (blocked) return { ok: false, message: blocked };
  const building = civicBuilding(id);
  const before = civicProgress(state, id);
  const stage = before.nextStage!;
  const cost = civicLayCost(stage);
  reconcileRestoration(state);
  const today = civicDay(state);
  if (state.civic.day !== today) { state.civic.day = today; state.civic.laysToday = 0; }
  state.inventory[cost.material] -= cost.amount;
  reconcileResourceStacks(state, cost.material);
  state.inventory.cornerstone -= cost.cornerstones;
  reconcileResourceStacks(state, 'cornerstone');
  state.civic.lays[id] += 1;
  state.civic.yourLays[id] += 1;
  state.civic.laysToday += 1;
  const after = civicProgress(state, id);
  if (after.stagesDone > before.stagesDone) state.civic.filledOnDay[id] = today;
  if (after.complete) return { ok: true, message: `${stage.label}: done. The ${building.name} stands again.` };
  return { ok: true, message: after.stagesDone > before.stagesDone
    ? `${stage.label}: done. The mortar sets until after the next danger phase.`
    : `${stage.label}: ${after.laid}/${after.total}.` };
}

/** Charters still taking pledges: every district not yet chartered. */
export function openCharters(state: GameState): readonly CharterDistrictId[] {
  return CHARTER_DISTRICT_IDS.filter(id => !state.civic.charterOrder.includes(id));
}

export interface CharterStonesSite { id: 'charter'; label: string; hint: string; x: number; y: number }

/** The charter stones in the Elaris square, when the player stands among them and a vote is open. */
export function nearbyCharterStones(state: GameState): CharterStonesSite | null {
  if (state.currentArea.key !== '0,0' || !isCharterVoteOpen(state) || openCharters(state).length === 0) return null;
  const tileX = state.player.x / TILE_SIZE, tileY = state.player.y / TILE_SIZE;
  if (Math.hypot(tileX - CHARTER_STONES_SITE.x, tileY - CHARTER_STONES_SITE.y) > CHARTER_REACH_TILES) return null;
  return { id: 'charter', label: 'Charter stones', hint: 'Charter stones · choose the next district',
    x: Math.round(CHARTER_STONES_SITE.x * TILE_SIZE), y: Math.round(CHARTER_STONES_SITE.y * TILE_SIZE) };
}

/** Why a pledge at this charter cannot happen now, or null when it can. Reach is the caller's check. */
export function charterPledgeBlockedReason(state: GameState, district: CharterDistrictId): string | null {
  if (state.pendingRespawn) return 'Recover before pledging.';
  if (!isCharterVoteOpen(state)) return 'The charter stones wait until Ironwatch is complete.';
  if (state.civic.charterOrder.includes(district)) return `${districtDefinition(district).name} is already chartered.`;
  if (state.inventory.cornerstone < 1) return 'Needs 1 Elarium.';
  return null;
}

/**
 * Pledge one Elarium at a district's charter stone. The pledge that fills
 * it charters the district: it opens next, or after any district chartered
 * before it is complete. Pledges at other stones stay where they are.
 */
export function pledgeCharter(state: GameState, district: CharterDistrictId): CivicResult {
  const blocked = charterPledgeBlockedReason(state, district);
  if (blocked) return { ok: false, message: blocked };
  const name = districtDefinition(district).name;
  state.inventory.cornerstone -= 1;
  reconcileResourceStacks(state, 'cornerstone');
  state.civic.charterPledges[district] += 1;
  const pledged = state.civic.charterPledges[district];
  if (pledged < CHARTER_PLEDGE_TARGET) return { ok: true, message: `Pledged to ${name}: ${pledged}/${CHARTER_PLEDGE_TARGET} Elarium.` };
  state.civic.charterOrder.push(district);
  return { ok: true, message: isDistrictOpen(state, district)
    ? `The ${name} charter is filled. ${name} is open: raise its waystone first.`
    : `The ${name} charter is filled. ${name} opens when ${districtOpensWhen(state, district)}.` };
}

/**
 * Saves from before the vote (schema 120) opened districts in a fixed order.
 * Keep every district that order had already opened, or that holds laid
 * pieces, chartered in that order so nothing built closes again.
 */
export function legacyCharterOrder(state: GameState): CharterDistrictId[] {
  const order: CharterDistrictId[] = [];
  let previousComplete = hasElarisFallen(state) && isDistrictComplete(state, 'ironwatch');
  for (const district of CHARTER_DISTRICT_IDS) {
    const started = CIVIC_BUILDINGS.some(building => building.district === district && (state.civic.lays[building.id] ?? 0) > 0);
    if (!previousComplete && !started) break;
    order.push(district);
    previousComplete = isDistrictComplete(state, district);
  }
  return order;
}

/** Give Elarium, dropping it at the player's feet when the bag is full. */
export function grantCornerstone(state: GameState, amount: number): void {
  if (amount <= 0) return;
  if (!tryAddResource(state, 'cornerstone', amount)) addGroundDrop(state, 'cornerstone', amount, state.player.x, state.player.y);
}

/**
 * Count a raider defeat; every CORNERSTONE_RAIDER_KILLS of them drops one
 * Elarium where the raider fell, like the rest of its loot.
 */
export function recordCivicRaiderKill(state: GameState, x: number, y: number): boolean {
  state.civic.raiderKills += 1;
  if (state.civic.raiderKills < CORNERSTONE_RAIDER_KILLS) return false;
  state.civic.raiderKills -= CORNERSTONE_RAIDER_KILLS;
  addGroundDrop(state, 'cornerstone', 1, x, y);
  return true;
}

/**
 * District buildings claim ground in Cinderpost and Ironwatch that saves which
 * already visited those areas may hold trees, rocks, crates or creatures on.
 * Clear them from each outline (one tile around it). Player buildings are never
 * touched: an overlap blocks laying until the player moves it.
 */
export function reconcileDistrictGround(state: GameState): void {
  for (const building of CIVIC_BUILDINGS) {
    if (!building.district) continue;
    const f = civicFootprint(building);
    if (!f) continue;
    const clear = (entity: { x: number; y: number }) => {
      const tileX = entity.x / TILE_SIZE, tileY = entity.y / TILE_SIZE;
      return !(tileX >= f.tileX - 1 && tileX < f.tileX + f.tilesWide + 1 && tileY >= f.tileY - 1 && tileY < f.tileY + f.tilesHigh + 1);
    };
    if (state.currentArea.key === building.areaKey) {
      state.resourceNodes = state.resourceNodes.filter(clear);
      state.wildCreatures = state.wildCreatures.filter(clear);
      state.containers = state.containers.filter(clear);
    }
    const saved = state.visitedAreas[building.areaKey];
    if (saved) {
      saved.resourceNodes = saved.resourceNodes.filter(clear);
      saved.wildCreatures = saved.wildCreatures.filter(clear);
      saved.containers = saved.containers.filter(clear);
    }
  }
}

/**
 * Existing saves: a building whose resident already returned, or whose
 * chapter reached its final step under the old one-step repair, starts
 * complete. Used by the migration that introduces the civic ledger.
 */
export function civicLaysForLegacyRestoration(stageDone: boolean, id: CivicBuildingId): number {
  return stageDone ? civicBuildingTotalLays(civicBuilding(id)) : 0;
}
