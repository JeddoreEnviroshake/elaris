import { describe, expect, it } from 'vitest';
import { TILE_SIZE } from '../../src/config/platform';
import { AREA_SPELL_IDS } from '../../src/content/spells';
import { castSelectedMagic } from '../../src/simulation/magicAbilities';
import { boltBalance, spellBalance, unlockMagic } from '../../src/simulation/magicStatus';
import { advancePlayerArrows, launchProjectilePacket, lightningDamage, playerArrows } from '../../src/simulation/playerArrows';
import { areaSpellDamage, launchAreaPacket, takeSpellHits } from '../../src/simulation/spellAreas';
import {
  SPELL_PACKET_BUDGET, applyModifiers, areaSpellDefinition, buildSpellPacket, castWithPacket, enforceBudget, preparePacket,
  type SpellModifier, type SpellPacket,
} from '../../src/simulation/spellPacket';
import { pendingSpellImpacts } from '../../src/simulation/spellStatus';
import { createInitialState, type GameState, type RaiderState } from '../../src/simulation/state';

function world(): GameState {
  const state = createInitialState(91);
  state.player.x = 600; state.player.y = 600; state.player.mana = 60; state.player.maxMana = 60;
  state.wildCreatures = []; state.raiders = []; state.resourceNodes = []; state.buildings = [];
  return state;
}

function raider(id: string, x: number, y: number, hp = 500): RaiderState {
  return { id, kindId: 'scavenger', x, y, hp, maxHp: hp, level: 1, targetBuildingId: null, nextAttackTick: 0 };
}

function areaPacket(state: GameState, id: typeof AREA_SPELL_IDS[number]): SpellPacket {
  return buildSpellPacket(state, id, definition => areaSpellDamage(state, definition));
}

/** A test modifier that records the order it ran in. */
function tracer(id: string, phase: SpellModifier['phase'], log: string[], fits = true): SpellModifier {
  return { id, phase, fits: () => fits, apply: packet => { log.push(id); return { ...packet, manaCost: packet.manaCost + 1 }; } };
}

describe('cast packets mirror the spells as they play today', () => {
  it('Bolt and Fireball take every number from the live balance', () => {
    const state = world();
    const bolt = buildSpellPacket(state, 'lightning');
    expect(bolt).toMatchObject({ core: 'bolt', shape: 'projectile', manaCost: boltBalance(state).manaCost,
      cooldownTicks: boltBalance(state).cooldownTicks, rangePx: boltBalance(state).rangePx, count: 1, damage: { kind: 'bolt-table' } });
    const fireball = buildSpellPacket(state, 'fireball');
    expect(fireball).toMatchObject({ core: 'fireball', spendsAllMana: true, cooldownTicks: spellBalance(state).fireball.cooldownTicks,
      damage: { kind: 'per-mana', bps: spellBalance(state).fireball.damagePerManaBps } });
  });

  it('each area spell keeps its definition, shape and effects', () => {
    const state = world();
    for (const id of AREA_SPELL_IDS) {
      const definition = areaSpellDefinition(state, id);
      const packet = areaPacket(state, id);
      expect(packet).toMatchObject({ manaCost: definition.manaCost, cooldownTicks: definition.cooldownTicks, rangePx: definition.rangePx,
        radiusPx: definition.radiusPx, maxHits: definition.maxTargets, delayTicks: definition.delayTicks ?? 0,
        damage: { kind: 'flat', hp: areaSpellDamage(state, definition) } });
    }
    expect(areaPacket(state, 'chain-lightning').onHit).toEqual([{ kind: 'stun', ticks: 30 }]);
    expect(areaPacket(state, 'flame-nova').onHit).toEqual([{ kind: 'burn', damage: 2, pulses: 4 }]);
    expect(areaPacket(state, 'meteor')).toMatchObject({ core: 'strike', shape: 'ground', count: 1 });
  });

  it('a Bolt cast through the packet lands the same table damage as before', () => {
    const state = world();
    unlockMagic(state, 'lightning');
    state.selectedMagic = 'lightning';
    state.raiders.push({ ...raider('r', 600 + TILE_SIZE * 3, 600), kindId: 'drifter' }); // Scavengers are knee-high; a level Bolt flies over them
    expect(castSelectedMagic(state, { x: 1, y: 0 }).ok).toBe(true);
    expect(state.player.mana).toBe(60 - boltBalance(state).manaCost);
    expect(state.actionCooldownUntilTick).toBe(state.tick + boltBalance(state).cooldownTicks);
    for (let i = 0; i < 30; i++) { state.tick += 1; advancePlayerArrows(state); }
    expect(500 - state.raiders[0]!.hp).toBe(lightningDamage(state, 'raider'));
  });
});

