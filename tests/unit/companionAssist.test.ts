import { describe, expect, it } from 'vitest';
import { createInitialState } from '../../src/simulation/state';
import {
  COMPANION_LUNGE_MAX_TILES,
  companionAssistTarget,
  companionLungePosition,
  companionLungeReach,
  detectCompanionAssist,
} from '../../src/presentation/companionAssist';

function withCompanion() {
  const state = createInitialState(42);
  const creature = { ...state.wildCreatures[0]!, id: 'pal', role: 'follow', name: 'Pal', bondXp: 0, nextBattleAbilityTick: 0 };
  state.ownedCreatures.push(creature as never);
  state.battleCompanionId = 'pal';
  return { state, creature: state.ownedCreatures.at(-1)! };
}

describe('battle companion assist presentation', () => {
  it('fires only when the ability cooldown advances, never on first sight', () => {
    const { state, creature } = withCompanion();
    const seen = new Map<string, number>();
    creature.nextBattleAbilityTick = 500;
    expect(detectCompanionAssist(state, seen)).toBeNull();
    expect(detectCompanionAssist(state, seen)).toBeNull();
    creature.nextBattleAbilityTick = 900;
    expect(detectCompanionAssist(state, seen)).toBe('pal');
    expect(detectCompanionAssist(state, seen)).toBeNull();
  });

  it('aims at the live enemy nearest the strike point', () => {
    const { state } = withCompanion();
    state.raiders = [];
    state.wildCreatures = [
      { ...state.wildCreatures[0]!, id: 'far', x: state.player.x + 200, y: state.player.y, hp: 5 },
      { ...state.wildCreatures[0]!, id: 'near', x: state.player.x + 40, y: state.player.y, hp: 5 },
    ];
    const target = companionAssistTarget(state, { x: state.player.x + 36, y: state.player.y, ageMs: 100 });
    expect(target).toEqual({ x: state.player.x + 40, y: state.player.y });
  });

  it('dashes out, holds through the strike, and returns to its slot', () => {
    expect(companionLungeReach(0)).toBe(0);
    expect(companionLungeReach(0.4)).toBe(1);
    expect(companionLungeReach(1)).toBeCloseTo(0);
    const slot = { x: 0, z: 0 }, target = { x: 4, z: 0 };
    const mid = companionLungePosition(slot, target, 0.4, 0.6);
    expect(mid.ranged).toBe(false);
    expect(mid.x).toBeGreaterThan(2);
    expect(mid.x).toBeLessThan(4);
    expect(companionLungePosition(slot, target, 1, 0.6).x).toBeCloseTo(0);
  });

  it('only hops toward a far target', () => {
    const far = companionLungePosition({ x: 0, z: 0 }, { x: COMPANION_LUNGE_MAX_TILES + 4, z: 0 }, 0.4, 0.6);
    expect(far.ranged).toBe(true);
    expect(far.x).toBeLessThanOrEqual(1.2);
  });
});
