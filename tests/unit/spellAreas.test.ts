import { describe, expect, it } from 'vitest';
import { TILE_SIZE } from '../../src/config/platform';
import { APP_VERSION, CONTENT_VERSION, SAVE_SCHEMA_VERSION, WORLD_GEN_VERSION } from '../../src/config/versions';
import { AREA_SPELLS, SPELL_BURN_PULSE_TICKS } from '../../src/content/spells';
import { migrateToCurrent } from '../../src/persistence/migrations';
import { castSelectedMagic } from '../../src/simulation/magicAbilities';
import {
  equipMagic, equippedMagic, magicDescription, magicForRuneKey, selectedMagic, unequipMagic, unlockMagic,
} from '../../src/simulation/magicStatus';
import { advanceRoamers } from '../../src/simulation/raids';
import { advanceSpellField, areaSpellDamage, groundSpellPoint, takeSpellHits } from '../../src/simulation/spellAreas';
import { isSpellBurning, isSpellStunned, pendingSpellImpacts } from '../../src/simulation/spellStatus';
import { createInitialState, type GameState, type RaiderState } from '../../src/simulation/state';

const aim = { x: 1, y: 0 };

function world(): GameState {
  const state = createInitialState(91);
  state.player.x = 600; state.player.y = 600; state.player.mana = 60; state.player.maxMana = 60;
  state.wildCreatures = []; state.raiders = []; state.resourceNodes = []; state.buildings = [];
  return state;
}

function raider(id: string, x: number, y: number, hp = 200, extra: Partial<RaiderState> = {}): RaiderState {
  return { id, kindId: 'scavenger', x, y, hp, maxHp: hp, level: 1, targetBuildingId: null, nextAttackTick: 0, ...extra };
}

function learn(state: GameState, ...spells: Parameters<typeof unlockMagic>[1][]): void {
  for (const spell of spells) unlockMagic(state, spell);
}

function run(state: GameState, ticks: number): void {
  for (let i = 0; i < ticks; i++) { state.tick += 1; advanceSpellField(state); }
}

describe('spellbook loadout', () => {
  it('fills the four rune slots in the order spells are earned, then keeps the rest in the book', () => {
    const state = world();
    learn(state, 'lightning', 'fireball', 'levitation', 'shield', 'meteor');
    expect(state.unlockedMagic).toHaveLength(5);
    expect(equippedMagic(state)).toEqual(['lightning', 'fireball', 'levitation', 'shield']);
    expect(magicForRuneKey(state, 1)).toBe('fireball');
    expect(equipMagic(state, 'meteor').ok).toBe(false);
    expect(unequipMagic(state, 'fireball').ok).toBe(true);
    expect(equipMagic(state, 'meteor').ok).toBe(true);
    expect(equippedMagic(state)).toEqual(['lightning', 'levitation', 'shield', 'meteor']);
    expect(magicForRuneKey(state, 3)).toBe('meteor');
  });

  it('puts a spell into a chosen slot, replacing what was there', () => {
    const state = world();
    learn(state, 'lightning', 'fireball', 'flame-nova');
    expect(equipMagic(state, 'flame-nova', 0).ok).toBe(true);
    expect(equippedMagic(state)).toEqual(['flame-nova', 'fireball']);
  });

  it('refuses unearned spells and any change while a hostile is hunting the player', () => {
    const state = world();
    learn(state, 'lightning');
    expect(equipMagic(state, 'meteor').ok).toBe(false);
    learn(state, 'meteor');
    unequipMagic(state, 'meteor');
    state.raiders.push(raider('r', 900, 900, 50, { chasingPlayer: true }));
    const result = equipMagic(state, 'meteor');
    expect(result.ok).toBe(false);
    expect(result.message).toMatch(/combat/);
  });

  it('moves the selection off a spell that leaves the bar', () => {
    const state = world();
    learn(state, 'lightning', 'fireball');
    state.selectedMagic = 'fireball';
    unequipMagic(state, 'fireball');
    expect(selectedMagic(state)).toBe('lightning');
  });

  it('migrates earned runes onto the bar and round-trips a live spell field', () => {
    const state = world();
    learn(state, 'lightning', 'meteor');
    state.selectedMagic = 'meteor';
    state.raiders.push(raider('r', 600 + TILE_SIZE * 4, 600));
    expect(castSelectedMagic(state, aim).ok).toBe(true);
    const portable = (s: unknown, version = SAVE_SCHEMA_VERSION) => ({
      meta: { saveVersion: version, worldGenVersion: WORLD_GEN_VERSION, contentVersion: CONTENT_VERSION, appVersion: APP_VERSION, savedAt: 0 }, state: s });
    expect(migrateToCurrent(portable(state)).save.state).toEqual(state);
    const old = world() as unknown as Record<string, unknown>;
    old['unlockedMagic'] = ['lightning', 'levitation', 'fireball', 'shield'];
    delete old['equippedMagic']; delete old['spellField'];
    const migrated = migrateToCurrent(portable(old, 117)).save.state as GameState;
    expect(migrated.equippedMagic).toEqual(['lightning', 'levitation', 'fireball', 'shield']);
    expect(migrated.spellField).toBeNull();
    expect(() => migrateToCurrent(portable({ ...state, equippedMagic: ['flame-nova'] }))).toThrow();
  });
});

