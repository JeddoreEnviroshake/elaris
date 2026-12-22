import { describe, expect, it } from 'vitest';
import { TILE_SIZE } from '../../src/config/platform';
import { createDefaultGameBalance } from '../../src/config/balance';
import { APP_VERSION, WORLD_GEN_VERSION } from '../../src/config/versions';
import { SPELL_LEVEL_XP, SPELL_MAX_LEVEL, levelForSlot, levelForXp, slotsAtLevel, xpFromRankUses } from '../../src/content/spellLevels';
import { SPELL_MASTERY, MASTERY_SPELL_IDS } from '../../src/content/spellPaths';
import { migrateToCurrent } from '../../src/persistence/migrations';
import { fillMissingBalanceFields } from '../../src/platform/globalBalance';
import { spellLevelUpText } from '../../src/presentation/spellLevelText';
import { validateGameBalance } from '../../src/simulation/admin';
import { castSelectedMagic } from '../../src/simulation/magicAbilities';
import { spellBalance, unlockMagic, type MagicAbility } from '../../src/simulation/magicStatus';
import { advancePlayerArrows, fireballEnemyDamage, lightningDamage, playerArrows } from '../../src/simulation/playerArrows';
import { areaSpellDefinition } from '../../src/simulation/spellAreas';
import { grantSpellXp, spellLevel } from '../../src/simulation/spellMastery';
import { packetManaCost } from '../../src/simulation/spellPacket';
import { createInitialState, type GameState, type RaiderState } from '../../src/simulation/state';

function world(...spells: MagicAbility[]): GameState {
  const state = createInitialState(91);
  state.player.x = 600; state.player.y = 600; state.player.mana = 60; state.player.maxMana = 200;
  state.wildCreatures = []; state.raiders = []; state.resourceNodes = []; state.buildings = [];
  for (const spell of spells) unlockMagic(state, spell);
  if (spells[0]) state.selectedMagic = spells[0];
  return state;
}
const raider = (hp: number, chasingPlayer = false): RaiderState => ({ id: 'r', kindId: 'drifter', x: 600 + TILE_SIZE * 2, y: 600, hp, maxHp: hp, level: 1,
  targetBuildingId: null, nextAttackTick: 0, ...(chasingPlayer ? { chasingPlayer } : {}) });
const toLevel = (state: GameState, spell: string, level: number) => grantSpellXp(state, spell, SPELL_LEVEL_XP[level - 1]!);
function bolt(state: GameState): void {
  expect(castSelectedMagic(state, { x: 1, y: 0 }).ok).toBe(true);
  for (let i = 0; i < 30; i++) { state.tick += 1; advancePlayerArrows(state); }
}

describe('what a level adds', () => {
  it('raises base damage 10% a level, gear and staff left alone, and never the MP', () => {
    const state = world('lightning', 'flame-nova', 'meteor', 'fireball');
    const costs = (['lightning', 'flame-nova', 'meteor'] as const).map(id => packetManaCost(state, id));
    for (const id of ['lightning', 'flame-nova', 'meteor', 'fireball']) toLevel(state, id, SPELL_MAX_LEVEL);
    expect(lightningDamage(state, 'raider')).toBe(Math.ceil(8 * 1.9));
    expect(lightningDamage(state, 'tree')).toBe(1);
    expect(areaSpellDefinition(state, 'flame-nova').baseDamage).toBe(Math.ceil(14 * 1.9));
    expect(areaSpellDefinition(state, 'meteor').baseDamage).toBe(Math.ceil(35 * 1.9));
    expect(fireballEnemyDamage(state, 30)).toBe(30 * 2 * 1.9);
    expect((['lightning', 'flame-nova', 'meteor'] as const).map(id => packetManaCost(state, id))).toEqual(costs);
    // The figure temple seals and cores read stays the MP spent.
    state.selectedMagic = 'fireball';
    castSelectedMagic(state, { x: 1, y: 0 });
    expect(playerArrows(state)[0]!.damage).toBe(60);
    const staffed = lightningDamage(state, 'raider');
    state.tools.push({ instanceId: 'staff', definitionId: 'magic-staff', durability: 100, maxDurability: 240, powerRank: 0, speedRank: 0, durabilityRank: 0 });
    state.equippedToolId = 'staff';
    expect(lightningDamage(state, 'raider')).toBe(staffed + 18);
  });

  it('every level of a starting Bolt hits harder or opens a slot', () => {
    const state = world('lightning');
    for (let level = 2; level <= SPELL_MAX_LEVEL; level++) {
      const before = lightningDamage(state, 'raider');
      grantSpellXp(state, 'lightning', SPELL_LEVEL_XP[level - 1]! - SPELL_LEVEL_XP[level - 2]!);
      expect(spellLevel(state, 'lightning')).toBe(level);
      expect(lightningDamage(state, 'raider') > before || slotsAtLevel(level) > slotsAtLevel(level - 1), `level ${level}`).toBe(true);
    }
  });

  it('makes Shield last longer and Levitation float higher at the same MP', () => {
    const state = world('shield', 'levitation');
    const before = structuredClone(spellBalance(state));
    toLevel(state, 'shield', 3); toLevel(state, 'levitation', 3);
    const after = spellBalance(state);
    expect(after.shield).toEqual({ ...before.shield, durationTicks: before.shield.durationTicks * 1.1 });
    expect(after.levitation).toEqual({ ...before.levitation, liftMilliblocks: Math.round(before.levitation.liftMilliblocks * 1.06) });
    expect(state.gameBalance.spells).toEqual(createDefaultGameBalance().spells);
  });
});

