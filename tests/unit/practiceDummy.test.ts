import { describe, expect, it } from 'vitest';
import { TILE_SIZE } from '../../src/config/platform';
import { createDefaultGameBalance } from '../../src/config/balance';
import { SPELL_MASTERY } from '../../src/content/spellPaths';
import { blueprintsGrantedAtLevel } from '../../src/content/blueprintGates';
import { PracticeReadout, PRACTICE_SESSION_GAP_MS } from '../../src/presentation/practiceReadout';
import { validateGameBalance } from '../../src/simulation/admin';
import { castSelectedMagic } from '../../src/simulation/magicAbilities';
import { boltBalance, unlockMagic } from '../../src/simulation/magicStatus';
import { advancePlayerArrows, playerArrows, takePlayerArrowHits } from '../../src/simulation/playerArrows';
import { practiceDummies } from '../../src/simulation/practiceDummies';
import { advanceSpellField, takeSpellHits } from '../../src/simulation/spellAreas';
import { recordSpellUse } from '../../src/simulation/spellMastery';
import { learnModifier, slotModifier } from '../../src/simulation/spellModifierSlots';
import { hasSpellStatus } from '../../src/simulation/spellStatus';
import { createInitialState, type GameState } from '../../src/simulation/state';

const aim = { x: 1, y: 0 };

function world(): GameState {
  const state = createInitialState(91);
  state.player.x = 600; state.player.y = 600; state.player.mana = 60; state.player.maxMana = 60;
  state.wildCreatures = []; state.raiders = []; state.resourceNodes = []; state.buildings = [];
  return state;
}

/** A built Practice Dummy whose centre is `dx` tiles ahead of the player and `dy` to the side. */
function dummy(state: GameState, id: string, dx: number, dy = 0): string {
  state.buildings.push({ id, definitionId: 'practice-dummy',
    tileX: Math.floor(600 / TILE_SIZE) + dx, tileY: Math.floor(600 / TILE_SIZE) + dy });
  return `building:${id}`;
}

function equip(state: GameState, spell: keyof typeof SPELL_MASTERY, ...modifiers: Parameters<typeof learnModifier>[1][]): void {
  unlockMagic(state, spell);
  recordSpellUse(state, spell, SPELL_MASTERY[spell].rankUses[1]);
  for (const modifier of modifiers) { learnModifier(state, modifier); expect(slotModifier(state, spell, modifier).ok).toBe(true); }
  state.selectedMagic = spell;
}

function fly(state: GameState, ticks = 40): void {
  for (let i = 0; i < ticks; i++) { state.tick += 1; advancePlayerArrows(state); advanceSpellField(state); }
}

describe('practice dummies', () => {
  it('stand in a standing arena, two training posts, and arrive as a blueprint with the first weapons', () => {
    const state = createInitialState(91);
    expect(practiceDummies(state).filter(entry => entry.id.startsWith('arena:'))).toHaveLength(2);
    expect(blueprintsGrantedAtLevel(4)).toContain('practice-dummy');
  });

  it('take a modified Bolt, show the hit and its statuses, and never count toward the rank', () => {
    const state = world();
    equip(state, 'lightning', 'storm', 'stun');
    const id = dummy(state, 'd', 2);
    const uses = state.spellMastery.lightning!.uses;
    expect(castSelectedMagic(state, aim).ok).toBe(true);
    fly(state, 20);
    const hits = takePlayerArrowHits(state).filter(hit => hit.kind === 'dummy');
    expect(hits).toHaveLength(1);
    expect(hits[0]!.damage).toBeGreaterThan(0);
    expect(hits[0]!.killed).toBe(false);
    expect(hasSpellStatus(state, 'dummy', id, 'stun')).toBe(true);
    expect(hasSpellStatus(state, 'dummy', id, 'shock')).toBe(true);
    expect(state.spellMastery.lightning!.uses).toBe(uses);
    expect(practiceDummies(state).some(entry => entry.id === id)).toBe(true);
  });

  it('take area spells and Chain jumps between them, but Knockback never moves them', () => {
    const state = world();
    equip(state, 'flame-nova', 'knockback', 'stun');
    const near = dummy(state, 'near', 1);
    const side = dummy(state, 'side', 0, 1);
    dummy(state, 'far', 8);
    expect(castSelectedMagic(state, aim).ok).toBe(true);
    const hits = takeSpellHits(state).filter(hit => hit.kind === 'dummy');
    expect(new Set(hits.map(hit => hit.id))).toEqual(new Set([near, side]));
    expect(hasSpellStatus(state, 'dummy', near, 'shove')).toBe(false);
    expect(hasSpellStatus(state, 'dummy', near, 'stun')).toBe(true);
    expect(state.spellMastery['flame-nova']!.uses).toBe(SPELL_MASTERY['flame-nova'].rankUses[1]);

    const chained = world();
    equip(chained, 'lightning', 'chain');
    const first = dummy(chained, 'first', 2);
    const second = dummy(chained, 'second', 2, 2);
    expect(castSelectedMagic(chained, aim).ok).toBe(true);
    fly(chained, 20);
    expect(new Set([...takePlayerArrowHits(chained), ...takeSpellHits(chained)].filter(hit => hit.kind === 'dummy').map(hit => hit.id)))
      .toEqual(new Set([first, second]));
  });
});

describe('modifier numbers in Admin → Global Values', () => {
  it('a retuned Fork casts more Bolts and asks the retuned MP', () => {
    const state = world();
    equip(state, 'lightning', 'fork');
    state.gameBalance.modifiers.fork.count = 5;
    state.gameBalance.modifiers.fork.manaBps = 10_000;
    expect(castSelectedMagic(state, aim).ok).toBe(true);
    expect(playerArrows(state)).toHaveLength(5);
    expect(state.player.mana).toBe(60 - boltBalance(state).manaCost * 2);
  });

  it('refuses numbers a modifier cannot act on', () => {
    const balance = createDefaultGameBalance();
    expect(validateGameBalance(balance)).toBeNull();
    balance.modifiers.chain.hops = 0;
    expect(validateGameBalance(balance)).toContain('Chain');
    balance.modifiers.chain.hops = 3;
    balance.modifiers.burst.damageBps = -1;
    expect(validateGameBalance(balance)).toContain('Burst');
  });
});

describe('practice readout', () => {
  it('sums one burst of practice and starts fresh after a pause', () => {
    const readout = new PracticeReadout();
    expect(readout.record(0, [], () => [])).toBeNull();
    readout.record(0, [{ id: 'a', damage: 4 }], () => ['stun']);
    const line = readout.record(2_000, [{ id: 'a', damage: 4 }, { id: 'b', damage: 2 }], () => ['shock']);
    expect(line).toBe('Practice · 3 hits on 2 dummies · 10 damage · 5 per second · stunned, shocked');
    expect(readout.record(2_000 + PRACTICE_SESSION_GAP_MS + 1, [{ id: 'a', damage: 1 }], () => []))
      .toBe('Practice · 1 hit · 1 damage · 1 per second');
  });
});
