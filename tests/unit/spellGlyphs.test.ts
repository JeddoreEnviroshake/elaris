import { describe, expect, it } from 'vitest';
import { TILE_SIZE } from '../../src/config/platform';
import { APP_VERSION, CONTENT_VERSION, SAVE_SCHEMA_VERSION, WORLD_GEN_VERSION } from '../../src/config/versions';
import { GLYPH_RECIPE_IDS } from '../../src/content/glyphs';
import { SPELL_MASTERY } from '../../src/content/spellPaths';
import { blueprintsOfQuality } from '../../src/content/blueprintQuality';
import { ceilingBlueprintPool } from '../../src/content/blueprintPools';
import { migrateToCurrent } from '../../src/persistence/migrations';
import { unknownBlueprintIds } from '../../src/simulation/blueprintKnowledge';
import { registerCarriedBlueprint, tryCarryBlueprint } from '../../src/simulation/carriedBlueprints';
import { castSelectedMagic } from '../../src/simulation/magicAbilities';
import { boltBalance, unlockMagic } from '../../src/simulation/magicStatus';
import { knowsGlyph, setSpellName, setSpellTint, signatureTintUnlocked } from '../../src/simulation/spellGlyphs';
import { leavesCreatureCalm, grantSpellXp, spellMastery, spellTint } from '../../src/simulation/spellMastery';
import { SPELL_LEVEL_XP, SPELL_SLOT_LEVELS } from '../../src/content/spellLevels';
import { learnModifier, slotModifier, unslotModifier } from '../../src/simulation/spellModifierSlots';
import type { GlyphId } from '../../src/content/glyphs';
import { takeSpellHits } from '../../src/simulation/spellAreas';
import { createInitialState, type GameState, type RaiderState } from '../../src/simulation/state';

function world(): GameState {
  const state = createInitialState(91);
  state.player.x = 600; state.player.y = 600; state.player.mana = 60; state.player.maxMana = 60;
  state.wildCreatures = []; state.raiders = []; state.resourceNodes = []; state.buildings = [];
  return state;
}
function bench(state: GameState): void {
  state.buildings.push({ id: 'bench', definitionId: 'workbench', tileX: Math.floor(state.player.x / TILE_SIZE), tileY: Math.floor(state.player.y / TILE_SIZE) });
}
function raider(id: string, x: number, y: number, hp = 500): RaiderState {
  return { id, kindId: 'scavenger', x, y, hp, maxHp: hp, level: 1, targetBuildingId: null, nextAttackTick: 0 };
}
function rankUp(state: GameState, spell: keyof typeof SPELL_MASTERY, rank: 2 | 3): void {
  grantSpellXp(state, spell, SPELL_LEVEL_XP[SPELL_SLOT_LEVELS[rank - 2]! - 1]!);
}
/** Glyphs are modifiers now: learned once, slotted anywhere. */
function slotGlyph(state: GameState, spell: keyof typeof SPELL_MASTERY, glyph: GlyphId): { ok: boolean; message: string } {
  learnModifier(state, glyph);
  return slotModifier(state, spell, glyph);
}

