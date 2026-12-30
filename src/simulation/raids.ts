import { recordRemote, remoteGarrison } from './remoteDefense';
import { supplyInRange, takeSupply, towerHeat } from './defenseLegacy';
import { advanceGarrison, bossHealth, nextEvent, siegeRoster } from './siege';
import { buildingCenterPx } from './buildingGeometry';
import { equipmentBonuses } from './equipment';
import { recordCommissionKill } from './commissions';
import { payHuntReward } from './hollowHunts';
import { recordTrialRaiderKill } from './townServices';
import { playerOutOfGroundReach, playerSupport } from './verticalMovement';
import { silverfallGroundBlocked } from '../content/silverfall';
import { dungeonPathClear, isSouthwatchBreaker } from '../content/dungeons';
import { wildernessGroundBlocked } from '../content/wildernessLandforms';
import { landscapeBuildings, terrainAtWithBuildings, terrainCapabilities } from './landscape';
import { isTownPositionBlocked, townBuildingAroundPlayer, townBuildingContaining, townShellFor } from './town';
import { shellDoorstep } from '../content/interiors';
import { TOWN_PERIMETER_SEGMENTS } from '../content/townDefences';
import { inUndergroundSanctuary } from './temples';
import { magicShieldActive } from './magicStatus';
import { isSpellStunned, spellMoveStep, spellWeakenedDamage, spendSpellMark } from './spellStatus';
import {
  BREAKER_CHARGE_HALF_WIDTH_PX,
  BREAKER_CHARGE_OPEN_TICKS,
  BREAKER_CHARGE_REACH_PX,
  BREAKER_CHARGE_TRAVEL_TICKS,
  BREAKER_CHARGE_WINDUP_TICKS,
  beginRaiderWindup,
  cancelRaiderWindup,
  counterRaiderHit,
  openRaiderAfterMiss,
  playerOnStrikeMark,
  raiderOpen,
  raiderStaggered,
  raiderWindingUp,
} from './enemyWindup';
import { prepareCompanionAttack, finishCompanionAttack } from './companionCombat';
import { INTERACTION_RANGE_PX, PLAYER_SHOT_DAMAGE, RAID_FINISH_SECONDS, RAID_SPARE_MIN, RAID_SPARE_PERCENT, TICKS_PER_SECOND, gameRaiderDefinition, gameToolDefinition, leveledRaiderDefinition } from '../config/balance';
import { scaleByLevel, spawnLevel } from './enemyLevels';
import { TILE_SIZE, WORLD_PX } from '../config/platform';
import { buildableById, isPillar } from '../content/buildingParts';
import { RAIDER_BODY, RAIDER_KIND_IDS, raiderBounty, raiderDefinition, type RaiderDefinition } from '../content/raiders';
import { addGroundDrop, damageStructure, structureHp, isStructureDamaged, equippedBow, repairBrokenToolOnUse, structureMaxHp, raidCanDamage, tryAddResource, type CommandResult } from './gameplayCommands';
import { boundaryEdgeKey, buildOccupancy, cellKey } from './environmentProgress';
import { effectiveBuildingDimensions } from './buildingGeometry';
import { solidBoundaryBetween } from './buildingCollision';
import { homesteadRating } from './scoring';
import { creditCoins } from './coins';
import { rollRaiderBlueprint } from './blueprintFinds';
import { rollRaiderWand } from './wands';
import { BLUEPRINT_EXTRA_RAIDERS, blueprintWaveBonus, boxHoldsBlueprint, effectiveAggroRangePx } from './blueprintHeat';
import { createRng } from './rng';
import { currentSiteProgress, ensureSiteProgress, liveAreaSites, siteRestockIndex, type SiteDefinition } from './sites';
import { hollowHuntInArea, type HollowHunt } from '../content/hollowHunts';
import { VAULT_GUARD_LEVEL_BONUS } from '../content/sites';
import { addHeat, currentHeatTier, heatGuardLevelBonus, heatRoamerBonus } from './regionHeat';
import { beginDefense, defeatsNeeded, finishDefense, defenseTurretStats, hollowWallDamage, wallDamagePercent } from './homesteadDefense';
import { snarlfoxDetectionMultiplierBps } from './creatureRoles';
import { rangedDamageBonus } from './characterProgression';
import { hollowShardStep, hollowShardWallEntry, launchHollowShard, SPITTER_RANGE_PX } from './hollowShards';
import { BOW_RANGE_BONUS_PER_RANK } from '../content/economy';
import {
  payStrikeCost,
  payUseCost,
  strikeBlockedReason,
  strikeProfile,
  multipliedDamage,
  strikeReachPx,
  useCostShortfall,
} from './strike';
import { elarisProtectionHolds, hasElarisFallen, isElarisProtectionRebuilt } from './elarisFall';
import { isWithinTownSafeZoneWorldPosition } from '../content/townDefences';
import {
  beginPlayerDefeat, dangerThreatFor, isPlayerEnclosed,
  isRespawnProtected, raidNumberFor, shelteredEnvironments, survivalSchedule, enclosedEnvironmentAt,
  type PlayerDefeatResult,
} from './survivalCycle';
import type {
  AreaSnapshot, BuildingState, EditableRaidBalance, GameBalanceState, GameState,
  RaiderKindId, RaiderState, RaiderTargetPriority, ResourceId, RaidEmergenceState,
} from './state';

/**
 * Raid night as a tower-defence round.
 *
 * Raid nights alternate with other scheduled threats and never overlap them.
 * On a raid night the air is clean, so the player is
 * free to leave the house and fight, and raiders are free to come looking for
 * them. See dangerThreatFor.
 *
 * Every exposed base is raided on a raid night. Elaris construction inside the
 * municipal perimeter is protected; the area the player is standing in plays
 * out live, tick by tick, while every other exposed base settles abstractly.
 *
 * Determinism rules this module obeys throughout:
 *   - Raider positions are whole pixels and speeds are whole pixels per tick.
 *     canonicalizeGameState rejects non-integer numbers, so a fractional
 *     coordinate would break the state hash mid-raid.
 *   - Wave composition comes from a hash of (world seed, area key, raid), not
 *     from state.rngState. The live path and the absent path must agree on the
 *     same wave without either consuming shared RNG state.
 *   - Iteration follows stable array order, never a distance sort over floats.
 */

/** Reach at which a raider stops walking and starts hitting, squared. */
const ATTACK_REACH_SQ = (TILE_SIZE * 3 / 2) ** 2;

/**
 * Personal space between two hostiles, in pixels. Without it a pack converging
 * on the same target stacks onto identical coordinates and reads as one raider.
 */
const SEPARATION_PX = 20;
/** Relaxation passes the crowd resolver runs per tick. */
const SEPARATION_PASSES = 2;

export interface AbsentBaseRaidReport {
  areaKey: string;
  areaName: string;
  raidersDefeated: number;
  raidersTotal: number;
  /** Display names of everything reduced to rubble, in destruction order. */
  destroyed: string[];
}

export interface RaidAdvanceResult {
  changed: boolean;
  /** Present only on the tick a round ended with off-screen bases to settle. */
  absentReports?: AbsentBaseRaidReport[];
  /** Present only on the tick a raider's hit dropped the player to zero HP. */
  defeat?: PlayerDefeatResult;
  /** Coins paid for kills on this tick, for a "+N" flourish in the HUD. */
  bounty?: number;
}

/* -------------------------------------------------------------------------- */
/* Wave composition                                                            */
/* -------------------------------------------------------------------------- */

const RAID_WAVE_KINDS = RAIDER_KIND_IDS.filter((id) => !raiderDefinition(id).roaming && !raiderDefinition(id).construct);
const MAX_MAGIC_REINFORCEMENTS = 3;

/** A practiced spellcaster carries a stronger signature even when low on mana. */
export function hollowAttraction(state: GameState): number {
  if (state.unlockedMagic.length === 0 || playerInsideProtectedElaris(state) || inUndergroundSanctuary(state)) return 0;
  const extraMana = Math.max(0, state.player.maxMana - state.gameBalance.characterDefaults.startingMana);
  return Math.min(MAX_MAGIC_REINFORCEMENTS, Math.floor((extraMana + state.player.attributes.magic * 2) / 10));
}

/**
 * The wave one base faces in one raid. Pure: the same inputs always produce the
 * same roster, so a base can be simulated live or settled abstractly and both
 * paths see an identical enemy.
 *
 * Scaling keys off `raidNumber` — how many raids have happened — rather than
 * the survival cycle, because raids now fall on only half the cycles. Counting
 * cycles here would have silently halved the difficulty curve.
 */
export function raidWaveFor(
  worldSeed: number,
  areaKey: string,
  raidNumber: number,
  ratingTenths: number,
  balance: GameBalanceState,
  /** Extra Hollow drawn by unregistered blueprints in the area. */
  blueprintBonus = 0,
  magicReinforcements = 0,
): RaiderKindId[] {
  const raid = balance.raid;
  const rng = createRng(waveSeed(worldSeed, areaKey, raidNumber));
  // The bonus is added after the cap so blueprint heat is felt even by a
  // late-game base whose waves already sit at the ceiling.
  // Rating already compounds with footprint and material. Soften that curve
  // and limit the opening surge before players have found turret plans.
  const ratingBonus = Math.min(2 + Math.floor(raidNumber / 2),
    Math.floor(Math.sqrt(ratingTenths / 10) * raid.waveRatingTenths / 10));
  const size = Math.min(
    raid.waveMaxSize,
    raid.waveBaseSize
      + Math.floor((raidNumber * raid.waveGrowthTenths) / 10)
      + ratingBonus,
  ) + Math.max(0, blueprintBonus);

  // The regular wave keeps its existing pacing. Only the Hollow drawn by a
  // player's magic start bringing specialists early.
  const unlocked = RAID_WAVE_KINDS.filter((kindId) => raidNumber >= balance.raiders[kindId].unlockCycle);
  const wave: RaiderKindId[] = [];
  if (unlocked.length > 0) {
    for (let index = 0; index < size; index += 1) wave.push(unlocked[rng.nextInt(0, unlocked.length)]!);
  }
  if (magicReinforcements > 0) {
    const eligible = RAID_WAVE_KINDS.filter((kindId) => raidNumber + magicReinforcements * 2 >= balance.raiders[kindId].unlockCycle);
    const specialists = eligible.filter((kindId) => kindId !== 'scavenger');
    const attracted = specialists.length > 0 ? specialists : eligible;
    if (attracted.length > 0) {
      wave.push(attracted.at(-1)!);
      for (let index = 1; index < magicReinforcements; index += 1) wave.push(attracted[rng.nextInt(0, attracted.length)]!);
    }
  }
  return wave;
}

/** The same local roster shown at the War Table and scheduled during a raid. */
export function currentAreaRaidWave(
  state: GameState,
  raidNumber: number,
  exposed = raidableBuildings(state.buildings, elarisProtectionHolds(state, 'walls')),
): RaiderKindId[] {
  const wave = raidWaveFor(state.seed, state.currentArea.key, raidNumber, ratingTenths(exposed), state.gameBalance,
    blueprintWaveBonus(state) + towerHeat(exposed), hollowAttraction(state));
  return raidTargets(exposed, state.gameBalance.raid.targetPriority, state.gameBalance).length
    ? siegeRoster(state, wave, raidNumber) : wave;
}

/** Extra Hollow for a live defense, drawn from the wave's own kinds without shared RNG. */
export function raidSpares(wave: readonly RaiderKindId[]): RaiderKindId[] {
  if (!wave.length) return [];
  const count = Math.max(RAID_SPARE_MIN, Math.ceil(wave.length * RAID_SPARE_PERCENT / 100));
  return Array.from({ length: count }, (_, index) => wave[(wave.length - 1 - index % wave.length)]!);
}

/** Ticks over which warnings are spread, leaving the end of the night to finish the fight. */
export function raidSpreadTicks(remaining: number): number {
  const finish = Math.min(RAID_FINISH_SECONDS * TICKS_PER_SECOND, Math.floor(remaining / 2));
  return Math.max(0, remaining - finish - RAID_EMERGENCE_WARNING_TICKS - RAID_RISE_TICKS);
}

// Share a maximum purse across the scheduled roster. Each kill pays its
// share immediately, including kills in a failed defense.
function defenseBounty(bounty: number, total: number, cycle: number) {
  const purse = Math.min(480, 260 + raidNumberFor(cycle) * 12);
  return total ? Math.min(bounty, Math.floor(purse / total)) : bounty;
}

export function defenseForecast(state: GameState, cycle: number) {
  const balance = state.gameBalance;
  const buildings = raidableBuildings(state.buildings, elarisProtectionHolds(state, 'walls'));
  const target = raidTargets(buildings, balance.raid.targetPriority, balance)[0];
  const anchor = target && balance.raid.targetPriority !== 'player-first' && !hollowAttraction(state)
    ? buildingCenter(target) : state.player;
  const level = spawnLevel(state.currentArea.key, Math.round(anchor.x), Math.round(anchor.y), balance.world);
  const wave = currentAreaRaidWave(state, raidNumberFor(cycle), buildings);
  const counts = new Map<string, number>();
  let hp = 0;
  let bounty = 0;
  let bowShots = 0;
  const bowDamage = playerShotDamage(state);
  const event = target ? nextEvent(state, raidNumberFor(cycle)) : undefined;
  for (const [i, kindId] of wave.entries()) {
    const enemy = leveledRaiderDefinition(state, { kindId, level });
    counts.set(enemy.displayName, (counts.get(enemy.displayName) ?? 0) + 1);
    const health = enemy.maxHp * (i === 0 ? bossHealth(event) : 1);
    hp += health;
    if (bowDamage > 0) bowShots += Math.ceil(health / bowDamage);
    bounty += defenseBounty(raiderBounty(enemy), target ? wave.length : 0, cycle);
  }
  const guns = turrets(state.buildings);
  // Reserve shared arrows only in the forecast, in the same stable order as combat.
  const stock = state.buildings.filter(b => b.defenseSupply && b.storage?.arrow)
    .map(box => ({box, arrows:box.storage!.arrow!}));
  let power = 0, empty = 0, reserve = 0;
  for (const gun of guns) {
    const stats = defenseTurretStats(state,gun);
    const ticks = (balance.raid.dangerPhaseSecondsByThreat.raid - balance.raid.spawnDelaySeconds) * TICKS_PER_SECOND;
    const cap = Math.min(balance.defense.turretAbsentRoundShots,Math.max(0,Math.ceil(ticks/stats.cooldownTicks)));
    let shots = Math.min(gun.turret?.ammo ?? 0,cap);
    for (const supply of stock) {
      if (shots === cap) break;
      if (!supply.arrows || !supplyInRange(state,supply.box,gun)) continue;
      const taken = Math.min(cap-shots,supply.arrows);
      shots += taken;
      reserve += taken;
      supply.arrows -= taken;
    }
    power += shots * stats.damage;
    if (!shots) empty++;
  }
  return {
    towerHeat: towerHeat(buildings), event, eligible: !!target && !inUndergroundSanctuary(state), hp, power, bounty, bowShots,
    spares: target ? raidSpares(wave).length : 0,
    roster: [...counts].map(([name, count]) => count + ' × ' + name).join(' · '),
    damaged: buildings.filter(b => isStructureDamaged(b, balance)).length,
    empty, reserve,
  };
}