describe('earning XP', () => {
  it('pays the HP taken, never overkill, plus a bonus for the defeat', () => {
    const state = world('lightning');
    state.raiders = [raider(500)];
    bolt(state);
    expect(state.spellMastery.lightning!.xp).toBe(8);
    state.raiders = [raider(3)];
    bolt(state);
    expect(state.spellMastery.lightning!.xp).toBe(8 + 3 + 10);
  });

  it('pays Shield only in combat, and nothing for a spell cast at no one', () => {
    const state = world('shield');
    castSelectedMagic(state, { x: 1, y: 0 });
    expect(state.spellMastery.shield).toBeUndefined();
    state.tick += 5_000;
    state.raiders = [raider(500, true)];
    castSelectedMagic(state, { x: 1, y: 0 });
    expect(state.spellMastery.shield!.xp).toBe(25);
  });

  it('names what a level brought', () => {
    const state = world('lightning', 'shield');
    expect(spellLevelUpText(state, { spell: 'lightning', level: 3, newSlot: true }))
      .toEqual({ title: 'Bolt reached level 3', detail: '+20% damage' });
    expect(spellLevelUpText(state, { spell: 'shield', level: 10, newSlot: false }))
      .toEqual({ title: 'Shield reached level 10 · mastered', detail: 'lasts 45% longer' });
  });
});

describe('saves from before spell levels', () => {
  it('turn ranks into levels without losing a slot, and keep headway', () => {
    for (const id of MASTERY_SPELL_IDS) {
      const uses = SPELL_MASTERY[id].rankUses;
      const slots = (count: number) => slotsAtLevel(levelForXp(xpFromRankUses(count, uses)));
      expect([0, uses[0] - 1, uses[0], uses[1] - 1, uses[1]].map(slots), id).toEqual([1, 1, 2, 2, 3]);
      expect(levelForXp(xpFromRankUses(uses[1], uses))).toBe(6);
    }
    expect([levelForSlot(0), levelForSlot(1), levelForSlot(2)]).toEqual([1, 3, 6]);
  });

  it('a save and published values take the new fields; a bad number is refused', () => {
    const state = world('lightning');
    state.spellMastery = { lightning: { xp: xpFromRankUses(95, [40, 150]), paths: [], modifiers: ['reach'] } };
    const raw = structuredClone(state) as unknown as Record<string, unknown>;
    raw['spellMastery'] = { lightning: { uses: 95, paths: [], modifiers: ['reach'], name: 'Zap' } };
    raw['equippedMagic'] = ['lightning'];
    delete (raw['gameBalance'] as Record<string, unknown>)['spellLevels'];
    const save = { meta: { saveVersion: 151, worldGenVersion: WORLD_GEN_VERSION, contentVersion: 121, appVersion: APP_VERSION, savedAt: 0 }, state: raw };
    // The rune step (save 165) then clears the old modifiers and banks the spell's XP for rune choices.
    expect(migrateToCurrent(save).save.state).toEqual({ ...state, spellMastery: { lightning: { xp: 1_050, paths: [] } },
      runeBook: { xp: 1_050, chosen: 0, learned: {} } });
    expect(state.spellMastery.lightning!.xp).toBe(1_050);
    expect(fillMissingBalanceFields({ ...(raw['gameBalance'] as object), contentVersion: 121 })).toEqual(createDefaultGameBalance());
    const bad = createDefaultGameBalance();
    expect(validateGameBalance(bad)).toBeNull();
    bad.spellLevels.xpPerDefeat = 1.5;
    expect(validateGameBalance(bad)).toContain('xpPerDefeat');
  });
});
