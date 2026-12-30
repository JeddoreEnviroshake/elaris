import { describe, expect, it } from 'vitest';
import { applyLocalAdminUpdate, createAdminDraft } from '../../src/simulation/admin';
import { GIVEABLE_BLUEPRINT_IDS, adminHeld, applyAdminGrant, applyAdminGrantWithDraft, type AdminGrant } from '../../src/simulation/adminGive';
import { equipEquipment } from '../../src/simulation/equipment';
import { slottedModifiers } from '../../src/simulation/spellModifierSlots';
import { createOrdinaryState } from './helpers/ordinaryWorld';

describe('Admin Give', () => {
  it('gives and takes stackable items and coins, never going below zero', () => {
    const state = createOrdinaryState(1);
    const wood: AdminGrant = { kind: 'item', id: 'wood' };
    const start = state.inventory.wood;
    applyAdminGrant(state, wood, 100);
    expect(state.inventory.wood).toBe(start + 100);
    applyAdminGrant(state, wood, 1_000_000, 'take');
    expect(state.inventory.wood).toBe(0);
    expect(applyAdminGrant(state, wood, 1, 'take').ok).toBe(false);
    const coins = state.coins;
    applyAdminGrant(state, { kind: 'coins' }, 10);
    expect(state.coins).toBe(coins + 10);
    expect(applyAdminGrant(state, wood, 1.5).ok).toBe(false);
  });

  it('gives tools and gear as separate pieces, and will not take what is in use', () => {
    const state = createOrdinaryState(2);
    const axe: AdminGrant = { kind: 'tool', id: 'iron-axe' };
    const held = adminHeld(state, axe);
    applyAdminGrant(state, axe, 1_000);
    expect(adminHeld(state, axe)).toBe(held + 10);
    expect(new Set(state.tools.map(tool => tool.instanceId)).size).toBe(state.tools.length);
    state.equippedToolId = state.tools.find(tool => tool.definitionId === 'iron-axe')!.instanceId;
    applyAdminGrant(state, axe, 1_000, 'take');
    expect(state.tools.some(tool => tool.instanceId === state.equippedToolId)).toBe(true);
    expect(applyAdminGrant(state, axe, 1, 'take').ok).toBe(false);

    const boots: AdminGrant = { kind: 'gear', id: 'scout-boots' };
    applyAdminGrant(state, boots);
    equipEquipment(state, state.equipment.at(-1)!.instanceId);
    expect(applyAdminGrant(state, boots, 1, 'take').ok).toBe(false);
    expect(adminHeld(state, boots)).toBe(1);
  });

  it('teaches and forgets spells, levels, modifiers and blueprints', () => {
    const state = createOrdinaryState(3);
    const nova: AdminGrant = { kind: 'spell', id: 'flame-nova' }, level: AdminGrant = { kind: 'spell-level', id: 'flame-nova' };
    expect(applyAdminGrant(state, level).ok).toBe(false);
    applyAdminGrant(state, nova);
    expect(state.unlockedItemIds).toContain('flame-nova-scroll');
    applyAdminGrant(state, level);
    expect(adminHeld(state, level)).toBe(2);
    applyAdminGrant(state, level, 100);
    expect(adminHeld(state, level)).toBe(10);
    applyAdminGrant(state, level, 100, 'take');
    expect(adminHeld(state, level)).toBe(1);
    applyAdminGrant(state, nova, 1, 'take');
    expect(state.unlockedMagic).not.toContain('flame-nova');
    expect(state.magicSlots.some(slot => slot?.spell === 'flame-nova')).toBe(false);

    applyAdminGrant(state, { kind: 'spell', id: 'lightning' });
    const fork: AdminGrant = { kind: 'modifier', id: 'fork' };
    applyAdminGrant(state, fork);
    expect(state.unlockedItemIds).toContain('fork-rune');
    state.spellMastery.lightning = { ...state.spellMastery.lightning, xp: 0, paths: [], modifiers: ['fork'] };
    applyAdminGrant(state, fork, 1, 'take');
    expect(slottedModifiers(state, 'lightning')).toEqual([]);
    expect(state.unlockedItemIds).not.toContain('fork-rune');

    const barn: AdminGrant = { kind: 'blueprint', id: 'barn' };
    applyAdminGrant(state, barn, 1, 'take');
    applyAdminGrant(state, barn);
    expect(adminHeld(state, barn)).toBe(1);
    applyAdminGrant(state, barn, 1, 'take');
    expect(adminHeld(state, barn)).toBe(0);
    expect(GIVEABLE_BLUEPRINT_IDS.some(id => /-(rune|glyph|scroll)$/.test(id))).toBe(false);
  });

  it('survives a later Local Values push without losing staged edits', () => {
    const state = createOrdinaryState(4);
    const draft = createAdminDraft(state);
    const stone = state.inventory.stone;
    draft.coins = 777;
    draft.inventory.wood = 5;
    applyAdminGrantWithDraft(state, draft, { kind: 'item', id: 'stone' }, 50);
    applyAdminGrantWithDraft(state, draft, { kind: 'item', id: 'wood' }, 10);
    applyAdminGrantWithDraft(state, draft, { kind: 'spell', id: 'meteor' });
    expect(applyLocalAdminUpdate(state, draft).ok).toBe(true);
    expect(state.inventory.stone).toBe(stone + 50);
    expect(state.inventory.wood).toBe(15);
    expect(state.coins).toBe(777);
    expect(state.unlockedMagic).toContain('meteor');
  });
});