describe('Chain Lightning', () => {
  it('arcs through nearby enemies with falloff, stuns them, and spends MP once', () => {
    const state = world();
    learn(state, 'chain-lightning'); state.selectedMagic = 'chain-lightning';
    state.raiders.push(raider('a', 600 + TILE_SIZE * 2, 600), raider('b', 600 + TILE_SIZE * 4, 600),
      raider('c', 600 + TILE_SIZE * 6, 600), raider('far', 600 + TILE_SIZE * 20, 600));
    const base = areaSpellDamage(state, AREA_SPELLS['chain-lightning']);
    expect(castSelectedMagic(state, aim).ok).toBe(true);
    expect(state.player.mana).toBe(60 - AREA_SPELLS['chain-lightning'].manaCost);
    const hp = Object.fromEntries(state.raiders.map(r => [r.id, r.maxHp - r.hp]));
    expect(hp['a']).toBe(base);
    expect(hp['b']).toBe(Math.max(1, Math.floor(base * 0.75)));
    expect(hp['c']).toBeGreaterThan(0);
    expect(hp['far']).toBe(0);
    expect(isSpellStunned(state, 'raider', 'a')).toBe(true);
    expect(takeSpellHits(state).map(hit => hit.id)).toEqual(['a', 'b', 'c']);
  });

  it('needs an enemy near the aim and costs nothing when it has none', () => {
    const state = world();
    learn(state, 'chain-lightning'); state.selectedMagic = 'chain-lightning';
    state.raiders.push(raider('behind', 600 - TILE_SIZE * 2, 600));
    expect(castSelectedMagic(state, aim).ok).toBe(false);
    expect(state.player.mana).toBe(60);
  });

  it('holds a stunned roamer in place, then lets it go', () => {
    const state = world();
    learn(state, 'chain-lightning'); state.selectedMagic = 'chain-lightning';
    const roamer = raider('roam', 600 + TILE_SIZE * 2, 600, 500, { roaming: true, homeX: 600 + TILE_SIZE * 8, homeY: 600 });
    state.raiders.push(roamer);
    castSelectedMagic(state, aim);
    const before = { x: roamer.x, y: roamer.y };
    for (let i = 0; i < AREA_SPELLS['chain-lightning'].stunTicks! - 1; i++) { state.tick += 1; advanceSpellField(state); advanceRoamers(state); }
    expect({ x: roamer.x, y: roamer.y }).toEqual(before);
    for (let i = 0; i < 30; i++) { state.tick += 1; advanceSpellField(state); advanceRoamers(state); }
    expect(isSpellStunned(state, 'raider', 'roam')).toBe(false);
  });
});

describe('Flame Nova', () => {
  it('hits only bodies inside its radius and burns them for four pulses', () => {
    const state = world();
    learn(state, 'flame-nova'); state.selectedMagic = 'flame-nova';
    state.raiders.push(raider('near', 600 + TILE_SIZE, 600), raider('out', 600 + TILE_SIZE * 3, 600));
    const spell = AREA_SPELLS['flame-nova'];
    expect(castSelectedMagic(state, aim).ok).toBe(true);
    const near = state.raiders.find(r => r.id === 'near')!;
    expect(near.maxHp - near.hp).toBe(areaSpellDamage(state, spell));
    expect(state.raiders.find(r => r.id === 'out')!.hp).toBe(200);
    expect(isSpellBurning(state, 'raider', 'near')).toBe(true);
    const afterCast = near.hp;
    run(state, SPELL_BURN_PULSE_TICKS * spell.burn!.pulses + 5);
    expect(afterCast - near.hp).toBe(spell.burn!.damage * spell.burn!.pulses);
    expect(state.spellField).toBeNull();
  });

  it('burning keeps the same refreshed record instead of stacking', () => {
    const state = world();
    learn(state, 'flame-nova'); state.selectedMagic = 'flame-nova';
    state.raiders.push(raider('near', 600 + TILE_SIZE, 600, 999));
    castSelectedMagic(state, aim);
    state.actionCooldownUntilTick = 0;
    castSelectedMagic(state, aim);
    expect(state.spellField!.effects.filter(effect => effect.kind === 'burn')).toHaveLength(1);
  });
});

