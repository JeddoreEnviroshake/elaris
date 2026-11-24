import { describe, expect, it } from 'vitest';
import { TICKS_PER_SECOND } from '../../src/config/balance';
import { CONTENT_VERSION, SAVE_SCHEMA_VERSION, WORLD_GEN_VERSION } from '../../src/config/versions';
import { KAEL_TRIALS, KAEL_UNLEARN_BASE_COST } from '../../src/content/townServices';
import { migrateToCurrent, SaveValidationError } from '../../src/persistence/migrations';
import { civicDay } from '../../src/simulation/civicBuild';
import { useHotbarItem } from '../../src/simulation/hotbarItems';
import { createInitialState, type GameState } from '../../src/simulation/state';
import {
  acceptTrial, buyArmour, buySmithTool, buyTownStock, drinkPotion, drillCompanion, kaelTrialProgress, recordTrialRaiderKill,
  reportTrial, sellToolToSmith, smithBuybackPrice, smithToolPrice, unlearnAttribute,
} from '../../src/simulation/townServices';

function rich(seed = 812): GameState { const state = createInitialState(seed); state.coins = 5_000; return state; }
function portable(state: GameState) {
  return { meta: { saveVersion: SAVE_SCHEMA_VERSION, contentVersion: CONTENT_VERSION, worldGenVersion: WORLD_GEN_VERSION, appVersion: 'test', savedAt: 1 }, state };
}
function nextDay(state: GameState): void {
  const day = civicDay(state);
  while (civicDay(state) === day) state.tick += TICKS_PER_SECOND * 30;
}

describe('resident counters after the rework', () => {
  it('sells each potion only at its counter and drinks it with a shared cooldown', () => {
    const state = rich();
    expect(buyTownStock(state, 'church', 'minor-health-potion', 1).ok).toBe(false);
    expect(buyTownStock(state, 'armoury', 'minor-health-potion', 2).ok).toBe(true);
    expect(state.coins).toBe(5_000 - 80);
    expect(buyTownStock(state, 'magic-shop', 'minor-mana-potion', 1).ok).toBe(true);
    expect(drinkPotion(state, 'minor-health-potion').ok).toBe(false); // already full
    state.player.hp = 10;
    const drunk = drinkPotion(state, 'minor-health-potion');
    expect(drunk.ok).toBe(true); expect(state.player.hp).toBe(10 + Math.floor(state.player.maxHp * 0.35));
    state.player.mana = 0;
    expect(drinkPotion(state, 'minor-mana-potion').message).toMatch(/Potions ready in/);
    state.tick += 15 * TICKS_PER_SECOND;
    // From the hotbar, like any other usable item.
    expect(useHotbarItem(state, 'minor-mana-potion', { dirX: 0, dirY: 1, lockedCreatureId: null }).ok).toBe(true);
    expect(state.inventory['minor-mana-potion']).toBe(0);
  });

  it('sells Tavi’s basics and Orin’s snares at the restock markup', () => {
    const state = rich();
    expect(buyTownStock(state, 'market', 'stone', 10).ok).toBe(true);
    expect(state.inventory.stone).toBe(10); expect(state.coins).toBe(5_000 - 60);
    expect(buyTownStock(state, 'farm', 'reinforced-snare', 1).ok).toBe(true);
    expect(buyTownStock(state, 'farm', 'wood', 1).ok).toBe(false);
  });

  it('lets Mara sell and buy back wooden and stone tools only', () => {
    const state = rich();
    expect(buySmithTool(state, 'iron-axe').ok).toBe(false);
    expect(buySmithTool(state, 'stone-pick').ok).toBe(true);
    expect(state.coins).toBe(5_000 - smithToolPrice(state, 'stone-pick'));
    const bought = state.tools.at(-1)!;
    const price = smithBuybackPrice(state, bought.instanceId)!;
    expect(price).toBeGreaterThan(0); expect(price).toBeLessThan(smithToolPrice(state, 'stone-pick'));
    const coins = state.coins;
    expect(sellToolToSmith(state, bought.instanceId).ok).toBe(true);
    expect(state.coins).toBe(coins + price);
    expect(state.tools.some(tool => tool.instanceId === bought.instanceId)).toBe(false);
  });

  it('sells Garrick’s common armour into the bag', () => {
    const state = rich();
    expect(buyArmour(state, 'raider-breastplate').ok).toBe(false); // uncommon: Ironwatch
    expect(buyArmour(state, 'scout-boots').ok).toBe(true);
    expect(state.equipment.some(item => item.definitionId === 'scout-boots')).toBe(true);
  });
});