describe('modifier pipeline', () => {
  it('runs by phase then id, whatever order the slots hold them in', () => {
    const state = world();
    const log: string[] = [];
    const mods = [tracer('z-payload', 'payload', log), tracer('b-effect', 'effect', log), tracer('tempo', 'tempo', log), tracer('a-effect', 'effect', log)];
    const packet = buildSpellPacket(state, 'lightning');
    const result = applyModifiers(packet, mods);
    expect(log).toEqual(['tempo', 'a-effect', 'b-effect', 'z-payload']);
    expect(result.manaCost).toBe(packet.manaCost + 4);
    log.length = 0;
    applyModifiers(packet, [...mods].reverse());
    expect(log).toEqual(['tempo', 'a-effect', 'b-effect', 'z-payload']);
  });

  it('skips a modifier that does not fit the core and never mutates the packet it was given', () => {
    const state = world();
    const log: string[] = [];
    const packet = buildSpellPacket(state, 'lightning');
    const before = JSON.stringify(packet);
    const result = applyModifiers(packet, [tracer('misfit', 'effect', log, false), tracer('fits', 'effect', log)]);
    expect(log).toEqual(['fits']);
    expect(JSON.stringify(packet)).toBe(before);
    expect(result).not.toBe(packet);
  });

  it('with no modifiers learned, the prepared packet is the core packet', () => {
    const state = world();
    const packet = buildSpellPacket(state, 'lightning');
    expect(preparePacket(state, packet)).toBe(packet);
  });
});

describe('per-cast budget', () => {
  it('folds extra emissions into the damage of the ones kept and caps hits', () => {
    const state = world();
    const packet: SpellPacket = { ...areaPacket(state, 'meteor'), count: 24, maxHits: 40 };
    const capped = enforceBudget(packet);
    expect(capped.count).toBe(SPELL_PACKET_BUDGET.maxEmissions);
    expect(capped.maxHits).toBe(SPELL_PACKET_BUDGET.maxHits);
    expect(capped.damageBps).toBe(30_000);
    const inside = areaPacket(state, 'meteor');
    expect(enforceBudget(inside)).toBe(inside);
  });

  it('an over-budget ground cast drops only eight impacts, each hitting harder', () => {
    const state = world();
    const base = areaPacket(state, 'meteor');
    const packet = enforceBudget({ ...base, count: 16 });
    const result = castWithPacket(state, packet, ready => launchAreaPacket(state, ready, { x: 1, y: 0 }, -30));
    expect(result).toEqual({ ok: true, message: '8 meteors called' });
    const impacts = pendingSpellImpacts(state);
    expect(impacts).toHaveLength(8);
    expect(impacts[0]!.damage).toBe((base.damage as { hp: number }).hp * 2);
    expect(state.player.mana).toBe(60 - base.manaCost);
  });

  it('an over-budget projectile cast launches eight Fireballs that share the boosted damage', () => {
    const state = world();
    state.player.mana = 10;
    const packet = enforceBudget({ ...buildSpellPacket(state, 'fireball'), count: 12 });
    const result = castWithPacket(state, packet, ready => launchProjectilePacket(state, ready, { x: 1, y: 0 }, 0));
    expect(result.ok).toBe(true);
    const arrows = playerArrows(state);
    expect(arrows).toHaveLength(8);
    const single = Math.floor(10 * spellBalance(state).fireball.damagePerManaBps / 10_000);
    expect(arrows[0]!.damage).toBe(Math.floor(single * 15_000 / 10_000));
    expect(state.player.mana).toBe(0);
  });

  it('a failed launch spends nothing', () => {
    const state = world();
    const packet = areaPacket(state, 'chain-lightning');
    expect(castWithPacket(state, packet, ready => launchAreaPacket(state, ready, { x: 1, y: 0 }, 0)).ok).toBe(false);
    expect(state.player.mana).toBe(60);
    expect(state.actionCooldownUntilTick).toBe(0);
    expect(takeSpellHits(state)).toEqual([]);
  });
});