describe('Meteor', () => {
  it('telegraphs, then lands after its delay on everything inside the ring', () => {
    const state = world();
    learn(state, 'meteor'); state.selectedMagic = 'meteor';
    const spell = AREA_SPELLS.meteor;
    state.raiders.push(raider('target', 600 + TILE_SIZE * 5, 600), raider('beside', 600 + TILE_SIZE * 6, 600),
      raider('clear', 600 + TILE_SIZE * 9, 600));
    expect(castSelectedMagic(state, aim).ok).toBe(true);
    expect(pendingSpellImpacts(state)).toHaveLength(1);
    expect(pendingSpellImpacts(state)[0]).toMatchObject({ x: 600 + TILE_SIZE * 5, y: 600 });
    run(state, spell.delayTicks! - 1);
    expect(state.raiders.every(r => r.hp === r.maxHp)).toBe(true);
    run(state, 1);
    expect(pendingSpellImpacts(state)).toHaveLength(0);
    const lost = (id: string) => { const r = state.raiders.find(entry => entry.id === id)!; return r.maxHp - r.hp; };
    expect(lost('target')).toBe(areaSpellDamage(state, spell));
    expect(lost('beside')).toBe(areaSpellDamage(state, spell));
    expect(lost('clear')).toBe(0);
  });

  it('lands where a downward look meets the ground, capped at its range', () => {
    const state = world();
    const spell = AREA_SPELLS.meteor;
    const steep = groundSpellPoint(state, spell, aim, -45)!;
    expect(steep.y).toBe(600);
    expect(steep.x).toBe(600 + Math.round(1.5 * TILE_SIZE));
    expect(groundSpellPoint(state, spell, aim, -5)!.x).toBe(600 + spell.rangePx);
    expect(groundSpellPoint(state, spell, aim, 0)!.x).toBe(600 + spell.rangePx);
  });

  it('is dropped when the player leaves the area', () => {
    const state = world();
    learn(state, 'meteor'); state.selectedMagic = 'meteor';
    castSelectedMagic(state, aim);
    state.currentArea = { ...state.currentArea, key: 'elsewhere' };
    expect(advanceSpellField(state)).toBe(true);
    expect(state.spellField).toBeNull();
  });

  it('never touches resources or buildings', () => {
    const state = world();
    const fresh = createInitialState(91);
    state.resourceNodes = fresh.resourceNodes.slice(0, 1).map(node => ({ ...node, x: 600 + TILE_SIZE * 5, y: 600 }));
    learn(state, 'meteor'); state.selectedMagic = 'meteor';
    castSelectedMagic(state, aim);
    run(state, AREA_SPELLS.meteor.delayTicks! + 1);
    expect(state.resourceNodes[0]!.hp).toBe(state.resourceNodes[0]!.maxHp);
  });
});

describe('spell Global Values', () => {
  it('casts with the published numbers rather than the shipped ones', () => {
    const state = world();
    learn(state, 'flame-nova', 'shield', 'levitation'); state.selectedMagic = 'flame-nova';
    const nova = state.gameBalance.spells.area['flame-nova'];
    nova.manaCost = 3; nova.baseDamage = 50; nova.bonusScaleBps = 0; nova.burnDamage = 0;
    state.raiders.push(raider('near', 600 + TILE_SIZE, 600));
    expect(castSelectedMagic(state, aim).ok).toBe(true);
    expect(state.player.mana).toBe(57);
    expect(state.raiders[0]!.maxHp - state.raiders[0]!.hp).toBe(50);
    expect(isSpellBurning(state, 'raider', 'near')).toBe(false);

    state.gameBalance.spells.shield.manaCost = 1; state.gameBalance.spells.shield.durationTicks = 90;
    state.selectedMagic = 'shield'; state.actionCooldownUntilTick = 0;
    expect(castSelectedMagic(state, aim).ok).toBe(true);
    expect(state.player.mana).toBe(56);
    expect(state.magicShieldUntilTick).toBe(state.tick + 90);
  });

  it('migrates a v121 save onto the shipped spell values', () => {
    const old = world() as unknown as Record<string, unknown>;
    const balance = { ...(old['gameBalance'] as Record<string, unknown>) };
    delete balance['spells'];
    old['gameBalance'] = balance;
    const meta = { saveVersion: 121, worldGenVersion: WORLD_GEN_VERSION, contentVersion: CONTENT_VERSION, appVersion: APP_VERSION, savedAt: 0 };
    const migrated = migrateToCurrent({ meta, state: old }).save.state as GameState;
    expect(migrated.gameBalance.spells.area.meteor.baseDamage).toBe(AREA_SPELLS.meteor.baseDamage);
    expect(migrated.gameBalance.spells.levitation.liftMilliblocks).toBe(1800);
  });

  it('describes each rune with its tuned numbers', () => {
    const state = world();
    expect(magicDescription(state, 'chain-lightning')).toContain('6 MP');
    expect(magicDescription(state, 'shield')).toBe('Invincible for 5 seconds · 10 MP');
    state.gameBalance.spells.area['chain-lightning'].manaCost = 9;
    state.gameBalance.spells.levitation.manaPerSecond = 0;
    state.gameBalance.spells.area.meteor.burnDamage = 0;
    expect(magicDescription(state, 'chain-lightning')).toContain('9 MP');
    expect(magicDescription(state, 'levitation')).toMatch(/free$/);
    expect(magicDescription(state, 'meteor')).not.toContain('burning');
  });
});
