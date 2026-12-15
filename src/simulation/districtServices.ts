import { BAG_ITEM_LABELS, INVENTORY_SLOTS, gameToolDefinition } from '../config/balance';
import { CIVIC_BUILDINGS } from '../content/civicBuild';
import { BOW_DRAW_COSTS, BOW_DRAW_DAMAGE_PER_RANK, BOW_DRAW_MAX_RANK, CLOISTER_REST_PRICE, SKILL_POINT_COST } from '../content/economy';
import { EQUIPMENT, equipmentDefinition } from '../content/equipment';
import { npcDefinition, type NpcId } from '../content/npcs';
import { POTIONS, type PotionId } from '../content/townSupplies';
import { BEACON_BLESSING_COST, SADDLEBAG_BONUS_PERCENT, SADDLEBAG_MAX_RANK, saddlebagCost } from '../content/townServices';
import { ATTRIBUTE_LABELS, canIncreaseAttribute, increaseAttribute } from './characterProgression';
import { spendCoins } from './coins';
import { isCivicRebuilt } from './elarisFall';
import { inCombat } from './magicStatus';
import { grantEquipment } from './equipment';
import { tryAddResource, usedInventorySlots, type CommandResult } from './gameplayCommands';
import { reconcileResourceStacks } from './inventoryStacks';
import { npcServiceBlockedReason } from './npcConsequences';
import { buyReinforcedPack, buyRumour, rumourBlockedReason, type RumourTeller } from './npcStock';
import { smithToolPrice } from './townServices';
import type { AttributeId, GameState, ToolDefinitionId } from './state';

/**
 * The district counters (shared-elaris-plan.md, Phases 4–6). Each district
 * resident sells the next tier of their patron's craft. Every command checks
 * its own keeper, so a dead or angry district resident closes only their
 * counter, and a keeper whose building is not yet complete has no counter.
 */

/** Dorran, Cinderpost Forgeworks: the iron tools. */
export const DORRAN_TOOL_STOCK: readonly ToolDefinitionId[] = ['iron-axe', 'iron-pick', 'iron-sickle', 'iron-sword'];
/**
 * Every attribute's skill-point counter, by district trainer. Ondine and Isolde
 * taught only stats that retired (the regenerations, Dexterity); Ondine now
 * sells a Rest and Isolde tunes bows (below).
 */
export const DISTRICT_SKILLS: Readonly<Partial<Record<NpcId, readonly AttributeId[]>>> = {
  'hesta-drillmaster': ['strength'],
  'sefa-quartermaster': ['health', 'carryWeight'],
  'vaela-lector': ['mana'],
  'corvin-champion': ['stamina', 'speed'],
};
/** The greater potions: Brannoc (health), Maelis (stamina), Ithren (mana). */
export const DISTRICT_POTIONS: Readonly<Partial<Record<NpcId, PotionId>>> = {
  'brannoc-armourer': 'greater-health-potion',
  'maelis-infirmarian': 'greater-stamina-potion',
  'ithren-alchemist': 'greater-mana-potion',
};
/** Pell's charted rumours at Fallowmere: the same find as Bram's, for less. */
export const PELL_RUMOURS: RumourTeller = { name: 'Pell', cost: 40 };
/** Brannoc, Ironwatch Armour Hall. */
export const BRANNOC_ARMOUR_PRICE = 400;
/** Reinforcing: +1 physical protection per rank on one piece, up to this many ranks. */
export const ARMOUR_REINFORCE_MAX_RANK = 3;
export const ARMOUR_REINFORCE_BASE_COST = 120;

export const BRANNOC_ARMOUR_STOCK: readonly string[] = EQUIPMENT.filter(item => item.quality === 'uncommon' && !item.templeRelic && !item.crafted).map(item => item.id);

/** Why this district keeper cannot serve right now, or null. */
export function districtKeeperBlockedReason(state: GameState, npcId: NpcId): string | null {
  const building = CIVIC_BUILDINGS.find(candidate => candidate.npcId === npcId && candidate.district);
  if (!building) return 'Not a district keeper';
  if (!isCivicRebuilt(state, building.id)) return `${npcDefinition(npcId).name} arrives when the ${building.name} is complete`;
  return npcServiceBlockedReason(state, npcId);
}

