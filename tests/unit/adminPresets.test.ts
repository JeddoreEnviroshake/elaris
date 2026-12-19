import { describe, expect, it } from 'vitest';
import { BAG_ITEM_IDS } from '../../src/config/balance';
import { SPELL_MODIFIER_IDS } from '../../src/content/spellModifiers';
import { applyLocalAdminUpdate, createAdminDraft } from '../../src/simulation/admin';
import { GIVEABLE_BLUEPRINT_IDS, carryIntoDraft, snapshotDraftFields } from '../../src/simulation/adminGive';
import { ADMIN_PRESETS, ADMIN_TELEPORTS, adminTeleport, applyAdminPreset } from '../../src/simulation/adminPresets';
import { knowsModifier } from '../../src/simulation/spellModifierSlots';
import { spellLevel } from '../../src/simulation/spellMastery';
import { canonicalizeGameState } from '../../src/simulation/determinism';
import { createOrdinaryState } from './helpers/ordinaryWorld';

describe('Admin presets', () => {
  it('Max everything fills vitals, items, coins and every recipe, spell and modifier', () => {
    const state = createOrdinaryState(11);
    state.player.hp = 1; state.player.mana = 0;
    expect(applyAdminPreset(state, 'max-everything').ok).toBe(true);
    expect(state.player.hp).toBe(state.player.maxHp);
    expect(state.player.mana).toBe(state.player.maxMana);
    for (const item of BAG_ITEM_IDS) expect(state.inventory[item]).toBeGreaterThanOrEqual(999);
    expect(state.coins).toBeGreaterThanOrEqual(999_999);
    for (const id of GIVEABLE_BLUEPRINT_IDS) expect(state.unlockedItemIds).toContain(id);
    for (const id of SPELL_MODIFIER_IDS) expect(knowsModifier(state, id)).toBe(true);
    expect(state.unlockedMagic).toContain('fireball');
    expect(spellLevel(state, 'fireball')).toBe(10);
    // Saved state holds whole numbers only.
    expect(() => canonicalizeGameState(state)).not.toThrow();
    // Running it again has nothing left to learn, and says so.
    expect(applyAdminPreset(state, 'learn-spells')).toEqual({ ok: false, message: 'Every spell is already known' });
  });

  it('every preset runs on a fresh character', () => {
    for (const preset of ADMIN_PRESETS) {
      const state = createOrdinaryState(12);
      const result = applyAdminPreset(state, preset.id);
      expect(result.message, preset.id).not.toBe('');
      expect(() => canonicalizeGameState(state)).not.toThrow();
    }
    const state = createOrdinaryState(13);
    applyAdminPreset(state, 'fill-bag');
    applyAdminPreset(state, 'empty-bag');
    for (const item of BAG_ITEM_IDS) expect(state.inventory[item]).toBe(0);
  });

  it('a preset carried into the staged draft survives a later push', () => {
    const state = createOrdinaryState(14);
    const draft = createAdminDraft(state);
    draft.coins = 4321;
    state.player.hp = 1;
    draft.player.hp = 1;
    const before = snapshotDraftFields(state);
    applyAdminPreset(state, 'refill');
    applyAdminPreset(state, 'learn-spells');
    carryIntoDraft(draft, before, state);
    expect(applyLocalAdminUpdate(state, draft).ok).toBe(true);
    expect(state.coins).toBe(4321);
    expect(state.player.hp).toBe(state.player.maxHp);
    expect(state.unlockedMagic).toContain('meteor');
  });
});

describe('Admin teleport', () => {
  it('lands in Elaris and every authored area on whole pixels', () => {
    expect(ADMIN_TELEPORTS[0]!.label).toBe('Elaris');
    for (const destination of ADMIN_TELEPORTS) {
      const state = createOrdinaryState(15);
      const result = adminTeleport(state, destination.id);
      expect(result.ok, destination.label).toBe(true);
      expect(state.currentArea.key).toBe(destination.id);
      expect(Number.isInteger(state.player.x) && Number.isInteger(state.player.y)).toBe(true);
      expect(() => canonicalizeGameState(state)).not.toThrow();
    }
  });

  it('refuses unknown places and a downed character', () => {
    const state = createOrdinaryState(16);
    expect(adminTeleport(state, '9,9').ok).toBe(false);
    state.pendingRespawn = { diedAtTick: 0 } as never;
    expect(adminTeleport(state, '0,0').ok).toBe(false);
  });
});
