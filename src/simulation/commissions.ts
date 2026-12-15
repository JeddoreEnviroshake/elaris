import { BAG_ITEM_LABELS } from '../config/balance';
import { TILE_SIZE } from '../config/platform';
import { CORNERSTONE_REWARDS } from '../content/civicBuild';
import { grantCornerstone } from './civicBuild';
import {
  COMMISSION_COINS, COMMISSION_RING_ALLOWANCE, COMMISSION_SALVAGE_REWARD, COMMISSION_SLOTS, COMMISSION_TYPE_LABELS,
  CULL_BASE_TARGET, DELIVER_ASKS, STANDING_BONUS_COIN_PCT, STANDING_BONUS_TIER, STANDING_TIER_THRESHOLDS,
  SURVEY_RADIUS_TILES, TAVERN_COMMISSION_LIMIT, GUILD_COMMISSION_LIMIT, type CommissionType,
} from '../content/commissions';
import { siteKind } from '../content/sites';
import { templeForInstanceArea } from '../content/temples';
import { WORLD_BOUNDS } from '../content/world';
import { describeArea } from './areas';
import { buildingCenterPx } from './buildingGeometry';
import { creditCoins } from './coins';
import { warTableMissionSlots } from './facilityLevels';
import { addGroundDrop, FACILITY_INTERACTION_RANGE_PX, tryAddResource, type CommandResult } from './gameplayCommands';
import { areaRing, cyclesUntilRestock, liveAreaSites, siteById, siteRestockIndex } from './sites';
import type { ActiveCommission, BuildingState, CommissionsState, GameState, ResourceId } from './state';

/**
 * Commissions: errands taken from a board and reported back to one
 * (outlands-and-bases-plan.md, Phase 3 and its 3.0 revisions).
 *
 * Offers are never stored. Each of the three board slots is a pure function of
 * the world seed, the current site refill and the player's standing tier, so
 * every board in the world shows the same three and they turn over with the
 * sites. Only what the player has done is saved: accepted commissions (with
 * their parameters frozen at accept time), the offers already taken or dropped
 * this rotation, and standing.
 *
 * Rewards are claimed: nothing here pays from a tick. Reporting at a board is
 * the claim.
 */

export type CommissionBoard =
  | { readonly kind: 'tavern' }
  /** Wren's guild board at Fallowmere (shared-elaris-plan.md, Phase 6). */
  | { readonly kind: 'guild' }
  | { readonly kind: 'war-table'; readonly buildingId: string };

export interface CommissionOffer {
  readonly key: string;
  readonly slot: number;
  readonly commission: ActiveCommission;
}

/* -------------------------------------------------------------------------- */
/* Standing                                                                    */
/* -------------------------------------------------------------------------- */

/** 0 for a newcomer, then 1..4 at each threshold. */
export function standingTier(standing: number): number {
  let tier = 0;
  for (const threshold of STANDING_TIER_THRESHOLDS) if (standing >= threshold) tier += 1;
  return tier;
}

/** Standing still needed for the next tier, or null at the top. */
export function standingToNextTier(standing: number): number | null {
  const next = STANDING_TIER_THRESHOLDS.find((threshold) => standing < threshold);
  return next === undefined ? null : next - standing;
}

/** The farthest ring a commission may name at this tier. */
export function maxCommissionRing(tier: number): number {
  const worldRing = Math.max(-WORLD_BOUNDS.minX, WORLD_BOUNDS.maxX, -WORLD_BOUNDS.minY, WORLD_BOUNDS.maxY);
  return Math.max(1, Math.min(worldRing, tier + COMMISSION_RING_ALLOWANCE));
}

/* -------------------------------------------------------------------------- */
/* Offers                                                                      */
/* -------------------------------------------------------------------------- */

