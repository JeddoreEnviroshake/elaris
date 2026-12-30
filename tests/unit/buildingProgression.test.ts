import { describe, expect, it } from 'vitest';
import { MATERIAL_SETS, materialSet } from '../../src/content/blueprintGates';
import { createOpeningChapter } from '../../src/content/onboarding';
import { enterWorldArea } from '../../src/simulation/areas';
import { claimAllBlueprintGrants, queueLevelBlueprints } from '../../src/simulation/blueprintGrants';
import { knowsBlueprint, learnBlueprint } from '../../src/simulation/blueprintKnowledge';
import { civicLayCost, civicProgress, layCivicPiece } from '../../src/simulation/civicBuild';
import { claimMaterialLesson, lessonQuote } from '../../src/simulation/materialLessons';
import { advanceFurnaces, collectFurnaceOutput, createFurnaceState, enqueueIronSmelt } from '../../src/simulation/processing';
import { currentAreaRaidWave, damageRaider } from '../../src/simulation/raids';
import { reconcileRestoration } from '../../src/simulation/restoration';
import { createInitialState, type GameState } from '../../src/simulation/state';
import { enclosedEnvironment } from './helpers/buildings';

/** Whole-progression cases from docs/building-materials-and-hollow-hunts.md. */

describe('building progression without a fight', () => {
  it('reaches every material set and the Furnace on free claims alone', () => {
    const state = createInitialState(77);
    state.onboarding = createOpeningChapter(state.seed, true);
    for (let level = 1; level <= 20; level += 1) {
      state.player.level = level;
      queueLevelBlueprints(state, level);
      for (const set of MATERIAL_SETS) {
        const { status, price } = lessonQuote(state, set.id);
        if (status === 'claim') {
          expect(price).toBe(0);
          expect(claimMaterialLesson(state, set.id).ok).toBe(true);
        }
        expect(set.parts.every((part) => knowsBlueprint(state, part)), `${set.id} at level ${level}`).toBe(level >= set.freeLevel);
      }
    }
    claimAllBlueprintGrants(state);
    expect(knowsBlueprint(state, 'furnace')).toBe(true);
    expect(state.inventory['scrap-iron'] + state.inventory.lens + state.inventory.clockwork).toBe(0);
    expect(state.raiders).toEqual([]);
  });
});

describe('an iron civic stage', () => {
  it('can be laid from a player’s own level 8 Furnace while the town forge is still a ruin', () => {
    const state = createInitialState(612);
    state.onboarding = createOpeningChapter(state.seed, true);
    state.player.level = 8;
    reconcileRestoration(state);
    state.buildings = enclosedEnvironment(10, 10, 3, 3, 'indoor');
    state.buildings.push({ id: 'home-furnace', definitionId: 'furnace', tileX: 10, tileY: 10, furnace: createFurnaceState() });
    learnBlueprint(state, 'furnace');

    // The forge itself is the building whose roof needs iron.
    const total = civicProgress(state, 'weaponsmith').total;
    state.civic.lays.weaponsmith = total - 1;
    const stage = civicProgress(state, 'weaponsmith').nextStage!;
    expect(stage.material).toBe('iron-ingot');
    const need = civicLayCost(stage).amount;
    state.inventory.cornerstone = civicLayCost(stage).cornerstones;
    expect(layCivicPiece(state, 'weaponsmith').ok).toBe(false);

    state.inventory['iron-ore'] = need * 2; state.inventory.wood = need;
    for (let guard = 0; state.inventory['iron-ingot'] < need && guard < need; guard += 1) {
      expect(enqueueIronSmelt(state, 'home-furnace', Math.min(4, need - state.inventory['iron-ingot']))).toMatchObject({ ok: true });
      advanceFurnaces(state, 60 * 60_000);
      expect(collectFurnaceOutput(state, 'home-furnace').ok).toBe(true);
    }
    expect(state.inventory['iron-ingot']).toBe(need);
    expect(layCivicPiece(state, 'weaponsmith')).toMatchObject({ ok: true });
    expect(civicProgress(state, 'weaponsmith').complete).toBe(true);
  });
});

describe('the first raid', () => {
  it('sends the same roster whatever was learned, hunted or left standing, at equal rating', () => {
    const base = (): GameState => {
      const state = createInitialState(4242);
      state.onboarding = createOpeningChapter(state.seed, true);
      state.player.level = 8;
      enterWorldArea(state, 1, 0);
      state.buildings = enclosedEnvironment(10, 10, 3, 3, 'indoor');
      return state;
    };
    const plain = currentAreaRaidWave(base(), 1);
    expect(plain.length).toBeGreaterThan(0);

    const learned = base();
    for (const set of MATERIAL_SETS) for (const part of materialSet(set.id).parts) learnBlueprint(learned, part);
    learned.inventory['scrap-iron'] = 20; learned.inventory.clockwork = 20;
    expect(currentAreaRaidWave(learned, 1)).toEqual(plain);

    const hunted = base();
    hunted.raiders = [{ id: 'guard', kindId: 'scavenger', x: 800, y: 800, hp: 5, maxHp: 5, level: 1, targetBuildingId: null,
      nextAttackTick: 0, roaming: true, homeX: 800, homeY: 800, siteId: '1,0:site-1', encounter: 'regional' }];
    damageRaider(hunted, hunted.raiders[0]!, 100);
    expect(hunted.raiders).toEqual([]);
    expect(currentAreaRaidWave(hunted, 1)).toEqual(plain);
  });
});