describe('Kael', () => {
  it('drills a following companion for bond XP at a climbing price', () => {
    const state = rich();
    expect(drillCompanion(state).ok).toBe(false);
    state.ownedCreatures.push({ ...structuredClone(state.ownedCreatures[0] ?? {}),
      id: 'pal', speciesId: 'tuftle', name: 'Pal', role: 'follow', bondXp: 0 } as GameState['ownedCreatures'][number]);
    state.battleCompanionId = 'pal';
    expect(drillCompanion(state).ok).toBe(true);
    expect(state.ownedCreatures.find(creature => creature.id === 'pal')!.bondXp).toBe(3);
    expect(state.coins).toBe(5_000 - 60);
  });

  it('unlearns a point into the unspent pool, never below one', () => {
    const state = rich();
    state.player.attributes.strength = 3;
    const points = state.player.attributePoints;
    expect(unlearnAttribute(state, 'strength').ok).toBe(true);
    expect(state.player.attributes.strength).toBe(2); expect(state.player.attributePoints).toBe(points + 1);
    expect(state.coins).toBe(5_000 - KAEL_UNLEARN_BASE_COST);
    expect(unlearnAttribute(state, 'strength').ok).toBe(true);
    expect(unlearnAttribute(state, 'strength').ok).toBe(false);
    expect(state.coins).toBe(5_000 - KAEL_UNLEARN_BASE_COST * 3);
  });

  it('runs a trial: accept, count raider defeats, report once, Cornerstone once a day', () => {
    const state = rich();
    const novice = KAEL_TRIALS[0]!;
    expect(acceptTrial(state, 3).ok).toBe(false); // level gate
    expect(acceptTrial(state, 1).ok).toBe(true);
    expect(acceptTrial(state, 1).ok).toBe(false);
    for (let kill = 0; kill < novice.raiders - 1; kill++) recordTrialRaiderKill(state);
    expect(reportTrial(state).ok).toBe(false);
    recordTrialRaiderKill(state);
    expect(kaelTrialProgress(state)?.done).toBe(true);
    const coins = state.coins;
    expect(reportTrial(state).ok).toBe(true);
    expect(state.coins).toBe(coins + novice.reward); expect(state.inventory.cornerstone).toBe(1);
    // A second win the same day pays coins but no second Cornerstone.
    expect(acceptTrial(state, 1).ok).toBe(true);
    for (let kill = 0; kill < novice.raiders; kill++) recordTrialRaiderKill(state);
    expect(reportTrial(state).ok).toBe(true); expect(state.inventory.cornerstone).toBe(1);
    // An unfinished trial expires after its days.
    expect(acceptTrial(state, 1).ok).toBe(true);
    for (let day = 0; day < 3; day++) nextDay(state);
    expect(kaelTrialProgress(state)?.expired).toBe(true);
    expect(reportTrial(state).ok).toBe(false); expect(state.townServices.trial).toBeNull();
  });

  it('round-trips and validates its records in a save', () => {
    const state = rich();
    acceptTrial(state, 1); recordTrialRaiderKill(state);
    const loaded = migrateToCurrent(JSON.parse(JSON.stringify(portable(state)))).save.state;
    expect(loaded.townServices).toEqual(state.townServices);
    const corrupt = structuredClone(state); corrupt.townServices.trial!.baseline = 99;
    expect(() => migrateToCurrent(JSON.parse(JSON.stringify(portable(corrupt))))).toThrow(SaveValidationError);
  });
});