describe('glyphs as modifiers', () => {
  it('recipes are found paper only, and filing one teaches the glyph for good', () => {
    const state = world();
    for (const recipe of GLYPH_RECIPE_IDS) {
      expect(unknownBlueprintIds(state)).not.toContain(recipe);
      expect(ceilingBlueprintPool('cellar')).not.toContain(recipe);
      for (const quality of ['common', 'rare', 'epic', 'legendary'] as const) expect(blueprintsOfQuality(quality)).not.toContain(recipe);
    }
    bench(state);
    const carried = tryCarryBlueprint(state, 'siphon-glyph')!;
    expect(registerCarriedBlueprint(state, carried.instanceId).message).toContain('Learned Siphon');
    expect(knowsGlyph(state, 'siphon')).toBe(true);
    expect(state.learnedModifiers).toEqual(['siphon']);
  });

  it('one slot per rank, misfits refused, and slots change anywhere', () => {
    const state = world();
    unlockMagic(state, 'meteor');
    learnModifier(state, 'reach'); learnModifier(state, 'siphon'); learnModifier(state, 'ward');
    expect(slotModifier(state, 'meteor', 'reach').ok).toBe(true);
    expect(slotModifier(state, 'meteor', 'siphon').message).toContain('Every slot is full');
    rankUp(state, 'meteor', 2);
    expect(slotModifier(state, 'meteor', 'siphon').ok).toBe(true);
    unlockMagic(state, 'shield');
    expect(slotModifier(state, 'shield', 'reach').ok).toBe(false);
    expect(unslotModifier(state, 'meteor', 'reach').ok).toBe(true);
    // Mastery uses keep counting without dropping the slotted glyph.
    grantSpellXp(state, 'meteor', 1);
    expect(spellMastery(state, 'meteor').modifiers).toEqual(['siphon']);
  });

  it('Reach stretches Bolt; Siphon pays mana for a defeat', () => {
    const state = world();
    unlockMagic(state, 'lightning'); unlockMagic(state, 'flame-nova');
    const range = boltBalance(state).rangePx;
    slotGlyph(state, 'lightning', 'reach');
    expect(boltBalance(state).rangePx).toBe(Math.round(range * 1.25));
    slotGlyph(state, 'flame-nova', 'siphon');
    state.selectedMagic = 'flame-nova';
    state.raiders.push(raider('weak', 600 + TILE_SIZE, 600, 1));
    state.player.mana = 30;
    expect(castSelectedMagic(state, { x: 1, y: 0 }).ok).toBe(true);
    takeSpellHits(state);
    expect(state.player.mana).toBe(30 - 10 + 2);
  });

  it('Blood pays a shortfall in HP and refunds it when the cast cannot go off; Ward shields after a cast', () => {
    const state = world();
    unlockMagic(state, 'flame-nova');
    rankUp(state, 'flame-nova', 2);
    slotGlyph(state, 'flame-nova', 'blood');
    slotGlyph(state, 'flame-nova', 'ward');
    state.selectedMagic = 'flame-nova';
    state.player.mana = 4; state.player.hp = 50;
    const cast = castSelectedMagic(state, { x: 1, y: 0 });
    expect(cast.ok).toBe(true);
    expect(cast.message).toContain('paid 12 HP');
    expect(state.player.hp).toBe(38);
    expect(state.player.mana).toBe(0);
    expect(state.magicShieldUntilTick).toBe(state.tick + 30);
    // On cooldown the cast fails, and the HP comes back.
    state.player.hp = 50;
    expect(castSelectedMagic(state, { x: 1, y: 0 }).ok).toBe(false);
    expect(state.player.hp).toBe(50);
    expect(state.player.mana).toBe(0);
  });
});

describe('signatures', () => {
  it('tints unlock from deeds and colour the spell; names are checked', () => {
    const state = world();
    unlockMagic(state, 'meteor');
    expect(signatureTintUnlocked(state, 'ember')).toBe(false);
    expect(setSpellTint(state, 'meteor', 'ember').ok).toBe(false);
    state.elementalTemples.temples.fire.bossDefeated = true;
    expect(setSpellTint(state, 'meteor', 'ember').ok).toBe(true);
    expect(spellTint(state, 'meteor', 0x123456)).toBe(0xff5a1f);
    rankUp(state, 'meteor', 3);
    expect(signatureTintUnlocked(state, 'gilded')).toBe(true);
    expect(setSpellName(state, 'meteor', '<b>bad</b>').ok).toBe(false);
    expect(setSpellName(state, 'meteor', '  Ash   Rain ').ok).toBe(true);
    expect(spellMastery(state, 'meteor').name).toBe('Ash Rain');
    expect(setSpellName(state, 'meteor', '').ok).toBe(true);
    expect(spellMastery(state, 'meteor').name).toBeUndefined();
  });

  it('saves modifiers, tint and name, and rejects a bad slot list', () => {
    const state = world();
    unlockMagic(state, 'meteor');
    slotGlyph(state, 'meteor', 'reach');
    setSpellName(state, 'meteor', 'Ash Rain');
    const portable = (s: unknown, version = SAVE_SCHEMA_VERSION) => ({
      meta: { saveVersion: version, worldGenVersion: WORLD_GEN_VERSION, contentVersion: CONTENT_VERSION, appVersion: APP_VERSION, savedAt: 0 }, state: s });
    expect(migrateToCurrent(portable(state)).save.state).toEqual(state);
    expect(() => migrateToCurrent(portable({ ...state, spellMastery: { meteor: { xp: 300, paths: [], modifiers: ['reach', 'reach'] } } }))).toThrow();
    expect(() => migrateToCurrent(portable({ ...state, spellMastery: { meteor: { xp: 300, paths: [], modifiers: ['fire', 'frost'] } } }))).toThrow();
    expect(() => migrateToCurrent(portable({ ...state, learnedModifiers: ['nonsense'] }))).toThrow();
    expect(() => migrateToCurrent(portable({ ...state, glyphStash: { reach: 0 } }))).toThrow();
    const old = world() as unknown as Record<string, unknown>;
    delete old['glyphStash'];
    expect((migrateToCurrent(portable(old, 139)).save.state as GameState).glyphStash).toEqual({});
  });
});

