import { BAG_ITEM_LABELS, BERRY_HEAL_BPS, TICKS_PER_SECOND, gameToolDefinition, variantToolGrade, type ToolDefinition } from '../config/balance';
import { BOND_LEVEL_XP, creatureBondLevel } from '../content/companionAbilities';
import { CORNERSTONE_REWARDS } from '../content/civicBuild';
import { SELL_PRICES } from '../content/economy';
import { EQUIPMENT, equipmentDefinition } from '../content/equipment';
import { LYRA_TEMPLE_STEPS } from '../content/lyraTempleChapter';
import type { NpcId, NpcService } from '../content/npcs';
import { RESTOCK_MARKUP } from '../content/npcStock';
import {
  GARRICK_ARMOUR_PRICE, KAEL_DRILL_BOND_XP, KAEL_DRILL_COST_PER_BOND_LEVEL, KAEL_TRIALS, KAEL_TRIAL_DAYS,
  KAEL_UNLEARN_BASE_COST, MARA_TOOL_STOCK, SMITH_TOOL_BUYBACK_BPS, SMITH_TOOL_MARKUP, SMITH_TOOL_MIN_PRICE,
  LYRA_ELEMENTAL_MATERIALS, LYRA_ELEMENTAL_POTION,
  TOWN_POTION_STOCK, TOWN_RESOURCE_STOCK, type KaelTrialDefinition,
} from '../content/townServices';
import { POTIONS, POTION_COOLDOWN_SECONDS, TOWN_SUPPLY_DEFINITIONS, type PotionId } from '../content/townSupplies';
import { ATTRIBUTE_LABELS, unlearnAttributePoint } from './characterProgression';
import { civicDay, grantCornerstone } from './civicBuild';
import { creditCoins, spendCoins } from './coins';
import { grantEquipment } from './equipment';
import { isCreatureAway } from './expeditions';
import { tryAddResource, usedInventorySlots, type CommandResult } from './gameplayCommands';
import { npcServiceBlockedReason, serviceUnavailable } from './npcConsequences';
import { isCivicRebuilt } from './elarisFall';
import { reconcileResourceStacks } from './inventoryStacks';
import { INVENTORY_SLOTS } from '../config/balance';
import type { AttributeId, GameState, ResourceId, ToolDefinitionId } from './state';

/**
 * The reworked resident counters (shared-elaris-plan.md, Phase 3): potions,
 * Mara's tool trade up to stone, Garrick's common armour, Tavi's and Orin's
 * bulk stock, and Kael's drills, unlearning and trials.
 */

/* ---------------------------------------------------------------- stock -- */

/** Coins for one unit of a counter's bulk goods or potion; null when it does not stock it. */
export function townStockPrice(service: NpcService, resource: ResourceId, seller?: NpcId): number | null {
  if (service === 'magic-shop' && seller === 'lyra-apprentice') {
    if (resource === LYRA_ELEMENTAL_POTION) return POTIONS[resource].price;
    if (LYRA_ELEMENTAL_MATERIALS.some(material => material === resource)) return SELL_PRICES[resource] * RESTOCK_MARKUP;
  }
  if (TOWN_POTION_STOCK[service] === resource) return POTIONS[resource as PotionId].price;
  if (TOWN_RESOURCE_STOCK[service]?.includes(resource)) return SELL_PRICES[resource] * RESTOCK_MARKUP;
  return null;
}

export function lyraElementalStockUnlocked(state: GameState): boolean {
  return isCivicRebuilt(state, 'magic-shop') && state.elementalTemples.lyraStep === LYRA_TEMPLE_STEPS.length;
}

