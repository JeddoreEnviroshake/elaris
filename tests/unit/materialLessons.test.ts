import { describe, expect, it } from 'vitest';
import { MATERIAL_SETS, materialSet, type MaterialSetId } from '../../src/content/blueprintGates';
import { claimAllBlueprintGrants, queueLevelBlueprints } from '../../src/simulation/blueprintGrants';
import { knowsBlueprint, learnBlueprint } from '../../src/simulation/blueprintKnowledge';
import {
  claimMaterialSet, learnMaterialLesson, lessonPrice, lessonQuote, lessonQuotesToShow,
} from '../../src/simulation/materialLessons';
import { createInitialState, type GameState } from '../../src/simulation/state';
import { enclosedEnvironment } from './helpers/buildings';

/** A character at `level`, standing beside their own Workbench, with a bag of salvage. */
function atBench(level: number, salvage: Partial<Record<'scrap-iron' | 'lens' | 'clockwork', number>> = {}): GameState {
  const state = createInitialState(321);
  state.player.level = level;
  state.buildings = enclosedEnvironment(10, 10, 3, 3, 'indoor');
  state.buildings.push({ id: 'bench', definitionId: 'workbench', tileX: 10, tileY: 11 });
  state.player.x = 11 * 16; state.player.y = 11.5 * 16;
  for (const [resource, amount] of Object.entries(salvage)) {
    state.inventory[resource as 'lens'] = amount;
    state.inventoryStacks[resource as 'lens'] = [amount];
  }
  return state;
}
const known = (state: GameState, id: MaterialSetId) => materialSet(id).parts.filter((part) => knowsBlueprint(state, part));

