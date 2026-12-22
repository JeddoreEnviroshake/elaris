import { describe, expect, it } from 'vitest';
import { TILE_SIZE } from '../../src/config/platform';
import { createDefaultGameBalance } from '../../src/config/balance';
import { APP_VERSION, WORLD_GEN_VERSION } from '../../src/config/versions';
import { CORE_MODIFIERS, CORE_MODIFIER_IDS } from '../../src/content/spellModifiers';
import { SPELL_MASTERY } from '../../src/content/spellPaths';
import { migrateToCurrent } from '../../src/persistence/migrations';
import { fillMissingBalanceFields } from '../../src/platform/globalBalance';
import { castSelectedMagic } from '../../src/simulation/magicAbilities';
import { unlockMagic } from '../../src/simulation/magicStatus';
import { advancePlayerArrows, fireballEnemyDamage, playerArrows } from '../../src/simulation/playerArrows';
import { advanceSpellField, areaSpellDamage, areaSpellDefinition } from '../../src/simulation/spellAreas';
import { grantSpellXp } from '../../src/simulation/spellMastery';
import { SPELL_LEVEL_XP, SPELL_SLOT_LEVELS } from '../../src/content/spellLevels';
import { learnModifier, slotModifier } from '../../src/simulation/spellModifierSlots';
import { buildSpellPacket, nextCarriedSpell, preparePacket, type PacketSpell } from '../../src/simulation/spellPacket';
import { advanceSpellTriggers } from '../../src/simulation/spellTriggers';
import { createInitialState, type GameState, type RaiderState } from '../../src/simulation/state';

const aim = { x: 1, y: 0 };

function world(): GameState {
  const state = createInitialState(91);
  state.player.x = 600; state.player.y = 600; state.player.mana = 30; state.player.maxMana = 200;
  state.wildCreatures = []; state.raiders = []; state.resourceNodes = []; state.buildings = [];
  return state;
}
function drifter(id: string, x: number): RaiderState {
  return { id, kindId: 'drifter', x, y: 600, hp: 5_000, maxHp: 5_000, level: 1, targetBuildingId: null, nextAttackTick: 0 };
}
function equip(state: GameState, spell: keyof typeof SPELL_MASTERY, ...modifiers: Parameters<typeof learnModifier>[1][]): void {
  unlockMagic(state, spell);
  grantSpellXp(state, spell, SPELL_LEVEL_XP[SPELL_SLOT_LEVELS[1]! - 1]!);
  for (const modifier of modifiers) { learnModifier(state, modifier); expect(slotModifier(state, spell, modifier).ok).toBe(true); }
  state.selectedMagic = spell;
}
function holdStaff(state: GameState): void {
  state.tools.push({ instanceId: 'staff', definitionId: 'magic-staff', durability: 100, maxDurability: 240, powerRank: 0, speedRank: 0, durabilityRank: 0 });
  state.equippedToolId = 'staff';
}
function fly(state: GameState, ticks = 30): void {
  for (let i = 0; i < ticks; i++) { state.tick += 1; advancePlayerArrows(state); advanceSpellField(state); advanceSpellTriggers(state); }
}
const taken = (state: GameState, id: string) => { const body = state.raiders.find(r => r.id === id)!; return body.maxHp - body.hp; };

describe('flat MP', () => {
  it('every modifier leaves the MP of every spell it fits alone', () => {
    const state = world();
    for (const spell of ['lightning', 'flame-nova', 'meteor'] as const) unlockMagic(state, spell);
    state.magicSlots = [{ spell: 'lightning', runes: [] }, { spell: 'flame-nova', runes: [] }, { spell: 'meteor', runes: [] }, null];
    expect(nextCarriedSpell(state, 'lightning')).toBe('flame-nova');
    for (const id of CORE_MODIFIER_IDS) for (const spell of CORE_MODIFIERS[id].fits) {
      const core = buildSpellPacket(state, spell as PacketSpell);
      const packet = preparePacket(state, core, undefined, { modifiers: [id] });
      expect([packet.manaCost, packet.spendsAllMana], `${spell} + ${id}`).toEqual([core.manaCost, core.spendsAllMana]);
    }
  });

  it('Echo, Linger and Cluster lengthen the recovery instead', () => {
    const state = world();
    const core = buildSpellPacket(state, 'meteor');
    for (const id of ['echo', 'linger', 'cluster'] as const) {
      expect(preparePacket(state, core, undefined, { modifiers: [id] }).cooldownTicks).toBeGreaterThan(core.cooldownTicks);
    }
  });
});

