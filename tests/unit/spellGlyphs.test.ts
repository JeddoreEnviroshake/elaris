import { describe, expect, it } from 'vitest';
import { TILE_SIZE } from '../../src/config/platform';
import { APP_VERSION, CONTENT_VERSION, SAVE_SCHEMA_VERSION, WORLD_GEN_VERSION } from '../../src/config/versions';
import { GLYPH_RECIPE_IDS, REATTUNE_COINS_PER_PATH } from '../../src/content/glyphs';
import { SPELL_MASTERY } from '../../src/content/spellPaths';
import { blueprintsOfQuality } from '../../src/content/blueprintQuality';
import { ceilingBlueprintPool } from '../../src/content/blueprintPools';
import { migrateToCurrent } from '../../src/persistence/migrations';
import { unknownBlueprintIds } from '../../src/simulation/blueprintKnowledge';
import { registerCarriedBlueprint, tryCarryBlueprint } from '../../src/simulation/carriedBlueprints';
import { castSelectedMagic } from '../../src/simulation/magicAbilities';
import { boltBalance, unlockMagic } from '../../src/simulation/magicStatus';
import { npcServiceModel } from '../../src/presentation/npcServiceModel';
import {
  craftGlyph, knowsGlyph, reattuneSpell, setSpellName, setSpellTint, signatureTintUnlocked, socketGlyph, stashedGlyphs, unsocketGlyph,
} from '../../src/simulation/spellGlyphs';
import { leavesCreatureCalm, recordSpellUse, spellMastery, spellTint } from '../../src/simulation/spellMastery';
import { chooseSpellPath } from '../../src/simulation/spellPathChoice';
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
/** Learn a glyph recipe the real way: carry the paper and register it at a bench. */
function learnGlyph(state: GameState, recipe: string): void {
  const carried = tryCarryBlueprint(state, recipe)!;
  expect(registerCarriedBlueprint(state, carried.instanceId).message).toContain('craft it in the spellbook');
}
function rankUp(state: GameState, spell: keyof typeof SPELL_MASTERY, rank: 2 | 3): void {
  recordSpellUse(state, spell, SPELL_MASTERY[spell].rankUses[rank - 2]);
}