function waveSeed(worldSeed: number, areaKey: string, raidNumber: number): number {
  let hash = Math.imul(worldSeed >>> 0, 0x9e3779b1) >>> 0;
  for (let index = 0; index < areaKey.length; index += 1) {
    hash = (Math.imul(hash ^ areaKey.charCodeAt(index), 0x85ebca6b) >>> 0);
  }
  return (Math.imul(hash ^ (raidNumber + 1), 0xc2b2ae35) >>> 0);
}

/** Fixed-point Homestead Rating in tenths, so wave scaling stays integer-only. */
function ratingTenths(buildings: readonly BuildingState[]): number {
  return Math.max(0, Math.round(homesteadRating(buildings).total * 10));
}

/* -------------------------------------------------------------------------- */
/* Targets                                                                     */
/* -------------------------------------------------------------------------- */

/**
 * What a raid is trying to destroy, in priority order. Everything eligible sits
 * inside a purified room, which is what makes a raid feel aimed at the base
 * rather than at scenery; where the Air Purifier falls in that order is the
 * single most consequential raid dial there is.
 *
 * `purifier-last` is the default. Destroying the purifier ends shelter, and
 * ending shelter is what kills the player — so leading with it turns every
 * breach into an immediate death rather than a fight over the base.
 */
export function raidTargetGroups(
  buildings: readonly BuildingState[],
  priority: EditableRaidBalance['targetPriority'] = 'purifier-last',
  balance?: GameBalanceState,
): BuildingState[][] {
  const rooms = shelteredEnvironments(buildings);
  if (rooms.length === 0) return [];
  const inside = new Set<string>();
  for (const room of rooms) for (const cell of room.cells) inside.add(cell);

  const purifiers: BuildingState[] = [];
  const others: BuildingState[] = [];
  for (const building of buildings) {
    const definition = buildableById(building.definitionId);
    if (definition.footprintKind !== 'facility' || !raidCanDamage(building, balance)) continue;
    if (building.definitionId === 'workbench' && building.hp === 1) continue;
    if (!inside.has(cellKey(building.tileX, building.tileY))) continue;
    if (building.definitionId === 'air-purifier') purifiers.push(building);
    else others.push(building);
  }
  // A group is exhausted before the next one is touched at all, which is what
  // makes the priority a real behaviour rather than a tiebreak between equally
  // distant candidates. 'nearest' declines to rank and hands over one group.
  // 'player-first' ranks the player above buildings, not buildings against each
  // other, so the fallback order it leaves behind is the default one.
  if (priority === 'nearest') return [[...others, ...purifiers]].filter((group) => group.length > 0);
  if (priority === 'player-first') return [others, purifiers].filter((group) => group.length > 0);
  const ordered = priority === 'purifier-first' ? [purifiers, others] : [others, purifiers];
  return ordered.filter((group) => group.length > 0);
}

/** The same targets flattened, for anchoring a spawn edge and emptiness checks. */
export function raidTargets(
  buildings: readonly BuildingState[],
  priority: EditableRaidBalance['targetPriority'] = 'purifier-last',
  balance?: GameBalanceState,
): BuildingState[] {
  return raidTargetGroups(buildings, priority, balance).flat();
}

export function buildingCenter(building: BuildingState): { x: number; y: number } {
  const dimensions = effectiveBuildingDimensions(building);
  return {
    x: Math.round((building.tileX + dimensions.tilesWide / 2) * TILE_SIZE),
    y: Math.round((building.tileY + dimensions.tilesHigh / 2) * TILE_SIZE),
  };
}

/** Player construction inside Elaris is covered by the town's raid protection. */
function raidableBuildings(buildings: readonly BuildingState[], elaris: boolean): BuildingState[] {
  if (!elaris) return [...buildings];
  return buildings.filter((building) => {
    const center = buildingCenter(building);
    return !isWithinTownSafeZoneWorldPosition(center.x, center.y);
  });
}

function playerInsideProtectedElaris(state: GameState): boolean {
  return elarisProtectionHolds(state, 'walls') && isWithinTownSafeZoneWorldPosition(state.player.x, state.player.y);
}

function absentElarisWallsHold(state: GameState, key: string): boolean {
  return key === '0,0' && (!hasElarisFallen(state) || isElarisProtectionRebuilt(state, 'walls'));
}

function squaredDistance(ax: number, ay: number, bx: number, by: number): number {
  const dx = ax - bx; const dy = ay - by;
  return dx * dx + dy * dy;
}

/* -------------------------------------------------------------------------- */
/* Spawning                                                                    */
/* -------------------------------------------------------------------------- */

/** Two full seconds to react before a hostile can move or be targeted. */
export const RAID_EMERGENCE_WARNING_TICKS = 2 * TICKS_PER_SECOND;
export const RAID_RISE_TICKS = Math.floor(TICKS_PER_SECOND / 2);

/** Ground must be outside rooms, town shells, water, scenery and protected Elaris. */
export function canRaidEmergeAt(state: GameState, x: number, y: number, clearanceTiles = 6): boolean {
  if (wildernessGroundBlocked(state.seed, state.currentArea, x / TILE_SIZE, y / TILE_SIZE)) return false;
  if (silverfallGroundBlocked(state.currentArea.key, state.currentArea.landClearingTiles, x / TILE_SIZE, y / TILE_SIZE)) return false;
  if (x < TILE_SIZE || y < TILE_SIZE || x >= WORLD_PX - TILE_SIZE || y >= WORLD_PX - TILE_SIZE) return false;
  if (squaredDistance(x, y, state.player.x, state.player.y) < (clearanceTiles * TILE_SIZE) ** 2) return false;
  if (elarisProtectionHolds(state, 'walls') && isWithinTownSafeZoneWorldPosition(x, y)) return false;
  if (isTownPositionBlocked(state, x, y) || townBuildingContaining(state.currentArea.key, x, y)
    || enclosedEnvironmentAt(state.buildings, x, y)) return false;
  if (!terrainCapabilities(terrainAtWithBuildings(state.seed, state.currentArea, state.buildings,
    Math.floor(x / TILE_SIZE), Math.floor(y / TILE_SIZE))).spawnable) return false;
  if (state.buildings.some((building) => {
    if (buildableById(building.definitionId).layer === 'boundary') return false;
    const size = effectiveBuildingDimensions(building);
    return x >= building.tileX * TILE_SIZE && y >= building.tileY * TILE_SIZE
      && x < (building.tileX + size.tilesWide) * TILE_SIZE && y < (building.tileY + size.tilesHigh) * TILE_SIZE;
  })) return false;
  return !state.resourceNodes.some((node) => squaredDistance(x, y, node.x, node.y) < TILE_SIZE ** 2);
}

/** Same burst timing for live raids and off-screen settlement. */
function emergenceOffsetTicks(seed: number, key: string, raid: number, index: number, size: number, span: number): number {
  if (index < 2) return 0;
  const rng = createRng(waveSeed(seed ^ index ^ 0x42555253, key, raid));
  const fraction = Math.min(1000, Math.floor(Math.floor(index / 2) * 1000 / Math.max(1, Math.ceil(size / 2) - 1)) + rng.nextInt(-90, 91));
  return Math.max(0, Math.floor(span * fraction / 1000));
}

/** Schedule a finite roster in irregular bursts, independent of the shared RNG. */
export function spawnRaidersForCurrentArea(state: GameState): boolean {
  if (inUndergroundSanctuary(state)) return false;
  const balance = state.gameBalance;
  const exposed = raidableBuildings(state.buildings, elarisProtectionHolds(state, 'walls'));
  const targets = raidTargets(exposed, balance.raid.targetPriority, balance);
  const timer = survivalSchedule(state);
  if (timer.phase !== 'danger' || timer.threat !== 'raid') return false;
  const raidNumber = raidNumberFor(timer.cycleIndex);
  const required = currentAreaRaidWave(state, raidNumber, exposed);
  // Only a defended base counts defeats, so only it needs spares.
  const wave = targets.length ? [...required, ...raidSpares(required)] : required;
  const rng = createRng(waveSeed(state.seed ^ 0x47524f55, state.currentArea.key, raidNumber));
  const base = targets[0] ? buildingCenter(targets[0]) : state.player;
  const anchor = balance.raid.targetPriority === 'player-first' || hollowAttraction(state) > 0 ? state.player : base;
  const remaining = Math.max(0, (timer.dangerDurationTicks ?? 0) - (timer.dangerElapsedTicks ?? 0));
  const spreadTicks = raidSpreadTicks(remaining);
  const queue = state.raidEmergences ??= [];
  const first = queue.length;
  const event = targets.length ? nextEvent(state, raidNumber) : undefined;
  const split = Math.ceil(wave.length / 2);
  let champion: string | undefined;
  // Deep inside expanded Elaris the normal search ring can end in the moat.
  const insideWalls = elarisProtectionHolds(state, 'walls') && isWithinTownSafeZoneWorldPosition(anchor.x, anchor.y);
  wave.forEach((kindId, index) => {
    let spawn: { x: number; y: number } | undefined;
    for (let attempt = 0; attempt < 240; attempt += 1) {
      const tunneling = index === 0 && event === 'burrower' && attempt < 120;
      const origin = tunneling ? base : anchor;
      const radius = tunneling ? rng.nextInt(4, 8) : insideWalls && attempt >= 60 ? rng.nextInt(23, 34) : rng.nextInt(9, 23);
      const angle = rng.nextFloat() * Math.PI * 2;
      const candidate = {
        x: Math.floor(clampToWorld(origin.x + Math.cos(angle) * radius * TILE_SIZE) / TILE_SIZE) * TILE_SIZE + TILE_SIZE / 2,
        y: Math.floor(clampToWorld(origin.y + Math.sin(angle) * radius * TILE_SIZE) / TILE_SIZE) * TILE_SIZE + TILE_SIZE / 2,
      };
      if (canRaidEmergeAt(state, candidate.x, candidate.y, tunneling ? 2 : 6)
        && queue.every((entry) => squaredDistance(entry.x, entry.y, candidate.x, candidate.y) >= (2 * TILE_SIZE) ** 2)) {
        spawn = candidate; break;
      }
    }
    if (!spawn || remaining < RAID_EMERGENCE_WARNING_TICKS) return;
    const second = event === 'long' && index >= split;
    const offset = event === 'long'
      ? (second ? Math.floor(spreadTicks * 0.7) : 0) + emergenceOffsetTicks(state.seed, state.currentArea.key,
        raidNumber, second ? index - split : index, split, Math.floor(spreadTicks * 0.3))
      : emergenceOffsetTicks(state.seed, state.currentArea.key, raidNumber, index, wave.length, spreadTicks);
    const warningAtTick = state.tick + offset;
    if (!index && bossHealth(event) > 1) champion = `raider-${state.nextEntityId}`;
    queue.push({ id: `raider-${state.nextEntityId++}`, areaKey: state.currentArea.key, cycleIndex: timer.cycleIndex,
      kindId, ...spawn, level: spawnLevel(state.currentArea.key, Math.round(anchor.x), Math.round(anchor.y), balance.world),
      warningAtTick, emergesAtTick: warningAtTick + RAID_EMERGENCE_WARNING_TICKS });
  });
  if (queue.length > first && targets.length) {
    beginDefense(state, timer.cycleIndex, queue.slice(first).map(e => e.id),
      exposed.filter(b => raidCanDamage(b, balance)).map(b => b.id), targets, required.length);
    const round = state.homesteadDefense?.active;
    if (event && round && round.area === state.currentArea.key && !round.left && (champion || bossHealth(event) === 1)) {
      round.event = event;
      if (champion) {
        round.bossId = champion;
        delete state.homesteadDefense!.readyArea;
      }
      if (event === 'long') round.secondWave = state.tick + Math.floor(spreadTicks * 0.7);
    }
  }
  return queue.length > 0;
}

/** Only active warnings are exposed to presentation; queued enemies cannot be shot. */
export function raidEmergenceWarnings(state: GameState): readonly RaidEmergenceState[] {
  return (state.raidEmergences ?? []).filter((entry) => entry.areaKey === state.currentArea.key
    && entry.cycleIndex === state.raidCycleIndex && entry.warningAtTick <= state.tick && entry.emergesAtTick > state.tick);
}

function advanceEmergences(state: GameState): boolean {
  let changed = false;
  state.raidEmergences = (state.raidEmergences ?? []).filter((entry) => {
    // Travel keeps the existing rule: a departed live raid is settled, not replayed.
    if (entry.areaKey !== state.currentArea.key || entry.cycleIndex !== state.raidCycleIndex) { changed = true; return false; }
    if (state.tick < entry.emergesAtTick) return true;
    changed = true;
    // Building over a warning, or moving onto it, must never create an indoor ambush.
    const active = state.homesteadDefense?.active;
    const boss = active?.bossId === entry.id;
    if (!canRaidEmergeAt(state, entry.x, entry.y, 2)) {
      if (boss && active) { delete active.bossId; delete active.event; }
      const round = state.homesteadDefense?.active;
      if (round) round.enemies = round.enemies.filter(id => id !== entry.id);
      return false;
    }
    const definition = leveledRaiderDefinition(state, entry);
    const hp = definition.maxHp * (boss ? bossHealth(active?.event) : 1);
    state.raiders.push({ id: entry.id, kindId: entry.kindId, x: entry.x, y: entry.y, level: entry.level,
      hp, maxHp: hp, targetBuildingId: null,
      // A crowned boss pays its own trophy, never the night's hunt bundle.
      ...(boss ? {} : { encounter: 'wave' as const }),
      emergedAtTick: state.tick, nextAttackTick: state.tick + RAID_RISE_TICKS + definition.attackCooldownTicks });
    return false;
  });
  return changed;
}

function clampToWorld(value: number): number {
  return Math.min(WORLD_PX - TILE_SIZE / 2, Math.max(TILE_SIZE / 2, value));
}

/* -------------------------------------------------------------------------- */
/* Per-tick advance                                                            */
/* -------------------------------------------------------------------------- */

/**
 * One fixed step of the raid. Called from stepMovement alongside the other
 * durable-automation advances, and responsible for the whole cycle lifecycle:
 * settle the previous round, spawn this one, then walk and shoot.
 */