export function buyTownStockBlockedReason(state: GameState, service: NpcService, resource: ResourceId, amount: number, seller?: NpcId): string | null {
  const closed = serviceUnavailable(state, service); if (closed) return closed;
  const price = townStockPrice(service, resource, seller);
  if (price === null) return 'Not sold here';
  if (seller === 'lyra-apprentice' && townStockPrice(service, resource) === null) {
    const blocked = npcServiceBlockedReason(state, seller);
    if (blocked) return blocked;
    if (!lyraElementalStockUnlocked(state) || state.currentArea.key !== '0,0') return 'Visit Lyra’s reopened Magic Shop in Elaris for elemental stock.';
  }
  if (!Number.isSafeInteger(amount) || amount <= 0) return 'Choose a positive whole amount';
  if (state.coins < price * amount) return `Need ${price * amount - state.coins} more coins`;
  return null;
}

/** Buy bulk goods or a potion. Space is checked before the coins move. */
export function buyTownStock(state: GameState, service: NpcService, resource: ResourceId, amount = 1, seller?: NpcId): CommandResult {
  const blocked = buyTownStockBlockedReason(state, service, resource, amount, seller);
  if (blocked) return { ok: false, message: blocked };
  const cost = townStockPrice(service, resource, seller)! * amount;
  if (!tryAddResource(state, resource, amount)) return { ok: false, message: 'Bag is full' };
  const transaction = spendCoins(state, cost, `Bought ${amount} ${BAG_ITEM_LABELS[resource]} for ${cost} coins`);
  if (!transaction.ok) { state.inventory[resource] -= amount; reconcileResourceStacks(state, resource); }
  return transaction;
}

/* -------------------------------------------------------------- potions -- */

export function potionBlockedReason(state: GameState, potion: PotionId): string | null {
  if (state.pendingRespawn) return 'Respawn first';
  if (state.inventory[potion] <= 0) return `No ${TOWN_SUPPLY_DEFINITIONS[potion].label} left`;
  const wait = state.townServices.potionReadyTick - state.tick;
  if (wait > 0) return `Potions ready in ${Math.ceil(wait / TICKS_PER_SECOND)} s`;
  const { vital } = POTIONS[potion];
  const [current, max] = vital === 'health' ? [state.player.hp, state.player.maxHp]
    : vital === 'stamina' ? [state.player.stamina, state.player.maxStamina] : [state.player.mana, state.player.maxMana];
  if (current >= max) return `Your ${vital} is already full`;
  return null;
}

/** Drink a potion: restore a share of the vital's maximum at once, then cool down. */
export function drinkPotion(state: GameState, potion: PotionId): CommandResult {
  const blocked = potionBlockedReason(state, potion);
  if (blocked) return { ok: false, message: blocked };
  const { vital, restoreBps } = POTIONS[potion];
  const player = state.player;
  let restored = 0;
  if (vital === 'health') { const before = player.hp; player.hp = Math.min(player.maxHp, player.hp + Math.floor(player.maxHp * restoreBps / 10_000)); restored = player.hp - before; }
  if (vital === 'stamina') { const before = player.stamina; player.stamina = Math.min(player.maxStamina, player.stamina + Math.floor(player.maxStamina * restoreBps / 10_000)); restored = player.stamina - before; }
  if (vital === 'mana') { const before = player.mana; player.mana = Math.min(player.maxMana, player.mana + Math.floor(player.maxMana * restoreBps / 10_000)); restored = player.mana - before; }
  state.inventory[potion] -= 1;
  reconcileResourceStacks(state, potion);
  state.townServices.potionReadyTick = state.tick + POTION_COOLDOWN_SECONDS * TICKS_PER_SECOND;
  return { ok: true, message: `${TOWN_SUPPLY_DEFINITIONS[potion].label}: +${restored} ${vital === 'health' ? 'HP' : vital === 'stamina' ? 'SP' : 'MP'}` };
}

