import { runeChoices } from '../../src/simulation/runes';
import { describe, expect, it } from 'vitest';
import { TILE_SIZE } from '../../src/config/platform';
import { APP_VERSION, CONTENT_VERSION, SAVE_SCHEMA_VERSION, WORLD_GEN_VERSION } from '../../src/config/versions';
import { REATTUNE_COINS_PER_PATH } from '../../src/content/glyphs';
import { MAX_LINGER_ZONES, MODIFIER_NUMBERS, SPELL_MODIFIER_IDS, modifierDefinition } from '../../src/content/spellModifiers';
import { MODIFIER_PAGE_IDS } from '../../src/content/modifierPages';
import { SPELL_MASTERY } from '../../src/content/spellPaths';
import { migrateToCurrent } from '../../src/persistence/migrations';
import { registerCarriedBlueprint, tryCarryBlueprint } from '../../src/simulation/carriedBlueprints';
import { castSelectedMagic } from '../../src/simulation/magicAbilities';
import { boltBalance, unlockMagic } from '../../src/simulation/magicStatus';
import { advancePlayerArrows, lightningDamage, playerArrows } from '../../src/simulation/playerArrows';
import { advanceSpellField, areaSpellDamage, takeSpellHits } from '../../src/simulation/spellAreas';
import { grantSpellXp } from '../../src/simulation/spellMastery';
import { SPELL_LEVEL_XP, SPELL_SLOT_LEVELS } from '../../src/content/spellLevels';
import { learnModifier, slotModifier, slotModifierBlockedReason, unslotModifier } from '../../src/simulation/spellModifierSlots';
import { buildSpellPacket, preparePacket } from '../../src/simulation/spellPacket';
import { hasSpellStatus, isSpellBurning } from '../../src/simulation/spellStatus';
import { createInitialState, type GameState, type RaiderState } from '../../src/simulation/state';

const aim = { x: 1, y: 0 };

function world(): GameState {
  const state = createInitialState(91);
  state.player.x = 600; state.player.y = 600; state.player.mana = 60; state.player.maxMana = 60;
  state.wildCreatures = []; state.raiders = []; state.resourceNodes = []; state.buildings = [];
  return state;
}

/** Drifters stand tall enough for a level Bolt to hit. */
function drifter(id: string, x: number, y = 600, hp = 500): RaiderState {
  return { id, kindId: 'drifter', x, y, hp, maxHp: hp, level: 1, targetBuildingId: null, nextAttackTick: 0 };
}

/** Learn a spell at Rank III and slot these modifiers in it. */
function equip(state: GameState, spell: keyof typeof SPELL_MASTERY, ...modifiers: Parameters<typeof learnModifier>[1][]): void {
  unlockMagic(state, spell);
  grantSpellXp(state, spell, SPELL_LEVEL_XP[SPELL_SLOT_LEVELS[1]! - 1]!);
  for (const modifier of modifiers) {
    learnModifier(state, modifier);
    expect(slotModifier(state, spell, modifier).ok).toBe(true);
  }
  state.selectedMagic = spell;
}

function fly(state: GameState, ticks = 40): void {
  for (let i = 0; i < ticks; i++) { state.tick += 1; advancePlayerArrows(state); advanceSpellField(state); }
}

const taken = (state: GameState, id: string) => { const body = state.raiders.find(r => r.id === id)!; return body.maxHp - body.hp; };

describe('modifier content', () => {
  it('every modifier fits at least one spell, and every core modifier has a findable page', () => {
    for (const id of SPELL_MODIFIER_IDS) expect(modifierDefinition(id).fits.length).toBeGreaterThan(0);
    expect(MODIFIER_PAGE_IDS).toHaveLength(19);
  });

  it('filing an old page feeds the magic bar', () => {
    const state = world();
    state.buildings.push({ id: 'bench', definitionId: 'workbench', tileX: Math.floor(600 / TILE_SIZE), tileY: Math.floor(600 / TILE_SIZE) });
    const first = tryCarryBlueprint(state, 'fork-rune')!;
    expect(registerCarriedBlueprint(state, first.instanceId).message).toContain('+100 XP');
    expect(state.runeBook.xp).toBe(100);
    // It teaches nothing, so another one is still worth filing.
    expect(registerCarriedBlueprint(state, tryCarryBlueprint(state, 'fork-rune')!.instanceId).message).toContain('+100 XP');
  });
});

