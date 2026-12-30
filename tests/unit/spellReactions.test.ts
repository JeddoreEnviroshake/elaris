import { describe, expect, it } from 'vitest';
import { TILE_SIZE } from '../../src/config/platform';
import { APP_VERSION, CONTENT_VERSION, SAVE_SCHEMA_VERSION, WORLD_GEN_VERSION } from '../../src/config/versions';
import { REACTION_NUMBERS, SPELL_REACTION_IDS, reactionsFor } from '../../src/content/spellReactions';
import { MODIFIER_NUMBERS } from '../../src/content/spellModifiers';
import { SPELL_MASTERY } from '../../src/content/spellPaths';
import { migrateToCurrent } from '../../src/persistence/migrations';
import { castSelectedMagic } from '../../src/simulation/magicAbilities';
import { unlockMagic } from '../../src/simulation/magicStatus';
import { advancePlayerArrows } from '../../src/simulation/playerArrows';
import { advanceSpellField, takeSpellReactions } from '../../src/simulation/spellAreas';
import { grantSpellXp } from '../../src/simulation/spellMastery';
import { SPELL_LEVEL_XP, SPELL_SLOT_LEVELS } from '../../src/content/spellLevels';
import { learnModifier, slotModifier } from '../../src/simulation/spellModifierSlots';
import {
  SPELL_STAGGER_DAMAGE_BPS, hasSpellStatus, spellMoveStep, spellWeakenedDamage, spendSpellMark, type SpellStatusKind,
} from '../../src/simulation/spellStatus';
import { createInitialState, type GameState, type RaiderState } from '../../src/simulation/state';

const aim = { x: 1, y: 0 };

function world(): GameState {
  const state = createInitialState(91);
  state.player.x = 600; state.player.y = 600; state.player.mana = 60; state.player.maxMana = 60;
  state.wildCreatures = []; state.raiders = []; state.resourceNodes = []; state.buildings = [];
  return state;
}

function drifter(id: string, x: number, y = 600, hp = 500): RaiderState {
  return { id, kindId: 'drifter', x, y, hp, maxHp: hp, level: 1, targetBuildingId: null, nextAttackTick: 0 };
}

function equip(state: GameState, spell: keyof typeof SPELL_MASTERY, ...modifiers: Parameters<typeof learnModifier>[1][]): void {
  unlockMagic(state, spell);
  grantSpellXp(state, spell, SPELL_LEVEL_XP[SPELL_SLOT_LEVELS[1]! - 1]!);
  for (const modifier of modifiers) { learnModifier(state, modifier); expect(slotModifier(state, spell, modifier).ok).toBe(true); }
  state.selectedMagic = spell;
}

/** Put a status on a raider as if another spell (or another player) had. */
function give(state: GameState, id: string, kind: SpellStatusKind, ticks = 600, damage = 0): void {
  state.spellField ??= { area: state.currentArea.key, nextId: 0, effects: [], impacts: [] };
  state.spellField.effects.push({ target: 'raider', id, kind, untilTick: state.tick + ticks, nextTick: kind === 'burn' ? state.tick + 30 : 0, damage });
}

function fly(state: GameState, ticks = 30): void {
  for (let i = 0; i < ticks; i++) { state.tick += 1; advancePlayerArrows(state); advanceSpellField(state); }
}

const taken = (state: GameState, id: string) => { const body = state.raiders.find(r => r.id === id)!; return body.maxHp - body.hp; };
const reacted = (state: GameState) => takeSpellReactions(state).map(event => event.reaction);

describe('reaction table', () => {
  it('reads only what was already there, element by element', () => {
    expect(reactionsFor('storm', new Set(['soak']))).toEqual(['electrocute']);
    expect(reactionsFor('air', new Set(['burn', 'soak']))).toEqual(['firestorm', 'drench']);
    expect(reactionsFor('arcane', new Set(['soak', 'burn', 'chill', 'shock']))).toEqual([]);
    expect(SPELL_REACTION_IDS).toHaveLength(7);
  });
});

