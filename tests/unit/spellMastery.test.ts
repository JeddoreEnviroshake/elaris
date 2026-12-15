import { describe, expect, it } from 'vitest';
import { TILE_SIZE } from '../../src/config/platform';
import { APP_VERSION, CONTENT_VERSION, SAVE_SCHEMA_VERSION, WORLD_GEN_VERSION } from '../../src/config/versions';
import { SPELL_MASTERY } from '../../src/content/spellPaths';
import { SPELL_SCROLL_IDS } from '../../src/content/spells';
import { blueprintsOfQuality } from '../../src/content/blueprintQuality';
import { RAIDER_BLUEPRINT_POOL, ceilingBlueprintPool } from '../../src/content/blueprintPools';
import { migrateToCurrent } from '../../src/persistence/migrations';
import { unknownBlueprintIds } from '../../src/simulation/blueprintKnowledge';
import { registerCarriedBlueprint, tryCarryBlueprint } from '../../src/simulation/carriedBlueprints';
import { castSelectedMagic } from '../../src/simulation/magicAbilities';
import { isMagicUnlocked, unlockMagic } from '../../src/simulation/magicStatus';
import { takeSpellHits } from '../../src/simulation/spellAreas';
import {
  anyPendingPathPick, pendingPathPicks, recordSpellUse, spellRank, takeMasteryRankUps,
} from '../../src/simulation/spellMastery';
import { chooseSpellPath } from '../../src/simulation/spellPathChoice';
import { modifierSlots } from '../../src/simulation/spellModifierSlots';
import { teachableSpell, teachSpellOnMeeting } from '../../src/simulation/spellTeachers';
import { createInitialState, type GameState, type RaiderState } from '../../src/simulation/state';
import { residentChapter } from '../../src/content/residentRestoration';

function world(): GameState {
  const state = createInitialState(91);
  state.player.x = 600; state.player.y = 600; state.player.mana = 60; state.player.maxMana = 60;
  state.wildCreatures = []; state.raiders = []; state.resourceNodes = []; state.buildings = [];
  return state;
}

function standAtWorkbench(state: GameState): void {
  state.buildings.push({ id: 'bench', definitionId: 'workbench', tileX: Math.floor(state.player.x / TILE_SIZE), tileY: Math.floor(state.player.y / TILE_SIZE) });
}

function raider(id: string, x: number, y: number, hp = 500): RaiderState {
  return { id, kindId: 'scavenger', x, y, hp, maxHp: hp, level: 1, targetBuildingId: null, nextAttackTick: 0 };
}

function reachRank(state: GameState, spell: keyof typeof SPELL_MASTERY, rank: 2 | 3): void {
  recordSpellUse(state, spell, SPELL_MASTERY[spell].rankUses[rank - 2]);
}