export function advanceRaid(state: GameState): RaidAdvanceResult {
  if (state.pendingRespawn) return { changed: false };
  const raid = state.gameBalance.raid;
  const cycleIndex = survivalSchedule(state).cycleIndex;
  let changed = false;
  let absentReports: AbsentBaseRaidReport[] | undefined;

  if (state.raidCycleIndex !== cycleIndex) {
    // The danger→safe boundary is exactly where the cycle index increments, so
    // this is the one place a finished round is settled. A fog cycle has nothing
    // to settle: no base anywhere was raided during it.
    if (state.raidCycleIndex !== null && dangerThreatFor(state.raidCycleIndex) === 'raid') {
      finishDefense(state, state.raidCycleIndex);
      const reports = resolveAbsentBaseRaids(state, state.raidCycleIndex);
      if (reports.length > 0) absentReports = reports;
    }
    state.raidCycleIndex = cycleIndex;
    state.raidSettledAreaKeys = [];
    state.raidEmergences = [];
    clearRaidShards(state);
    state.hollowShards ??= [];
    // Only the finished wave is swept. Roamers live in the world, not in the
    // raid, and clearing them here would delete the overworld's only enemies
    // every time a cycle ticked over.
    if (state.raiders.some((raider) => !raider.roaming)) {
      state.raiders = state.raiders.filter((raider) => raider.roaming);
      changed = true;
    }
    changed = true;
  }

  const timer = survivalSchedule(state);
  if (timer.phase !== 'danger' || timer.threat !== 'raid') {
    if (state.raidEmergences?.length) { state.raidEmergences = []; changed = true; }
    if (clearRaidShards(state)) changed = true;
    if (state.raiders.some((raider) => !raider.roaming)) {
      state.raiders = state.raiders.filter((raider) => raider.roaming);
      changed = true;
    }
    // Shots from ruin guards fly by day too.
    const shards = advanceHollowShards(state);
    return { changed: changed || shards.changed || absentReports !== undefined,
      ...(shards.defeat ? { defeat: shards.defeat } : {}), ...(absentReports ? { absentReports } : {}) };
  }

  // Give the player time to load turrets and choose how to meet the raid before
  // the first signs of an emergence appear.
  const elapsed = survivalSchedule(state).dangerElapsedTicks ?? 0;
  if (elapsed >= raid.spawnDelaySeconds * TICKS_PER_SECOND
    // Underground sanctuaries keep the scheduled surface raids out.
    && !inUndergroundSanctuary(state)
    && !state.raidSettledAreaKeys.includes(state.currentArea.key)) {
    // Recorded whether or not a wave actually spawns: a base with no purified
    // room owes nothing this raid, and a base defended in person must never be
    // billed a second time by the absent-base pass.
    state.raidSettledAreaKeys.push(state.currentArea.key);
    if (spawnRaidersForCurrentArea(state)) changed = true;
  }

  if (advanceEmergences(state)) changed = true;
  const shards = advanceHollowShards(state);
  if (shards.changed) changed = true;
  if (shards.defeat) return { changed, defeat: shards.defeat, ...(absentReports ? { absentReports } : {}) };

  if (advanceGarrison(state)) changed = true;
  if (state.raiders.length === 0) return absentReports ? { changed: true, absentReports } : { changed };

  const advance = advanceRaiders(state);
  if (advance.changed) changed = true;
  const turret = advanceTurrets(state);
  if (turret.changed) changed = true;

  const result: RaidAdvanceResult = { changed: changed || absentReports !== undefined };
  if (absentReports) result.absentReports = absentReports;
  if (advance.defeat) result.defeat = advance.defeat;
  if (turret.bounty > 0) result.bounty = turret.bounty;
  return result;
}

interface RaiderAdvance {
  changed: boolean;
  defeat?: PlayerDefeatResult;
}

/** Drop a finished raid's shots in flight. A ruin guard's shot is not the raid's to clear. */
function clearRaidShards(state: GameState): boolean {
  if (!state.hollowShards?.length) return false;
  const kept = state.hollowShards.filter((shard) => shard.field);
  const cleared = kept.length !== state.hollowShards.length;
  if (cleared) state.hollowShards = kept;
  return cleared;
}

/** Move every shot in flight by exactly one tick, whoever fired it. */
function advanceHollowShards(state: GameState): RaiderAdvance {
  if (!state.hollowShards?.length) return { changed: false };
  const canHit = playerIsHuntable(state);
  let defeat: PlayerDefeatResult | undefined;
  state.hollowShards = state.hollowShards.filter(shard => {
    if (defeat) return false;
    const outcome = hollowShardStep(state, shard, canHit);
    if (outcome === 'hit') defeat = hitPlayer(state, shard.damage).defeat;
    return outcome === 'flying';
  });
  return defeat ? { changed: true, defeat } : { changed: true };
}

/** Enclosure blocks damage, while wave pursuit can continue toward the refuge. */
export function playerIsHuntable(state: GameState): boolean {
  return state.pendingRespawn === null
    && state.player.hp > 0
    && !isRespawnProtected(state)
    && !playerInsideProtectedElaris(state)
    && !isPlayerEnclosed(state)
    // Out of a ground swing's reach (a 2-block wall top or a roof): hostiles cannot hit.
    && !playerOutOfGroundReach(state);
}

function advanceRaiders(state: GameState): RaiderAdvance {
  const balance = state.gameBalance;
  const raidable = raidableBuildings(state.buildings, elarisProtectionHolds(state, 'walls'));
  const groups = raidTargetGroups(raidable, balance.raid.targetPriority, balance);
  // Each part kind's candidates, gathered once per tick and only for kinds a raider here asks for.
  const partsByPriority = new Map<RaiderTargetPriority, BuildingState[]>();
  const partsFor = (priority: RaiderTargetPriority): BuildingState[] => {
    let parts = partsByPriority.get(priority);
    if (!parts) partsByPriority.set(priority, parts = raidable.filter(b => matchesRaiderPriority(b, priority)));
    return parts;
  };
  // Admin player-first overrides initial detection range; shelter still blocks damage.
  const alwaysHunts = balance.raid.targetPriority === 'player-first';
  // The magic stays with the player. A loose blueprint gives off its own signal.
  const aggroRange = effectiveAggroRangePx(state, (balance.defense.raiderAggroRangeTiles + 2 * hollowAttraction(state)) * TILE_SIZE);
  const aggroRangeSq = aggroRange * aggroRange;
  let changed = false;

  // Iterated over a copy so defeat can stop the wave immediately without
  // continuing through stale combat decisions.
  for (const raider of [...state.raiders]) {
    // Stunned by a spell: it neither walks nor swings until the stun ends.
    if (isSpellStunned(state, 'raider', raider.id)) continue;
    // Reeling from a counter: the same pause a stun gives, but shorter.
    if (raiderStaggered(state, raider)) continue;
    // Roamers are advanced by advanceRoamers; a raid never commands them.
    if (raider.roaming) continue;
    const definition = leveledRaiderDefinition(state, raider);
    if (raider.emergedAtTick !== undefined && state.tick < raider.emergedAtTick + RAID_RISE_TICKS) continue;
    const strike = raider.siegeStrike;
    if (strike) {
      const wall = state.buildings.find(b => b.id === strike.target);
      if (wall && state.tick < strike.tick) continue;
      delete raider.siegeStrike;
      if (wall && Math.hypot(raider.x - buildingCenterPx(wall).x, raider.y - buildingCenterPx(wall).y) < 3 * TILE_SIZE) {
        const boss = state.homesteadDefense?.active?.bossId === raider.id;
        damageStructure(state, wall.id, hollowWallDamage(state, definition.damage * (boss ? 6 : 3)));
        raider.nextAttackTick = state.tick + definition.attackCooldownTicks;
        changed = true;
        continue;
      }
    }
    const distance = squaredDistance(raider.x, raider.y, state.player.x, state.player.y);
    const hasBaseTarget = (groups[0]?.length ?? 0) > 0;
    // Admin's per-kind priority: a part-hunter holds its part unless the player is in swing reach.
    const priority = raiderTargetPriority(balance, raider.kindId);
    const partTarget = priority === 'player' || priority === 'facilities' ? null : nearestTarget(raider, partsFor(priority));
    const holdsPart = partTarget !== null && distance > ATTACK_REACH_SQ;
    // Breakers hold their siege assignment unless the player is in melee range.
    // Stalkers detect farther out; every detected wave enemy remembers the player.
    const detects = distance <= (raider.kindId === 'spitter' ? definition.aggroRangePx ** 2
      : aggroRangeSq * (raider.kindId === 'stalker' ? 4 : 1));
    const pursues = alwaysHunts || priority === 'player' || raider.chasingPlayer || detects || (!hasBaseTarget && !partTarget);
    const breakerSieging = raider.kindId === 'breaker' && hasBaseTarget && distance > ATTACK_REACH_SQ;
    const mayPursue = state.player.hp > 0 && !isRespawnProtected(state) && !inUndergroundSanctuary(state);
    if (mayPursue && pursues && !breakerSieging && !holdsPart) {
      raider.chasingPlayer = true;
      const hunt = huntPlayer(state, raider, definition);
      if (hunt.changed) changed = true;
      if (hunt.defeat) return { changed: true, defeat: hunt.defeat };
      continue;
    }
    // A swing at a player who is no longer pursued never lands.
    if (cancelRaiderWindup(raider)) changed = true;

    const target = partTarget ?? nearestTarget(raider, groups[0] ?? []);
    if (!target) {
      // Nothing left worth breaking: the raid has already won here.
      raider.targetBuildingId = null;
      continue;
    }

    const center = buildingCenter(target);
    if (squaredDistance(raider.x, raider.y, center.x, center.y) <= ATTACK_REACH_SQ) {
      const exposed = solidBoundaryBetween(state.buildings, raider.x, raider.y, center.x, center.y) ?? target;
      raider.targetBuildingId = exposed.id;
      if (attack(state, raider, definition, exposed)) changed = true;
      continue;
    }

    const blocking = stepRaider(state, raider, definition, center);
    if (blocking) {
      raider.targetBuildingId = blocking.id;
      if (attack(state, raider, definition, blocking)) changed = true;
    } else {
      raider.targetBuildingId = null;
    }
    changed = true;
  }
  if (separateRaiders(state)) changed = true;
  return { changed };
}

/**
 * One raider's step toward the player it has noticed.
 *
 * A wall between the two is not routed around — stepRaider hands it back and it
 * gets hit instead, which is how a raid breaks into (or out of) a base without
 * any pathfinding. So baiting a wave into chasing you is real: it pulls them off
 * whatever they were dismantling, at the price of them arriving at you.
 *
 * The same wall also stops the swing once they arrive, so the only way through
 * a defence is to actually bring it down.
 */
function huntPlayer(
  state: GameState,
  raider: RaiderState,
  definition: RaiderDefinition,
): RaiderAdvance {
  const archiveBreaker = isSouthwatchBreaker(state.currentArea.key, raider.id);
  if (raider.chargeOriginX !== undefined) return advanceBreakerCharge(state, raider, definition);
  if (raider.kindId === 'spitter') return huntWithShard(state, raider, definition);
  // Committed to a swing: it neither steps nor retargets until impact, which
  // is what lets stepping off the mark gain real distance.
  if (raiderWindingUp(raider)) return resolveRaiderWindup(state, raider, definition);
  if ((archiveBreaker || raider.kindId === 'drifter') && raiderOpen(state, raider)) return { changed: false };
  const player = state.player;
  const approach = raidPursuitPoint(state, raider);
  const canHit = playerIsHuntable(state);
  if (!canHit) {
    // Up on a roof or wall top: a wave raider tears down whatever the player stands on.
    const support = !sparesBuildings(raider) && playerOutOfGroundReach(state) && !isPlayerEnclosed(state) && !playerInsideProtectedElaris(state)
      ? raidSupportTarget(state) : null;
    if (support) {
      const center = buildingCenter(support);
      if (squaredDistance(raider.x, raider.y, center.x, center.y) <= ATTACK_REACH_SQ) {
        raider.targetBuildingId = support.id;
        attack(state, raider, definition, support);
        return { changed: true };
      }
      const blocking = stepRaider(state, raider, definition, { x: Math.round(center.x), y: Math.round(center.y) });
      raider.targetBuildingId = blocking?.id ?? null;
      if (blocking) attack(state, raider, definition, blocking);
      return { changed: true };
    }
    const blocking = stepRaider(state, raider, definition, approach);
    pressBlocked(state, raider, definition, blocking);
    return { changed: true };
  }
  const distanceSq = squaredDistance(raider.x, raider.y, player.x, player.y);
  if (archiveBreaker && distanceSq <= BREAKER_CHARGE_REACH_PX ** 2
    && dungeonPathClear(state.currentArea.key, raider.x, raider.y, player.x, player.y)
    && !solidBoundaryBetween(state.buildings, raider.x, raider.y, player.x, player.y)) {
    if (state.tick < raider.nextAttackTick) return { changed: false };
    beginBreakerCharge(state, raider);
    return { changed: true };
  }
  if (distanceSq <= ATTACK_REACH_SQ) {
    if (archiveBreaker) return { changed: false };
    // In reach is not the same as reachable. A raider pressed against the far
    // side of a wall swings at the wall, never through it — the player may shoot
    // back over the top, and that asymmetry is what cover is for.
    const cover = solidBoundaryBetween(state.buildings, raider.x, raider.y, player.x, player.y);
    if (cover) {
      if (sparesBuildings(raider)) {
        raider.targetBuildingId = null;
        return { changed: false };
      }
      raider.targetBuildingId = cover.id;
      return { changed: attack(state, raider, definition, cover) };
    }
    raider.targetBuildingId = null;
    if (state.tick < raider.nextAttackTick) return { changed: false };
    // A telegraphed kind marks the spot and swings at it later; see
    // resolveRaiderWindup. Kinds without a wind-up still hit on contact.
    if ((definition.windupTicks ?? 0) > 0) {
      beginRaiderWindup(state, raider, definition.windupTicks!);
      return { changed: true };
    }
    raider.nextAttackTick = state.tick + definition.attackCooldownTicks;
    return hitPlayer(state, spellWeakenedDamage(state, 'raider', raider.id, definition.playerDamage));
  }

  // Rounded because the player walks on interpolated, fractional pixels while
  // raider positions must stay whole — an unrounded target would hand stepRaider
  // a fractional step and break the canonical state hash mid-raid.
  const blocking = stepRaider(state, raider, definition, {
    x: approach.x,
    y: approach.y,
  });
  pressBlocked(state, raider, definition, blocking);
  return { changed: true };
}

/**
 * A Hollow guarding a ruin fights the player and never their home: it was not
 * sent to break anything, so a wall simply stops it. Only a raid breaks in.
 */
function sparesBuildings(raider: RaiderState): boolean {
  return raider.encounter === 'regional';
}

/** Walking was blocked by a boundary: a raider hits it, a ruin guard stands off. */
function pressBlocked(state: GameState, raider: RaiderState, definition: RaiderDefinition, blocking: BuildingState | null): void {
  const target = sparesBuildings(raider) ? null : blocking;
  raider.targetBuildingId = target?.id ?? null;
  if (target) attack(state, raider, definition, target);
}

/** How long a contact hit's follow-through shows, and the raise before the next one. */
const CONTACT_FOLLOW_TICKS = 8;
const CONTACT_RAISE_TICKS = 24;

/**
 * A Poacher or an ordinary Breaker hits on contact, with no wind-up in the
 * rules, so nothing used to show the blow. This reads the hit already scheduled: 0 to 1 as the next one
 * nears, 1 just after it lands, null when no blow is coming. Presentation only.
 */
