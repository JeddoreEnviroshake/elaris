import { describe, expect, it } from 'vitest';
import { TILE_SIZE } from '../../src/config/platform';
import { APP_VERSION, CONTENT_VERSION, SAVE_SCHEMA_VERSION, WORLD_GEN_VERSION } from '../../src/config/versions';
import { MAX_SPELL_MINES, MODIFIER_NUMBERS } from '../../src/content/spellModifiers';
import { SPELL_MASTERY } from '../../src/content/spellPaths';
import { migrateToCurrent } from '../../src/persistence/migrations';
import { castSelectedMagic } from '../../src/simulation/magicAbilities';
import { unlockMagic } from '../../src/simulation/magicStatus';
import { advancePlayerArrows } from '../../src/simulation/playerArrows';
import { advanceSpellField } from '../../src/simulation/spellAreas';
import { grantSpellXp } from '../../src/simulation/spellMastery';
import { SPELL_LEVEL_XP, SPELL_SLOT_LEVELS } from '../../src/content/spellLevels';
import { learnModifier, slotModifier } from '../../src/simulation/spellModifierSlots';
import { buildSpellPacket, packetManaCost, preparePacket } from '../../src/simulation/spellPacket';
import { advanceSpellTriggers } from '../../src/simulation/spellTriggers';
import { createInitialState, type GameState, type RaiderState } from '../../src/simulation/state';

const aim = { x: 1, y: 0 };

function world(): GameState {
  const state = createInitialState(91);
  state.player.x = 600; state.player.y = 600; state.player.mana = 200; state.player.maxMana = 200;
  state.wildCreatures = []; state.raiders = []; state.resourceNodes = []; state.buildings = [];
  return state;
}

function drifter(id: string, x: number, y = 600, hp = 5_000): RaiderState {
  return { id, kindId: 'drifter', x, y, hp, maxHp: hp, level: 1, targetBuildingId: null, nextAttackTick: 0 };
}

function equip(state: GameState, spell: keyof typeof SPELL_MASTERY, ...modifiers: Parameters<typeof learnModifier>[1][]): void {
  unlockMagic(state, spell);
  grantSpellXp(state, spell, SPELL_LEVEL_XP[SPELL_SLOT_LEVELS[1]! - 1]!);
  for (const modifier of modifiers) { learnModifier(state, modifier); expect(slotModifier(state, spell, modifier).ok).toBe(true); }
  state.selectedMagic = spell;
}

function fly(state: GameState, ticks = 30): void {
  for (let i = 0; i < ticks; i++) { state.tick += 1; advancePlayerArrows(state); advanceSpellField(state); advanceSpellTriggers(state); }
}

const taken = (state: GameState, id: string) => { const body = state.raiders.find(r => r.id === id)!; return body.maxHp - body.hp; };

describe('Echo', () => {
  it('casts the whole spell again half a second later, for one payment and a longer recovery', () => {
    const plain = world();
    equip(plain, 'flame-nova');
    const plainCooldown = preparePacket(plain, buildSpellPacket(plain, 'flame-nova')).cooldownTicks;

    const state = world();
    // Frost, so no burn ticks blur the count of hits.
    equip(state, 'flame-nova', 'echo', 'frost');
    state.raiders.push(drifter('r', 600 + TILE_SIZE));
    const cost = packetManaCost(state, 'flame-nova');
    expect(castSelectedMagic(state, aim).ok).toBe(true);
    expect(state.player.mana).toBe(200 - cost);
    expect(state.actionCooldownUntilTick - state.tick).toBe(Math.max(1, Math.floor(plainCooldown * MODIFIER_NUMBERS.echo.cooldownBps / 10_000)));
    const once = taken(state, 'r');
    expect(once).toBeGreaterThan(0);
    fly(state, MODIFIER_NUMBERS.echo.delayTicks - 1);
    expect(taken(state, 'r')).toBe(once);
    fly(state, 1);
    expect(taken(state, 'r')).toBe(once * 2);
    expect(state.player.mana).toBe(200 - cost);
    // The echo never echoes.
    fly(state, 120);
    expect(taken(state, 'r')).toBe(once * 2);
  });
});

describe('Mine', () => {
  it('lays the spell as a trap that arms, then goes off under the first enemy to step in', () => {
    const state = world();
    equip(state, 'flame-nova', 'mine');
    const raider = drifter('r', 600 + TILE_SIZE * 6);
    state.raiders.push(raider);
    expect(castSelectedMagic(state, aim).ok).toBe(true);
    expect(state.spellField?.mines).toHaveLength(1);
    expect(taken(state, 'r')).toBe(0);
    const mine = state.spellField!.mines![0]!;
    expect(mine.x).toBe(600 + TILE_SIZE);
    fly(state, MODIFIER_NUMBERS.mine.armTicks + 5);
    expect(taken(state, 'r')).toBe(0);
    raider.x = mine.x + 4;
    fly(state, 1);
    expect(taken(state, 'r')).toBeGreaterThan(0);
    expect(state.spellField?.mines ?? []).toHaveLength(0);
  });

  it('keeps at most three, and an unsprung mine fades', () => {
    const state = world();
    equip(state, 'flame-nova', 'mine');
    for (let cast = 0; cast < MAX_SPELL_MINES + 1; cast++) {
      state.actionCooldownUntilTick = 0;
      castSelectedMagic(state, aim);
    }
    expect(state.spellField?.mines).toHaveLength(MAX_SPELL_MINES);
    fly(state, MODIFIER_NUMBERS.mine.lifeTicks);
    expect(state.spellField?.mines ?? []).toHaveLength(0);
  });
});