describe('slots', () => {
  it('open by level, take one element, and change mid-fight without touching the recovery', () => {
    const state = world();
    unlockMagic(state, 'flame-nova');
    for (const id of ['fire', 'frost', 'stun', 'knockback'] as const) learnModifier(state, id);
    expect(slotModifier(state, 'flame-nova', 'frost').ok).toBe(true);
    expect(slotModifierBlockedReason(state, 'flame-nova', 'stun')).toContain('level 3');
    grantSpellXp(state, 'flame-nova', SPELL_LEVEL_XP[SPELL_SLOT_LEVELS[0]! - 1]!);
    expect(slotModifierBlockedReason(state, 'flame-nova', 'fire')).toContain('One element');
    expect(slotModifier(state, 'flame-nova', 'stun').ok).toBe(true);
    // Mid-fight: a raid is on, a cast is recovering, and the swap still goes through without resetting it.
    state.selectedMagic = 'flame-nova';
    state.raiders.push(drifter('r', 600 + TILE_SIZE));
    expect(castSelectedMagic(state, aim).ok).toBe(true);
    const recovering = state.actionCooldownUntilTick;
    expect(unslotModifier(state, 'flame-nova', 'stun').ok).toBe(true);
    expect(slotModifier(state, 'flame-nova', 'knockback').ok).toBe(true);
    expect(state.actionCooldownUntilTick).toBe(recovering);
    expect(castSelectedMagic(state, aim).ok).toBe(false);
  });

  it('a modifier past the spell rank stays set but does nothing', () => {
    const state = world();
    equip(state, 'lightning', 'fork', 'pierce');
    state.spellMastery.lightning!.xp = 0;
    const packet = preparePacket(state, buildSpellPacket(state, 'lightning'));
    expect(packet.count).toBe(3);
    expect(packet.pierce).toBe(0);
  });
});

