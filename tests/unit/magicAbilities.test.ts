import { describe, expect, it } from 'vitest';
import { createInitialState } from '../../src/simulation/state';
import { creatureDefinition } from '../../src/content/creatures';
import { castSelectedMagic } from '../../src/simulation/magicAbilities';
import { advanceMagic, isLevitating, magicShieldActive, selectMagicSlot, selectedMagic } from '../../src/simulation/magicStatus';
import { advancePlayerArrows, playerArrows } from '../../src/simulation/playerArrows';
import { newWildCreature } from '../../src/simulation/worldGeneration';
import { advanceWildCreatures } from '../../src/simulation/creatureCombat';
import { beginPlayerDefeat } from '../../src/simulation/survivalCycle';
import { migrateToCurrent } from '../../src/persistence/migrations';
import { APP_VERSION, CONTENT_VERSION, SAVE_SCHEMA_VERSION, WORLD_GEN_VERSION } from '../../src/config/versions';
import { Hotbar } from '../../src/ui/hotbar';

const aim = { x: 1, y: 0 };
function world() {
  const state = createInitialState(77);
  state.player.x = 600; state.player.y = 600; state.player.mana = 20; state.player.maxMana = 20;
  state.wildCreatures = []; state.raiders = []; state.resourceNodes = []; state.buildings = [];
  // These mechanics tests assume every rune has been earned at the temples.
  state.unlockedMagic = ['lightning', 'levitation', 'fireball', 'shield'];
  return state;
}
function portable(state: ReturnType<typeof world>, version = SAVE_SCHEMA_VERSION) {
  return { meta: { saveVersion: version, worldGenVersion: WORLD_GEN_VERSION, contentVersion: CONTENT_VERSION, appVersion: APP_VERSION, savedAt: 0 }, state };
}

describe('selectable magic', () => {
  it('defaults existing players to lightning', () => {
    const state = world();
    expect(selectedMagic(state)).toBe('lightning');
    expect(castSelectedMagic(state, aim).ok).toBe(true);
    expect(playerArrows(state)[0]?.kind).toBe('lightning');
  });
  it('snapshots all current MP, deals twice that to an enemy, and consumes it once', () => {
    const state = world(); state.selectedMagic = 'fireball';
    state.raiders.push({ id: 'target', kindId: 'drifter', x: 648, y: 600, hp: 100, maxHp: 100, level: 1, targetBuildingId: null, nextAttackTick: 0 });
    expect(castSelectedMagic(state, aim).ok).toBe(true);
    expect(state.player.mana).toBe(0);
    state.player.mana = 3;
    expect(castSelectedMagic(state, aim).ok).toBe(false);
    for (let i = 0; i < 60; i++) { state.tick++; advancePlayerArrows(state); }
    expect(state.raiders[0]!.hp).toBe(60);
    expect(state.player.mana).toBe(3);
  });
  it('does not spend MP on an invalid fireball direction', () => {
    const state = world(); state.selectedMagic = 'fireball';
    expect(castSelectedMagic(state, { x: 0, y: 0 }).ok).toBe(false);
    expect(state.player.mana).toBe(20);
  });
  it('levitates for exactly one second on 5 MP, then lands', () => {
    const state = world(); state.selectedMagic = 'levitation'; state.player.mana = 5;
    expect(castSelectedMagic(state, aim).ok).toBe(true);
    expect(isLevitating(state)).toBe(true);
    for (let tick = 1; tick <= 60; tick++) { state.tick = tick; advanceMagic(state); }
    expect(state.player.mana).toBe(0);
    expect(isLevitating(state)).toBe(false);
  });
  it('can land manually without MP and without waiting for the cast cooldown', () => {
    const state = world(); state.selectedMagic = 'levitation'; state.player.mana = 1;
    castSelectedMagic(state, aim);
    expect(castSelectedMagic(state, aim).ok).toBe(true);
    expect(isLevitating(state)).toBe(false);
    state.tick = 12; advanceMagic(state);
    expect(state.player.mana).toBe(0);
  });
  it('shield costs 10 MP and blocks contact damage until tick 300', () => {
    const state = world(); state.selectedMagic = 'shield';
    const creature = newWildCreature('attacker', 'snarlfox', 600, 600); state.wildCreatures = [creature];
    expect(castSelectedMagic(state, aim).ok).toBe(true);
    expect(state.player.mana).toBe(10);
    expect(magicShieldActive(state)).toBe(true);
    const hp = state.player.hp;
    for (let tick = 1; tick < 300; tick++) { state.tick = tick; advanceWildCreatures(state); }
    expect(state.player.hp).toBe(hp);
    // The player stands still, so the first attack to land after the shield ends hurts.
    for (let tick = 300; tick < 300 + creatureDefinition('snarlfox').encounter.attackIntervalTicks; tick++) { state.tick = tick; advanceWildCreatures(state); }
    expect(magicShieldActive(state)).toBe(false);
    expect(state.player.hp).toBeLessThan(hp);
  });
  it('does not charge for recasting an active shield or insufficient mana', () => {
    const state = world(); state.selectedMagic = 'shield'; state.player.mana = 9;
    expect(castSelectedMagic(state, aim).ok).toBe(false);
    state.player.mana = 20; castSelectedMagic(state, aim); state.tick = 60;
    expect(castSelectedMagic(state, aim).ok).toBe(false);
    expect(state.player.mana).toBe(10);
  });
  it('clears active effects on defeat', () => {
    const state = world(); state.magicShieldUntilTick = 300; state.levitationPaidUntilTick = 12;
    beginPlayerDefeat(state);
    expect(isLevitating(state)).toBe(false); expect(magicShieldActive(state)).toBe(false);
  });
  it('round-trips selected runes, active effects and fireballs; migrates prior saves', () => {
    const state = world(); state.selectedMagic = 'fireball'; state.magicShieldUntilTick = 300;
    castSelectedMagic(state, aim);
    expect(migrateToCurrent(portable(state)).save.state).toEqual(state);
    const old = world();
    expect(selectedMagic(migrateToCurrent(portable(old, 102)).save.state)).toBe('lightning');
    state.magicShieldUntilTick = -1;
    expect(() => migrateToCurrent(portable(state))).toThrow();
  });
  it('selects runes without spending MP or replacing the equipped tool', () => {
    const state = world();
    state.magicSlots = [{ spell: 'lightning', runes: [] }, { spell: 'levitation', runes: [] }, { spell: 'fireball', runes: [] }, { spell: 'shield', runes: [] }];
    const hotbar = new Hotbar(document.body, state, {
      onEquipTool: () => {}, onEquipBareHands: () => {},
      onSelectMagic: slot => { selectMagicSlot(state, slot); },
    });
    const rune = document.querySelector<HTMLButtonElement>('[data-magic-rune="fireball"]')!;
    rune.click();
    expect(selectedMagic(state)).toBe('fireball'); expect(state.player.mana).toBe(20);
    expect(rune.getAttribute('aria-pressed')).toBe('true');
    hotbar.destroy();
  });
});