/** FNV-1a over a string, as an unsigned 32-bit integer. Pure integer maths. */
function hashKey(key: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < key.length; index += 1) {
    hash ^= key.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

/** The slot's type: Recover, Cull, then Deliver and Survey on alternate refills. */
export function commissionTypeForSlot(slot: number, rotation: number): CommissionType {
  if (slot === 0) return 'recover';
  if (slot === 1) return 'cull';
  return rotation % 2 === 0 ? 'deliver' : 'survey';
}

/** Surface areas a commission may name at this ring cap, in a stable order. */
function candidateAreaKeys(maxRing: number): string[] {
  const keys: string[] = [];
  for (let y = WORLD_BOUNDS.minY; y <= WORLD_BOUNDS.maxY; y += 1) {
    for (let x = WORLD_BOUNDS.minX; x <= WORLD_BOUNDS.maxX; x += 1) {
      const ring = Math.max(Math.abs(x), Math.abs(y));
      if (ring < 1 || ring > maxRing || templeForInstanceArea(x, y)) continue;
      keys.push(`${x},${y}`);
    }
  }
  return keys;
}

function sitesForArea(state: GameState, areaKey: string) {
  return liveAreaSites(state, areaKey);
}

function scaledCoins(type: CommissionType, ring: number, tier: number): number {
  const base = COMMISSION_COINS[type].base + COMMISSION_COINS[type].perRing * ring;
  return tier >= STANDING_BONUS_TIER ? Math.floor(base * (100 + STANDING_BONUS_COIN_PCT) / 100) : base;
}

/** The current rotation: commissions turn over when the sites refill. */
export function commissionRotation(state: GameState): number {
  return siteRestockIndex(state);
}

/** Survival cycles until the board turns over (the same rhythm as the site refills). */
export function cyclesUntilRotation(state: GameState): number {
  return cyclesUntilRestock(state);
}

/**
 * The offer in one board slot this rotation, or null when nothing fits (no
 * area in reach has a site). Pure in the seed, rotation, slot and tier.
 */
export function commissionOfferForSlot(state: GameState, slot: number, rotation = commissionRotation(state)): CommissionOffer | null {
  const tier = standingTier(state.commissions.standing);
  const maxRing = maxCommissionRing(tier);
  const type = commissionTypeForSlot(slot, rotation);
  const hash = hashKey(`${state.seed >>> 0}|${rotation}|${slot}|${tier}`);
  const key = `${rotation}:${slot}`;
  const standingFor = (ring: number) => Math.max(1, Math.min(3, ring));
  const salvage = (ring: number): { rewardResource: ResourceId | null; rewardAmount: number } => {
    const reward = COMMISSION_SALVAGE_REWARD[type];
    return reward ? { rewardResource: reward.resource, rewardAmount: reward.perRing * ring } : { rewardResource: null, rewardAmount: 0 };
  };

  if (type === 'deliver') {
    const ask = DELIVER_ASKS[hash % DELIVER_ASKS.length]!;
    const ring = maxRing;
    return {
      key, slot,
      commission: {
        key, type, areaKey: '', siteId: null, resource: ask.resource,
        target: ask.perRing * ring, progress: 0,
        rewardCoins: scaledCoins(type, ring, tier), rewardStanding: standingFor(ring), ...salvage(ring),
      },
    };
  }

  const areas = candidateAreaKeys(maxRing);
  const withSites = type === 'cull' ? areas : areas.filter((areaKey) => sitesForArea(state, areaKey).length > 0);
  if (withSites.length === 0) return null;
  const areaKey = withSites[hash % withSites.length]!;
  const ring = areaRing(areaKey);
  if (type === 'cull') {
    return {
      key, slot,
      commission: {
        key, type, areaKey, siteId: null, resource: null,
        target: CULL_BASE_TARGET + ring, progress: 0,
        rewardCoins: scaledCoins(type, ring, tier), rewardStanding: standingFor(ring), ...salvage(ring),
      },
    };
  }
  const sites = sitesForArea(state, areaKey);
  const site = sites[(hash >>> 8) % sites.length]!;
  return {
    key, slot,
    commission: {
      key, type, areaKey, siteId: site.id, resource: null,
      target: 1, progress: 0,
      rewardCoins: scaledCoins(type, ring, tier), rewardStanding: standingFor(ring), ...salvage(ring),
    },
  };
}

function resolvedKeys(state: GameState): readonly string[] {
  return state.commissions.rotationIndex === commissionRotation(state) ? state.commissions.resolvedOfferKeys : [];
}

/** What a board shows right now: this rotation's offers not yet taken or dropped. */
export function commissionOffers(state: GameState): CommissionOffer[] {
  const rotation = commissionRotation(state);
  const resolved = new Set(resolvedKeys(state));
  const active = new Set(state.commissions.active.map((commission) => commission.key));
  const offers: CommissionOffer[] = [];
  for (let slot = 0; slot < COMMISSION_SLOTS; slot += 1) {
    const offer = commissionOfferForSlot(state, slot, rotation);
    if (offer && !resolved.has(offer.key) && !active.has(offer.key)) offers.push(offer);
  }
  return offers;
}

/* -------------------------------------------------------------------------- */
/* Boards                                                                      */
/* -------------------------------------------------------------------------- */

/** How close the player must stay to a War Table to use its board. */
// Read when asked: worked out at load, an import cycle could make it NaN and switch the check off.
const warTableBoardRangePx = (): number => FACILITY_INTERACTION_RANGE_PX + 2 * TILE_SIZE;

function warTableFor(state: GameState, board: CommissionBoard): BuildingState | null {
  if (board.kind !== 'war-table') return null;
  return state.buildings.find((building) => building.id === board.buildingId && building.definitionId === 'war-table') ?? null;
}

/** Active commissions a board allows. */
export function commissionBoardLimit(state: GameState, board: CommissionBoard): number {
  if (board.kind === 'tavern') return TAVERN_COMMISSION_LIMIT;
  if (board.kind === 'guild') return GUILD_COMMISSION_LIMIT;
  const table = warTableFor(state, board);
  return table ? warTableMissionSlots(table) : 0;
}

/** Why this board cannot be used from here, or null. The tavern is gated by its NPC service. */
export function commissionBoardBlockedReason(state: GameState, board: CommissionBoard): string | null {
  if (board.kind === 'tavern' || board.kind === 'guild') return null;
  const table = warTableFor(state, board);
  if (!table) return 'War Table not found';
  const center = buildingCenterPx(table);
  if (Math.hypot(center.x - state.player.x, center.y - state.player.y) > warTableBoardRangePx()) return 'Too far from the War Table';
  return null;
}

function rollRotation(commissions: CommissionsState, rotation: number): void {
  if (commissions.rotationIndex === rotation) return;
  commissions.rotationIndex = rotation;
  commissions.resolvedOfferKeys = [];
}

export function acceptCommissionBlockedReason(state: GameState, key: string, board: CommissionBoard): string | null {
  const blocked = commissionBoardBlockedReason(state, board);
  if (blocked) return blocked;
  if (!commissionOffers(state).some((offer) => offer.key === key)) return 'That commission is no longer on the board';
  const limit = commissionBoardLimit(state, board);
  if (state.commissions.active.length >= limit) {
    return board.kind === 'tavern'
      ? `Bram's board holds ${limit} commission at a time · report or abandon one first`
      : board.kind === 'guild' ? `Wren's guild board holds ${limit} · report or abandon one first`
      : `This War Table holds ${limit} · report or abandon one first, or upgrade the table`;
  }
  return null;
}

export function acceptCommission(state: GameState, key: string, board: CommissionBoard): CommandResult {
  const blocked = acceptCommissionBlockedReason(state, key, board);
  if (blocked) return { ok: false, message: blocked };
  const offer = commissionOffers(state).find((candidate) => candidate.key === key)!;
  const commissions = state.commissions;
  rollRotation(commissions, commissionRotation(state));
  commissions.active.push({ ...offer.commission });
  commissions.resolvedOfferKeys.push(key);
  return { ok: true, message: `Commission taken · ${commissionTitle(state, offer.commission)}` };
}

export function abandonCommission(state: GameState, key: string): CommandResult {
  const index = state.commissions.active.findIndex((commission) => commission.key === key);
  if (index < 0) return { ok: false, message: 'Commission not found' };
  const [removed] = state.commissions.active.splice(index, 1);
  return { ok: true, message: `Commission abandoned · ${commissionTitle(state, removed!)}` };
}

/* -------------------------------------------------------------------------- */
/* Progress                                                                    */
/* -------------------------------------------------------------------------- */

/** True when reporting would succeed (ignoring where the player stands). */
export function isCommissionReady(state: GameState, commission: ActiveCommission): boolean {
  switch (commission.type) {
    case 'recover': return commission.progress >= commission.target && state.inventory['sealed-satchel'] >= 1;
    case 'deliver': return commission.resource !== null && state.inventory[commission.resource] >= commission.target;
    case 'cull':
    case 'survey': return commission.progress >= commission.target;
  }
}

/**
 * A strongbox search finished. An active Recover naming that site hands over
 * its Sealed Satchel. Returns a line for the HUD, or null.
 */
export function recordCommissionSearch(state: GameState, siteId: string, strongbox: boolean, x: number, y: number): string | null {
  if (!strongbox) return null;
  let message: string | null = null;
  for (const commission of state.commissions.active) {
    if (commission.type !== 'recover' || commission.siteId !== siteId || commission.progress >= commission.target) continue;
    commission.progress = commission.target;
    if (tryAddResource(state, 'sealed-satchel', 1)) {
      message = 'Sealed Satchel recovered · take it to a board';
    } else {
      addGroundDrop(state, 'sealed-satchel', 1, x, y);
      message = 'Sealed Satchel recovered · bag full, it is on the ground';
    }
  }
  return message;
}

/** A raider (roamer or site guard) fell in an area: every Cull naming that area counts it. */
export function recordCommissionKill(state: GameState, areaKey: string): void {
  for (const commission of state.commissions.active) {
    if (commission.type === 'cull' && commission.areaKey === areaKey && commission.progress < commission.target) {
      commission.progress += 1;
    }
  }
}

/** Survey arrivals, judged every tick. Cheap: at most three commissions are active. */
export function advanceCommissions(state: GameState): boolean {
  let changed = false;
  const radius = SURVEY_RADIUS_TILES * TILE_SIZE;
  for (const commission of state.commissions.active) {
    if (commission.type !== 'survey' || commission.progress >= commission.target || commission.areaKey !== state.currentArea.key) continue;
    const site = commission.siteId ? siteById(state.seed, commission.siteId) : null;
    if (!site) continue;
    if (Math.hypot(site.x - state.player.x, site.y - state.player.y) > radius) continue;
    commission.progress = commission.target;
    changed = true;
  }
  return changed;
}

/* -------------------------------------------------------------------------- */
/* Reporting                                                                   */
/* -------------------------------------------------------------------------- */

export function reportCommissionBlockedReason(state: GameState, key: string, board: CommissionBoard): string | null {
  const blocked = commissionBoardBlockedReason(state, board);
  if (blocked) return blocked;
  const commission = state.commissions.active.find((candidate) => candidate.key === key);
  if (!commission) return 'Commission not found';
  if (isCommissionReady(state, commission)) return null;
  switch (commission.type) {
    case 'recover': return commission.progress >= commission.target ? 'Bring the Sealed Satchel in your bag' : 'Search the strongbox first';
    case 'deliver': {
      const resource = commission.resource!;
      return `Need ${commission.target - state.inventory[resource]} more ${BAG_ITEM_LABELS[resource]}`;
    }
    case 'cull': return `${commission.progress}/${commission.target} defeated so far`;
    case 'survey': return 'Reach the site banner first';
  }
}

/** Hand in a finished commission at a board. This is the explicit claim. */
export function reportCommission(state: GameState, key: string, board: CommissionBoard): CommandResult {
  const blocked = reportCommissionBlockedReason(state, key, board);
  if (blocked) return { ok: false, message: blocked };
  const index = state.commissions.active.findIndex((candidate) => candidate.key === key);
  const commission = state.commissions.active[index]!;
  if (commission.type === 'recover') state.inventory['sealed-satchel'] -= 1;
  if (commission.type === 'deliver') state.inventory[commission.resource!] -= commission.target;
  state.commissions.active.splice(index, 1);
  const tierBefore = standingTier(state.commissions.standing);
  state.commissions.standing += commission.rewardStanding;
  state.commissions.completed += 1;
  const parts = [`+${commission.rewardCoins} coins`, `+${commission.rewardStanding} standing`];
  if (commission.rewardCoins > 0) creditCoins(state, commission.rewardCoins, '');
  if (commission.rewardResource && commission.rewardAmount > 0) {
    const label = `${commission.rewardAmount} ${BAG_ITEM_LABELS[commission.rewardResource]}`;
    if (tryAddResource(state, commission.rewardResource, commission.rewardAmount)) parts.push(label);
    else {
      addGroundDrop(state, commission.rewardResource, commission.rewardAmount, state.player.x, state.player.y);
      parts.push(`${label} (bag full, at your feet)`);
    }
  }
  // Every report also pays toward rebuilding Elaris (shared-elaris-plan.md).
  grantCornerstone(state, CORNERSTONE_REWARDS.commissionReport);
  parts.push(`${CORNERSTONE_REWARDS.commissionReport} Elarium`);
  const tierAfter = standingTier(state.commissions.standing);
  const tierNote = tierAfter > tierBefore ? ` · Standing tier ${tierAfter}: commissions now reach ring ${maxCommissionRing(tierAfter)}` : '';
  return { ok: true, message: `Commission complete · ${parts.join(', ')}${tierNote}` };
}

/* -------------------------------------------------------------------------- */
/* Words                                                                       */
/* -------------------------------------------------------------------------- */

const DIRECTION_NAMES: Readonly<Record<string, string>> = {
  '0,-1': 'north', '1,-1': 'north-east', '1,0': 'east', '1,1': 'south-east',
  '0,1': 'south', '-1,1': 'south-west', '-1,0': 'west', '-1,-1': 'north-west',
};

/** "here", or "2 areas north-east" from the area the player stands in. */
export function areaDirectionFrom(fromKey: string, toKey: string): string {
  const [fx, fy] = fromKey.split(',').map((part) => Number.parseInt(part, 10));
  const [tx, ty] = toKey.split(',').map((part) => Number.parseInt(part, 10));
  if (![fx, fy, tx, ty].every(Number.isFinite)) return '';
  const dx = tx! - fx!;
  const dy = ty! - fy!;
  if (dx === 0 && dy === 0) return 'this area';
  const steps = Math.max(Math.abs(dx), Math.abs(dy));
  const direction = DIRECTION_NAMES[`${Math.sign(dx)},${Math.sign(dy)}`] ?? '';
  return `${steps} area${steps === 1 ? '' : 's'} ${direction}`;
}

function areaName(state: GameState, areaKey: string): string {
  if (areaKey === state.currentArea.key) return state.currentArea.name;
  const [x, y] = areaKey.split(',').map((part) => Number.parseInt(part, 10));
  return describeArea(state.seed, x!, y!).name;
}

/** One-line headline, such as "Cull · 5 Hollow in Reed Mire". */
export function commissionTitle(state: GameState, commission: ActiveCommission): string {
  const type = COMMISSION_TYPE_LABELS[commission.type];
  if (commission.type === 'deliver') return `${type} · ${commission.target} ${BAG_ITEM_LABELS[commission.resource!]}`;
  const area = areaName(state, commission.areaKey);
  if (commission.type === 'cull') return `${type} · ${commission.target} Hollow in ${area}`;
  const site = commission.siteId ? siteById(state.seed, commission.siteId) : null;
  const siteLabel = site ? siteKind(site.kind).label : 'a ruin';
  return `${type} · ${siteLabel} in ${area}`;
}

/** What an offer asks, before it is accepted: never "Ready", which only an accepted commission can be. */
export function commissionOfferBrief(state: GameState, commission: ActiveCommission): string {
  const where = commission.areaKey ? areaDirectionFrom(state.currentArea.key, commission.areaKey) : '';
  switch (commission.type) {
    case 'recover': return `Search its strongbox, bring the satchel back · ${where}`;
    case 'cull': return `Defeat the Hollow there · ${where}`;
    case 'survey': return `Reach the site banner · ${where}`;
    case 'deliver': {
      const resource = commission.resource!;
      return `Hand in at a board · you carry ${state.inventory[resource]}/${commission.target} ${BAG_ITEM_LABELS[resource]}`;
    }
  }
}

/** Where to go and how far along, for the board and the HUD. */
export function commissionStatus(state: GameState, commission: ActiveCommission): string {
  const where = commission.areaKey ? areaDirectionFrom(state.currentArea.key, commission.areaKey) : '';
  if (isCommissionReady(state, commission)) return 'Ready · report to a board';
  switch (commission.type) {
    case 'recover':
      return commission.progress >= commission.target
        ? 'Satchel not in your bag · find it or abandon'
        : `Search the strongbox · ${where}`;
    case 'cull': return `${commission.progress}/${commission.target} defeated · ${where}`;
    case 'survey': return `Reach the site banner · ${where}`;
    case 'deliver': {
      const resource = commission.resource!;
      return `${state.inventory[resource]}/${commission.target} ${BAG_ITEM_LABELS[resource]} carried`;
    }
  }
}

/** Reward line: "60 coins · 2 Clockwork · 1 standing". */
export function commissionRewardLine(commission: ActiveCommission): string {
  const parts = [`${commission.rewardCoins} coins`];
  if (commission.rewardResource && commission.rewardAmount > 0) {
    parts.push(`${commission.rewardAmount} ${BAG_ITEM_LABELS[commission.rewardResource]}`);
  }
  parts.push(`${commission.rewardStanding} standing`);
  return parts.join(' · ');
}