export function raiderContactSwing(state: GameState, raider: RaiderState): number | null {
  // Southwatch's Breaker never hits on contact: its cooldown leads to a charge.
  if ((raider.kindId !== 'poacher' && raider.kindId !== 'breaker') || raider.targetBuildingId !== null
    || isSouthwatchBreaker(state.currentArea.key, raider.id)) return null;
  const left = raider.nextAttackTick - state.tick;
  if (left <= 0 || raiderStaggered(state, raider)
    || squaredDistance(raider.x, raider.y, state.player.x, state.player.y) > ATTACK_REACH_SQ || !playerIsHuntable(state)) return null;
  const { windupTicks, attackCooldownTicks } = gameRaiderDefinition(state, raider.kindId);
  // Given a real wind-up in Admin, it telegraphs like the others.
  if ((windupTicks ?? 0) > 0) return null;
  if (attackCooldownTicks - left < CONTACT_FOLLOW_TICKS) return 1;
  const raise = Math.max(1, Math.min(CONTACT_RAISE_TICKS, attackCooldownTicks - CONTACT_FOLLOW_TICKS));
  return left <= raise ? 1 - left / raise : null;
}

function huntWithShard(state: GameState, raider: RaiderState, definition: RaiderDefinition): RaiderAdvance {
  if (raiderWindingUp(raider)) {
    if (state.tick < raider.impactTick!) return { changed: false };
    launchHollowShard(state, raider, definition.playerDamage);
    openRaiderAfterMiss(state, raider, definition.openTicks ?? 0);
    raider.nextAttackTick = state.tick + definition.attackCooldownTicks;
    return { changed: true };
  }
  if (raiderOpen(state, raider)) return { changed: false };
  const player = state.player;
  if (playerIsHuntable(state) && squaredDistance(raider.x, raider.y, player.x, player.y) <= SPITTER_RANGE_PX ** 2
    && hollowShardWallEntry(state, raider, player) > 1) {
    if (state.tick < raider.nextAttackTick) return { changed: false };
    raider.targetBuildingId = null;
    beginRaiderWindup(state, raider, Math.max(1, definition.windupTicks ?? 48));
    return { changed: true };
  }
  const beforeX = raider.x;
  const beforeY = raider.y;
  stepRaider(state, raider, definition, raidPursuitPoint(state, raider));
  raider.targetBuildingId = null;
  return { changed: raider.x !== beforeX || raider.y !== beforeY };
}

function beginBreakerCharge(state: GameState, raider: RaiderState): void {
  beginRaiderWindup(state, raider, BREAKER_CHARGE_WINDUP_TICKS);
  const dx = state.player.x - raider.x;
  const dy = state.player.y - raider.y;
  const length = Math.hypot(dx, dy);
  // Run a tile past the mark so a sidestep leaves the Breaker within counter reach.
  const rushDistance = Math.max(2 * TILE_SIZE, length + TILE_SIZE);
  const targetX = raider.x + (length ? dx / length : 0) * rushDistance;
  const targetY = raider.y + (length ? dy / length : 1) * rushDistance;
  raider.chargeOriginX = raider.x;
  raider.chargeOriginY = raider.y;
  let x = raider.x;
  let y = raider.y;
  for (let step = 1; step <= BREAKER_CHARGE_TRAVEL_TICKS; step += 1) {
    const fraction = step / BREAKER_CHARGE_TRAVEL_TICKS;
    const nextX = Math.round(raider.x + (targetX - raider.x) * fraction);
    const nextY = Math.round(raider.y + (targetY - raider.y) * fraction);
    if (chargeStepBlocked(state, x, y, nextX, nextY)) break;
    x = nextX;
    y = nextY;
  }
  raider.strikeX = x;
  raider.strikeY = y;
}

function advanceBreakerCharge(state: GameState, raider: RaiderState, definition: RaiderDefinition): RaiderAdvance {
  const launchTick = raider.impactTick!;
  if (state.tick < launchTick) return { changed: false };
  const fraction = Math.min(1, (state.tick - launchTick + 1) / BREAKER_CHARGE_TRAVEL_TICKS);
  const originX = raider.chargeOriginX!;
  const originY = raider.chargeOriginY!;
  const x = Math.round(originX + (raider.strikeX! - originX) * fraction);
  const y = Math.round(originY + (raider.strikeY! - originY) * fraction);
  const blocked = chargeStepBlocked(state, raider.x, raider.y, x, y);
  if (!blocked) {
    raider.x = x;
    raider.y = y;
  }
  const player = state.player;
  if (squaredDistance(raider.x, raider.y, player.x, player.y) <= BREAKER_CHARGE_HALF_WIDTH_PX ** 2
    && dungeonPathClear(state.currentArea.key, raider.x, raider.y, player.x, player.y)
    && !solidBoundaryBetween(state.buildings, raider.x, raider.y, player.x, player.y)) {
    cancelRaiderWindup(raider);
    raider.nextAttackTick = state.tick + definition.attackCooldownTicks;
    return hitPlayer(state, spellWeakenedDamage(state, 'raider', raider.id, definition.playerDamage));
  }
  if (blocked || fraction === 1) {
    openRaiderAfterMiss(state, raider, BREAKER_CHARGE_OPEN_TICKS);
    raider.nextAttackTick = state.tick + BREAKER_CHARGE_OPEN_TICKS + Math.floor(definition.attackCooldownTicks / 2);
  }
  return { changed: true };
}

function chargeStepBlocked(state: GameState, x: number, y: number, nextX: number, nextY: number): boolean {
  return raidGroundBlocked(state, nextX, nextY)
    || (nextX !== x && nextY !== y && (raidGroundBlocked(state, nextX, y) || raidGroundBlocked(state, x, nextY)))
    || !!solidBoundaryBetween(state.buildings, x, y, nextX, nextY);
}

/**
 * The impact of a telegraphed swing. Everything that could have stopped an
 * instant hit — shelter, cover, the magic shield — is checked here, at
 * impact, against where the player is now. Off the mark is a miss, and a miss
 * leaves the raider open to a counter.
 */
function resolveRaiderWindup(
  state: GameState,
  raider: RaiderState,
  definition: RaiderDefinition,
): RaiderAdvance {
  if (state.tick < (raider.impactTick ?? state.tick)) return { changed: false };
  const player = state.player;
  const lands = playerIsHuntable(state)
    && playerOnStrikeMark(state, raider)
    && squaredDistance(raider.x, raider.y, player.x, player.y) <= ATTACK_REACH_SQ
    && !solidBoundaryBetween(state.buildings, raider.x, raider.y, player.x, player.y);
  if (!lands) {
    const openTicks = definition.openTicks ?? 0;
    openRaiderAfterMiss(state, raider, openTicks);
    // Recovering from the whiff: the opening, then half a cooldown more, so
    // a counter is never traded straight back.
    raider.nextAttackTick = state.tick + openTicks + Math.floor(definition.attackCooldownTicks / 2);
    return { changed: true };
  }
  cancelRaiderWindup(raider);
  raider.nextAttackTick = state.tick + definition.attackCooldownTicks;
  return hitPlayer(state, spellWeakenedDamage(state, 'raider', raider.id, definition.playerDamage));
}

/** One landed raider hit on the player: armour, shield, and defeat. */
function hitPlayer(state: GameState, damage: number): RaiderAdvance {
  const player = state.player;
  if (!magicShieldActive(state)) player.hp = Math.max(0, player.hp - Math.max(damage > 0 ? 1 : 0, Math.floor(damage) - equipmentBonuses(state).armour));
  if (player.hp > 0) return { changed: true };
  // Cleared so a stale start tick cannot bill the defeated player for
  // exposure seconds spent on the respawn screen.
  state.dangerExposureStartedAtTick = null;
  return { changed: true, defeat: beginPlayerDefeat(state, 'raider') };
}

/**
 * What a raider breaks to bring down a player standing up high. Walls have
 * health, so a wall top is hit directly; ceilings and door tops do not, so
 * raiders go for the nearest wall holding the roof up. When it falls, the
 * ceilings it carried (and stairs on them) come down with it.
 */
function raidSupportTarget(state: GameState): BuildingState | null {
  const support = playerSupport(state);
  if (!support) return null;
  // Everything built has health now, so the part underfoot is hit directly.
  if (structureMaxHp(support, state.gameBalance) !== null) return support;
  const reach = (10 * TILE_SIZE) ** 2;
  let best: BuildingState | null = null, bestDistance = reach;
  for (const building of state.buildings) {
    if (buildableById(building.definitionId).boundaryClass !== 'wall' || !raidCanDamage(building, state.gameBalance)) continue;
    const center = buildingCenter(building);
    const distance = squaredDistance(center.x, center.y, state.player.x, state.player.y);
    if (distance < bestDistance) { best = building; bestDistance = distance; }
  }
  return best;
}

/** Preserve safe refuges without erasing the pursuing threat. */
export function raidPursuitPoint(state: GameState, raider: RaiderState): { x: number; y: number } {
  const player = state.player;
  if (playerInsideProtectedElaris(state)) {
    let best = { x: raider.x, y: raider.y };
    let score = Infinity;
    for (const segment of TOWN_PERIMETER_SEGMENTS) {
      const ax = segment.start.x * TILE_SIZE, ay = segment.start.y * TILE_SIZE;
      const dx = (segment.end.x - segment.start.x) * TILE_SIZE, dy = (segment.end.y - segment.start.y) * TILE_SIZE;
      const t = Math.max(0, Math.min(1, ((player.x - ax) * dx + (player.y - ay) * dy) / (dx * dx + dy * dy)));
      for (const sign of [-1, 1]) {
        const length = Math.hypot(dx, dy);
        const point = { x: Math.round(ax + dx * t - sign * dy / length * TILE_SIZE), y: Math.round(ay + dy * t + sign * dx / length * TILE_SIZE) };
        if (isWithinTownSafeZoneWorldPosition(point.x, point.y)) continue;
        const value = squaredDistance(point.x, point.y, player.x, player.y) + Math.floor(squaredDistance(point.x, point.y, raider.x, raider.y) / 4);
        if (value < score) { best = point; score = value; }
      }
    }
    return best;
  }
  const shop = townBuildingAroundPlayer(state);
  if (shop) {
    const door = shellDoorstep(townShellFor(shop));
    return { x: Math.round((shop.footprint.tileX + door.x) * TILE_SIZE), y: Math.round((shop.footprint.tileY + door.y) * TILE_SIZE) };
  }
  let x = Math.round(player.x), y = Math.round(player.y);
  if (!raider.roaming && playerIsHuntable(state) && raider.kindId === 'stalker' && squaredDistance(raider.x, raider.y, x, y) > (4 * TILE_SIZE) ** 2) {
    // Stable left/right flank; it closes directly once within striking distance.
    const side = [...raider.id].reduce((sum, char) => sum + char.charCodeAt(0), 0) % 2 ? 1 : -1;
    const dx = x - raider.x, dy = y - raider.y, length = Math.hypot(dx, dy);
    x += Math.round(-dy / length * 3 * TILE_SIZE * side);
    y += Math.round(dx / length * 3 * TILE_SIZE * side);
  }
  return { x: clampToWorld(x), y: clampToWorld(y) };
}

/** A Hollow kind's Admin target priority; absent is the shipped 'facilities' raid. */
export function raiderTargetPriority(balance: GameBalanceState, kindId: RaiderKindId): RaiderTargetPriority {
  return balance.raiders[kindId]?.targetPriority ?? 'facilities';
}

/** Whether a built part is the kind a raider with this priority goes for. */
export function matchesRaiderPriority(building: BuildingState, priority: RaiderTargetPriority): boolean {
  const def = buildableById(building.definitionId);
  switch (priority) {
    case 'wall': return def.boundaryClass === 'wall';
    case 'door': return def.boundaryClass === 'door';
    case 'fence': return def.boundaryClass === 'fence' || def.boundaryClass === 'gate';
    case 'ceiling': return def.layer === 'ceiling';
    case 'pillar': return isPillar(def.id);
    case 'facilities': return def.footprintKind === 'facility' && raidCanDamage(building);
    case 'player': return false;
  }
}

function nearestTarget(raider: RaiderState, targets: readonly BuildingState[]): BuildingState | null {
  let nearest: BuildingState | null = null;
  let nearestDistance = Number.POSITIVE_INFINITY;
  for (const target of targets) {
    const center = buildingCenter(target);
    const distance = squaredDistance(raider.x, raider.y, center.x, center.y);
    // Strictly less keeps the first target in array order on a tie, so the
    // Air Purifier priority in raidTargets survives equidistant candidates.
    if (distance < nearestDistance) {
      nearest = target;
      nearestDistance = distance;
    }
  }
  return nearest;
}

/**
 * Whole pixels a Hollow walks this tick. Speed is tenths of a pixel per tick,
 * spread over ticks so a 0.5 px/tick walker steps 1 px every other tick and the
 * average is exact; positions stay integers (sim-state-must-be-integers).
 */
export function raiderStepPx(tick: number, definition: Pick<RaiderDefinition, 'speedPxPerTick' | 'speedTenthsPerTick'>): number {
  const tenths = Math.max(1, Math.floor(definition.speedTenthsPerTick ?? definition.speedPxPerTick * 10));
  return Math.floor((tick + 1) * tenths / 10) - Math.floor(tick * tenths / 10);
}

/**
 * Walk one step toward the target on a single cardinal axis, exactly like the
 * player's grid movement. Returns the boundary in the way when the step is
 * blocked — that return value is the whole "break into the base" behaviour, and
 * it means raiders need no pathfinder: a wall is not an obstacle to route
 * around, it is the next thing to hit.
 */
