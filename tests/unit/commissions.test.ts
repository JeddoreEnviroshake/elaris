import { describe, expect, it } from 'vitest';
import { TILE_SIZE } from '../../src/config/platform';
import { enterWorldArea } from '../../src/simulation/areas';
import {
  abandonCommission, acceptCommission, advanceCommissions, commissionOfferForSlot, commissionOffers,
  commissionRotation, isCommissionReady, maxCommissionRing, recordCommissionKill, recordCommissionSearch,
  reportCommission, standingTier, type CommissionBoard,
} from '../../src/simulation/commissions';
import { hashGameState } from '../../src/simulation/determinism';
import { areaRing, siteById, siteRestockIndex } from '../../src/simulation/sites';
import { createInitialState, type BuildingState, type GameState } from '../../src/simulation/state';

const TAVERN: CommissionBoard = { kind: 'tavern' };

function advanceRotation(state: GameState): void {
  const rotation = commissionRotation(state);
  while (commissionRotation(state) === rotation) state.tick += 600;
}

/** Puts a War Table of the given level under the player's feet. */
function withWarTable(state: GameState, level = 1): CommissionBoard {
  const table: BuildingState = {
    id: 'table-1', definitionId: 'war-table',
    tileX: Math.floor(state.player.x / TILE_SIZE), tileY: Math.floor(state.player.y / TILE_SIZE),
    ...(level > 1 ? { level } : {}),
  } as BuildingState;
  state.buildings.push(table);
  return { kind: 'war-table', buildingId: table.id };
}

describe('commission offers', () => {
  it('are stable for a seed and rotation and turn over with the next', () => {
    const state = createInitialState(4242);
    const first = JSON.stringify(commissionOffers(state));
    expect(JSON.stringify(commissionOffers(createInitialState(4242)))).toBe(first);
    expect(commissionOffers(state).map((offer) => offer.commission.type)).toEqual(['recover', 'cull', 'deliver']);
    advanceRotation(state);
    expect(JSON.stringify(commissionOffers(state))).not.toBe(first);
    expect(commissionOffers(state)[2]!.commission.type).toBe('survey');
  });

  it('only name areas within the ring the standing tier allows', () => {
    const state = createInitialState(99);
    for (let rotation = 0; rotation < 12; rotation += 1) {
      for (let slot = 0; slot < 3; slot += 1) {
        const offer = commissionOfferForSlot(state, slot, rotation);
        if (!offer || !offer.commission.areaKey) continue;
        expect(areaRing(offer.commission.areaKey)).toBeGreaterThanOrEqual(1);
        expect(areaRing(offer.commission.areaKey)).toBeLessThanOrEqual(maxCommissionRing(0));
        if (offer.commission.siteId) expect(siteById(state.seed, offer.commission.siteId)?.areaKey).toBe(offer.commission.areaKey);
      }
    }
    state.commissions.standing = 15;
    expect(standingTier(state.commissions.standing)).toBe(2);
    expect(maxCommissionRing(2)).toBe(3);
  });

  it('leave the board once taken, and stay gone after an abandon until the rotation turns', () => {
    const state = createInitialState(7);
    const key = commissionOffers(state)[1]!.key;
    expect(acceptCommission(state, key, TAVERN).ok).toBe(true);
    expect(commissionOffers(state).some((offer) => offer.key === key)).toBe(false);
    expect(abandonCommission(state, key).ok).toBe(true);
    expect(commissionOffers(state).some((offer) => offer.key === key)).toBe(false);
    advanceRotation(state);
    expect(commissionOffers(state)).toHaveLength(3);
  });
});

describe('board limits', () => {
  it('lets Bram hold one and a War Table hold one to three by level', () => {
    const state = createInitialState(11);
    const [a, b, c] = commissionOffers(state);
    expect(acceptCommission(state, a!.key, TAVERN).ok).toBe(true);
    expect(acceptCommission(state, b!.key, TAVERN).ok).toBe(false);
    const level1 = withWarTable(state, 1);
    expect(acceptCommission(state, b!.key, level1).ok).toBe(false);
    state.buildings[0]!.level = 3;
    expect(acceptCommission(state, b!.key, level1).ok).toBe(true);
    expect(acceptCommission(state, c!.key, level1).ok).toBe(true);
    expect(state.commissions.active).toHaveLength(3);
  });

  it('refuses a War Table the player is not standing at', () => {
    const state = createInitialState(12);
    const board = withWarTable(state);
    state.player.x += 20 * TILE_SIZE;
    expect(acceptCommission(state, commissionOffers(state)[0]!.key, board).ok).toBe(false);
  });
});