describe('modifiers in play', () => {
  it('Fork fans three Bolts at half damage each, for the same MP', () => {
    const state = world();
    equip(state, 'lightning', 'fork');
    expect(castSelectedMagic(state, aim).ok).toBe(true);
    const arrows = playerArrows(state);
    expect(arrows).toHaveLength(3);
    expect(new Set(arrows.map(arrow => arrow.dy)).size).toBe(3);
    expect(state.player.mana).toBe(60 - boltBalance(state).manaCost);
  });

  it('Pierce passes through a line of enemies', () => {
    const state = world();
    equip(state, 'fireball', 'pierce');
    // Fireball reaches three tiles, so the line stands inside that.
    state.raiders.push(drifter('a', 600 + TILE_SIZE), drifter('b', 600 + TILE_SIZE * 1.75), drifter('c', 600 + TILE_SIZE * 2.5));
    expect(castSelectedMagic(state, aim).ok).toBe(true);
    fly(state);
    for (const id of ['a', 'b', 'c']) expect(taken(state, id)).toBeGreaterThan(0);
  });

  it('Ricochet flies on to the next enemy off to the side', () => {
    const state = world();
    equip(state, 'lightning', 'ricochet');
    state.raiders.push(drifter('a', 600 + TILE_SIZE * 2), drifter('side', 600 + TILE_SIZE * 2, 600 + TILE_SIZE * 3));
    expect(castSelectedMagic(state, aim).ok).toBe(true);
    fly(state);
    expect(taken(state, 'a')).toBe(lightningDamage(state, 'raider'));
    expect(taken(state, 'side')).toBe(lightningDamage(state, 'raider'));
  });

  it('Burst explodes where the Fireball lands, hitting the crowd around it', () => {
    const state = world();
    equip(state, 'fireball', 'burst');
    state.raiders.push(drifter('a', 600 + TILE_SIZE * 2), drifter('near', 600 + TILE_SIZE * 2, 600 + TILE_SIZE), drifter('far', 600 + TILE_SIZE * 2, 600 + TILE_SIZE * 4));
    expect(castSelectedMagic(state, aim).ok).toBe(true);
    fly(state);
    expect(taken(state, 'near')).toBe(Math.max(1, Math.floor(taken(state, 'a') * MODIFIER_NUMBERS.burst.damageBps / 10_000)));
    expect(taken(state, 'far')).toBe(0);
  });

  it('Frost turns Flame Nova into a chilling ring that never burns; Knockback throws them back', () => {
    const state = world();
    equip(state, 'flame-nova', 'frost', 'knockback');
    const near = drifter('near', 600 + TILE_SIZE);
    state.raiders.push(near);
    expect(castSelectedMagic(state, aim).ok).toBe(true);
    expect(isSpellBurning(state, 'raider', 'near')).toBe(false);
    expect(hasSpellStatus(state, 'raider', 'near', 'chill')).toBe(true);
    const before = near.x;
    fly(state, 10);
    expect(near.x).toBeGreaterThan(before);
  });

  it('Linger leaves a zone that strikes again each second, and a player keeps at most three', () => {
    const state = world();
    equip(state, 'flame-nova', 'linger', 'rapid');
    state.raiders.push(drifter('r', 600 + TILE_SIZE, 600, 5_000));
    expect(castSelectedMagic(state, aim).ok).toBe(true);
    const afterCast = taken(state, 'r');
    fly(state, MODIFIER_NUMBERS.linger.pulseTicks);
    expect(taken(state, 'r')).toBeGreaterThan(afterCast);
    for (let cast = 0; cast < 4; cast++) {
      state.player.mana = 60; state.actionCooldownUntilTick = 0;
      castSelectedMagic(state, aim);
    }
    expect(state.spellField?.zones).toHaveLength(MAX_LINGER_ZONES);
    fly(state, MODIFIER_NUMBERS.linger.ticks + MODIFIER_NUMBERS.linger.pulseTicks);
    expect(state.spellField?.zones ?? []).toHaveLength(0);
  });

  it('Storm on a Meteor shocks what it lands on and arcs to one neighbour outside the blast', () => {
    const state = world();
    equip(state, 'meteor', 'storm');
    const radius = buildSpellPacket(state, 'meteor', definition => areaSpellDamage(state, definition)).radiusPx;
    // Just outside the blast, inside the arc's reach.
    state.raiders.push(drifter('hit', 600 + TILE_SIZE * 4), drifter('beside', 600 + TILE_SIZE * 4 + radius + 4));
    expect(radius + 4).toBeLessThan(MODIFIER_NUMBERS.storm.arcRadiusPx);
    expect(castSelectedMagic(state, aim, 0).ok).toBe(true);
    fly(state, 120);
    expect(hasSpellStatus(state, 'raider', 'hit', 'shock')).toBe(true);
    expect(taken(state, 'beside')).toBeGreaterThan(0);
    takeSpellHits(state);
  });

  it('a modified projectile, zone and meteor all survive a save', () => {
    const state = world();
    equip(state, 'flame-nova', 'linger');
    state.raiders.push(drifter('r', 600 + TILE_SIZE, 600, 5_000));
    castSelectedMagic(state, aim);
    equip(state, 'lightning', 'pierce', 'storm');
    state.actionCooldownUntilTick = 0;
    castSelectedMagic(state, { x: 0, y: 1 });
    state.tick += 1; advancePlayerArrows(state);
    const portable = { meta: { saveVersion: SAVE_SCHEMA_VERSION, worldGenVersion: WORLD_GEN_VERSION, contentVersion: CONTENT_VERSION, appVersion: APP_VERSION, savedAt: 0 }, state };
    expect(state.spellField?.zones).toHaveLength(1);
    expect(playerArrows(state)[0]?.payload?.pierce).toBe(MODIFIER_NUMBERS.pierce.through);
    expect(migrateToCurrent(structuredClone(portable)).save.state).toEqual(state);
  });
});