/** Eat a berry for a share of max HP. It shares the potions' cooldown, so the two cannot be stacked. */
export function eatBerry(state: GameState): CommandResult {
  if (state.pendingRespawn) return { ok: false, message: 'Respawn first' };
  if (state.inventory.berry <= 0) return { ok: false, message: 'No Berries left' };
  const player = state.player;
  if (player.hp >= player.maxHp) return { ok: false, message: 'No creature close enough to feed, and your health is full' };
  const wait = state.townServices.potionReadyTick - state.tick;
  if (wait > 0) return { ok: false, message: `You can eat again in ${Math.ceil(wait / TICKS_PER_SECOND)} s` };
  const before = player.hp;
  player.hp = Math.min(player.maxHp, before + Math.max(1, Math.floor(player.maxHp * BERRY_HEAL_BPS / 10_000)));
  state.inventory.berry -= 1;
  reconcileResourceStacks(state, 'berry');
  state.townServices.potionReadyTick = state.tick + POTION_COOLDOWN_SECONDS * TICKS_PER_SECOND;
  return { ok: true, message: `Berry: +${player.hp - before} HP` };
}

/* --------------------------------------------------------- Mara's tools -- */

function materialValue(definition: ToolDefinition): number {
  return Object.entries(definition.craftCost).reduce((sum, [resource, amount]) => sum + SELL_PRICES[resource as ResourceId] * (amount ?? 0), 0);
}

export function smithToolPrice(state: GameState, id: ToolDefinitionId): number {
  return Math.max(SMITH_TOOL_MIN_PRICE, materialValue(gameToolDefinition(state, id)) * SMITH_TOOL_MARKUP);
}

/** Whether a tool is in the core forge's range: base wooden or stone rows only. */
export function isCoreSmithTool(state: GameState, id: ToolDefinitionId): boolean {
  const definition = gameToolDefinition(state, id);
  return variantToolGrade(id) === null && (definition.tier === 'wooden' || definition.tier === 'stone') && !definition.shopService;
}

export function buySmithToolBlockedReason(state: GameState, id: ToolDefinitionId): string | null {
  const closed = serviceUnavailable(state, 'weaponsmith'); if (closed) return closed;
  if (!MARA_TOOL_STOCK.includes(id)) return 'Mara does not sell that here';
  const price = smithToolPrice(state, id);
  if (state.coins < price) return `Need ${price - state.coins} more coins`;
  if (usedInventorySlots(state) >= INVENTORY_SLOTS) return 'Inventory full';
  return null;
}

export function buySmithTool(state: GameState, id: ToolDefinitionId): CommandResult {
  const blocked = buySmithToolBlockedReason(state, id);
  if (blocked) return { ok: false, message: blocked };
  const definition = gameToolDefinition(state, id);
  const price = smithToolPrice(state, id);
  const transaction = spendCoins(state, price, `Bought a ${definition.displayName} for ${price} coins`);
  if (!transaction.ok) return transaction;
  state.tools.push({ instanceId: `tool-${state.nextEntityId}`, definitionId: id, durability: definition.maxDurability,
    maxDurability: definition.maxDurability, powerRank: 0, speedRank: 0, durabilityRank: 0 });
  state.nextEntityId += 1;
  return transaction;
}

/** What Mara pays for a tool: a share of her price, scaled by its remaining durability. */
export function smithBuybackPrice(state: GameState, instanceId: string): number | null {
  const tool = state.tools.find(candidate => candidate.instanceId === instanceId);
  if (!tool || !isCoreSmithTool(state, tool.definitionId)) return null;
  const full = Math.floor(smithToolPrice(state, tool.definitionId) * SMITH_TOOL_BUYBACK_BPS / 10_000);
  return Math.max(1, Math.floor(full * tool.durability / Math.max(1, tool.maxDurability)));
}

export function sellToolToSmithBlockedReason(state: GameState, instanceId: string): string | null {
  const closed = serviceUnavailable(state, 'weaponsmith'); if (closed) return closed;
  const tool = state.tools.find(candidate => candidate.instanceId === instanceId);
  if (!tool) return 'Tool not found';
  if (!isCoreSmithTool(state, tool.definitionId)) return 'Mara only buys wooden and stone tools';
  return null;
}

export function sellToolToSmith(state: GameState, instanceId: string): CommandResult {
  const blocked = sellToolToSmithBlockedReason(state, instanceId);
  if (blocked) return { ok: false, message: blocked };
  const price = smithBuybackPrice(state, instanceId)!;
  const index = state.tools.findIndex(candidate => candidate.instanceId === instanceId);
  const [tool] = state.tools.splice(index, 1);
  if (state.equippedToolId === tool!.instanceId) state.equippedToolId = null;
  return creditCoins(state, price, `Sold a ${gameToolDefinition(state, tool!.definitionId).displayName} for ${price} coins`);
}

