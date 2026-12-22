import { describe, expect, it } from 'vitest';
import { TILE_SIZE } from '../../src/config/platform';
import { CONTENT_VERSION, SAVE_SCHEMA_VERSION, WORLD_GEN_VERSION } from '../../src/config/versions';
import { createTutorialState } from '../../src/content/tutorial';
import { isWithinTownSafeZoneWorldPosition } from '../../src/content/townDefences';
import { migrateToCurrent, SaveValidationError } from '../../src/persistence/migrations';
import { ELARIS_PUBLIC_STORAGE_ID, ELARIS_PUBLIC_STORAGE_TILE, elarisPublicStorage } from '../../src/simulation/elarisStorage';
import {
  damageResourceNode, depositResourceStackInFieldCache, withdrawResourceStackFromFieldCache,
} from '../../src/simulation/gameplayCommands';
import { reconcileResourceStacks } from '../../src/simulation/inventoryStacks';
import { storageBoxContents } from '../../src/simulation/storageBox';
import { createInitialState } from '../../src/simulation/state';
import { isTownPositionBlocked } from '../../src/simulation/town';
import { TUTORIAL_TREE_RESPAWN_TICKS } from '../../src/simulation/tutorial';
import { compassTargets } from '../../src/presentation/siteViews';
import { setTutorialBeat } from '../../src/simulation/tutorial';
import { TUTORIAL_BEATS } from '../../src/content/tutorial';

function envelope(state: unknown, version = SAVE_SCHEMA_VERSION) {
  return { meta: { saveVersion: version, contentVersion: CONTENT_VERSION, worldGenVersion: WORLD_GEN_VERSION, appVersion: 'test', savedAt: 1 }, state };
}

describe('the Elaris public Storage Box', () => {
  it('stands on open ground inside the walls, in front of the Market', () => {
    const state = createInitialState(1);
    const x = (ELARIS_PUBLIC_STORAGE_TILE.tileX + 0.5) * TILE_SIZE;
    const y = (ELARIS_PUBLIC_STORAGE_TILE.tileY + 0.5) * TILE_SIZE;
    expect(isTownPositionBlocked(state, x, y)).toBe(false);
    expect(isWithinTownSafeZoneWorldPosition(x, y)).toBe(true);
  });

  it('keeps each player\u2019s items in their own save, never in the shared building list', () => {
    const state = createInitialState(1);
    expect(state.publicStorage.id).toBe(ELARIS_PUBLIC_STORAGE_ID);
    expect(state.buildings.some((building) => building.id === ELARIS_PUBLIC_STORAGE_ID)).toBe(false);
    state.inventory.wood = 5;
    reconcileResourceStacks(state, 'wood');
    expect(depositResourceStackInFieldCache(state, 'wood', 0, ELARIS_PUBLIC_STORAGE_ID).ok).toBe(true);
    expect(state.inventory.wood).toBe(0);
    expect(storageBoxContents(state.publicStorage).inventory.wood).toBe(5);
    expect(withdrawResourceStackFromFieldCache(state, 'wood', 0, ELARIS_PUBLIC_STORAGE_ID).ok).toBe(true);
    expect(state.inventory.wood).toBe(5);
  });

  it('can only be reached in Elaris', () => {
    const state = createInitialState(1);
    state.currentArea = { ...state.currentArea, key: '1,0' };
    expect(elarisPublicStorage(state)).toBeNull();
    state.inventory.wood = 5;
    reconcileResourceStacks(state, 'wood');
    expect(depositResourceStackInFieldCache(state, 'wood', 0, ELARIS_PUBLIC_STORAGE_ID).ok).toBe(false);
  });

  it('saves its contents and refuses a box holding blueprints', () => {
    const state = createInitialState(1);
    state.inventory.wood = 5;
    reconcileResourceStacks(state, 'wood');
    depositResourceStackInFieldCache(state, 'wood', 0, ELARIS_PUBLIC_STORAGE_ID);
    const saved = migrateToCurrent(JSON.parse(JSON.stringify(envelope(state)))).save.state;
    expect(storageBoxContents(saved.publicStorage).inventory.wood).toBe(5);
    const broken = JSON.parse(JSON.stringify(envelope(state)));
    broken.state.publicStorage.storedBlueprints = [{ instanceId: 'x', itemId: 'furnace' }];
    expect(() => migrateToCurrent(broken)).toThrow(SaveValidationError);
  });

  it('gives every older character an empty one', () => {
    const raw = JSON.parse(JSON.stringify(envelope(createInitialState(1), 159)));
    delete raw.state.publicStorage;
    const { save } = migrateToCurrent(raw);
    expect(save.state.publicStorage.id).toBe(ELARIS_PUBLIC_STORAGE_ID);
    expect(storageBoxContents(save.state.publicStorage).inventory.wood).toBe(0);
  });
});

describe('tutorial wood and bag lesson', () => {
  it('regrows a felled tree in seconds while the tutorial runs, normally otherwise', () => {
    const state = createInitialState(1);
    state.onboarding.tutorial = createTutorialState();
    const tree = state.resourceNodes.find((node) => node.kind === 'tree')!;
    damageResourceNode(state, tree, tree.maxHp);
    expect(tree.respawnAtTick).toBe(state.tick + TUTORIAL_TREE_RESPAWN_TICKS);
    const ordinary = createInitialState(1);
    const other = ordinary.resourceNodes.find((node) => node.kind === 'tree')!;
    damageResourceNode(ordinary, other, other.maxHp);
    expect(other.respawnAtTick).toBe(ordinary.tick + ordinary.gameBalance.objects.tree.respawnTicks);
  });

  it('marks the Storage Box and Tavi on the compass during the wood beat only', () => {
    const state = createInitialState(1);
    state.onboarding.tutorial = createTutorialState();
    const ids = () => compassTargets(state).map((target) => target.id);
    expect(ids()).not.toContain('tutorial-storage');
    setTutorialBeat(state, TUTORIAL_BEATS.findIndex((beat) => beat.id === 'gather-wood'));
    expect(ids()).toEqual(expect.arrayContaining(['tutorial-storage', 'tutorial-tavi']));
    setTutorialBeat(state, TUTORIAL_BEATS.findIndex((beat) => beat.id === 'axe-chop'));
    expect(ids()).not.toContain('tutorial-storage');
  });
});