describe('save 150 migration', () => {
  function oldSave(state: Record<string, unknown>) {
    return { meta: { saveVersion: 149, worldGenVersion: WORLD_GEN_VERSION, contentVersion: 119, appVersion: APP_VERSION, savedAt: 0 }, state };
  }

  it('turns paths into modifiers or refunds, glyphs into learned modifiers, Chain Lightning into Bolt, then all of them into runes', () => {
    const state = world() as unknown as Record<string, unknown>;
    delete state['learnedModifiers'];
    delete (state['gameBalance'] as Record<string, unknown>)['modifiers'];
    state['coins'] = 5;
    state['unlockedMagic'] = ['chain-lightning', 'fireball', 'flame-nova'];
    state['equippedMagic'] = ['chain-lightning', 'flame-nova'];
    state['unlockedItemIds'] = [...(state['unlockedItemIds'] as string[]), 'quiet-glyph'];
    state['glyphStash'] = { ward: 2 };
    state['spellMastery'] = {
      // Forked → Chain; Static → Stun.
      'chain-lightning': { uses: 150, paths: [0, 0] },
      // Long → Reach; Volatile has no modifier and is refunded. Siphon was socketed.
      fireball: { uses: 75, paths: [1, 0], glyphs: ['siphon'] },
      // Wide and Phoenix are both refunded.
      'flame-nova': { uses: 150, paths: [0, 0] },
    };
    const migrated = migrateToCurrent(oldSave(state)).save.state as GameState;
    // Modifier numbers join Global Values at the shipped values.
    expect(migrated.gameBalance.modifiers.fork.count).toBe(MODIFIER_NUMBERS.fork.count);
    expect(migrated.unlockedMagic).toEqual(['lightning', 'fireball', 'flame-nova']);
    expect(migrated.magicSlots).toEqual([{ spell: 'lightning', runes: ['ricochet', 'stun'] }, { spell: 'flame-nova', runes: [] }, null, null]);
    expect(migrated.learnedModifiers).toEqual([]);
    // Chain, Stun, Siphon and Reach live on as runes; Storm, Ward and Quiet become free choices.
    expect(migrated.runeBook.learned).toEqual({ ricochet: 200, stun: 200, leech: 200, range: 200 });
    expect(migrated.runeBook.chosen).toBe(4);
    expect(runeChoices(migrated)).toBeGreaterThanOrEqual(3);
    expect(migrated.spellMastery.lightning).toEqual({ xp: 1_800, paths: [] });
    expect(migrated.spellMastery['chain-lightning']).toBeUndefined();
    expect(migrated.spellMastery.fireball).toEqual({ xp: 1_800, paths: [] });
    expect(migrated.spellMastery['flame-nova']).toEqual({ xp: 1_800, paths: [] });
    expect(migrated.coins).toBe(5 + 3 * REATTUNE_COINS_PER_PATH);
    expect(migrated.glyphStash).toEqual({});
  });
});

describe('a save stamped 150 before the version was finished', () => {
  /** Phase 3 shape: no triggers, infusions, Grimoire, Masterworks or wands yet. */
  function phase3Save() {
    const complete = world();
    complete.gameBalance.modifiers.fork.count = 7;
    const state = structuredClone(complete) as unknown as Record<string, unknown>;
    for (const key of ['grimoire', 'wands', 'drawnWandId', 'wandsFound']) delete state[key];
    const balance = state['gameBalance'] as Record<string, Record<string, unknown>>;
    delete balance['masterworks']; delete balance['wands'];
    for (const id of ['earth', 'water', 'air', 'cluster', 'echo', 'mine', 'carry']) delete balance['modifiers']![id];
    delete (balance['modifiers']!['burst'] as Record<string, unknown>)['radiusPx'];
    return { complete, save: { meta: { saveVersion: 150, worldGenVersion: WORLD_GEN_VERSION, contentVersion: CONTENT_VERSION, appVersion: APP_VERSION, savedAt: 0 }, state } };
  }

  it('gains only what it lacks, keeps its tuning, and is backed up as migrated', () => {
    const { complete, save } = phase3Save();
    const before = structuredClone(save);
    const result = migrateToCurrent(save);
    expect(result.save.state).toEqual(complete);
    expect(result.migrated).toBe(true);
    expect(save).toEqual(before);
    expect(migrateToCurrent(result.save).migrated).toBe(false);
  });

  it('still rejects fields that are present but invalid', () => {
    const { save } = phase3Save();
    save.state['wands'] = 'broken';
    expect(() => migrateToCurrent(save)).toThrow('invalid wands');
  });
});
