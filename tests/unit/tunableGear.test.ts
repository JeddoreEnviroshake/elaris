import { describe, expect, it } from 'vitest';
import { createDefaultGameBalance } from '../../src/config/balance';
import { CONTENT_VERSION, SAVE_SCHEMA_VERSION, WORLD_GEN_VERSION } from '../../src/config/versions';
import { EQUIPMENT, EQUIPMENT_BONUS_KEYS, createDefaultEquipmentBalance } from '../../src/content/equipment';
import { createDefaultGlyphBalance, echoSummary, glyphSummary } from '../../src/content/glyphs';
import { migrateToCurrent } from '../../src/persistence/migrations';
import { fillMissingBalanceFields } from '../../src/platform/globalBalance';
import { validateGameBalance } from '../../src/simulation/admin';
import { equipEquipment, equipmentBonuses, equipmentStats, grantEquipment } from '../../src/simulation/equipment';
import { castSelectedMagic } from '../../src/simulation/magicAbilities';
import { unlockMagic } from '../../src/simulation/magicStatus';
import { createInitialState } from '../../src/simulation/state';
import { craftEquipment } from '../../src/simulation/supplyCrafting';

describe('equipment tuning (Global Values)', () => {
  it('ships every piece with all fifteen bonus keys matching its definition', () => {
    const balance = createDefaultEquipmentBalance();
    for (const definition of EQUIPMENT) {
      expect(Object.keys(balance[definition.id]!.bonuses)).toEqual([...EQUIPMENT_BONUS_KEYS]);
      for (const key of EQUIPMENT_BONUS_KEYS) expect(balance[definition.id]!.bonuses[key]).toBe(definition.bonuses[key] ?? 0);
    }
    expect(balance['cloth-hood']!.craftCost).toEqual({ fiber: 6, wood: 0, stone: 0, 'iron-ingot': 0 });
    expect(balance['raider-helmet']!.craftCost).toBeUndefined();
  });

  it('worn bonuses, maxima and crafting costs follow the tuned values', () => {
    const state = createInitialState(5);
    const tunic = state.gameBalance.equipment['cloth-tunic']!;
    tunic.bonuses.armour = 4; tunic.bonuses.maxHp = 0; tunic.bonuses.melee = -1;
    tunic.craftCost = { fiber: 2, wood: 1, stone: 0, 'iron-ingot': 0 };
    expect(equipmentStats(state, 'cloth-tunic')).toEqual({ armour: 4, melee: -1 });
    state.inventory.fiber = 2;
    expect(craftEquipment(state, 'cloth-tunic')).toMatchObject({ ok: false, message: 'Need 1 more wood' });
    state.inventory.wood = 1;
    expect(craftEquipment(state, 'cloth-tunic').ok).toBe(true);
    expect([state.inventory.fiber, state.inventory.wood]).toEqual([0, 0]);
    const maxHp = state.player.maxHp;
    expect(equipEquipment(state, state.equipment.at(-1)!.instanceId).ok).toBe(true);
    expect(equipmentBonuses(state)).toMatchObject({ armour: 4, melee: -1, maxHp: 0 });
    expect(state.player.maxHp).toBe(maxHp);
  });

  it('a raised maximum applies when the piece goes on', () => {
    const state = createInitialState(5);
    state.gameBalance.equipment['raider-helmet']!.bonuses.maxHp = 40;
    expect(grantEquipment(state, 'raider-helmet', 0, 0)).toBe(true);
    const before = state.player.maxHp;
    expect(equipEquipment(state, state.equipment.at(-1)!.instanceId).ok).toBe(true);
    expect(state.player.maxHp).toBe(before + 40);
  });
});

describe('glyph tuning (Global Values)', () => {
  it('summaries read the live numbers and ship with the original wording\'s values', () => {
    const balance = createDefaultGlyphBalance();
    expect(glyphSummary(balance, 'siphon')).toBe('+2 MP back for every enemy the spell defeats');
    expect(glyphSummary(balance, 'ward')).toBe('Casting shields you for 0.5 s · at most once every 3 s');
    expect(glyphSummary(balance, 'reach')).toBe('25% more range');
    expect(echoSummary(balance, 'blood')).toBe('Echo of Blood: up to 2 MP short, pay the rest at 3 HP each');
    balance.siphon.manaPerDefeat = 5; balance.reach.echoRangeBps = 13_000;
    expect(glyphSummary(balance, 'siphon')).toBe('+5 MP back for every enemy the spell defeats');
    expect(echoSummary(balance, 'reach')).toBe('Echo of Reach: 30% more range');
  });

  it('a tuned Blood echo changes what a short cast costs', () => {
    const state = createInitialState(91);
    state.player.x = 600; state.player.y = 600; state.wildCreatures = []; state.raiders = []; state.resourceNodes = [];
    unlockMagic(state, 'flame-nova');
    state.spellMastery['flame-nova'] = { uses: 0, paths: [], tint: 'ember' };
    state.selectedMagic = 'flame-nova';
    state.gameBalance.glyphs.blood.echoHpPerMp = 5;
    state.player.mana = 8; state.player.maxMana = 60; state.player.hp = 50;
    expect(castSelectedMagic(state, { x: 1, y: 0 }).message).toContain('paid 10 HP');
  });

});

describe('validation and old documents', () => {
  it('rejects fractional or missing values and accepts negative bonuses', () => {
    const balance = createDefaultGameBalance();
    balance.equipment['scout-boots']!.bonuses.speed = -10;
    expect(validateGameBalance(balance)).toBeNull();
    balance.equipment['scout-boots']!.bonuses.speed = 1.5;
    expect(validateGameBalance(balance)).toMatch(/Scout’s Boots/);
    const glyphs = createDefaultGameBalance();
    glyphs.glyphs.ward.shieldTicks = 0;
    expect(validateGameBalance(glyphs)).toMatch(/Ward shield ticks/);
  });

  it('fills a published document that predates the tables', () => {
    const old = createDefaultGameBalance() as unknown as Record<string, unknown>;
    delete old['equipment']; delete old['glyphs'];
    const filled = fillMissingBalanceFields(old);
    expect(filled.equipment).toEqual(createDefaultEquipmentBalance());
    expect(filled.glyphs).toEqual(createDefaultGlyphBalance());
  });

  it('migrates a v148 save onto the shipped tables', () => {
    const state = createInitialState(3) as unknown as Record<string, unknown>;
    const balance = state['gameBalance'] as Record<string, unknown>;
    delete balance['equipment']; delete balance['glyphs'];
    const raw = JSON.parse(JSON.stringify({ meta: { saveVersion: 148, contentVersion: 118, worldGenVersion: WORLD_GEN_VERSION, appVersion: 'test', savedAt: 1 }, state }));
    const migrated = migrateToCurrent(raw).save;
    expect(migrated.meta).toMatchObject({ saveVersion: SAVE_SCHEMA_VERSION, contentVersion: CONTENT_VERSION });
    expect(migrated.state.gameBalance.equipment).toEqual(createDefaultEquipmentBalance());
    expect(migrated.state.gameBalance.glyphs).toEqual(createDefaultGlyphBalance());
  });
});