/* -------------------------------------------------------------- Dorran -- */

export function buyIronToolBlockedReason(state: GameState, id: ToolDefinitionId): string | null {
  const closed = districtKeeperBlockedReason(state, 'dorran-forgemaster'); if (closed) return closed;
  if (!DORRAN_TOOL_STOCK.includes(id)) return 'Dorran does not sell that';
  const price = smithToolPrice(state, id);
  if (state.coins < price) return `Need ${price - state.coins} more coins`;
  if (usedInventorySlots(state) >= INVENTORY_SLOTS) return 'Inventory full';
  return null;
}

export function buyIronTool(state: GameState, id: ToolDefinitionId): CommandResult {
  const blocked = buyIronToolBlockedReason(state, id);
  if (blocked) return { ok: false, message: blocked };
  const definition = gameToolDefinition(state, id);
  const price = smithToolPrice(state, id);
  const transaction = spendCoins(state, price, `Bought an ${definition.displayName} for ${price} coins`);
  if (!transaction.ok) return transaction;
  state.tools.push({ instanceId: `tool-${state.nextEntityId}`, definitionId: id, durability: definition.maxDurability,
    maxDurability: definition.maxDurability, powerRank: 0, speedRank: 0, durabilityRank: 0 });
  state.nextEntityId += 1;
  return transaction;
}

/* ------------------------------------------------------- skill trainers -- */

export function districtSkillBlockedReason(state: GameState, npcId: NpcId, attribute: AttributeId): string | null {
  const closed = districtKeeperBlockedReason(state, npcId); if (closed) return closed;
  if (!DISTRICT_SKILLS[npcId]?.includes(attribute)) return `${npcDefinition(npcId).name} does not teach that`;
  if (!canIncreaseAttribute(state, attribute)) return `${ATTRIBUTE_LABELS[attribute]} cannot be increased further`;
  if (state.coins < SKILL_POINT_COST) return `Need ${SKILL_POINT_COST - state.coins} more coins`;
  return null;
}

/** A skill point from a district trainer, at the same price the core trainers charged. */
export function buyDistrictSkillPoint(state: GameState, npcId: NpcId, attribute: AttributeId): CommandResult {
  const blocked = districtSkillBlockedReason(state, npcId, attribute);
  if (blocked) return { ok: false, message: blocked };
  const transaction = spendCoins(state, SKILL_POINT_COST, `${ATTRIBUTE_LABELS[attribute]} increased to ${state.player.attributes[attribute] + 1}`);
  if (!transaction.ok) return transaction;
  increaseAttribute(state, attribute);
  return transaction;
}

/* -------------------------------------------------------------- Ondine -- */

/** Why Ondine cannot sell a Rest right now, or null. */
export function cloisterRestBlockedReason(state: GameState): string | null {
  const closed = districtKeeperBlockedReason(state, 'ondine-contemplative'); if (closed) return closed;
  if (inCombat(state)) return 'You cannot rest while something is hunting you';
  const { hp, maxHp, stamina, maxStamina, mana, maxMana } = state.player;
  if (hp >= maxHp && stamina >= maxStamina && mana >= maxMana) return 'You are already fully rested';
  if (state.coins < CLOISTER_REST_PRICE) return `Need ${CLOISTER_REST_PRICE - state.coins} more coins`;
  return null;
}

/** Ondine's Rest: health, stamina and mana all return to full. */
export function restAtCloister(state: GameState): CommandResult {
  const blocked = cloisterRestBlockedReason(state);
  if (blocked) return { ok: false, message: blocked };
  const transaction = spendCoins(state, CLOISTER_REST_PRICE, 'Rested in the cloister · health, stamina and mana restored');
  if (!transaction.ok) return transaction;
  state.player.hp = state.player.maxHp;
  state.player.stamina = state.player.maxStamina;
  state.player.mana = state.player.maxMana;
  return transaction;
}

/* -------------------------------------------------------------- Isolde -- */

/** The coin price of the next Draw rank on this bow, or null at the top rank. */
export function bowDrawCost(drawRank: number): number | null {
  return drawRank >= BOW_DRAW_MAX_RANK ? null : BOW_DRAW_COSTS[drawRank]!;
}

