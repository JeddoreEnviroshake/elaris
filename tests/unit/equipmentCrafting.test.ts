import { describe, expect, it } from 'vitest';
import { EQUIPMENT, EQUIPMENT_RECIPES, EQUIPMENT_SLOTS, equipmentDefinition } from '../../src/content/equipment';
import { INVENTORY_SLOTS } from '../../src/config/balance';
import { createInitialState } from '../../src/simulation/state';
import { craftEquipment } from '../../src/simulation/supplyCrafting';
import { equipEquipment, equipmentBonuses } from '../../src/simulation/equipment';
import { usedInventorySlots } from '../../src/simulation/gameplayCommands';
import { GARRICK_ARMOUR_STOCK } from '../../src/simulation/townServices';
import { BRANNOC_ARMOUR_STOCK } from '../../src/simulation/districtServices';

describe('crafted cloth equipment', () => {
  it('has one cloth recipe for every equipment slot', () => {
    const slots = EQUIPMENT_RECIPES.map(recipe => equipmentDefinition(recipe.equipmentId).slot);
    expect([...slots].sort()).toEqual([...EQUIPMENT_SLOTS].sort());
    for (const recipe of EQUIPMENT_RECIPES) expect(equipmentDefinition(recipe.equipmentId).crafted).toBe(true);
  });

  it('is never sold by the armourers', () => {
    const crafted = new Set(EQUIPMENT.filter(item => item.crafted).map(item => item.id));
    expect([...GARRICK_ARMOUR_STOCK, ...BRANNOC_ARMOUR_STOCK].some(id => crafted.has(id))).toBe(false);
  });

  it('spends fiber, puts the piece in the Bag and can be worn', () => {
    const state = createInitialState(1);
    state.inventory.fiber = 10;
    const result = craftEquipment(state, 'cloth-tunic');
    expect(result).toMatchObject({ ok: true, message: 'Crafted Cloth Tunic' });
    expect(state.inventory.fiber).toBe(0);
    const piece = state.equipment.at(-1)!;
    expect(piece.definitionId).toBe('cloth-tunic');
    expect(equipEquipment(state, piece.instanceId).ok).toBe(true);
    expect(equipmentBonuses(state).armour).toBe(1);
  });

  it('refuses when short of fiber or when the Bag has no room', () => {
    const state = createInitialState(1);
    state.inventory.fiber = 3;
    expect(craftEquipment(state, 'cloth-hood')).toMatchObject({ ok: false, message: 'Need 3 more fiber' });
    expect(state.inventory.fiber).toBe(3);
    state.inventory.fiber = 60;
    while (usedInventorySlots(state) < INVENTORY_SLOTS) state.equipment.push({ instanceId: `fill-${state.nextEntityId++}`, definitionId: 'salvager-gloves' });
    const before = state.equipment.length;
    expect(craftEquipment(state, 'cloth-hood')).toMatchObject({ ok: false, message: 'Bag is full' });
    expect([state.equipment.length, state.inventory.fiber]).toEqual([before, 60]);
  });

  it('rejects anything that is not a recipe', () => {
    expect(craftEquipment(createInitialState(1), 'starwoven-cloak').ok).toBe(false);
  });
});
