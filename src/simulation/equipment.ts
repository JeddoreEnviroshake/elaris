import { EQUIPMENT_RECIPES, EQUIPMENT_SLOTS, equipmentDefinition, type EquipmentBonuses, type EquipmentCraftResource, type EquipmentSlot } from '../content/equipment';
import { INTERACTION_RANGE_PX, INVENTORY_SLOTS } from '../config/balance';
import { usedInventorySlots, type CommandResult } from './gameplayCommands';
import type { GameState } from './state';

/** `reinforced`: Brannoc's ranks, +1 physical protection each (shared-elaris-plan.md). */
export interface EquipmentInstance { instanceId: string; definitionId: string; reinforced?: number }
export interface EquipmentDrop { id: string; item: EquipmentInstance; areaKey: string; x: number; y: number }
export type EquippedEquipment = Partial<Record<EquipmentSlot, string>>;
export function wornEquipment(state: GameState, slot: EquipmentSlot): EquipmentInstance | null {
  return state.equipment.find(item => item.instanceId === state.equippedEquipment[slot]) ?? null;
}
/**
 * A piece's live bonuses (Admin → Global Values → Equipment), zeros left out.
 * Falls back to the shipped definition for a piece the balance has no row for.
 */
export function equipmentStats(state: GameState, definitionId: string): Partial<EquipmentBonuses> {
  const tuned = state.gameBalance.equipment?.[definitionId]?.bonuses ?? equipmentDefinition(definitionId).bonuses;
  return Object.fromEntries(Object.entries(tuned).filter(([, value]) => value !== 0)) as Partial<EquipmentBonuses>;
}
/** A crafted piece's live cost, zero lines left out; null when the piece is not craftable. */
export function equipmentCraftCost(state: GameState, definitionId: string): Partial<Record<EquipmentCraftResource, number>> | null {
  const recipe = EQUIPMENT_RECIPES.find(candidate => candidate.equipmentId === definitionId);
  if (!recipe) return null;
  const tuned = state.gameBalance.equipment?.[definitionId]?.craftCost ?? recipe.cost;
  return Object.fromEntries(Object.entries(tuned).filter(([, value]) => value > 0));
}
export function equipmentBonuses(state: GameState): EquipmentBonuses {
  const total: EquipmentBonuses = { armour: 0, melee: 0, ranged: 0, magic: 0, gathering: 0,
    maxHp: 0, maxStamina: 0, maxMana: 0, healthRegen: 0, staminaRegen: 0, manaRegen: 0, carry: 0, speed: 0, sprintSaving: 0, taming: 0 };
  for (const slot of EQUIPMENT_SLOTS) {
    const item = wornEquipment(state, slot);
    if (!item) continue;
    for (const [key, value] of Object.entries(equipmentStats(state, item.definitionId))) total[key as keyof EquipmentBonuses] += value;
    total.armour += item.reinforced ?? 0;
  }
  return total;
}
export function spareEquipment(state: GameState): EquipmentInstance[] {
  const worn = new Set(Object.values(state.equippedEquipment));
  return state.equipment.filter(item => !worn.has(item.instanceId));
}
function updateMaxima(state: GameState, before: EquipmentBonuses): void {
  const after = equipmentBonuses(state);
  for (const [current, maximum] of [['hp', 'maxHp'], ['stamina', 'maxStamina'], ['mana', 'maxMana']] as const) {
    state.player[maximum] = Math.max(1, state.player[maximum] + after[maximum] - before[maximum]);
    // Putting clothing on never heals; removing it only clamps to the new maximum.
    state.player[current] = Math.min(state.player[current], state.player[maximum]);
  }
}
export function equipEquipment(state: GameState, instanceId: string): CommandResult {
  if (state.pendingRespawn) return { ok: false, message: 'Recover before changing equipment' };
  const item = state.equipment.find(candidate => candidate.instanceId === instanceId);
  if (!item) return { ok: false, message: 'Equipment not found' };
  const definition = equipmentDefinition(item.definitionId);
  if (state.equippedEquipment[definition.slot] === instanceId) return { ok: false, message: 'Already wearing this' };
  const before = equipmentBonuses(state);
  const old = wornEquipment(state, definition.slot);
  const oldBonuses = old ? equipmentStats(state, old.definitionId) : {};
  const newBonuses = equipmentStats(state, item.definitionId);
  for (const maximum of ['maxHp', 'maxStamina', 'maxMana'] as const) {
    if (!Number.isSafeInteger(state.player[maximum] + (newBonuses[maximum] ?? 0) - (oldBonuses[maximum] ?? 0))) return { ok: false, message: 'This bonus would exceed the stat limit' };
  }
  state.equippedEquipment[definition.slot] = instanceId;
  updateMaxima(state, before);
  return { ok: true, message: `Equipped ${definition.name}`, critical: true };
}
export function unequipEquipment(state: GameState, slot: EquipmentSlot): CommandResult {
  if (state.pendingRespawn) return { ok: false, message: 'Recover before changing equipment' };
  if (!wornEquipment(state, slot)) return { ok: false, message: 'Nothing equipped here' };
  if (usedInventorySlots(state) >= INVENTORY_SLOTS) return { ok: false, message: 'Free a Bag slot before removing this item' };
  const before = equipmentBonuses(state);
  delete state.equippedEquipment[slot];
  updateMaxima(state, before);
  return { ok: true, message: 'Equipment returned to your Bag', critical: true };
}
export function addEquipmentDrop(state: GameState, item: EquipmentInstance, x: number, y: number): void {
  state.equipmentDrops.push({ id: `equipment-drop-${state.nextEntityId++}`, item, areaKey: state.currentArea.key, x: Math.round(x), y: Math.round(y) });
}
export function grantEquipment(state: GameState, definitionId: string, x: number, y: number): boolean {
  equipmentDefinition(definitionId);
  const item = { instanceId: `equipment-${state.nextEntityId++}`, definitionId };
  if (usedInventorySlots(state) < INVENTORY_SLOTS) { state.equipment.push(item); return true; }
  addEquipmentDrop(state, item, x, y);
  return false;
}
export function dropEquipment(state: GameState, instanceId: string): CommandResult {
  if (state.pendingRespawn) return { ok: false, message: 'Recover before dropping equipment' };
  const item = state.equipment.find(candidate => candidate.instanceId === instanceId);
  if (!item) return { ok: false, message: 'Equipment not found' };
  const definition = equipmentDefinition(item.definitionId);
  const before = equipmentBonuses(state);
  if (state.equippedEquipment[definition.slot] === instanceId) delete state.equippedEquipment[definition.slot];
  state.equipment = state.equipment.filter(candidate => candidate !== item);
  updateMaxima(state, before);
  addEquipmentDrop(state, item, state.player.x, state.player.y);
  return { ok: true, message: `Dropped ${definition.name}`, critical: true };
}
export function nearestEquipmentDrop(state: GameState, range = INTERACTION_RANGE_PX): EquipmentDrop | null {
  let closest: EquipmentDrop | null = null;
  for (const drop of state.equipmentDrops) {
    if (drop.areaKey !== state.currentArea.key) continue;
    const distance = Math.hypot(drop.x - state.player.x, drop.y - state.player.y);
    if (distance <= range) { range = distance; closest = drop; }
  }
  return closest;
}
export function recoverEquipmentDrop(state: GameState, id: string, range = INTERACTION_RANGE_PX): CommandResult {
  const drop = state.equipmentDrops.find(candidate => candidate.id === id);
  if (!drop || drop.areaKey !== state.currentArea.key) return { ok: false, message: 'Equipment is not here' };
  if (Math.hypot(drop.x - state.player.x, drop.y - state.player.y) > range) return { ok: false, message: 'Move closer' };
  if (usedInventorySlots(state) >= INVENTORY_SLOTS) return { ok: false, message: 'Bag is full' };
  state.equipment.push(drop.item);
  state.equipmentDrops = state.equipmentDrops.filter(candidate => candidate !== drop);
  return { ok: true, message: `Picked up ${equipmentDefinition(drop.item.definitionId).name}`, targetId: id, critical: true };
}