/** Why Isolde cannot add a Draw rank to this tool right now, or null. */
export function bowDrawBlockedReason(state: GameState, toolId: string): string | null {
  const closed = districtKeeperBlockedReason(state, 'isolde-fencer'); if (closed) return closed;
  const bow = state.tools.find(tool => tool.instanceId === toolId);
  if (!bow) return 'Carry a bow to tune';
  if (gameToolDefinition(state, bow.definitionId).kind !== 'bow') return 'Isolde only tunes bows';
  const cost = bowDrawCost(bow.drawRank ?? 0);
  if (cost === null) return `Draw is already rank ${BOW_DRAW_MAX_RANK}`;
  if (state.coins < cost) return `Need ${cost - state.coins} more coins`;
  return null;
}

/** Isolde's bow tuning: one Draw rank, +BOW_DRAW_DAMAGE_PER_RANK damage per arrow. */
export function upgradeBowDraw(state: GameState, toolId: string): CommandResult {
  const blocked = bowDrawBlockedReason(state, toolId);
  if (blocked) return { ok: false, message: blocked };
  const bow = state.tools.find(tool => tool.instanceId === toolId)!;
  const rank = (bow.drawRank ?? 0) + 1;
  const transaction = spendCoins(state, bowDrawCost(rank - 1)!,
    `Bow Draw raised to rank ${rank} · +${rank * BOW_DRAW_DAMAGE_PER_RANK} arrow damage`);
  if (!transaction.ok) return transaction;
  bow.drawRank = rank;
  return transaction;
}

/* ------------------------------------------------------------- Brannoc -- */

export function buyFineArmourBlockedReason(state: GameState, id: string): string | null {
  const closed = districtKeeperBlockedReason(state, 'brannoc-armourer'); if (closed) return closed;
  if (!BRANNOC_ARMOUR_STOCK.includes(id)) return 'Brannoc does not sell that';
  if (state.coins < BRANNOC_ARMOUR_PRICE) return `Need ${BRANNOC_ARMOUR_PRICE - state.coins} more coins`;
  if (usedInventorySlots(state) >= INVENTORY_SLOTS) return 'Inventory full';
  return null;
}

export function buyFineArmour(state: GameState, id: string): CommandResult {
  const blocked = buyFineArmourBlockedReason(state, id);
  if (blocked) return { ok: false, message: blocked };
  const transaction = spendCoins(state, BRANNOC_ARMOUR_PRICE, `Bought ${equipmentDefinition(id).name} for ${BRANNOC_ARMOUR_PRICE} coins · wear it from the Bag`);
  if (!transaction.ok) return transaction;
  grantEquipment(state, id, state.player.x, state.player.y);
  return transaction;
}

export function reinforceCost(rank: number): number {
  return ARMOUR_REINFORCE_BASE_COST * (rank + 1);
}

export function reinforceBlockedReason(state: GameState, instanceId: string): string | null {
  const closed = districtKeeperBlockedReason(state, 'brannoc-armourer'); if (closed) return closed;
  const item = state.equipment.find(candidate => candidate.instanceId === instanceId);
  if (!item) return 'Equipment not found';
  const rank = item.reinforced ?? 0;
  if (rank >= ARMOUR_REINFORCE_MAX_RANK) return 'Fully reinforced';
  const cost = reinforceCost(rank);
  if (state.coins < cost) return `Need ${cost - state.coins} more coins`;
  return null;
}

/** Reinforce a piece of equipment: +1 physical protection per rank, kept for good. */
export function reinforceArmour(state: GameState, instanceId: string): CommandResult {
  const blocked = reinforceBlockedReason(state, instanceId);
  if (blocked) return { ok: false, message: blocked };
  const item = state.equipment.find(candidate => candidate.instanceId === instanceId)!;
  const rank = item.reinforced ?? 0;
  const transaction = spendCoins(state, reinforceCost(rank), '');
  if (!transaction.ok) return transaction;
  item.reinforced = rank + 1;
  return { ok: true, message: `${equipmentDefinition(item.definitionId).name} reinforced to rank ${rank + 1} · +1 physical protection` };
}

