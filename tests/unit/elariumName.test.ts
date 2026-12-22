import { describe, expect, it } from 'vitest';
import { addGroundDrop, collectNearestGroundDrop, dropResourceStack, splitResourceStack } from '../../src/simulation/gameplayCommands';
import { deathCacheView } from '../../src/simulation/deathCache';
import { reconcileResourceStacks } from '../../src/simulation/inventoryStacks';
import { createInitialState } from '../../src/simulation/state';
import { beginPlayerDefeat } from '../../src/simulation/survivalCycle';
import { costText, stockedCostText } from '../../src/ui/costs';

/** `cornerstone` is only the save id; players must always read "Elarium". */
describe('Elarium is never shown as its save id', () => {
  function carrying(amount: number) {
    const state = createInitialState(7);
    state.inventory.cornerstone = amount;
    reconcileResourceStacks(state, 'cornerstone');
    return state;
  }

  it('names it in costs and leaves other materials as they were', () => {
    const cost = { 'iron-ore': 3, cornerstone: 1 };
    expect(costText(cost)).toBe('3 iron-ore + 1 Elarium');
    expect(stockedCostText(carrying(2), cost)).toContain('2/1 Elarium');
  });

  it('names it when split, dropped and picked up', () => {
    const state = carrying(3);
    expect(splitResourceStack(state, 'cornerstone', 0, 1).message).toBe('Split 1 Elarium into a new stack');
    expect(dropResourceStack(state, 'cornerstone', 0).message).toMatch(/^Dropped \d Elarium$/);
    const fresh = carrying(0);
    addGroundDrop(fresh, 'cornerstone', 2, fresh.player.x, fresh.player.y);
    expect(collectNearestGroundDrop(fresh).message).toBe('Picked up 2 Elarium');
  });

  it('names it in the bag dropped on death', () => {
    const state = carrying(2);
    beginPlayerDefeat(state);
    const labels = deathCacheView(state)!.items.map((item) => item.label);
    expect(labels).toContain('Elarium');
    expect(labels).not.toContain('cornerstone');
  });
});