describe('Fireball', () => {
  it('hits an enemy for twice its MP plus the staff, and leaves the figure temples read alone', () => {
    const state = world();
    unlockMagic(state, 'fireball'); state.selectedMagic = 'fireball';
    holdStaff(state);
    state.raiders.push(drifter('r', 600 + TILE_SIZE * 2));
    expect(castSelectedMagic(state, aim).ok).toBe(true);
    expect(playerArrows(state)[0]!.damage).toBe(30);
    fly(state);
    expect(taken(state, 'r')).toBe(30 * 2 + 18);
    expect(taken(state, 'r')).toBe(fireballEnemyDamage(state, 30));
  });
});

describe('Carry', () => {
  it('lands the carried spell at 40%, and a carried trap keeps that share', () => {
    for (const trap of [false, true]) {
      const state = world();
      if (trap) equip(state, 'flame-nova', 'frost', 'mine'); else equip(state, 'flame-nova', 'frost');
      equip(state, 'lightning', 'carry');
      state.magicSlots = [{ spell: 'lightning', runes: [] }, { spell: 'flame-nova', runes: [] }, null, null];
      // Past the Bolt's reach, so only the carried Nova touches it.
      state.raiders.push(drifter('r', 600 + TILE_SIZE * 3 + 8));
      const nova = areaSpellDamage(state, areaSpellDefinition(state, 'flame-nova'));
      castSelectedMagic(state, aim);
      fly(state, trap ? 60 : 30);
      expect(taken(state, 'r'), trap ? 'trap' : 'plain').toBe(Math.floor(nova * 0.4));
    }
  });

  it('never carries a Fireball', () => {
    const state = world();
    for (const spell of ['lightning', 'fireball', 'meteor'] as const) unlockMagic(state, spell);
    state.magicSlots = [{ spell: 'lightning', runes: [] }, { spell: 'fireball', runes: [] }, { spell: 'meteor', runes: [] }, null];
    expect(nextCarriedSpell(state, 'lightning')).toBe('meteor');
    state.magicSlots = [{ spell: 'lightning', runes: [] }, { spell: 'fireball', runes: [] }, null, null];
    expect(nextCarriedSpell(state, 'lightning')).toBeNull();
  });
});

describe('balance from before the damage pass', () => {
  function old(): { state: GameState; raw: Record<string, unknown> } {
    const state = world();
    const raw = structuredClone(state) as unknown as Record<string, unknown>;
    const balance = raw['gameBalance'] as GameState['gameBalance'];
    balance.lightning.damageByTarget.raider = 1; balance.lightning.damageByTarget.creature = 1;
    balance.spells.area['flame-nova'].baseDamage = 8; balance.spells.area.meteor.baseDamage = 20;
    delete (balance.spells.fireball as Partial<typeof balance.spells.fireball>).enemyDamageBps;
    for (const tuning of Object.values(balance.modifiers)) (tuning as Record<string, number>)['manaBps'] = 4_000;
    return { state, raw };
  }
  const save = (state: unknown) => ({ meta: { saveVersion: 150, worldGenVersion: WORLD_GEN_VERSION, contentVersion: 120, appVersion: APP_VERSION, savedAt: 0 }, state });

  it('a save takes the new numbers and drops the extra MP', () => {
    const { state, raw } = old();
    const before = structuredClone(raw);
    expect(migrateToCurrent(save(raw)).save.state).toEqual(state);
    expect(raw).toEqual(before);
  });

  it('published values take them too, and both keep what Admin had retuned', () => {
    const { raw } = old();
    const balance = raw['gameBalance'] as GameState['gameBalance'];
    expect(fillMissingBalanceFields({ ...balance, contentVersion: 120 })).toEqual(createDefaultGameBalance());
    balance.lightning.damageByTarget.raider = 5; balance.spells.area.meteor.baseDamage = 50;
    for (const values of [fillMissingBalanceFields({ ...balance, contentVersion: 120 }), migrateToCurrent(save(raw)).save.state.gameBalance]) {
      expect(values.lightning.damageByTarget).toMatchObject({ raider: 5, creature: 8 });
      expect(values.spells.area.meteor.baseDamage).toBe(50);
    }
    // A Bolt set to 1 on purpose after this release stays 1.
    balance.lightning.damageByTarget.raider = 1;
    expect(fillMissingBalanceFields({ ...balance, contentVersion: 121 }).lightning.damageByTarget.raider).toBe(1);
  });
});