function stepRaider(
  state: GameState,
  raider: RaiderState,
  definition: RaiderDefinition,
  target: { x: number; y: number },
): BuildingState | null {
  let destination = target;
  const waypoint = raider.raidWaypoint;
  if (waypoint && state.tick < waypoint.untilTick && waypoint.x === raider.x && waypoint.y === raider.y) return null;
  if (waypoint && state.tick < waypoint.untilTick
    && squaredDistance(raider.x, raider.y, waypoint.x, waypoint.y) > 1) destination = waypoint;
  else delete raider.raidWaypoint;
  // Root, chill or a shove in progress (spellStatus.ts).
  const speed = spellMoveStep(state, 'raider', raider.id, raiderStepPx(state.tick, definition));
  if (speed <= 0) return null;
  let dx = destination.x - raider.x, dy = destination.y - raider.y;
  let horizontal = Math.abs(dx) >= Math.abs(dy);
  const directX = raider.x + (horizontal ? Math.sign(dx) : 0) * Math.min(speed, Math.abs(dx));
  const directY = raider.y + (horizontal ? 0 : Math.sign(dy)) * Math.min(speed, Math.abs(dy));
  // A chaser can still be in the old area after the frame shifts. Let it walk
  // through that off-map strip until it reaches this area's terrain.
  const enteringFromOutside = raider.x < 0 || raider.y < 0 || raider.x >= WORLD_PX || raider.y >= WORLD_PX;
  if (!raider.roaming && raidGroundBlocked(state, directX, directY, enteringFromOutside)) {
    destination = raidDetour(state, raider, target);
    const stalled = destination.x === raider.x && destination.y === raider.y;
    raider.raidWaypoint = { ...destination, untilTick: state.tick + (stalled ? 15 : TICKS_PER_SECOND) };
    dx = destination.x - raider.x; dy = destination.y - raider.y;
    horizontal = Math.abs(dx) >= Math.abs(dy);
  }
  const directionX = horizontal ? Math.sign(dx) as -1 | 0 | 1 : 0;
  const directionY = horizontal ? 0 : Math.sign(dy) as -1 | 0 | 1;
  if (directionX === 0 && directionY === 0) return null;
  const blocking = blockingBoundary(state.buildings, raider.x, raider.y, directionX, directionY);
  if (blocking && raider.kindId === 'scavenger' && !raider.roaming) {
    // Inspect just the two perpendicular edges at this corner.
    for (const sign of [-1, 1]) {
      const other = blockingBoundary(state.buildings, raider.x, raider.y, directionY * sign, directionX * sign);
      if (other && (structureHp(other, state.gameBalance) ?? Infinity) < (structureHp(blocking, state.gameBalance) ?? Infinity)) return other;
    }
  }
  if (blocking) return blocking;
  const step = Math.min(speed, Math.abs(horizontal ? dx : dy));
  const nextX = raider.x + directionX * step, nextY = raider.y + directionY * step;
  if ((!raider.roaming || isSouthwatchBreaker(state.currentArea.key, raider.id))
    && raidGroundBlocked(state, nextX, nextY, enteringFromOutside)) return null;
  raider.x = nextX; raider.y = nextY;
  return null;
}

/** Ground a raider cannot stand on: off-map, town shells, cliffs, water, the walled town. Spell shoves use it too. */
export function raidGroundBlocked(state: GameState, x: number, y: number, enteringFromOutside = false): boolean {
  return groundBlockedFor(state, x, y, enteringFromOutside, elarisProtectionHolds(state, 'walls'), state.buildings);
}

/**
 * raidGroundBlocked with its per-call lookups supplied: a search asking about
 * hundreds of tiles reads the walls and filters the landscape pieces once.
 */
function groundBlockedFor(
  state: GameState,
  x: number,
  y: number,
  enteringFromOutside: boolean,
  wallsHold: boolean,
  landscape: readonly BuildingState[],
): boolean {
  if (x < 0 || y < 0 || x >= WORLD_PX || y >= WORLD_PX) return !enteringFromOutside;
  return isTownPositionBlocked(state, x, y)
    || wildernessGroundBlocked(state.seed, state.currentArea, x / TILE_SIZE, y / TILE_SIZE)
    || silverfallGroundBlocked(state.currentArea.key, state.currentArea.landClearingTiles, x / TILE_SIZE, y / TILE_SIZE)
    || (wallsHold && isWithinTownSafeZoneWorldPosition(x, y))
    || !terrainCapabilities(terrainAtWithBuildings(state.seed, state.currentArea, landscape,
      Math.floor(x / TILE_SIZE), Math.floor(y / TILE_SIZE))).walkable;
}

/** Bounded deterministic A*: route around authored shells/water, break player walls. */
function raidDetour(state: GameState, raider: RaiderState, target: { x: number; y: number }): { x: number; y: number } {
  const sx = Math.floor(raider.x / TILE_SIZE), sy = Math.floor(raider.y / TILE_SIZE);
  // seq is queue order: ties on f go to the node queued first, exactly as the
  // old linear scan over an insertion-ordered list picked them.
  type Node = { x: number; y: number; cost: number; f: number; seq: number; first: { x: number; y: number } };
  const heuristic = (x: number, y: number) => Math.abs(x - target.x / TILE_SIZE) + Math.abs(y - target.y / TILE_SIZE);
  const open = new DetourHeap<Node>((a, b) => a.f < b.f || (a.f === b.f && a.seq < b.seq));
  const start: Node = { x: sx, y: sy, cost: 0, f: heuristic(sx, sy), seq: 0, first: { x: raider.x, y: raider.y } };
  open.push(start);
  let seq = 1;
  // One integer per tile; a 400-node search never strays 2^15 tiles away.
  const tileKey = (x: number, y: number) => (x + 32768) * 65536 + (y + 32768);
  const seen = new Set<number>();
  const queued = new Set<number>([tileKey(sx, sy)]);
  // A blocked tile is asked about once per search, not once per neighbour.
  const blocked = new Set<number>();
  const wallsHold = elarisProtectionHolds(state, 'walls');
  const landscape = landscapeBuildings(state.buildings);
  let best = start;
  for (let count = 0; open.size && count < 400; count++) {
    const node = open.pop()!;
    const key = tileKey(node.x, node.y);
    if (seen.has(key)) continue;
    seen.add(key);
    if (heuristic(node.x, node.y) < heuristic(best.x, best.y)) best = node;
    if (heuristic(node.x, node.y) <= 1) return node.first;
    for (const [ox, oy] of [[1,0],[0,1],[-1,0],[0,-1]] as const) {
      const x = node.x + ox, y = node.y + oy;
      const neighbour = tileKey(x, y);
      if (queued.has(neighbour) || blocked.has(neighbour)) continue;
      const point = { x: x * TILE_SIZE + TILE_SIZE / 2, y: y * TILE_SIZE + TILE_SIZE / 2 };
      if (groundBlockedFor(state, point.x, point.y, false, wallsHold, landscape)) { blocked.add(neighbour); continue; }
      queued.add(neighbour);
      const cost = node.cost + 1;
      open.push({ x, y, cost, f: cost + heuristic(x, y), seq: seq++, first: node.cost === 0 ? point : node.first });
    }
  }
  return best.first;
}

/** Minimal binary heap for raidDetour; `before(a, b)` is true when a pops first. */
class DetourHeap<T> {
  private readonly items: T[] = [];
  constructor(private readonly before: (a: T, b: T) => boolean) {}
  get size(): number { return this.items.length; }
  push(item: T): void {
    const items = this.items;
    let index = items.push(item) - 1;
    while (index > 0) {
      const parent = (index - 1) >> 1;
      if (!this.before(items[index]!, items[parent]!)) break;
      [items[index], items[parent]] = [items[parent]!, items[index]!];
      index = parent;
    }
  }
  pop(): T | undefined {
    const items = this.items;
    const top = items[0];
    const last = items.pop();
    if (items.length && last !== undefined) {
      items[0] = last;
      let index = 0;
      for (;;) {
        const left = index * 2 + 1, right = left + 1;
        let first = index;
        if (left < items.length && this.before(items[left]!, items[first]!)) first = left;
        if (right < items.length && this.before(items[right]!, items[first]!)) first = right;
        if (first === index) break;
        [items[index], items[first]] = [items[first]!, items[index]!];
        index = first;
      }
    }
    return top;
  }
}

/**
 * Push apart hostiles that ended the tick inside each other's personal space,
 * so a pack converging on one target arrives as a crowd instead of melting into
 * a single raider.
 *
 * Run as a resolution pass after everything has moved rather than as a refusal
 * inside stepRaider: refusing a crowded step deadlocks a wave into a frozen
 * staircase behind whoever arrived first, while a nudge lets every raider keep
 * walking its own line and still hold a gap.
 */
function separateRaiders(state: GameState): boolean {
  const raiders = state.raiders;
  let moved = false;
  // Two relaxation passes: in a packed line the pushes a middle raider takes
  // from either side cancel on the first pass, and the second one — run after
  // the ends have already moved out — is what actually opens the gap.
  for (let pass = 0; pass < SEPARATION_PASSES; pass += 1) {
    for (let i = 0; i < raiders.length; i += 1) {
      for (let j = i + 1; j < raiders.length; j += 1) {
        const near = raiders[i]!;
        const far = raiders[j]!;
        const dx = far.x - near.x;
        const dy = far.y - near.y;
        const gapSq = dx * dx + dy * dy;
        const separation = Math.max(SEPARATION_PX,
          Math.ceil(TILE_SIZE * (RAIDER_BODY[near.kindId].radius + RAIDER_BODY[far.kindId].radius)) + 4);
        if (gapSq >= separation ** 2) continue;
        // Half the shortfall each, so one pass clears the overlap outright. A
        // trickle of a pixel or two per tick would lose to the pursuit step
        // pulling the pair straight back together and settle into a permanent
        // huddle. The shove stays under a tile, so the boundary it could cross
        // is exactly the one blockingBoundary checks.
        const shove = Math.ceil((separation - Math.sqrt(gapSq)) / 2);
        // Apart along whichever axis already has the most daylight, so the pair
        // resolves the way it is already leaning. A perfectly stacked pair has
        // no lean at all, and falls back to east/west so it still comes apart.
        const horizontal = Math.abs(dx) >= Math.abs(dy);
        const sign = (horizontal ? Math.sign(dx) : Math.sign(dy)) || 1;
        const directionX = horizontal ? sign : 0;
        const directionY = horizontal ? 0 : sign;
        if (nudge(state, far, directionX, directionY, shove)) moved = true;
        if (nudge(state, near, -directionX, -directionY, shove)) moved = true;
      }
    }
  }
  return moved;
}

/**
 * A shove sideways, refused by the same walls that stop a step — being crowded
 * must never post a raider through a boundary it has not broken.
 */
function nudge(
  state: GameState,
  raider: RaiderState,
  directionX: number,
  directionY: number,
  distance: number,
): boolean {
  if (raider.kindId === 'spitter' && (raiderWindingUp(raider) || raiderOpen(state, raider))) return false;
  // Clamping an off-map chaser would snap it to the border. It can separate
  // normally once its own movement has brought it into the current area.
  if (raider.x < 0 || raider.y < 0 || raider.x >= WORLD_PX || raider.y >= WORLD_PX) return false;
  if (blockingBoundary(state.buildings, raider.x, raider.y, directionX, directionY)) return false;
  const x = clampToWorld(raider.x + directionX * distance);
  const y = clampToWorld(raider.y + directionY * distance);
  if (x === raider.x && y === raider.y) return false;
  if (!raider.roaming && raidGroundBlocked(state, x, y)) return false;
  raider.x = x;
  raider.y = y;
  return true;
}

/**
 * The solid boundary a one-tile cardinal step would cross, or null. This
 * mirrors isBuildingBoundaryCrossingBlocked, but returns the offending part
 * rather than a boolean, because a raider needs to know what to attack.
 */
export function blockingBoundary(
  buildings: readonly BuildingState[],
  x: number,
  y: number,
  directionX: number,
  directionY: number,
): BuildingState | null {
  if ((directionX === 0) === (directionY === 0)) return null;
  const tileX = Math.floor(x / TILE_SIZE);
  const tileY = Math.floor(y / TILE_SIZE);
  const edge = directionX < 0 ? 'west' : directionX > 0 ? 'east' : directionY < 0 ? 'north' : 'south';
  const boundary = buildOccupancy(buildings).boundaries.get(boundaryEdgeKey(tileX, tileY, edge));
  if (!boundary) return null;
  // Only reinforced doors and gates stop a Hollow.
  const boundaryClass = buildableById(boundary.definitionId).boundaryClass;
  if (boundaryClass !== 'wall' && boundaryClass !== 'fence' && boundary.fitting !== 'gate') return null;
  return boundary;
}

function attack(
  state: GameState,
  raider: RaiderState,
  definition: RaiderDefinition,
  target: BuildingState,
): boolean {
  if (state.tick < raider.nextAttackTick) return false;
  raider.nextAttackTick = state.tick + definition.attackCooldownTicks;
  if (raider.kindId === 'breaker' && state.homesteadDefense?.active?.enemies.includes(raider.id)
    && buildableById(target.definitionId).layer === 'boundary') {
    raider.siegeStrike = {target: target.id, tick: state.tick + 75};
    return true;
  }
  const isBoundary = buildableById(target.definitionId).layer === 'boundary';
  const damage = spellWeakenedDamage(state, 'raider', raider.id, isBoundary
    ? Math.floor(definition.damage * definition.wallDamagePercent / 100)
    : definition.damage);
  if (target.definitionId === 'workbench' && damage >= (structureHp(target,state.gameBalance) ?? Infinity)) {
    target.hp = 1;
    return true;
  }
  const wall = buildableById(target.definitionId).boundaryClass === 'wall';
  return damageStructure(state, target.id, wall ? hollowWallDamage(state, damage) : damage).ok;
}

/* -------------------------------------------------------------------------- */
/* Turrets                                                                     */
/* -------------------------------------------------------------------------- */

export function turrets(buildings: readonly BuildingState[]): BuildingState[] {
  return buildings.filter((building) => building.definitionId === 'turret');
}

function advanceTurrets(state: GameState): { changed: boolean; bounty: number } {
  let changed = false;
  let bounty = 0;
  for (const turret of turrets(state.buildings)) {
    const ammunition = turret.turret;
    if (!ammunition || state.tick < ammunition.nextFireTick) continue;

    // Level adjusts this turret's damage, reach and rate of fire.
    const stats = defenseTurretStats(state, turret);
    const rangePx = stats.rangeTiles * TILE_SIZE;
    const center = buildingCenter(turret);
    const range = rangePx * rangePx;
    let victim: RaiderState | null = null;
    let victimDistance = Number.POSITIVE_INFINITY;
    for (const raider of state.raiders) {
      // Turrets defend against raids. Letting them farm passing roamers would
      // turn a loaded turret into an idle coin generator.
      if (raider.roaming) continue;
      const distance = squaredDistance(center.x, center.y, raider.x, raider.y);
      const priority = turret.fitting === 'ballista' && raider.kindId === 'breaker' ? distance - range : distance;
      if (distance <= range && priority < victimDistance) {
        victim = raider;
        victimDistance = priority;
      }
    }
    if (!victim) continue;

    if (ammunition.ammo > 0) ammunition.ammo--;
    else if (!takeSupply(state,state.buildings,turret,'arrow')) continue;
    ammunition.nextFireTick = state.tick + stats.cooldownTicks;
    bounty += damageRaider(state, victim, stats.damage, 'turret').bounty;
    changed = true;
  }
  return { changed, bounty };
}

/* -------------------------------------------------------------------------- */
/* Roaming hostiles                                                            */
/* -------------------------------------------------------------------------- */

/**
 * Hostiles that live in the world rather than arriving with a raid.
 *
 * They exist because a sword and a bow were otherwise only useful for the one
 * minute per cycle a raid was running. A roamer notices a player who comes
 * close, chases while they remain within its escape distance, and walks home when they get
 * away — so engaging one is always the player's choice, which is what keeps
 * crossing a map from feeling like running a gauntlet.
 *
 * Roamers deliberately never touch buildings. A base is threatened by raids;
 * making the overworld chip at it too would turn every trip into a repair bill.
 */
export const ROAMER_KIND_IDS: readonly RaiderKindId[] = RAIDER_KIND_IDS
  .filter((kindId) => raiderDefinition(kindId).roaming === true);