describe('the new elements', () => {
  it('Earth staggers: slower, takes more from every hit, and a wind-up breaks', () => {
    const state = world();
    equip(state, 'flame-nova', 'earth');
    const raider = drifter('r', 600 + TILE_SIZE);
    raider.windupStartTick = state.tick; raider.impactTick = state.tick + 60;
    state.raiders.push(raider);
    expect(castSelectedMagic(state, aim).ok).toBe(true);
    expect(hasSpellStatus(state, 'raider', 'r', 'stagger')).toBe(true);
    expect(hasSpellStatus(state, 'raider', 'r', 'burn')).toBe(false);
    expect(raider.impactTick).toBeUndefined();
    expect(spendSpellMark(state, 'raider', 'r', 10)).toBe(10 * SPELL_STAGGER_DAMAGE_BPS / 10_000);
    expect(spellMoveStep(state, 'raider', 'r', 10)).toBeLessThan(10);
  });

  it('Water soaks and Air gusts a body back', () => {
    const state = world();
    equip(state, 'flame-nova', 'water');
    state.raiders.push(drifter('r', 600 + TILE_SIZE));
    castSelectedMagic(state, aim);
    expect(hasSpellStatus(state, 'raider', 'r', 'soak')).toBe(true);

    const gusted = world();
    equip(gusted, 'flame-nova', 'air');
    const body = drifter('r', 600 + TILE_SIZE);
    gusted.raiders.push(body);
    castSelectedMagic(gusted, aim);
    fly(gusted, 10);
    // Whole-pixel steps land within a few pixels of the gust.
    expect(Math.abs(body.x - (600 + TILE_SIZE + MODIFIER_NUMBERS.air.gustPx))).toBeLessThanOrEqual(3);
  });
});