describe('Workbench material lessons', () => {
  it.each([
    ['wood', 4, 'scrap-iron', 4, 6],
    ['stone', 8, 'lens', 2, 12],
    ['metal', 14, 'clockwork', 2, 18],
  ] as const)('teaches the %s set at level %i for the authored price', (id, level, resource, price, free) => {
    const early = atBench(level - 1, { [resource]: price });
    expect(lessonQuote(early, id)).toMatchObject({ status: 'level', price });
    expect(learnMaterialLesson(early, id, price).ok).toBe(false);
    expect(early.inventory[resource]).toBe(price);

    const state = atBench(level, { [resource]: price + 1 });
    expect(lessonQuote(state, id)).toMatchObject({ status: 'ready', price, held: price + 1 });
    expect(learnMaterialLesson(state, id, price)).toMatchObject({ ok: true, critical: true });
    expect(state.inventory[resource]).toBe(1);
    expect(state.inventoryStacks[resource]).toEqual([1]);
    expect(known(state, id)).toEqual(materialSet(id).parts);
    // The second tap finds a finished set and spends nothing.
    expect(learnMaterialLesson(state, id, price).ok).toBe(false);
    expect(state.inventory[resource]).toBe(1);
    expect(materialSet(id).freeLevel).toBe(free);
  });

  it('charges a rounded-up share for what is missing', () => {
    expect([7, 6, 4, 2, 1].map((missing) => lessonPrice(materialSet('wood'), missing))).toEqual([4, 4, 3, 2, 1]);
    expect([8, 5, 4, 1].map((missing) => lessonPrice(materialSet('stone'), missing))).toEqual([2, 2, 1, 1]);
    const state = atBench(8, { lens: 1 });
    expect(lessonQuote(state, 'stone')).toMatchObject({ status: 'short', price: 2 });
    for (const part of ['stone-floor', 'stone-wall', 'stone-door', 'stone-ceiling'] as const) learnBlueprint(state, part);
    expect(lessonQuote(state, 'stone')).toMatchObject({ status: 'ready', price: 1 });
    expect(learnMaterialLesson(state, 'stone', 1).ok).toBe(true);
    expect(known(state, 'stone')).toHaveLength(8);
  });

  it('refuses a stale price, a short bag and a walk away from the bench without spending', () => {
    const state = atBench(4, { 'scrap-iron': 4 });
    learnBlueprint(state, 'wood-floor'); learnBlueprint(state, 'wood-wall'); learnBlueprint(state, 'wood-door');
    expect(learnMaterialLesson(state, 'wood', 4)).toMatchObject({ ok: false, message: 'The lesson now costs 3 Scrap Iron' });
    state.player.x += 60 * 16;
    expect(lessonQuote(state, 'wood').status).toBe('bench');
    expect(learnMaterialLesson(state, 'wood', 3)).toMatchObject({ ok: false, message: 'Stand at a Workbench to learn this' });
    state.player.x -= 60 * 16;
    state.inventory['scrap-iron'] = 2;
    expect(learnMaterialLesson(state, 'wood', 3)).toMatchObject({ ok: false, message: 'Need 1 more Scrap Iron' });
    expect(state.inventory['scrap-iron']).toBe(2);
    expect(known(state, 'wood')).toHaveLength(3);
  });

  it('puts the free reward first and never takes salvage for it', () => {
    const state = atBench(6, { 'scrap-iron': 9 });
    queueLevelBlueprints(state, 6);
    expect(lessonQuote(state, 'wood')).toMatchObject({ status: 'claim', price: 0 });
    expect(learnMaterialLesson(state, 'wood', 4).ok).toBe(false);
    const elsewhere = [...state.pendingBlueprintGrantIds].filter((id) => !materialSet('wood').parts.includes(id as never));
    // Claiming needs no Workbench.
    state.player.x += 60 * 16;
    expect(claimMaterialSet(state, 'wood')).toEqual(materialSet('wood').parts);
    expect(state.pendingBlueprintGrantIds).toEqual(elsewhere);
    expect(state.inventory['scrap-iron']).toBe(9);
    expect(lessonQuote(state, 'wood')).toMatchObject({ status: 'complete', price: 0 });
    expect(claimMaterialSet(state, 'wood')).toEqual([]);
  });

  it('claims nothing below the free level', () => {
    const state = atBench(5, { 'scrap-iron': 4 });
    expect(claimMaterialSet(state, 'wood')).toEqual([]);
    expect(known(state, 'wood')).toEqual([]);
  });

  it('drops only the matching claim when a part is learned another way', () => {
    const state = atBench(6);
    queueLevelBlueprints(state, 6); queueLevelBlueprints(state, 7);
    learnBlueprint(state, 'wood-wall');
    expect(state.pendingBlueprintGrantIds).not.toContain('wood-wall');
    expect(state.pendingBlueprintGrantIds).toContain('wood-floor');
    expect(state.pendingBlueprintGrantIds).toContain('bed');
    expect(claimAllBlueprintGrants(state)).not.toContain('wood-wall');
  });

  it('leaves carried papers in the bag', () => {
    const state = atBench(4, { 'scrap-iron': 4 });
    state.carriedBlueprints = [{ id: 'paper-1', itemId: 'wood-wall', bornInAreaKey: '0,0' }] as unknown as GameState['carriedBlueprints'];
    const before = structuredClone(state.carriedBlueprints);
    expect(learnMaterialLesson(state, 'wood', 4).ok).toBe(true);
    expect(state.carriedBlueprints).toEqual(before);
  });

  it('shows the next set, and a later one once its lesson opens or its salvage is held', () => {
    const shown = (state: GameState) => lessonQuotesToShow(state).map((quote) => quote.set.id);
    expect(shown(atBench(1))).toEqual(['wood']);
    expect(shown(atBench(4, { clockwork: 1 }))).toEqual(['wood', 'metal']);
    expect(shown(atBench(8))).toEqual(['wood', 'stone']);
    const done = atBench(20);
    for (const set of MATERIAL_SETS) claimMaterialSet(done, set.id);
    expect(shown(done)).toEqual([]);
  });
});