describe('Cluster', () => {
  it('scatters small blasts where the spell ends, each a share of the hit', () => {
    const state = world();
    equip(state, 'meteor', 'cluster');
    // A body inside one bomblet but outside the meteor's own blast.
    const radius = preparePacket(state, buildSpellPacket(state, 'meteor')).radiusPx;
    state.raiders.push(drifter('hit', 600 + TILE_SIZE * 4), drifter('beside', 600 + TILE_SIZE * 4, 600 + radius + MODIFIER_NUMBERS.cluster.spreadPx - radius));
    castSelectedMagic(state, aim);
    fly(state, 70);
    const bomblets = state.spellField?.impacts.filter(impact => impact.cluster) ?? [];
    expect(taken(state, 'hit')).toBeGreaterThan(0);
    fly(state, MODIFIER_NUMBERS.cluster.delayTicks + 1 + (bomblets.length ? 0 : 0));
    expect(state.spellField?.impacts.filter(impact => impact.cluster) ?? []).toHaveLength(0);
    expect(taken(state, 'beside')).toBeGreaterThan(0);
  });
});

describe('Carry', () => {
  it('casts the next rune-bar spell where the carrier lands, for the carrier’s MP alone', () => {
    const state = world();
    equip(state, 'flame-nova');
    equip(state, 'lightning', 'carry');
    state.magicSlots = [{ spell: 'lightning', runes: [] }, { spell: 'flame-nova', runes: [] }, null, null];
    const boltOnly = preparePacket(state, buildSpellPacket(state, 'lightning'), new Set(['carry'])).manaCost;
    expect(packetManaCost(state, 'lightning')).toBe(boltOnly);
    // Out of the bolt's 3-tile reach, one tile past its target: only the carried Nova reaches it.
    state.raiders.push(drifter('hit', 600 + TILE_SIZE * 2), drifter('beyond', 600 + TILE_SIZE * 3 + 4));
    expect(castSelectedMagic(state, aim).ok).toBe(true);
    expect(state.player.mana).toBe(200 - boltOnly);
    fly(state, 30);
    expect(taken(state, 'beyond')).toBeGreaterThan(0);
  });

  it('fires where a missed Bolt runs out of reach, and a forked Bolt carries only once', () => {
    const state = world();
    equip(state, 'flame-nova');
    equip(state, 'lightning', 'carry', 'fork');
    state.magicSlots = [{ spell: 'lightning', runes: [] }, { spell: 'flame-nova', runes: [] }, null, null];
    // Just past the bolt's reach, where the bolts fade.
    state.raiders.push(drifter('far', 600 + TILE_SIZE * 3 + 8));
    castSelectedMagic(state, aim);
    const booked = new Set<number>();
    for (let tick = 0; tick < 30; tick++) {
      state.tick += 1; advancePlayerArrows(state); advanceSpellField(state);
      for (const cast of state.spellField?.casts ?? []) booked.add(cast.id);
      advanceSpellTriggers(state);
    }
    expect(booked.size).toBe(1);
    expect(taken(state, 'far')).toBeGreaterThan(0);
  });

  it('goes one deep: a carried spell never carries again', () => {
    const state = world();
    equip(state, 'flame-nova', 'carry');
    equip(state, 'lightning', 'carry');
    state.magicSlots = [{ spell: 'lightning', runes: [] }, { spell: 'flame-nova', runes: [] }, null, null];
    state.raiders.push(drifter('hit', 600 + TILE_SIZE * 2));
    castSelectedMagic(state, aim);
    fly(state, 60);
    expect(state.spellField?.casts ?? []).toHaveLength(0);
    // Bolt hit, the carried Nova hit; no Bolt carried back from the Nova.
    expect(state.raiders[0]!.maxHp - state.raiders[0]!.hp).toBeLessThan(60);
  });

  it('with nothing else on the bar it carries nothing and costs only itself', () => {
    const state = world();
    equip(state, 'lightning', 'carry');
    state.magicSlots = [{ spell: 'lightning', runes: [] }, null, null, null];
    const packet = preparePacket(state, buildSpellPacket(state, 'lightning'));
    expect(packet.carry).toEqual({ spell: null });
    expect(packet.manaCost).toBe(preparePacket(state, buildSpellPacket(state, 'lightning'), new Set(['carry'])).manaCost);
  });
});

describe('saves', () => {
  it('a waiting echo, a mine and falling bomblets all survive a save', () => {
    const state = world();
    equip(state, 'flame-nova', 'echo');
    equip(state, 'meteor', 'mine', 'cluster');
    state.raiders.push(drifter('r', 600 + TILE_SIZE));
    state.selectedMagic = 'flame-nova';
    castSelectedMagic(state, aim);
    state.actionCooldownUntilTick = 0;
    state.selectedMagic = 'meteor';
    castSelectedMagic(state, aim);
    expect(state.spellField?.casts).toHaveLength(1);
    expect(state.spellField?.mines).toHaveLength(1);
    const portable = { meta: { saveVersion: SAVE_SCHEMA_VERSION, worldGenVersion: WORLD_GEN_VERSION, contentVersion: CONTENT_VERSION, appVersion: APP_VERSION, savedAt: 0 }, state };
    expect(migrateToCurrent(structuredClone(portable)).save.state).toEqual(state);
  });
});
