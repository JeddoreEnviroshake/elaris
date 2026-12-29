import { describe, expect, it } from 'vitest';
import { OVERBURDENED_SPEED_PX_PER_S } from '../../src/config/platform';
import { bagWeightHundredths, effectiveBagCapacityHundredths } from '../../src/simulation/bagWeight';
import { BOND_LEVEL_XP } from '../../src/content/companionAbilities';
import { footSpeed, movementSpeed } from '../../src/simulation/characterProgression';
import { activeMount, MOUNT_TOP_SPEED_PX_PER_S, mountSpeed } from '../../src/simulation/mounts';
import { createInitialState, type GameState, type SpeciesId } from '../../src/simulation/state';

function follow(state: GameState, speciesId: SpeciesId, bondXp = 0): void {
  state.ownedCreatures.push({
    id: `creature-${speciesId}`, speciesId, name: speciesId, role: 'follow', assignment: null,
    worksiteId: null, nextWorkTick: 0, bondXp, selectedBattleAbilityId: 'glade-stag-forward',
  });
}
const MAX_BOND = BOND_LEVEL_XP.at(-1)!;

describe('mount speed', () => {
  it('starts at a set speed whatever the rider\'s Speed points', () => {
    const state = createInitialState(1);
    follow(state, 'glade-stag');
    expect(movementSpeed(state)).toBe(160);
    expect(movementSpeed(state, true)).toBe(240);
    state.player.attributes.speed = 30;
    expect(movementSpeed(state)).toBe(160);
    expect(footSpeed(state)).toBe(state.gameBalance.characterDefaults.walkSpeed + 300);
  });

  it('grows with the bond and never passes the top speed', () => {
    for (const species of ['glade-stag', 'bulwark-boar'] as const) {
      const state = createInitialState(1);
      follow(state, species, MAX_BOND);
      expect(mountSpeed(state.ownedCreatures[0]!)).toBe(mountSpeed({ speciesId: species, bondXp: 0 }) + 40);
      expect(movementSpeed(state, true)).toBeLessThanOrEqual(MOUNT_TOP_SPEED_PX_PER_S);
      state.gameBalance.characterDefaults.sprintSpeedTenths = 50;
      expect(movementSpeed(state, true)).toBe(MOUNT_TOP_SPEED_PX_PER_S);
    }
  });

  it('rides the fastest mount, and other followers change nothing', () => {
    const state = createInitialState(1);
    follow(state, 'tuftle');
    expect(activeMount(state)).toBeNull();
    expect(movementSpeed(state)).toBe(footSpeed(state));
    follow(state, 'bulwark-boar');
    follow(state, 'glade-stag');
    expect(activeMount(state)?.speciesId).toBe('glade-stag');
  });

  it('does not carry the player in a boat', () => {
    const state = createInitialState(1);
    follow(state, 'glade-stag');
    state.player.traversalMode = 'boat';
    expect(movementSpeed(state)).toBe(footSpeed(state));
  });

  it('is still slowed by an overloaded bag', () => {
    const state = createInitialState(1);
    follow(state, 'glade-stag');
    const capacity = effectiveBagCapacityHundredths(state);
    while (bagWeightHundredths(state) <= capacity) state.inventory.stone += 1;
    expect(movementSpeed(state)).toBe(80);
    while (bagWeightHundredths(state) < capacity * 2) state.inventory.stone += 1;
    expect(movementSpeed(state, true)).toBe(OVERBURDENED_SPEED_PX_PER_S);
  });
});
