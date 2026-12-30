import { equipmentBonuses } from './equipment';
import { BAG_ITEM_LABELS } from '../config/balance';
import { serviceUnavailable } from './npcConsequences';
import { SELL_PRICES } from '../content/economy';
import {
  ARCANE_STUDY_BASE_COST,
  PACK_RANK_CAPACITY_HUNDREDTHS,
  RESTOCK_MARKUP,
  RUMOUR_COST,
  SAFEGUARD_CHARM_COST,
  TELEPORTER_COST,
  arcaneStudyCost,
  packRankCost,
} from '../content/npcStock';
import { learnBlueprint, unknownBlueprintIds } from './blueprintKnowledge';
import { removeCarriedBlueprint } from './carriedBlueprints';
import { creditCoins, spendCoins } from './coins';
import { reconcileResourceStacks } from './inventoryStacks';
import { tryAddResource, type CommandResult } from './gameplayCommands';
import { containerLabel } from './worldContainers';
import { currentSiteProgress, liveAreaSites } from './sites';
import { siteKind } from '../content/sites';
import { isWithinWorldBounds } from '../content/world';
import { WORLD_PX } from '../config/platform';
import type { GameState, ResourceId } from './state';

/**
 * Purchase commands for per-NPC stock. Kept in its own module rather than added
 * to economy.ts so it stays clear of concurrent edits there, and so the whole
 * "what an NPC sells" surface can be read in one place.
 *
 * Every command here is atomic in the same way the rest of the economy is: the
 * cost is checked and spent before the goods are granted, and any failure after
 * that point refunds rather than leaving the player short.
 */

export function restockPrice(resource: ResourceId): number {
  return SELL_PRICES[resource] * RESTOCK_MARKUP;
}

/** Buy consumables back from the Market rather than crafting them. */
export function buySupply(state: GameState, resource: ResourceId, amount = 1): CommandResult {
  const closed = serviceUnavailable(state, 'market'); if (closed) return { ok: false, message: closed };
  if (!Number.isSafeInteger(amount) || amount <= 0) return { ok: false, message: 'Choose a positive whole amount' };
  const cost = restockPrice(resource) * amount;
  const label = BAG_ITEM_LABELS[resource];
  if (state.coins < cost) return { ok: false, message: `Need ${cost - state.coins} more coins` };
  // Space is checked before the coins move so a full bag never charges.
  if (!tryAddResource(state, resource, amount)) return { ok: false, message: 'Bag is full' };
  const transaction = spendCoins(state, cost, `Bought ${amount} ${label} for ${cost} coins`);
  if (!transaction.ok) {
    state.inventory[resource] -= amount;
    return transaction;
  }
  return transaction;
}

export function safeguardCharmBlockedReason(state: GameState): string | null {
  const closed = serviceUnavailable(state, 'church'); if (closed) return closed;
  if (state.coins < SAFEGUARD_CHARM_COST) return `Need ${SAFEGUARD_CHARM_COST - state.coins} more coins`;
  return null;
}

/** Elowen's charm: carried insurance against losing everything on defeat. */
export function buySafeguardCharm(state: GameState): CommandResult {
  const blocked = safeguardCharmBlockedReason(state);
  if (blocked) return { ok: false, message: blocked };
  if (!tryAddResource(state, 'safeguard-charm', 1)) return { ok: false, message: 'Bag is full' };
  const transaction = spendCoins(state, SAFEGUARD_CHARM_COST, 'Elowen blesses a Safeguard Charm');
  if (!transaction.ok) {
    state.inventory['safeguard-charm'] -= 1;
    return transaction;
  }
  return transaction;
}

export function teleporterBlockedReason(state: GameState): string | null {
  const closed = serviceUnavailable(state, 'magic-shop'); if (closed) return closed;
  if (state.inventory.teleporter > 0) return 'You already carry one. It is never used up.';
  if (state.coins < TELEPORTER_COST) return `Need ${TELEPORTER_COST - state.coins} more coins`;
  return null;
}