export function buyGreaterPotionBlockedReason(state: GameState, amount: number, npcId: NpcId = 'brannoc-armourer'): string | null {
  const closed = districtKeeperBlockedReason(state, npcId); if (closed) return closed;
  const potion = DISTRICT_POTIONS[npcId];
  if (!potion) return `${npcDefinition(npcId).name} does not sell potions`;
  const cost = POTIONS[potion].price * amount;
  if (state.coins < cost) return `Need ${cost - state.coins} more coins`;
  return null;
}

export function buyGreaterPotion(state: GameState, amount: number, npcId: NpcId = 'brannoc-armourer'): CommandResult {
  const blocked = buyGreaterPotionBlockedReason(state, amount, npcId);
  if (blocked) return { ok: false, message: blocked };
  const potion = DISTRICT_POTIONS[npcId]!;
  const cost = POTIONS[potion].price * amount;
  if (!tryAddResource(state, potion, amount)) return { ok: false, message: 'Bag is full' };
  const transaction = spendCoins(state, cost, `Bought ${amount} ${BAG_ITEM_LABELS[potion]} for ${cost} coins`);
  if (!transaction.ok) { state.inventory[potion] -= amount; reconcileResourceStacks(state, potion); }
  return transaction;
}

/* ---------------------------------------------------------------- Sefa -- */

export function fitPackBlockedReason(state: GameState): string | null {
  return districtKeeperBlockedReason(state, 'sefa-quartermaster');
}

/** The Reinforced Pack moved from Garrick to Sefa's store. */
export function fitPackAtQuartermaster(state: GameState): CommandResult {
  const blocked = fitPackBlockedReason(state);
  return blocked ? { ok: false, message: blocked } : buyReinforcedPack(state);
}

/* -------------------------------------------------------------- Maelis -- */

export function beaconBlessingBlockedReason(state: GameState): string | null {
  const closed = districtKeeperBlockedReason(state, 'maelis-infirmarian'); if (closed) return closed;
  if ((state.townServices.beaconBlessings ?? 0) > 0) return 'Already blessed · it holds until your next death cache';
  if (state.coins < BEACON_BLESSING_COST) return `Need ${BEACON_BLESSING_COST - state.coins} more coins`;
  return null;
}

/** The next death cache waits twice as long (20 in-game minutes) before it is lost. One at a time. */
export function buyBeaconBlessing(state: GameState): CommandResult {
  const blocked = beaconBlessingBlockedReason(state);
  if (blocked) return { ok: false, message: blocked };
  const transaction = spendCoins(state, BEACON_BLESSING_COST, 'Blessed · your next death cache will wait twice as long');
  if (transaction.ok) state.townServices.beaconBlessings = 1;
  return transaction;
}

/* ---------------------------------------------------------------- Pell -- */

export function pellRumourBlockedReason(state: GameState): string | null {
  return districtKeeperBlockedReason(state, 'pell-cartographer') ?? rumourBlockedReason(state, PELL_RUMOURS);
}

export function buyPellRumour(state: GameState): CommandResult {
  const blocked = pellRumourBlockedReason(state);
  return blocked ? { ok: false, message: blocked } : buyRumour(state, PELL_RUMOURS);
}

/* -------------------------------------------------------------- Hollis -- */

export function saddlebagBlockedReason(state: GameState): string | null {
  const closed = districtKeeperBlockedReason(state, 'hollis-drover'); if (closed) return closed;
  const rank = state.townServices.saddlebagRanks ?? 0;
  if (rank >= SADDLEBAG_MAX_RANK) return 'Every saddlebag rank is fitted';
  const cost = saddlebagCost(rank);
  if (state.coins < cost) return `Need ${cost - state.coins} more coins`;
  return null;
}

/** Each rank adds SADDLEBAG_BONUS_PERCENT to every expedition's carry budget, for good. */
export function fitSaddlebags(state: GameState): CommandResult {
  const blocked = saddlebagBlockedReason(state);
  if (blocked) return { ok: false, message: blocked };
  const rank = state.townServices.saddlebagRanks ?? 0;
  const transaction = spendCoins(state, saddlebagCost(rank), '');
  if (!transaction.ok) return transaction;
  state.townServices.saddlebagRanks = rank + 1;
  return { ok: true, message: `Saddlebags rank ${rank + 1} fitted · expeditions carry +${SADDLEBAG_BONUS_PERCENT * (rank + 1)}%` };
}