describe('reactions', () => {
  it('Electrocute: Storm on a soaked enemy jumps to every soaked enemy within 3 tiles', () => {
    const state = world();
    equip(state, 'lightning', 'storm');
    state.raiders.push(drifter('a', 600 + TILE_SIZE * 2), drifter('near', 600 + TILE_SIZE * 2, 600 + TILE_SIZE * 2),
      drifter('far', 600 + TILE_SIZE * 2, 600 + TILE_SIZE * 6));
    for (const id of ['a', 'near', 'far']) give(state, id, 'soak');
    castSelectedMagic(state, aim);
    fly(state, 20);
    expect(reacted(state)).toContain('electrocute');
    expect(taken(state, 'near')).toBeGreaterThan(0);
    expect(hasSpellStatus(state, 'raider', 'near', 'shock')).toBe(true);
    expect(hasSpellStatus(state, 'raider', 'a', 'soak')).toBe(false);
    expect(taken(state, 'far')).toBe(0);
  });

  it('Freeze: Frost on a soaked enemy stuns it', () => {
    const state = world();
    equip(state, 'flame-nova', 'frost');
    state.raiders.push(drifter('r', 600 + TILE_SIZE));
    give(state, 'r', 'soak');
    castSelectedMagic(state, aim);
    expect(reacted(state)).toEqual(['freeze']);
    expect(hasSpellStatus(state, 'raider', 'r', 'stun')).toBe(true);
    expect(hasSpellStatus(state, 'raider', 'r', 'soak')).toBe(false);
  });

  it('Shatter: Earth on a chilled enemy breaks the chill for double damage', () => {
    const plain = world();
    equip(plain, 'flame-nova', 'earth');
    plain.raiders.push(drifter('r', 600 + TILE_SIZE));
    castSelectedMagic(plain, aim);

    const state = world();
    equip(state, 'flame-nova', 'earth');
    state.raiders.push(drifter('r', 600 + TILE_SIZE));
    give(state, 'r', 'chill');
    castSelectedMagic(state, aim);
    expect(reacted(state)).toEqual(['shatter']);
    expect(taken(state, 'r')).toBeGreaterThanOrEqual(taken(plain, 'r') * 2);
    expect(hasSpellStatus(state, 'raider', 'r', 'chill')).toBe(false);
  });

  it('Steam: Frost on a burning enemy leaves a cloud, and whatever is inside lands nothing', () => {
    const state = world();
    equip(state, 'flame-nova', 'frost');
    state.raiders.push(drifter('r', 600 + TILE_SIZE));
    give(state, 'r', 'burn', 600, 2);
    castSelectedMagic(state, aim);
    expect(reacted(state)).toEqual(['steam']);
    expect(state.spellField?.zones?.[0]?.reaction).toBe('steam');
    expect(hasSpellStatus(state, 'raider', 'r', 'burn')).toBe(false);
    expect(spellWeakenedDamage(state, 'raider', 'r', 9)).toBe(0);
    // The cloud keeps blinding while it lasts, then clears.
    fly(state, REACTION_NUMBERS.steam.ticks - 10);
    expect(hasSpellStatus(state, 'raider', 'r', 'blind')).toBe(true);
    fly(state, REACTION_NUMBERS.steam.ticks);
    expect(state.spellField?.zones ?? []).toHaveLength(0);
    expect(spellWeakenedDamage(state, 'raider', 'r', 9)).toBe(9);
  });

  it('Firestorm and Drench: Air spreads a burn and a soak to the enemies around', () => {
    const state = world();
    equip(state, 'flame-nova', 'air');
    state.raiders.push(drifter('r', 600 + TILE_SIZE), drifter('beside', 600 + TILE_SIZE * 2, 600 + TILE_SIZE));
    give(state, 'r', 'burn', 240, 3);
    give(state, 'r', 'soak');
    castSelectedMagic(state, aim);
    expect(reacted(state)).toEqual(['firestorm', 'drench']);
    expect(hasSpellStatus(state, 'raider', 'beside', 'burn')).toBe(true);
    expect(hasSpellStatus(state, 'raider', 'beside', 'soak')).toBe(true);
    // The source keeps its own burn.
    expect(hasSpellStatus(state, 'raider', 'r', 'burn')).toBe(true);
  });

  it('Overload: a plain Fireball on a shocked enemy blasts its neighbours back', () => {
    const state = world();
    unlockMagic(state, 'fireball');
    state.selectedMagic = 'fireball';
    const beside = drifter('beside', 600 + TILE_SIZE * 2, 600 + TILE_SIZE / 2);
    state.raiders.push(drifter('r', 600 + TILE_SIZE * 2), beside);
    give(state, 'r', 'shock');
    castSelectedMagic(state, aim);
    fly(state, 20);
    expect(reacted(state)).toContain('overload');
    expect(taken(state, 'beside')).toBeGreaterThan(0);
    expect(beside.y).toBeGreaterThan(600 + TILE_SIZE / 2);
    expect(hasSpellStatus(state, 'raider', 'r', 'shock')).toBe(false);
  });

  it('a body never reacts with the status its own hit brings, and a Steam cloud survives a save', () => {
    const state = world();
    equip(state, 'flame-nova', 'water');
    state.raiders.push(drifter('r', 600 + TILE_SIZE, 600, 5_000));
    castSelectedMagic(state, aim);
    expect(reacted(state)).toEqual([]);

    const steamy = world();
    equip(steamy, 'flame-nova', 'frost');
    steamy.raiders.push(drifter('r', 600 + TILE_SIZE, 600, 5_000));
    give(steamy, 'r', 'burn', 600, 2);
    castSelectedMagic(steamy, aim);
    const portable = { meta: { saveVersion: SAVE_SCHEMA_VERSION, worldGenVersion: WORLD_GEN_VERSION, contentVersion: CONTENT_VERSION, appVersion: APP_VERSION, savedAt: 0 }, state: steamy };
    expect(migrateToCurrent(structuredClone(portable)).save.state).toEqual(steamy);
  });
});