describe('spell mastery', () => {
  it('ranks a learned spell from use, caps at Rank III, and ignores spells not learned', () => {
    const state = world();
    expect(recordSpellUse(state, 'meteor', 500)).toBe(0);
    expect(state.spellMastery.meteor).toBeUndefined();
    unlockMagic(state, 'meteor');
    recordSpellUse(state, 'meteor', 39);
    expect(spellRank(state, 'meteor')).toBe(1);
    expect(recordSpellUse(state, 'meteor')).toBe(2);
    expect(takeMasteryRankUps(state)).toEqual([{ spell: 'meteor', rank: 2 }]);
    recordSpellUse(state, 'meteor', 10_000);
    expect(spellRank(state, 'meteor')).toBe(3);
    expect(state.spellMastery.meteor!.uses).toBe(SPELL_MASTERY.meteor.rankUses[1]);
    // Paths are retired: a rank opens a modifier slot, so nothing ever waits on a pick.
    expect(pendingPathPicks(state, 'meteor')).toBe(0);
    expect(anyPendingPathPick(state)).toBe(false);
    expect(modifierSlots(state, 'meteor')).toBe(3);
  });

  it('counts a landed area-spell hit, not a cast at nothing', () => {
    const state = world();
    unlockMagic(state, 'flame-nova');
    state.selectedMagic = 'flame-nova';
    expect(castSelectedMagic(state, { x: 1, y: 0 }).ok).toBe(true);
    expect(state.spellMastery['flame-nova']).toBeUndefined();
    state.tick += 200;
    state.raiders.push(raider('r', 600 + TILE_SIZE, 600));
    expect(castSelectedMagic(state, { x: 1, y: 0 }).ok).toBe(true);
    takeSpellHits(state);
    expect(state.spellMastery['flame-nova']!.uses).toBe(1);
  });

  it('refuses a path pick now that paths are retired', () => {
    const state = world();
    unlockMagic(state, 'meteor');
    standAtWorkbench(state);
    reachRank(state, 'meteor', 2);
    expect(chooseSpellPath(state, 'meteor', 0).ok).toBe(false);
    expect(state.spellMastery.meteor!.paths).toEqual([]);
  });

  it('saves and reloads mastery, and rejects a path for a rank not reached', () => {
    const state = world();
    unlockMagic(state, 'meteor');
    standAtWorkbench(state);
    reachRank(state, 'meteor', 2);
    const portable = (s: unknown, version = SAVE_SCHEMA_VERSION) => ({
      meta: { saveVersion: version, worldGenVersion: WORLD_GEN_VERSION, contentVersion: CONTENT_VERSION, appVersion: APP_VERSION, savedAt: 0 }, state: s });
    expect(migrateToCurrent(portable(state)).save.state).toEqual(state);
    expect(() => migrateToCurrent(portable({ ...state, spellMastery: { meteor: { uses: 1, paths: [0] } } }))).toThrow();
    const old = world() as unknown as Record<string, unknown>;
    old['unlockedMagic'] = ['lightning', 'meteor'];
    old['equippedMagic'] = ['lightning', 'meteor'];
    delete old['spellMastery'];
    const migrated = migrateToCurrent(portable(old, 138)).save.state as GameState;
    expect(migrated.spellMastery).toEqual({});
    expect(migrated.unlockedItemIds).toContain('meteor-scroll');
  });
});

describe('spell scrolls', () => {
  it('are found only from the pools that name them, never drafted, sold or fallen back to', () => {
    const state = world();
    expect(RAIDER_BLUEPRINT_POOL).toContain('meteor-scroll');
    for (const scroll of SPELL_SCROLL_IDS) {
      expect(unknownBlueprintIds(state)).not.toContain(scroll);
      expect(ceilingBlueprintPool('cellar')).not.toContain(scroll);
      for (const quality of ['common', 'rare', 'epic', 'legendary'] as const) expect(blueprintsOfQuality(quality)).not.toContain(scroll);
    }
  });

  it('teach their spell when studied at a workbench', () => {
    const state = world();
    const carried = tryCarryBlueprint(state, 'meteor-scroll')!;
    expect(carried).not.toBeNull();
    expect(registerCarriedBlueprint(state, carried.instanceId).ok).toBe(false);
    standAtWorkbench(state);
    const result = registerCarriedBlueprint(state, carried.instanceId);
    expect(result.ok).toBe(true);
    expect(result.message).toContain('Meteor is in your spellbook');
    expect(isMagicUnlocked(state, 'meteor')).toBe(true);
    expect(state.unlockedItemIds).toContain('meteor-scroll');
  });

  it('a spell learned another way marks its scroll known', () => {
    const state = world();
    unlockMagic(state, 'chain-lightning');
    expect(state.unlockedItemIds).toContain('chain-lightning-scroll');
  });
});

describe('resident teachers', () => {
  it('Kael teaches Flame Nova only once he is home; Vaela teaches Chain Lightning once', () => {
    const state = world();
    expect(teachableSpell(state, 'kael-arena-master')).toBeNull();
    state.restoration.residents.kael.step = residentChapter('kael').steps.length;
    expect(teachableSpell(state, 'kael-arena-master')?.spell).toBe('flame-nova');
    // Chain Lightning is taught as Bolt with Chain and Storm (spell-modifiers-plan.md).
    expect(teachSpellOnMeeting(state, 'vaela-lector')?.spell).toBe('Chain and Storm for Bolt');
    expect(isMagicUnlocked(state, 'chain-lightning')).toBe(false);
    expect(isMagicUnlocked(state, 'lightning')).toBe(true);
    expect(state.learnedModifiers).toEqual(['chain', 'storm']);
    expect(teachSpellOnMeeting(state, 'vaela-lector')).toBeNull();
  });
});