/** Roamers stay out of town, and out of the way while a raid is running. */
function areaAcceptsRoamers(state: GameState): boolean {
  if (elarisProtectionHolds(state, 'walls') || inUndergroundSanctuary(state)) return false;
  const timer = survivalSchedule(state);
  return !(timer.phase === 'danger' && timer.threat === 'raid');
}

/**
 * One fixed step of overworld hostility: top the area up, then move whatever is
 * alive. Kept separate from advanceRaid because roamers outlive raid cycles and
 * must keep running during the safe phase, which is most of the game.
 */
export function advanceRoamers(state: GameState): RaidAdvanceResult {
  if (state.pendingRespawn) return { changed: false };
  let changed = false;
  const acceptsRoamers = areaAcceptsRoamers(state);
  if (acceptsRoamers && spawnRoamersIfShort(state)) changed = true;
  if (acceptsRoamers && spawnSiteGuardsIfShort(state)) changed = true;
  if (acceptsRoamers && spawnLieutenantIfDue(state)) changed = true;

  const balance = state.gameBalance.defense;
  const huntable = playerIsHuntable(state);
  const safetyBps = snarlfoxDetectionMultiplierBps(state, state.player.x, state.player.y);
  const roamerLeashSq = (balance.roamerLeashTiles * TILE_SIZE) ** 2;
  // Guards give up at a shorter distance from the player than other roamers.
  const guardLeashSq = (state.gameBalance.outlands.guardLeashTiles * TILE_SIZE) ** 2;
  // Vault constructs hold the chase out past the Watcher's sight, so the guards
  // a Watcher wakes do not give up the moment they turn.
  const constructLeashSq = Math.max(guardLeashSq, (gameRaiderDefinition(state, 'watcher').aggroRangePx + 2 * TILE_SIZE) ** 2);

  // Copied so defeat can stop hostility immediately without carrying on
  // through stale combat decisions.
  for (const roamer of [...state.raiders]) {
    if (!roamer.roaming) continue;
    const archiveBreaker = isSouthwatchBreaker(state.currentArea.key, roamer.id);
    if (isSpellStunned(state, 'raider', roamer.id)) {
      if (archiveBreaker && cancelRaiderWindup(roamer)) changed = true;
      continue;
    }
    if (raiderStaggered(state, roamer)) continue;
    const definition = leveledRaiderDefinition(state, roamer);
    const home = { x: roamer.homeX ?? roamer.x, y: roamer.homeY ?? roamer.y };
    const foreignHome = outsideArea(home.x, home.y);
    // Raid nights and sanctuaries still pause their resident population, but
    // must not freeze pursuers carried in from another area.
    if (!acceptsRoamers && !foreignHome && !archiveBreaker) {
      // A blow aimed before the night began must not land when the pause lifts.
      if (roamer.encounter === 'regional' && cancelRaiderWindup(roamer)) changed = true;
      continue;
    }
    // A regional guard holds the chase just past its own sight, so one that
    // notices the player from afar does not give up on the same tick.
    const leashSq = !roamer.siteId ? roamerLeashSq
      : definition.construct ? constructLeashSq
        : roamer.encounter === 'regional' ? Math.max(guardLeashSq, (definition.aggroRangePx + 2 * TILE_SIZE) ** 2)
          : guardLeashSq;
    const playerDistanceSq = squaredDistance(roamer.x, roamer.y, state.player.x, state.player.y);
    const outsideArchive = archiveBreaker
      && squaredDistance(home.x, home.y, state.player.x, state.player.y) > (8 * TILE_SIZE) ** 2;
    // A Lieutenant was sent for the player: it does not give up at the leash.
    // Nor does a roamer the player just hit, however far away they stood.
    const provoked = (roamer.provokedUntilTick ?? 0) > state.tick;
    const leashed = !roamer.lieutenant && !provoked && (playerDistanceSq > leashSq || outsideArchive);
    // Per kind, so a Drifter is something to walk past and a Poacher something
    // that comes for you. The zone stays at its base size however high the
    // roamer's level is: a levelled enemy should be a longer fight, never one
    // that is harder to decline.
    const aggroSq = (definition.aggroRangePx * safetyBps / 10_000) ** 2;

    if (huntable
      && !leashed
      && (definition.aggroRangePx > 0 || provoked)
      && (roamer.chasingPlayer || provoked || playerDistanceSq <= aggroSq)) {
      if (!roamer.chasingPlayer) {
        changed = true;
        // A Watcher that spots the player wakes every guard of its vault.
        if (roamer.kindId === 'watcher' && roamer.siteId) alertSiteGuards(state, roamer.siteId);
      }
      roamer.chasingPlayer = true;
      const hunt = huntPlayer(state, roamer, definition);
      if (hunt.changed) changed = true;
      if (hunt.defeat) return { changed: true, defeat: hunt.defeat };
      continue;
    }
    if (cancelRaiderWindup(roamer)) changed = true;

    if (roamer.chasingPlayer) {
      roamer.chasingPlayer = false;
      changed = true;
    }
    if (roamer.provokedUntilTick !== undefined) delete roamer.provokedUntilTick;

    if (foreignHome && outsideArea(roamer.x, roamer.y)) {
      state.raiders.splice(state.raiders.indexOf(roamer), 1);
      changed = true;
      continue;
    }

    // Out of leash or out of interest: walk home. Standing still at the end of
    // the tether would leave a permanent ring of stuck enemies around the map.
    if (foreignHome || squaredDistance(roamer.x, roamer.y, home.x, home.y) > TILE_SIZE * TILE_SIZE) {
      stepRaider(state, roamer, definition, home);
      changed = true;
      if (foreignHome && outsideArea(roamer.x, roamer.y)) state.raiders.splice(state.raiders.indexOf(roamer), 1);
    }
  }
  if ((acceptsRoamers || changed) && separateRaiders(state)) changed = true;
  return { changed };
}

/** Every standing guard of one site turns on the player at once. */
export function alertSiteGuards(state: GameState, siteId: string): number {
  let woken = 0;
  for (const raider of state.raiders) {
    if (raider.siteId !== siteId || raider.chasingPlayer) continue;
    raider.chasingPlayer = true;
    woken += 1;
  }
  return woken;
}

function outsideArea(x: number, y: number): boolean {
  return x < 0 || y < 0 || x > WORLD_PX || y > WORLD_PX;
}

/**
 * Keep an area stocked. The quota is checked on a fixed cadence rather than
 * from a per-kill timer so nothing new has to be persisted, and the spawn point
 * comes from a hash of (seed, area, slot) so the same world always populates
 * the same way.
 */
function spawnRoamersIfShort(state: GameState): boolean {
  const balance = state.gameBalance.defense;
  if (ROAMER_KIND_IDS.length === 0) return false;
  // Site guards are their own population: they never use up the roamer quota.
  const alive = state.raiders.filter((raider) => raider.roaming && !raider.siteId && !raider.lieutenant).length;
  // Hollow Heat: a stirred-up area sends more of them.
  if (alive >= balance.roamersPerArea + heatRoamerBonus(currentHeatTier(state))) return false;
  if (state.tick % Math.max(1, balance.roamerRespawnTicks) !== 0) return false;

  // The tick joins the seed so a rejected attempt picks somewhere else next
  // time. Keyed on slot alone, a spawn point that happened to land in town or
  // on top of the player would be re-rolled to the same rejected spot forever,
  // and the area would simply never restock. Still fully deterministic: the
  // tick is state, so a replayed save makes identical choices.
  const rng = createRng(roamerSeed(state.seed, state.currentArea.key, alive + state.tick));
  const kindId = ROAMER_KIND_IDS[rng.nextInt(0, ROAMER_KIND_IDS.length)]!;
  const x = clampToWorld(rng.nextInt(0, WORLD_PX));
  const y = clampToWorld(rng.nextInt(0, WORLD_PX));
  const level = spawnLevel(state.currentArea.key, x, y, state.gameBalance.world);
  const definition = leveledRaiderDefinition(state, { kindId, level });
  // Never on top of the player: a hostile materialising in melee reach reads as
  // a bug, not as danger. Measured against the widest zone any kind has rather
  // than this one's, so the rule does not get laxer for the kind the roll
  // happened to pick.
  const minimumDistance = widestRoamerAggroPx(state) + TILE_SIZE * 2;
  if (squaredDistance(x, y, state.player.x, state.player.y) < minimumDistance * minimumDistance) return false;
  if (isWithinTownSafeZoneWorldPosition(x, y)) return false;

  state.raiders.push({
    id: `roamer-${state.nextEntityId}`,
    kindId,
    x: Math.round(x),
    y: Math.round(y),
    hp: definition.maxHp,
    maxHp: definition.maxHp,
    level,
    targetBuildingId: null,
    nextAttackTick: state.tick + definition.attackCooldownTicks,
    roaming: true,
    homeX: Math.round(x),
    homeY: Math.round(y),
  });
  state.nextEntityId += 1;
  return true;
}

/** Phase 1 guards are existing kinds, posted in this order around each site. */
const SITE_GUARD_KINDS: readonly RaiderKindId[] = ['poacher', 'drifter'];
/** Warden Vault guards: the Warden's constructs, a Sentinel and a Watcher per pair of posts. */
const VAULT_GUARD_KINDS: readonly RaiderKindId[] = ['sentinel', 'watcher'];
/** How often guard posts are checked, in ticks: once a second is plenty for a post. */
const SITE_GUARD_CHECK_TICKS = 60;

/**
 * Keep every live site in the area guarded: `guardsPerSite` less the guards
 * already killed this refill, less those standing. Killed guards therefore come
 * back with the loot and never before. A post the player is standing near is
 * skipped rather than filled in their face; it fills once they step away.
 */
function spawnSiteGuardsIfShort(state: GameState): boolean {
  if (state.tick % SITE_GUARD_CHECK_TICKS !== 0) return false;
  const outlands = state.gameBalance.outlands;
  const minimumDistance = widestRoamerAggroPx(state) + TILE_SIZE * 2;
  const heatLevels = heatGuardLevelBonus(currentHeatTier(state));
  const hunt = hollowHuntInArea(state.currentArea.key);
  // Ruins an older save left mid-fight keep that roster until the refill.
  const legacy = state.hollowHunts.legacySites;
  if (legacy && legacy.restockIndex !== siteRestockIndex(state)) delete state.hollowHunts.legacySites;
  let changed = false;
  for (const site of liveAreaSites(state)) {
    const vault = site.kind === 'warden-vault';
    const perSite = Math.max(0, Math.floor(vault ? outlands.vaultGuards : outlands.guardsPerSite));
    if (perSite === 0) continue;
    if (hunt && !vault && !state.hollowHunts.legacySites?.siteIds.includes(site.id)) {
      if (postRegionalGuards(state, site, hunt, perSite, heatLevels)) changed = true;
      continue;
    }
    const wanted = perSite - currentSiteProgress(state, site.id).guardsDefeated;
    let standing = state.raiders.filter((raider) => raider.siteId === site.id).length;
    for (let slot = standing; slot < wanted; slot += 1) {
      const post = site.guardPosts[slot % site.guardPosts.length]!;
      if (squaredDistance(post.x, post.y, state.player.x, state.player.y) < minimumDistance * minimumDistance) continue;
      const kinds = vault ? VAULT_GUARD_KINDS : SITE_GUARD_KINDS;
      const kindId = kinds[slot % kinds.length]!;
      postGuard(state, site, kindId, post, heatLevels + (vault ? VAULT_GUARD_LEVEL_BONUS : 0));
      standing += 1;
      changed = true;
    }
  }
  return changed;
}

type GuardPost = { readonly x: number; readonly y: number };

/** Stand one guard at a post, a level above the ground it stands on plus any bonus. */
function postGuard(state: GameState, site: SiteDefinition, kindId: RaiderKindId, post: GuardPost, bonusLevels: number, regional = false): void {
  // A guarded site is the harder fight in its area, which is what the loot is
  // paying for. Vaults stand higher still, and Hollow Heat raises both.
  const level = Math.min(
    Math.max(1, Math.floor(state.gameBalance.world.maxEnemyLevel)),
    spawnLevel(state.currentArea.key, post.x, post.y, state.gameBalance.world) + 1 + bonusLevels,
  );
  const definition = leveledRaiderDefinition(state, { kindId, level });
  state.raiders.push({
    id: `site-guard-${state.nextEntityId}`,
    kindId,
    x: post.x,
    y: post.y,
    hp: definition.maxHp,
    maxHp: definition.maxHp,
    level,
    targetBuildingId: null,
    nextAttackTick: state.tick + definition.attackCooldownTicks,
    roaming: true,
    homeX: post.x,
    homeY: post.y,
    siteId: site.id,
    ...(regional ? { encounter: 'regional' as const } : {}),
  });
  state.nextEntityId += 1;
}