/* ------------------------------------------------------- Garrick's armour -- */

export const GARRICK_ARMOUR_STOCK: readonly string[] = EQUIPMENT.filter(item => item.quality === 'common' && !item.templeRelic && !item.crafted).map(item => item.id);

export function buyArmourBlockedReason(state: GameState, id: string): string | null {
  const closed = serviceUnavailable(state, 'armoury'); if (closed) return closed;
  if (!GARRICK_ARMOUR_STOCK.includes(id)) return 'Garrick does not sell that here';
  if (state.coins < GARRICK_ARMOUR_PRICE) return `Need ${GARRICK_ARMOUR_PRICE - state.coins} more coins`;
  if (usedInventorySlots(state) >= INVENTORY_SLOTS) return 'Inventory full';
  return null;
}

export function buyArmour(state: GameState, id: string): CommandResult {
  const blocked = buyArmourBlockedReason(state, id);
  if (blocked) return { ok: false, message: blocked };
  const transaction = spendCoins(state, GARRICK_ARMOUR_PRICE, `Bought ${equipmentDefinition(id).name} for ${GARRICK_ARMOUR_PRICE} coins · wear it from the Bag`);
  if (!transaction.ok) return transaction;
  grantEquipment(state, id, state.player.x, state.player.y);
  return transaction;
}

/* ----------------------------------------------------------------- Kael -- */

function followingCompanion(state: GameState) {
  const creature = state.ownedCreatures.find(candidate => candidate.id === state.battleCompanionId);
  return creature && creature.role === 'follow' && !isCreatureAway(state, creature.id) ? creature : null;
}

export function companionDrillCost(state: GameState): number | null {
  const creature = followingCompanion(state);
  return creature ? KAEL_DRILL_COST_PER_BOND_LEVEL * creatureBondLevel(creature) : null;
}

export function companionDrillBlockedReason(state: GameState): string | null {
  const closed = serviceUnavailable(state, 'arena'); if (closed) return closed;
  const creature = followingCompanion(state);
  if (!creature) return 'Bring a following companion to drill with';
  if (creatureBondLevel(creature) >= BOND_LEVEL_XP.length) return `${creature.name} has learned all Kael can teach`;
  const cost = companionDrillCost(state)!;
  if (state.coins < cost) return `Need ${cost - state.coins} more coins`;
  return null;
}

/** A drill with Kael: bond XP for the creature at your side, so its abilities unlock sooner. */
export function drillCompanion(state: GameState): CommandResult {
  const blocked = companionDrillBlockedReason(state);
  if (blocked) return { ok: false, message: blocked };
  const creature = followingCompanion(state)!;
  const before = creatureBondLevel(creature);
  const transaction = spendCoins(state, companionDrillCost(state)!, '');
  if (!transaction.ok) return transaction;
  creature.bondXp += KAEL_DRILL_BOND_XP;
  const after = creatureBondLevel(creature);
  return { ok: true, message: `${creature.name} drills with you · +${KAEL_DRILL_BOND_XP} bond${after > before ? ` · Bond level ${after}` : ''}` };
}

export function unlearnCost(state: GameState): number {
  return KAEL_UNLEARN_BASE_COST * (state.townServices.unlearned + 1);
}

export function unlearnBlockedReason(state: GameState, attribute: AttributeId): string | null {
  const closed = serviceUnavailable(state, 'arena'); if (closed) return closed;
  if (state.player.attributes[attribute] < 2) return `${ATTRIBUTE_LABELS[attribute]} is already at its floor`;
  const cost = unlearnCost(state);
  if (state.coins < cost) return `Need ${cost - state.coins} more coins`;
  return null;
}