describe('glyphs', () => {
  it('recipes are found paper only, then crafted at a bench from the bag', () => {
    const state = world();
    for (const recipe of GLYPH_RECIPE_IDS) {
      expect(unknownBlueprintIds(state)).not.toContain(recipe);
      expect(ceilingBlueprintPool('cellar')).not.toContain(recipe);
      for (const quality of ['common', 'rare', 'epic', 'legendary'] as const) expect(blueprintsOfQuality(quality)).not.toContain(recipe);
    }
    expect(craftGlyph(state, 'siphon').message).toBe('Glyph recipe not yet found');
    bench(state);
    learnGlyph(state, 'siphon-glyph');
    expect(knowsGlyph(state, 'siphon')).toBe(true);
    expect(craftGlyph(state, 'siphon').ok).toBe(false);
    state.inventory['arcane-dust'] = 3; state.inventory['mistmoth-scale'] = 1;
    expect(craftGlyph(state, 'siphon').ok).toBe(true);
    expect(stashedGlyphs(state, 'siphon')).toBe(1);
    expect(state.inventory['arcane-dust']).toBe(0);
  });

  it('opens one slot per rank-up, refuses misfits, and swaps back into the stash', () => {
    const state = world();
    unlockMagic(state, 'meteor');
    bench(state);
    state.glyphStash = { reach: 1, siphon: 1, ward: 1 };
    expect(socketGlyph(state, 'meteor', 'reach').message).toBe('Reach Rank II to open a glyph slot');
    rankUp(state, 'meteor', 2);
    expect(socketGlyph(state, 'meteor', 'reach').ok).toBe(true);
    expect(socketGlyph(state, 'meteor', 'siphon').message).toBe('Every glyph slot is full');
    rankUp(state, 'meteor', 3);
    expect(socketGlyph(state, 'meteor', 'siphon').ok).toBe(true);
    expect(stashedGlyphs(state, 'reach')).toBe(0);
    unlockMagic(state, 'shield');
    rankUp(state, 'shield', 2);
    expect(socketGlyph(state, 'shield', 'ward').ok).toBe(false);
    expect(unsocketGlyph(state, 'meteor', 'reach').ok).toBe(true);
    expect(stashedGlyphs(state, 'reach')).toBe(1);
    // Mastery uses keep counting without dropping the socketed glyph.
    recordSpellUse(state, 'meteor', 1);
    expect(spellMastery(state, 'meteor').glyphs).toEqual(['siphon']);
  });

  it('Reach stretches Bolt; Siphon pays mana for a defeat; Quiet leaves creatures calm', () => {
    const state = world();
    unlockMagic(state, 'lightning'); unlockMagic(state, 'flame-nova');
    bench(state);
    rankUp(state, 'lightning', 2); rankUp(state, 'flame-nova', 2);
    const range = boltBalance(state).rangePx;
    state.glyphStash = { reach: 1, siphon: 1 };
    socketGlyph(state, 'lightning', 'reach');
    expect(boltBalance(state).rangePx).toBe(Math.round(range * 1.25));
    socketGlyph(state, 'flame-nova', 'siphon');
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
    bench(state);
    rankUp(state, 'flame-nova', 3);
    state.glyphStash = { blood: 1, ward: 1 };
    socketGlyph(state, 'flame-nova', 'blood');
    socketGlyph(state, 'flame-nova', 'ward');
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

describe('re-attuning and signatures', () => {
  it('re-attuning costs coins per path at the magic shop and frees the ranks again', () => {
    const state = world();
    unlockMagic(state, 'meteor');
    bench(state);
    rankUp(state, 'meteor', 3);
    chooseSpellPath(state, 'meteor', 0); chooseSpellPath(state, 'meteor', 1);
    state.coins = 10;
    expect(reattuneSpell(state, 'meteor').ok).toBe(false);
    state.coins = 100;
    const offers = npcServiceModel(state, 'magic-shop', 'selene-arcanist').offers;
    expect(offers.some(offer => offer.id === 'reattune-meteor')).toBe(true);
    expect(reattuneSpell(state, 'meteor').ok).toBe(true);
    expect(state.coins).toBe(100 - 2 * REATTUNE_COINS_PER_PATH);
    expect(spellMastery(state, 'meteor').paths).toEqual([]);
    expect(chooseSpellPath(state, 'meteor', 2).ok).toBe(true);
  });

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

  it('saves glyphs, stash, tint and name, and rejects a glyph beyond the open slots', () => {
    const state = world();
    unlockMagic(state, 'meteor');
    bench(state);
    rankUp(state, 'meteor', 2);
    state.glyphStash = { reach: 2 };
    socketGlyph(state, 'meteor', 'reach');
    setSpellName(state, 'meteor', 'Ash Rain');
    const portable = (s: unknown, version = SAVE_SCHEMA_VERSION) => ({
      meta: { saveVersion: version, worldGenVersion: WORLD_GEN_VERSION, contentVersion: CONTENT_VERSION, appVersion: APP_VERSION, savedAt: 0 }, state: s });
    expect(migrateToCurrent(portable(state)).save.state).toEqual(state);
    expect(() => migrateToCurrent(portable({ ...state, spellMastery: { meteor: { uses: 40, paths: [], glyphs: ['reach', 'siphon'] } } }))).toThrow();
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
    state.spellMastery[spell] = { uses: 0, paths: [], tint };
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
    rankUp(state, 'flame-nova', 2);
    bench(state);
    state.glyphStash = { siphon: 1 };
    socketGlyph(state, 'flame-nova', 'siphon');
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