/** The Teleporter, from either magic shop. */
export function buyTeleporter(state: GameState): CommandResult {
  const blocked = teleporterBlockedReason(state);
  if (blocked) return { ok: false, message: blocked };
  if (!tryAddResource(state, 'teleporter', 1)) return { ok: false, message: 'Bag is full' };
  const transaction = spendCoins(state, TELEPORTER_COST, `Bought a Teleporter for ${TELEPORTER_COST} coins · use it from the hotbar`);
  if (!transaction.ok) { state.inventory.teleporter -= 1; reconcileResourceStacks(state, 'teleporter'); }
  return transaction;
}

/** Carry capacity including every Reinforced Pack rank the player has bought. */
export function effectiveBagCapacityHundredths(state: GameState): number {
  return state.gameBalance.bagWeight.capacityHundredths
    + (state.packRanks ?? 0) * PACK_RANK_CAPACITY_HUNDREDTHS
    + state.player.attributes.carryWeight * state.gameBalance.attributeGains.carryWeightHundredths + equipmentBonuses(state).carry;
}

export function nextPackRankCost(state: GameState): number {
  return packRankCost(state.packRanks ?? 0);
}

/** Garrick's Reinforced Pack: one permanent, always-available carry upgrade. */
export function buyReinforcedPack(state: GameState): CommandResult {
  const closed = serviceUnavailable(state, 'armoury'); if (closed) return { ok: false, message: closed };
  const cost = nextPackRankCost(state);
  const transaction = spendCoins(state, cost, `Reinforced Pack rank ${(state.packRanks ?? 0) + 1} fitted`);
  if (!transaction.ok) return transaction;
  state.packRanks = (state.packRanks ?? 0) + 1;
  return transaction;
}

export function nextArcaneStudyCost(state: GameState): number {
  return arcaneStudyCost(state.arcaneStudyPurchases ?? 0);
}

/**
 * Selene's Arcane Study: coins converted into one blueprint she has already
 * drafted. She teaches in a fixed order so the price you pay always buys a
 * known quantity, and she has nothing left to sell once you know everything.
 */
export function buyArcaneStudy(state: GameState): CommandResult {
  const closed = serviceUnavailable(state, 'magic-shop'); if (closed) return { ok: false, message: closed };
  const [next] = unknownBlueprintIds(state);
  if (!next) return { ok: false, message: 'No further Arcane Study is available' };
  const cost = nextArcaneStudyCost(state);
  const name = next.replace(/-/g, ' ');
  const transaction = spendCoins(state, cost, `Studied a rune; learned ${name}`);
  if (!transaction.ok) return transaction;
  state.arcaneStudyPurchases = (state.arcaneStudyPurchases ?? 0) + 1;
  learnBlueprint(state, next);
  return transaction;
}

export { RUMOUR_COST, ARCANE_STUDY_BASE_COST, SAFEGUARD_CHARM_COST };

/** Who sells a rumour: Bram at his tavern, or Pell's map room at Fallowmere for less. */
export interface RumourTeller { readonly name: string; readonly cost: number }
export const BRAM_RUMOURS: RumourTeller = { name: 'Bram', cost: RUMOUR_COST };

export function rumourBlockedReason(state: GameState, teller: RumourTeller = BRAM_RUMOURS): string | null {
  const closed = serviceUnavailable(state, 'tavern'); if (closed) return closed;
  if (state.coins < teller.cost) return `Need ${teller.cost - state.coins} more coins`;
  if (!state.containers.some((container) => !container.opened) && !sitesWithUnsearched(state).length) {
    return `${teller.name} knows of nothing left unopened in this region`;
  }
  return null;
}

/**
 * Live sites with at least one container still sealed this refill, in this
 * region and the eight around it. Bram's tavern stands in Elaris, which has no
 * ruins of its own, so a rumour has to reach next door to be worth the coin.
 * Positions are in this region's pixel frame, so a site next door lies off the
 * edge in the direction of its region.
 */
function sitesWithUnsearched(state: GameState): Array<{ x: number; y: number; label: string; sealed: number }> {
  const found: Array<{ x: number; y: number; label: string; sealed: number }> = [];
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      const areaX = state.currentArea.x + dx;
      const areaY = state.currentArea.y + dy;
      if (!isWithinWorldBounds(areaX, areaY)) continue;
      for (const site of liveAreaSites(state, `${areaX},${areaY}`)) {
        const sealed = site.containers.length - currentSiteProgress(state, site.id).searched.length;
        if (sealed > 0) found.push({ x: site.x + dx * WORLD_PX, y: site.y + dy * WORLD_PX, label: siteKind(site.kind).label, sealed });
      }
    }
  }
  return found;
}