/** Unlearn one point of an attribute: it returns as a point to spend on the character sheet. */
export function unlearnAttribute(state: GameState, attribute: AttributeId): CommandResult {
  const blocked = unlearnBlockedReason(state, attribute);
  if (blocked) return { ok: false, message: blocked };
  const transaction = spendCoins(state, unlearnCost(state), '');
  if (!transaction.ok) return transaction;
  if (!unlearnAttributePoint(state, attribute)) { state.coins += unlearnCost(state); return { ok: false, message: 'That point cannot be unlearned' }; }
  state.townServices.unlearned += 1;
  return { ok: true, message: `Unlearned 1 ${ATTRIBUTE_LABELS[attribute]} · spend the point from your character sheet` };
}

/** Count a raider defeat toward Kael's trial. Called from the raider death chokepoint. */
export function recordTrialRaiderKill(state: GameState): void {
  state.townServices.raidersDefeated += 1;
}

export interface TrialProgress { definition: KaelTrialDefinition; defeated: number; deadlineDay: number; expired: boolean; done: boolean }

export function kaelTrialProgress(state: GameState): TrialProgress | null {
  const trial = state.townServices.trial;
  if (!trial) return null;
  const definition = KAEL_TRIALS.find(candidate => candidate.tier === trial.tier)!;
  const defeated = Math.min(definition.raiders, state.townServices.raidersDefeated - trial.baseline);
  const expired = civicDay(state) > trial.deadlineDay;
  return { definition, defeated, deadlineDay: trial.deadlineDay, expired, done: defeated >= definition.raiders && !expired };
}

export function acceptTrialBlockedReason(state: GameState, tier: KaelTrialDefinition['tier']): string | null {
  const closed = serviceUnavailable(state, 'arena'); if (closed) return closed;
  const definition = KAEL_TRIALS.find(candidate => candidate.tier === tier);
  if (!definition) return 'Unknown trial';
  const active = kaelTrialProgress(state);
  if (active && !active.expired) return `Finish your ${active.definition.name} first`;
  if (state.player.level < definition.minLevel) return `Reach level ${definition.minLevel}`;
  if (state.coins < definition.fee) return `Need ${definition.fee - state.coins} more coins`;
  return null;
}

export function acceptTrial(state: GameState, tier: KaelTrialDefinition['tier']): CommandResult {
  const blocked = acceptTrialBlockedReason(state, tier);
  if (blocked) return { ok: false, message: blocked };
  const definition = KAEL_TRIALS.find(candidate => candidate.tier === tier)!;
  const transaction = spendCoins(state, definition.fee, '');
  if (!transaction.ok) return transaction;
  state.townServices.trial = { tier, baseline: state.townServices.raidersDefeated, deadlineDay: civicDay(state) + KAEL_TRIAL_DAYS };
  return { ok: true, message: `${definition.name} · Defeat ${definition.raiders} Hollow before the deadline, then report to Kael` };
}

/** Report a finished trial: coins, and an Elarium for the first win each day. */
export function reportTrial(state: GameState): CommandResult {
  const closed = serviceUnavailable(state, 'arena'); if (closed) return { ok: false, message: closed };
  const progress = kaelTrialProgress(state);
  if (!progress) return { ok: false, message: 'No trial in progress' };
  if (progress.expired) { state.townServices.trial = null; return { ok: false, message: `${progress.definition.name} ran out of time. Accept another when ready.` }; }
  if (!progress.done) return { ok: false, message: `${progress.defeated}/${progress.definition.raiders} Hollow defeated` };
  state.townServices.trial = null;
  state.townServices.trialsWon += 1;
  creditCoins(state, progress.definition.reward, '');
  const today = civicDay(state);
  const cornerstone = state.townServices.trialCornerstoneDay !== today;
  if (cornerstone) { state.townServices.trialCornerstoneDay = today; grantCornerstone(state, CORNERSTONE_REWARDS.trialDaily); }
  return { ok: true, message: `${progress.definition.name} complete · +${progress.definition.reward} coins${cornerstone ? ` · +${CORNERSTONE_REWARDS.trialDaily} Elarium` : ''}` };
}