describe('completing commissions', () => {
  it('Cull counts raiders defeated in its area only', () => {
    const state = createInitialState(21);
    const offer = commissionOffers(state).find((candidate) => candidate.commission.type === 'cull')!;
    acceptCommission(state, offer.key, TAVERN);
    const commission = state.commissions.active[0]!;
    recordCommissionKill(state, '0,0');
    expect(commission.progress).toBe(0);
    for (let kill = 0; kill < commission.target + 3; kill += 1) recordCommissionKill(state, commission.areaKey);
    expect(commission.progress).toBe(commission.target);
    expect(isCommissionReady(state, commission)).toBe(true);
  });

  it('Recover hands over a satchel only from the named strongbox, and reporting consumes it', () => {
    const state = createInitialState(31);
    const offer = commissionOffers(state)[0]!;
    acceptCommission(state, offer.key, TAVERN);
    const commission = state.commissions.active[0]!;
    expect(recordCommissionSearch(state, commission.siteId!, false, 0, 0)).toBeNull();
    expect(recordCommissionSearch(state, 'nowhere:site-1', true, 0, 0)).toBeNull();
    expect(recordCommissionSearch(state, commission.siteId!, true, 0, 0)).toMatch(/Sealed Satchel/);
    expect(state.inventory['sealed-satchel']).toBe(1);
    // A second strongbox search does not hand over a second satchel.
    recordCommissionSearch(state, commission.siteId!, true, 0, 0);
    expect(state.inventory['sealed-satchel']).toBe(1);
    // Without the satchel in the bag it cannot be reported.
    state.inventory['sealed-satchel'] = 0;
    expect(reportCommission(state, commission.key, TAVERN).ok).toBe(false);
    state.inventory['sealed-satchel'] = 1;
    const coins = state.coins;
    const result = reportCommission(state, commission.key, TAVERN);
    expect(result.ok).toBe(true);
    expect(state.inventory['sealed-satchel']).toBe(0);
    expect(state.coins).toBe(coins + commission.rewardCoins);
    expect(state.commissions.standing).toBe(commission.rewardStanding);
    expect(state.commissions.active).toHaveLength(0);
  });

  it('Deliver takes exactly the asked amount, and pays exactly once', () => {
    const state = createInitialState(41);
    const offer = commissionOffers(state).find((candidate) => candidate.commission.type === 'deliver')!;
    acceptCommission(state, offer.key, TAVERN);
    const commission = state.commissions.active[0]!;
    const resource = commission.resource!;
    state.inventory[resource] = commission.target - 1;
    expect(reportCommission(state, commission.key, TAVERN).ok).toBe(false);
    state.inventory[resource] = commission.target + 2;
    expect(reportCommission(state, commission.key, TAVERN).ok).toBe(true);
    expect(state.inventory[resource]).toBe(2);
    expect(reportCommission(state, commission.key, TAVERN).ok).toBe(false);
    expect(state.commissions.completed).toBe(1);
  });

  it('Survey completes on reaching the site banner', () => {
    const state = createInitialState(51);
    advanceRotation(state);
    const offer = commissionOffers(state).find((candidate) => candidate.commission.type === 'survey')!;
    acceptCommission(state, offer.key, TAVERN);
    const commission = state.commissions.active[0]!;
    const site = siteById(state.seed, commission.siteId!)!;
    const [x, y] = commission.areaKey.split(',').map(Number);
    enterWorldArea(state, x!, y!);
    state.player.x = site.x + 10 * TILE_SIZE;
    state.player.y = site.y;
    expect(advanceCommissions(state)).toBe(false);
    state.player.x = site.x + TILE_SIZE;
    expect(advanceCommissions(state)).toBe(true);
    expect(isCommissionReady(state, commission)).toBe(true);
  });

  it('raises the standing tier at its thresholds', () => {
    expect([0, 4, 5, 14, 15, 30, 50, 99].map(standingTier)).toEqual([0, 0, 1, 1, 2, 3, 4, 4]);
  });
});

describe('commission state', () => {
  it('hashes deterministically with a commission active', async () => {
    const state = createInitialState(61);
    acceptCommission(state, commissionOffers(state)[1]!.key, TAVERN);
    const before = await hashGameState(state);
    expect(await hashGameState(structuredClone(state))).toBe(before);
    recordCommissionKill(state, state.commissions.active[0]!.areaKey);
    expect(await hashGameState(state)).not.toBe(before);
  });

  it('migrates a version 118 save to an empty commission record', async () => {
    const { migrateToCurrent } = await import('../../src/persistence/migrations');
    const state = structuredClone(createInitialState(81)) as unknown as Record<string, unknown>;
    delete state['commissions'];
    const migrated = migrateToCurrent({
      meta: { saveVersion: 118, worldGenVersion: 16, contentVersion: 90, appVersion: 'test', savedAt: 1 },
      state,
    }).save;
    expect(migrated.state.commissions).toEqual({ standing: 0, rotationIndex: 0, resolvedOfferKeys: [], active: [], completed: 0 });
  });

  it('passes save validation with commissions accepted', async () => {
    const { migrateToCurrent } = await import('../../src/persistence/migrations');
    const { SAVE_VERSION } = await import('../../src/persistence/types');
    const state = createInitialState(71);
    acceptCommission(state, commissionOffers(state)[0]!.key, TAVERN);
    state.commissions.standing = 6;
    const save = { meta: { saveVersion: SAVE_VERSION, contentVersion: 91, worldGenVersion: 16, appVersion: 'test', savedAt: 1 }, state: structuredClone(state) };
    expect(() => migrateToCurrent(save)).not.toThrow();
    expect(siteRestockIndex(state)).toBe(0);
  });
});