/**
 * Bram's rumour: a bearing to the nearest unopened container in this region.
 * Deliberately a direction and distance rather than a map pin — it should send
 * the player looking, not walk them there.
 */
export function buyRumour(state: GameState, teller: RumourTeller = BRAM_RUMOURS): CommandResult {
  const blocked = rumourBlockedReason(state, teller);
  if (blocked) return { ok: false, message: blocked };

  // The nearest of either kind of find: a one-shot cache, or a field site
  // with something still sealed in it this refill.
  let nearest = null as null | { x: number; y: number; distance: number; describe: (bearing: string, paces: number) => string };
  const consider = (x: number, y: number, describe: (bearing: string, paces: number) => string) => {
    const distance = Math.hypot(x - state.player.x, y - state.player.y);
    if (!nearest || distance < nearest.distance) nearest = { x, y, distance, describe };
  };
  for (const container of state.containers) {
    if (container.opened) continue;
    consider(container.x, container.y, (bearing, paces) => `${teller.name} leans in: a ${containerLabel(container.kind)} lies ${bearing}, about ${paces} paces off.`);
  }
  for (const site of sitesWithUnsearched(state)) {
    consider(site.x, site.y, (bearing, paces) => `${teller.name} leans in: there's a ${site.label} ${bearing}, about ${paces} paces off, with ${site.sealed} ${site.sealed === 1 ? 'crate' : 'crates'} still sealed. Mind the guards.`);
  }
  if (!nearest) return { ok: false, message: `${teller.name} knows of nothing left unopened in this region` };

  const transaction = spendCoins(state, teller.cost, '');
  if (!transaction.ok) return transaction;
  const found = nearest as { x: number; y: number; distance: number; describe: (bearing: string, paces: number) => string };
  const bearing = compassBearing(found.x - state.player.x, found.y - state.player.y);
  return { ok: true, message: found.describe(bearing, Math.round(found.distance)) };
}

/** Eight-point compass in screen space, where +y is south. */
function compassBearing(dx: number, dy: number): string {
  const vertical = Math.abs(dy) > Math.abs(dx) * 0.4 ? (dy < 0 ? 'north' : 'south') : '';
  const horizontal = Math.abs(dx) > Math.abs(dy) * 0.4 ? (dx < 0 ? 'west' : 'east') : '';
  return `${vertical}${horizontal}` || 'close by';
}

/**
 * What Tavi pays for one unregistered blueprint.
 *
 * Held above what the blueprint's parchment would fetch, so selling one whole
 * is always better than breaking it up. Scrapping stays the floor — what you do
 * when you want the material rather than the coins — instead of becoming the
 * obviously correct move that makes this row dead content.
 *
 * Covered by a test: raising the parchment price without raising this one would
 * silently invert the two.
 */
export const BLUEPRINT_SALE_PRICE = 600;

/**
 * Sell a carried blueprint to the market.
 *
 * No workbench needed: Tavi is buying the paper, not filing it. That keeps the
 * two dispositions honestly different — the bench is where a blueprint becomes
 * yours or becomes parchment, and the market is where it stops being yours.
 */
export function sellCarriedBlueprint(state: GameState, instanceId: string): CommandResult {
  const closed = serviceUnavailable(state, 'market'); if (closed) return { ok: false, message: closed };
  if (state.onboarding.supplyRun?.blueprintInstanceId === instanceId && !state.unlockedItemIds.includes('garden-bed')) return { ok: false, message: 'Bring this supply-run discovery to a workbench to register it first' };
  const carried = removeCarriedBlueprint(state, instanceId);
  if (!carried) return { ok: false, message: 'You are not carrying that blueprint' };
  const name = carried.blueprintId.replace(/-/g, ' ');
  creditCoins(state, BLUEPRINT_SALE_PRICE, `Sold ${name} · +${BLUEPRINT_SALE_PRICE} coins`);
  return { ok: true, message: `Sold ${name} · +${BLUEPRINT_SALE_PRICE} coins` };
}