/** Rings searched after the four authored posts, in tiles from the site's anchor. */
const FALLBACK_POST_RINGS = [5, 6, 7, 8] as const;
const FALLBACK_POST_BEARINGS: ReadonlyArray<readonly [number, number]> = [
  [-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [1, -1], [-1, 1],
];
/** Two guards of one site never share a post. */
const POST_SPACING_PX = 3 * TILE_SIZE;

/**
 * Where a regional guard may stand, best first: the site's own four posts
 * starting at `slot`, then wider rings. The same site always gives one order.
 */
export function regionalPostCandidates(site: SiteDefinition, slot: number): GuardPost[] {
  const own = site.guardPosts.map((_, index) => site.guardPosts[(slot + index) % site.guardPosts.length]!);
  const wider = FALLBACK_POST_RINGS.flatMap((ring) => FALLBACK_POST_BEARINGS.map(([bx, by]) => ({
    x: (site.anchorTileX + bx * ring) * TILE_SIZE + TILE_SIZE / 2,
    y: (site.anchorTileY + by * ring) * TILE_SIZE + TILE_SIZE / 2,
  })));
  return [...own, ...wider];
}

/**
 * The first post this kind can take now: far enough that it has not already
 * noticed the player, clear of its fellows, and on open ground outside every
 * building, town and body of water. The cheap tests run first.
 */
function openGuardPost(state: GameState, site: SiteDefinition, kindId: RaiderKindId, slot: number, leaving?: RaiderState): GuardPost | null {
  const clearance = Math.max(widestRoamerAggroPx(state), state.gameBalance.raiders[kindId].aggroRangePx) + TILE_SIZE * 2;
  const fellows = state.raiders.filter((raider) => raider.siteId === site.id && raider !== leaving);
  return regionalPostCandidates(site, slot).find((post) =>
    squaredDistance(post.x, post.y, state.player.x, state.player.y) >= clearance * clearance
    && fellows.every((guard) => squaredDistance(post.x, post.y, guard.homeX ?? guard.x, guard.homeY ?? guard.y) >= POST_SPACING_PX ** 2)
    && canRaidEmergeAt(state, post.x, post.y, 0)) ?? null;
}

/**
 * Man one ruin in a hunting region: one place is always the region's own
 * Hollow, the rest are Drifters and Poachers, starting with the other kind at
 * the next site. The two places are counted apart, so killing either guard
 * first, leaving halfway or reloading never costs or repeats the regional one.
 */
function postRegionalGuards(state: GameState, site: SiteDefinition, hunt: HollowHunt, perSite: number, heatLevels: number): boolean {
  const progress = currentSiteProgress(state, site.id);
  const standing = state.raiders.filter((raider) => raider.siteId === site.id);
  const ordinary = standing.filter((raider) => raider.encounter !== 'regional');
  const ordinaryFallen = progress.guardsDefeated - (progress.regionalDefeated ? 1 : 0);
  let count = standing.length;
  let changed = false;
  if (!progress.regionalDefeated && ordinary.length === standing.length) {
    // A roster from before the hunts can fill every place. One of them makes
    // way, but only while it rests at its post out of the player's sight.
    const leaving = count >= perSite ? ordinary.find((guard) => restsUnseen(state, guard)) : undefined;
    if (count < perSite || leaving) {
      const post = openGuardPost(state, site, hunt.kindId, 0, leaving);
      if (post) {
        if (leaving) {
          state.raiders.splice(state.raiders.indexOf(leaving), 1);
          ordinary.splice(ordinary.indexOf(leaving), 1);
          count -= 1;
        }
        postGuard(state, site, hunt.kindId, post, heatLevels, true);
        count += 1;
        changed = true;
      }
    }
  }
  for (let place = ordinaryFallen + ordinary.length; place < perSite - 1 && count < perSite; place += 1) {
    const kindId = SITE_GUARD_KINDS[(site.ordinal + place) % SITE_GUARD_KINDS.length]!;
    const post = openGuardPost(state, site, kindId, place + 1);
    if (!post) break;
    postGuard(state, site, kindId, post, heatLevels);
    count += 1;
    changed = true;
  }
  return changed;
}

function restsUnseen(state: GameState, guard: RaiderState): boolean {
  const clearance = widestRoamerAggroPx(state) + TILE_SIZE * 2;
  return !guard.chasingPlayer && (guard.provokedUntilTick ?? 0) <= state.tick
    && squaredDistance(guard.x, guard.y, guard.homeX ?? guard.x, guard.homeY ?? guard.y) <= TILE_SIZE ** 2
    && squaredDistance(guard.x, guard.y, state.player.x, state.player.y) >= clearance * clearance;
}

/** The Lieutenant is a Breaker: slow, heavy and hard to ignore. */
const LIEUTENANT_KIND: RaiderKindId = 'breaker';
/** Eight bearings in tenths, diagonals scaled to about the same reach. */
const LIEUTENANT_BEARINGS: ReadonlyArray<readonly [number, number]> = [
  [10, 0], [7, 7], [0, 10], [-7, 7], [-10, 0], [-7, -7], [0, -10], [7, -7],
];
/** Levels a Lieutenant stands above the ground it arrives on. */
export const LIEUTENANT_LEVEL_BONUS = 3;

/**
 * Hollow Heat at its top tier sends one Lieutenant after the player. It arrives
 * out of sight, already hunting, and stays on them past the leash. Killing it
 * cools the area below the top tier, which is what stops the next one.
 */
function spawnLieutenantIfDue(state: GameState): boolean {
  if (state.tick % SITE_GUARD_CHECK_TICKS !== 0) return false;
  if (currentHeatTier(state) < 3) return false;
  if (!playerIsHuntable(state)) return false;
  if (state.raiders.some((raider) => raider.lieutenant)) return false;
  // Out of sight: beyond the widest aggro reach, on a bearing hashed from the tick.
  const distance = widestRoamerAggroPx(state) + TILE_SIZE * 4;
  const rng = createRng(roamerSeed(state.seed, state.currentArea.key, state.tick ^ 0x4c54));
  const start = rng.nextInt(0, LIEUTENANT_BEARINGS.length);
  for (let attempt = 0; attempt < LIEUTENANT_BEARINGS.length; attempt += 1) {
    // Integer bearings, not trig, so every engine agrees on the spot.
    const [bx, by] = LIEUTENANT_BEARINGS[(start + attempt) % LIEUTENANT_BEARINGS.length]!;
    const x = Math.round(clampToWorld(state.player.x + Math.trunc((bx * distance) / 10)));
    const y = Math.round(clampToWorld(state.player.y + Math.trunc((by * distance) / 10)));
    if (isWithinTownSafeZoneWorldPosition(x, y)) continue;
    if (squaredDistance(x, y, state.player.x, state.player.y) < (distance / 2) ** 2) continue;
    const level = Math.min(
      Math.max(1, Math.floor(state.gameBalance.world.maxEnemyLevel)),
      spawnLevel(state.currentArea.key, x, y, state.gameBalance.world) + LIEUTENANT_LEVEL_BONUS,
    );
    const definition = leveledRaiderDefinition(state, { kindId: LIEUTENANT_KIND, level });
    state.raiders.push({
      id: `lieutenant-${state.nextEntityId}`,
      kindId: LIEUTENANT_KIND,
      x,
      y,
      hp: definition.maxHp,
      maxHp: definition.maxHp,
      level,
      targetBuildingId: null,
      nextAttackTick: state.tick + definition.attackCooldownTicks,
      roaming: true,
      chasingPlayer: true,
      homeX: x,
      homeY: y,
      lieutenant: true,
    });
    state.nextEntityId += 1;
    return true;
  }
  return false;
}

/**
 * The widest aggro zone any roaming kind currently has. Spawn spacing measures
 * against this rather than the kind actually rolled, so tuning one kind's zone
 * up can never let a different kind materialise inside its own reach.
 */
function widestRoamerAggroPx(state: GameState): number {
  return ROAMER_KIND_IDS.reduce(
    (widest, kindId) => Math.max(widest, state.gameBalance.raiders[kindId].aggroRangePx),
    0,
  );
}

function roamerSeed(worldSeed: number, areaKey: string, slot: number): number {
  let hash = Math.imul(worldSeed >>> 0, 0x27d4eb2d) >>> 0;
  for (let index = 0; index < areaKey.length; index += 1) {
    hash = Math.imul(hash ^ areaKey.charCodeAt(index), 0x165667b1) >>> 0;
  }
  return Math.imul(hash ^ (slot + 1), 0x9e3779b1) >>> 0;
}

export interface RaiderDamageResult {
  killed: boolean;
  /** Coins credited for the kill; zero unless this hit was the fatal one. */
  bounty: number;
  /** The blueprint this raider was carrying, if the kill yielded one. */
  blueprintId: string | null;
}

/**
 * How long an enemy the player hit keeps chasing past its leash (15 s). Every
 * hit refreshes it, so a creature or roamer struck from range always comes for
 * the shooter instead of ignoring them for being out of reach.
 */
export const PROVOKED_CHASE_TICKS = 900;

/** A Hollow the player hit turns on them, and a roamer chases past its leash. */
export function provokeRaider(state: GameState, raider: RaiderState): void {
  raider.chasingPlayer = true;
  if (raider.roaming) raider.provokedUntilTick = state.tick + PROVOKED_CHASE_TICKS;
}

/**
 * Apply damage and, at zero, remove the raider and pay its bounty.
 *
 * The single death chokepoint for live raiders, which is why the coins are
 * credited here rather than at each call site. Absent bases never route through
 * it: a base that fought its raid off-screen kills raiders but earns nothing,
 * because the bounty is payment for having been there.
 */
/**
 * What landed a hit, for challenges that ask for one weapon or spell:
 * `spell:<MagicAbility>`, `tool:<ToolDefinitionId>`, `turret` or `companion`.
 */
export type RaiderDamageSource = `spell:${string}` | `tool:${string}` | 'turret' | 'companion' | 'other';

export function damageRaider(state: GameState, raider: RaiderState, amount: number, source: RaiderDamageSource = 'other',
  spendsMark = true): RaiderDamageResult {
  // A spell Mark makes the next hit from any source land harder (spellStatus.ts).
  const siege = state.homesteadDefense?.active;
  if (siege?.event === 'frenzy' && source.startsWith('spell:') && siege.enemies.includes(raider.id)) amount = Math.ceil(amount / 2);
  const dealt = spendsMark ? spendSpellMark(state, 'raider', raider.id, Math.floor(amount)) : amount;
  raider.hp = Math.max(0, raider.hp - Math.max(0, Math.floor(dealt)));
  if (raider.hp > 0) {
    // The player's own tool, bow or spell: it comes for them (fists: strikeRaiderMelee).
    if ((source.startsWith('tool:') || source.startsWith('spell:')) && dealt > 0) provokeRaider(state, raider);
    return { killed: false, bounty: 0, blueprintId: null };
  }
  // A timed challenge's raider records what finished it (simulation/questChallenges.ts).
  const challenge = state.questChallenges.active;
  if (challenge?.raiderIds.includes(raider.id)) (challenge.kills ??= []).push(source);

  const definition = leveledRaiderDefinition(state, raider);
  const index = state.raiders.indexOf(raider);
  if (index < 0) return { killed: false, bounty: 0, blueprintId: null };
  // The purse covers the count the night asks for; spares past it drop loot, not raid coins.
  const needed = siege?.enemies.includes(raider.id) ? defeatsNeeded(siege, siege.enemies.length) : 0;
  const bounty = siege && needed && siege.kills >= needed ? 0 : defenseBounty(raiderBounty(definition), needed, siege?.cycle ?? 0);
  const round = siege;
  if (round && !round.left && round.enemies.includes(raider.id)) {
    round.kills++;
    if (round.bossId === raider.id) round.slain = true;
    if (source === 'turret') round.turret++;
    if (source === 'companion') round.companion++;
  }
  state.raiders.splice(index, 1);
  // A fallen guard stays fallen until the site refills.
  if (raider.siteId) {
    const progress = ensureSiteProgress(state, raider.siteId);
    progress.guardsDefeated += 1;
    if (raider.encounter === 'regional') progress.regionalDefeated = true;
  }
  // Hollow Heat: killing out here stirs the area; felling a Lieutenant settles it.
  const outlands = state.gameBalance.outlands;
  if (raider.lieutenant) {
    addHeat(state, -outlands.heatLieutenantCooling);
    addGroundDrop(state, 'vault-key', 1, raider.x, raider.y);
  } else if (raider.siteId) addHeat(state, outlands.heatPerGuardKill);
  else if (raider.roaming) addHeat(state, outlands.heatPerRoamerKill);
  recordCommissionKill(state, state.currentArea.key);
  recordTrialRaiderKill(state);
  // Loot lands on the ground rather than in the bag: a kill during a fight must
  // never fail because the player was carrying too much to pick it up yet.
  // Loot scales with the level that made the fight longer, the same way the
  // bounty does — a levelled raider that cost twice the arrows for the same six
  // back would make the far side of the map a place to avoid.
  for (const [resource, amount] of Object.entries(definition.loot ?? {}) as Array<[ResourceId, number]>) {
    const payout = scaleByLevel(amount, raider.level, definition.levelMultiplierBps);
    if (payout > 0) addGroundDrop(state, resource, payout, raider.x, raider.y);
  }
  // Hunt rewards are fixed amounts, so they stay out of the scaled loot above.
  payHuntReward(state, raider);
  if (bounty > 0) {
    creditCoins(state, bounty, raider.lieutenant
      ? `Hollow Lieutenant down · +${bounty} coins · it dropped a Vault Key · the area cools`
      : `Level ${raider.level} ${definition.displayName} down · +${bounty} coins`);
  }
  // Raiders hunt blueprint carriers, so a defeated one may be carrying what it
  // came for. Rolled from the raider's own position, not a running RNG, so the
  // same fight always resolves the same way.
  const find = rollRaiderBlueprint(state, raider);
  rollRaiderWand(state);
  return { killed: true, bounty, blueprintId: find && !find.spilled ? find.blueprintId : null };
}

/* -------------------------------------------------------------------------- */
/* Turret ammunition                                                           */
/* -------------------------------------------------------------------------- */

/**
 * Turrets fire the player's own arrows. Reusing the existing consumable means
 * defence competes with hunting for the same stockpile, and the arrow crafting
 * loop the player already knows is the one that keeps the walls firing.
 */
export function loadTurretAmmo(state: GameState, buildingId: string, requested: number): CommandResult {
  const turret = state.buildings.find((building) => building.id === buildingId && building.definitionId === 'turret');
  if (!turret) return { ok: false, message: 'Turret not found' };
  const ammunition = turret.turret ?? (turret.turret = { ammo: 0, nextFireTick: 0 });

  const capacity = state.gameBalance.defense.turretAmmoCapacity;
  const space = capacity - ammunition.ammo;
  if (space <= 0) return { ok: false, message: 'Turret is fully loaded', targetId: turret.id };
  const amount = Math.min(Math.max(0, Math.floor(requested)), space, state.inventory.arrow);
  if (amount <= 0) return { ok: false, message: 'No arrows to load', targetId: turret.id };

  state.inventory.arrow -= amount;
  ammunition.ammo += amount;
  return { ok: true, message: `Loaded ${amount} arrows (${ammunition.ammo}/${capacity})`, targetId: turret.id };
}

export function unloadTurretAmmo(state: GameState, buildingId: string, requested: number): CommandResult {
  const turret = state.buildings.find((building) => building.id === buildingId && building.definitionId === 'turret');
  if (!turret) return { ok: false, message: 'Turret not found' };
  const ammunition = turret.turret;
  if (!ammunition || ammunition.ammo <= 0) return { ok: false, message: 'Turret is empty', targetId: turret.id };

  const amount = Math.min(Math.max(0, Math.floor(requested)), ammunition.ammo);
  if (amount <= 0) return { ok: false, message: 'Turret is empty', targetId: turret.id };
  if (!tryAddResource(state, 'arrow', amount)) return { ok: false, message: 'Bag is full', targetId: turret.id };
  ammunition.ammo -= amount;
  return { ok: true, message: `Recovered ${amount} arrows`, targetId: turret.id };
}

/* -------------------------------------------------------------------------- */
/* The player's shot                                                           */
/* -------------------------------------------------------------------------- */

/**
 * Shipped melee reach, kept as the name the presentation layer imports for a
 * loadout-independent "about a swing away". Live reach comes from the equipped
 * tool's Range — see `strikeReachPx`.
 */
export const MELEE_REACH_PX = INTERACTION_RANGE_PX;

/**
 * How far the player's bow can shoot, in world pixels.
 *
 * Reads the equipped bow's Range where one is in hand, and the Bow row's Range
 * otherwise — so a targeting sweep and an arrow's flight agree with the shot
 * that is actually available.
 */
export function playerShotRangePx(state: GameState): number {
  const bow = equippedBow(state);
  return bow
    ? Math.round(gameToolDefinition(state, bow.definitionId).rangePx * (1 + bow.powerRank * BOW_RANGE_BONUS_PER_RANK))
    : state.gameBalance.tools.bow.rangePx;
}

/**
 * What one arrow deals, wherever it lands.
 *
 * The equipped bow's own shot damage (the plain Bow's when none is in hand,
 * like `playerShotRangePx`) plus gear's ranged bonus (Dexterity retired, so no
 * attribute adds to it). Kept here beside
 * `playerShotRangePx` so a raider shot and a hunting shot can never disagree
 * about what an arrow is worth.
 */
export function playerShotDamage(state: GameState, target: 'raider' | 'creature' | null = 'raider'): number {
  const bow = state.gameBalance.tools[equippedBow(state)?.definitionId ?? 'bow'];
  const damage = (bow.shotDamage ?? PLAYER_SHOT_DAMAGE) + rangedDamageBonus(state);
  return target === null ? damage : multipliedDamage(damage, bow.damageMultiplierBpsByTarget[target]);
}

/**
 * Returned when a shot found nothing at all to aim at. Named so the presentation
 * can recognise the case and stay silent: firing into empty ground is an
 * ordinary miss-tap, not something worth a toast on every press.
 */
export const NO_SHOT_TARGET_MESSAGE = 'No Hollow in range';

export interface PlayerShotResult extends CommandResult {
  raiderId?: string;
  killed?: boolean;
  /** Coins earned by this shot, present only when it was a kill. */
  bounty?: number;
  /** Landed inside the raider's opening after a dodged swing. */
  countered?: boolean;
}

/**
 * A real-time shot at a raider. Deliberately outside the turn-based encounter
 * system: a raid is not something the player can pause into a duel, and nothing
 * here touches activeEncounter.
 */
export function firePlayerShot(state: GameState, raiderId?: string): PlayerShotResult {
  if (state.tick < state.actionCooldownUntilTick) return { ok: false, message: 'Not ready yet' };
  const bow = equippedBow(state);
  if (!bow) return { ok: false, message: 'Equip a bow to shoot' };
  // What a shot costs is the bow's own cast value, the same figure the creature
  // shot spends, so the two ranged paths can never price an arrow differently.
  const shotCost = gameToolDefinition(state, bow.definitionId).useCost;
  const shortfall = useCostShortfall(state, shotCost);
  if (shortfall) return { ok: false, message: shortfall };
  // Deliberately no line-of-sight test and no enclosure gate: the player shoots
  // through their own walls while nothing shoots back. Cover is a wall you can
  // fight from, and only the player gets it — see solidBoundaryBetween, which
  // every hostile consults before it swings.
  const defense = state.gameBalance.defense;
  const rangePx = gameToolDefinition(state, bow.definitionId).rangePx;
  const target = raiderId
    ? state.raiders.find((raider) => raider.id === raiderId) ?? null
    : nearestRaiderInRange(state);
  if (!target) return { ok: false, message: NO_SHOT_TARGET_MESSAGE };
  if (squaredDistance(state.player.x, state.player.y, target.x, target.y) > rangePx * rangePx) {
    return { ok: false, message: 'Too far away', targetId: target.id };
  }

  // Read before the bow can break: afterwards it is no longer in hand.
  const shotDamage = playerShotDamage(state);
  if (shotDamage === 0) return { ok: false, message: 'This bow cannot damage the Hollow', targetId: target.id };

  payUseCost(state, shotCost);
  state.actionCooldownUntilTick = state.tick + defense.playerShotCooldownTicks;
  // The bow is a tool, so firing wears it. Done here rather than through
  // payStrikeCost because a shot costs no stamina and keeps its own cooldown.
  const bowDefinition = gameToolDefinition(state, bow.definitionId);
  bow.durability = Math.max(0, bow.durability - Math.max(1, bowDefinition.wearPerHit));
  const bowBroke = bow.durability === 0;
  if (bowBroke) state.equippedToolId = null;
  const name = `Level ${target.level} ${gameRaiderDefinition(state, target.kindId).displayName}`;
  const assist = prepareCompanionAttack(state, target.hp, shotDamage);
  const counter = counterRaiderHit(state, target, shotDamage);
  const { killed, bounty, blueprintId } = damageRaider(state, target, counter.damage + assist.damage, `tool:${bow.definitionId}`);
  finishCompanionAttack(state, assist, killed);
  const looted = blueprintId ? ` · Blueprint: ${blueprintId.replace(/-/g, ' ')}` : '';
  return {
    ok: true,
    message: (counter.countered ? 'Counter! ' : '')
      + (killed ? `${name} down · +${bounty} coins${looted}` : `Hit ${name} (${target.hp}/${target.maxHp})`)
      + (bowBroke ? ' · Bow broke' : '') + assist.message,
    raiderId: target.id,
    killed,
    ...(counter.countered ? { countered: true } : {}),
    ...(killed ? { bounty } : {}),
  };
}

/**
 * A melee swing at a raider with whatever is in hand. Routed through the same
 * strike path as chopping a tree, so an axe's raider row is what decides the
 * damage and the axe wears for having been used as a weapon.
 *
 * Bare hands are deliberately allowed. Being caught mid-raid with a broken tool
 * should mean a bad fight, not a player standing there unable to act at all.
 */
export function strikeRaiderMelee(state: GameState, raiderId?: string): PlayerShotResult {
  const blocked = strikeBlockedReason(state);
  if (blocked) return { ok: false, message: blocked };
  // The same rule shooting has: the swing lands through a wall, and the raider
  // on the far side can only answer by breaking it.
  const reachPx = strikeReachPx(state);
  const target = raiderId
    ? state.raiders.find((raider) => raider.id === raiderId) ?? null
    : nearestRaiderInRange(state, reachPx);
  if (!target) return { ok: false, message: 'No Hollow in reach' };
  if (squaredDistance(state.player.x, state.player.y, target.x, target.y) > reachPx * reachPx) {
    return { ok: false, message: 'Too far — move closer', targetId: target.id };
  }
  if (!dungeonPathClear(state.currentArea.key, state.player.x, state.player.y, target.x, target.y)) {
    return { ok: false, message: 'The wall blocks your swing', targetId: target.id };
  }

  const profile = strikeProfile(state, 'raider');
  if (profile.damage <= 0) {
    return { ok: false, message: 'That tool cannot be used as a weapon', targetId: target.id };
  }
  const repair = profile.tool ? repairBrokenToolOnUse(state, profile.tool) : null;
  if (repair) return { ...repair, targetId: target.id };

  const name = `Level ${target.level} ${gameRaiderDefinition(state, target.kindId).displayName}`;
  const assist = prepareCompanionAttack(state, target.hp, profile.damage);
  const counter = counterRaiderHit(state, target, profile.damage);
  const { killed, bounty, blueprintId } = damageRaider(state, target, counter.damage + assist.damage,
    profile.tool ? `tool:${profile.tool.definitionId}` : 'other');
  if (!killed && !profile.tool) provokeRaider(state, target);
  finishCompanionAttack(state, assist, killed);
  const looted = blueprintId ? ` · Blueprint: ${blueprintId.replace(/-/g, ' ')}` : '';
  const toolBroke = payStrikeCost(state, profile);
  return {
    ok: true,
    message: (counter.countered ? 'Counter! ' : '') + (killed
      ? `${name} down · +${bounty} coins${looted}${toolBroke ? ' · Tool broke' : ''}`
      : `Hit ${name} (${target.hp}/${target.maxHp})${toolBroke ? ' · Tool broke' : ''}`) + assist.message,
    raiderId: target.id,
    killed,
    toolBroke,
    ...(counter.countered ? { countered: true } : {}),
    ...(killed ? { bounty } : {}),
  };
}

export function nearestRaiderInRange(
  state: GameState,
  range = playerShotRangePx(state),
): RaiderState | null {
  let nearest: RaiderState | null = null;
  let nearestDistance = range * range;
  for (const raider of state.raiders) {
    const distance = squaredDistance(state.player.x, state.player.y, raider.x, raider.y);
    if (distance <= nearestDistance) {
      nearest = raider;
      nearestDistance = distance;
    }
  }
  return nearest;
}

/* -------------------------------------------------------------------------- */
/* Absent bases                                                                */
/* -------------------------------------------------------------------------- */

/**
 * Settle every base the player was not standing in when the round ended.
 *
 * This is an abstract exchange, not a hidden simulation: the base's turrets
 * spend what ammunition they have, that firepower kills as many raiders as it
 * can pay for, and whatever survives spends the round breaking the base down —
 * walls first, then the facilities they were protecting. Deterministic, and
 * cheap enough to run for every visited area at once.
 */
export function resolveAbsentBaseRaids(state: GameState, cycleIndex: number): AbsentBaseRaidReport[] {
  const reports: AbsentBaseRaidReport[] = [];
  let rewardsLeft = 3 - (state.homesteadDefense?.remote?.filter(r => r.cycle === cycleIndex && r.awarded).length ?? 0);
  for (const key of Object.keys(state.visitedAreas).sort()) {
    const area = state.visitedAreas[key]!;
    const previous = state.homesteadDefense?.remote?.find(r => r.area === key);
    if (previous && previous.cycle >= cycleIndex) continue;
    if (state.raidSettledAreaKeys.includes(key)) continue;
    const exposedBuildings = raidableBuildings(area.buildings, absentElarisWallsHold(state, key));
    if (raidTargets(exposedBuildings, state.gameBalance.raid.targetPriority, state.gameBalance).length === 0) continue;

    const report = settleBase(state, key, area, exposedBuildings, cycleIndex, rewardsLeft > 0);
    if (report && state.homesteadDefense?.remote?.some(r => r.area === key && r.awarded)) rewardsLeft--;
    if (report) reports.push(report);
  }
  reports.sort((left, right) => left.areaKey.localeCompare(right.areaKey));
  return reports;
}

function settleBase(
  state: GameState,
  key: string,
  area: AreaSnapshot,
  exposedBuildings: readonly BuildingState[],
  cycleIndex: number,
  rewardAvailable: boolean,
): AbsentBaseRaidReport | null {
  const balance = state.gameBalance;
  const stashedBlueprintBonus = area.buildings.some(boxHoldsBlueprint) ? BLUEPRINT_EXTRA_RAIDERS : 0;
  const wave = raidWaveFor(state.seed, key, raidNumberFor(cycleIndex), ratingTenths(exposedBuildings), balance, stashedBlueprintBonus + towerHeat(exposedBuildings));
  if (wave.length === 0) return null;

  // The absent round is priced against the same danger minute the live path
  // plays out, minus the warning window nobody is being attacked during.
  const roundTicks = Math.max(
    0,
    (balance.raid.dangerPhaseSecondsByThreat.raid - balance.raid.spawnDelaySeconds) * TICKS_PER_SECOND,
  );
  let defeated = 0;
  let structureDamage = 0;
  // The same anchor the live path levels against — the first prioritised
  // target — so an absent outpost far from town is not quietly raided by
  // weaker enemies than a watched one would face.
  const targets = raidTargets(exposedBuildings, balance.raid.targetPriority, balance);
  const anchor = buildingCenter(targets[0]!);
  const garrison = remoteGarrison(state,key,exposedBuildings,targets[0]!,roundTicks);
  const level = spawnLevel(key, anchor.x, anchor.y, balance.world);
  for (const [index, kindId] of wave.entries()) {
    const definition = leveledRaiderDefinition(state, { kindId, level });
    const span = Math.max(0, roundTicks - RAID_EMERGENCE_WARNING_TICKS - 8 * TICKS_PER_SECOND);
    const arrival = emergenceOffsetTicks(state.seed, key, raidNumberFor(cycleIndex), index, wave.length, span);
    const fightingTicks = Math.max(0, roundTicks - arrival - RAID_EMERGENCE_WARNING_TICKS - RAID_RISE_TICKS);
    if (garrison.engage(index,definition.maxHp,fightingTicks)) {
      defeated++;
      continue;
    }
    structureDamage += definition.damage * Math.floor(fightingTicks / definition.attackCooldownTicks);
  }

  const destroyed = applyStructureDamage(state, area, exposedBuildings, structureDamage);
  garrison.repair(area.buildings);
  const held = targets.some(b => b.definitionId === 'air-purifier' && area.buildings.includes(b));
  recordRemote(state,{area:key,cycle:cycleIndex,defeated,total:wave.length,held,losses:destroyed.length,
    ...garrison.used, arrows:0,fragments:0, awarded: rewardAvailable && held && defeated > 0});
  return {
    areaKey: key,
    areaName: area.name,
    raidersDefeated: defeated,
    raidersTotal: wave.length,
    destroyed,
  };
}

/**
 * Spend a damage budget on one base: its boundaries first, then the facilities
 * behind them, in stable order. Damage is applied through the same
 * damageStructure chokepoint the live raid uses, so an absent base is destroyed
 * by exactly the rules a watched one is.
 */
function applyStructureDamage(state: GameState, area: AreaSnapshot, exposedBuildings: readonly BuildingState[], budget: number): string[] {
  const destroyed: string[] = [];
  if (budget <= 0) return destroyed;

  // damageStructure operates on the active buildings list, so the absent area's
  // buildings are swapped in for the duration and swapped back afterwards. The
  // area snapshot and state.buildings reference the same array for the current
  // area, which is exactly why an already-settled area is skipped upstream.
  const activeBuildings = state.buildings;
  const activeDrops = state.groundDrops;
  state.groundDrops = area.groundDrops;
  state.buildings = area.buildings;
  try {
    let remaining = budget;
    for (const building of orderedTargets(exposedBuildings, state.gameBalance)) {
      if (remaining <= 0) break;
      const health = structureMaxHp(building, state.gameBalance);
      if (health === null || !raidCanDamage(building, state.gameBalance)) continue;
      const hp = building.hp ?? health;
      const percent = buildableById(building.definitionId).boundaryClass === 'wall' ? wallDamagePercent(state) : 100;
      const raw = Math.min(remaining, Math.floor((hp - 1) * 100 / percent) + 1);
      const spent = Math.ceil(raw * percent / 100);
      remaining -= raw;
      if (building.definitionId === 'workbench' && spent >= hp) {
        building.hp = 1;
        continue;
      }
      if (damageStructure(state, building.id, spent).destroyed) {
        destroyed.push(buildableById(building.definitionId).displayName);
      }
    }
  } finally {
    area.buildings = state.buildings;
    state.buildings = activeBuildings;
    state.groundDrops = activeDrops;
  }
  return destroyed;
}

/**
 * Walls take the beating before the facilities they were built to protect, and
 * the facilities themselves are spent in the same target order the live raid
 * uses — so an absent base loses its Air Purifier at the same point in the
 * round a watched one would.
 */
function orderedTargets(buildings: readonly BuildingState[], balance: GameBalanceState): BuildingState[] {
  const walls: BuildingState[] = [];
  const facilities: BuildingState[] = [];
  for (const building of buildings) {
    if (!raidCanDamage(building, balance)) continue;
    if (buildableById(building.definitionId).layer === 'boundary') walls.push(building);
    else facilities.push(building);
  }
  const prioritised = raidTargets(buildings, balance.raid.targetPriority, balance);
  facilities.sort((left, right) => rank(prioritised, left) - rank(prioritised, right));
  return [...walls, ...facilities];
}

/** Position in the live target order; anything unranked settles last. */
function rank(prioritised: readonly BuildingState[], building: BuildingState): number {
  const index = prioritised.findIndex((candidate) => candidate.id === building.id);
  return index < 0 ? Number.MAX_SAFE_INTEGER : index;
}