describe('colour echoes', () => {
  function tinted(spell: keyof typeof SPELL_MASTERY, tint: 'verdant' | 'ember' | 'frost' | 'storm' | 'gilded'): GameState {
    const state = world();
    unlockMagic(state, spell);
    state.spellMastery[spell] = { xp: 0, paths: [], tint };
    state.selectedMagic = spell;
    return state;
  }

  it('Gilded gives 1 MP for a defeat; a socketed Siphon replaces the echo rather than adding to it', () => {
    const state = tinted('flame-nova', 'gilded');
    state.raiders.push(raider('weak', 600 + TILE_SIZE, 600, 1));
    state.player.mana = 30;
    castSelectedMagic(state, { x: 1, y: 0 });
    takeSpellHits(state);
    expect(state.player.mana).toBe(30 - 10 + 1);
    slotGlyph(state, 'flame-nova', 'siphon');
    state.raiders.push(raider('weak2', 600 + TILE_SIZE, 600, 1));
    state.player.mana = 30; state.actionCooldownUntilTick = 0; state.tick += 600;
    castSelectedMagic(state, { x: 1, y: 0 });
    takeSpellHits(state);
    expect(state.player.mana).toBe(30 - 10 + 2);
  });

  it('Ember covers a shortfall of up to 2 MP at 3 HP each, and no more', () => {
    const state = tinted('flame-nova', 'ember');
    state.player.mana = 8; state.player.hp = 50;
    const cast = castSelectedMagic(state, { x: 1, y: 0 });
    expect(cast.message).toContain('paid 6 HP');
    expect(state.player.hp).toBe(44);
    state.player.mana = 7; state.actionCooldownUntilTick = 0;
    expect(castSelectedMagic(state, { x: 1, y: 0 }).ok).toBe(false);
    expect(state.player.hp).toBe(44);
  });

  it('Verdant shields for 12 ticks after a cast, then rests 6 seconds; it works on Bolt and Levitation too', () => {
    const state = tinted('flame-nova', 'verdant');
    state.player.mana = 60;
    expect(castSelectedMagic(state, { x: 1, y: 0 }).ok).toBe(true);
    expect(state.magicShieldUntilTick).toBe(state.tick + 12);
    state.tick += 200; state.actionCooldownUntilTick = 0;
    castSelectedMagic(state, { x: 1, y: 0 });
    expect(state.magicShieldUntilTick).toBe(state.tick - 200 + 12);
    const levitating = tinted('levitation', 'verdant');
    levitating.player.mana = 60;
    expect(castSelectedMagic(levitating, { x: 1, y: 0 }).ok).toBe(true);
    expect(levitating.magicShieldUntilTick).toBe(levitating.tick + 12);
  });

  it('Storm adds 10% range to Bolt; Frost leaves only far-off creatures calm', () => {
    const plain = world(); unlockMagic(plain, 'lightning');
    const storm = tinted('lightning', 'storm');
    expect(boltBalance(storm).rangePx).toBe(Math.round(boltBalance(plain).rangePx * 1.1));
    const frost = tinted('lightning', 'frost');
    expect(leavesCreatureCalm(frost, 'lightning', { x: 600 + 3 * TILE_SIZE, y: 600 })).toBe(false);
    expect(leavesCreatureCalm(frost, 'lightning', { x: 600 + 5 * TILE_SIZE, y: 600 })).toBe(true);
    expect(leavesCreatureCalm(frost, 'shield', { x: 600 + 5 * TILE_SIZE, y: 600 })).toBe(false);
  });
});
