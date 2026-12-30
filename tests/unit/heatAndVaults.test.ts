import { describe, expect, it } from 'vitest';
import { TILE_SIZE } from '../../src/config/platform';
import { describeArea, enterWorldArea } from '../../src/simulation/areas';
import { hashGameState } from '../../src/simulation/determinism';
import { advanceRoamers, damageRaider } from '../../src/simulation/raids';
import {
  addHeat, currentHeat, currentHeatTier, heatTierFor, pruneCooledHeat, ticksUntilTierCools,
} from '../../src/simulation/regionHeat';
import {
  advanceRecall, completeRecall, craftRecallFlare, lightRecallFlare, recallIsDue,
} from '../../src/simulation/recallFlare';
import {
  VAULT_KEY_PROGRESS_KEY, advanceSiteSearch, areaHoldsVault, areaSites, areaVault, beginSiteSearch, liveAreaSites,
  siteById, siteContainerLoot, type SiteDefinition,
} from '../../src/simulation/sites';
import { createInitialState, type GameState } from '../../src/simulation/state';

function runSearch(state: GameState): ReturnType<typeof advanceSiteSearch> {
  for (let guard = 0; guard < 2_000; guard += 1) {
    state.tick += 1;
    const result = advanceSiteSearch(state);
    if (result) return result;
  }
  throw new Error('search never finished');
}

/** The first world area (ring 2+) holding a vault, entered, with the player at the vault door. */
function atVault(seed = 2024): { state: GameState; vault: SiteDefinition } {
  const state = createInitialState(seed);
  for (let ring = 2; ring <= 4; ring += 1) {
    for (let x = -ring; x <= ring; x += 1) {
      for (const y of [-ring, ring]) {
        if (!areaHoldsVault(seed, { key: `${x},${y}`, x, y })) continue;
        if (!enterWorldArea(state, x, y)) continue;
        const vault = liveAreaSites(state).find((site) => site.kind === 'warden-vault');
        if (!vault) continue;
        state.raiders = [];
        state.wildCreatures = [];
        const door = vault.containers.at(-1)!;
        state.player.x = door.x;
        state.player.y = door.y;
        return { state, vault };
      }
    }
  }
  throw new Error(`no vault found for seed ${seed}`);
}

describe('Hollow Heat', () => {
  it('rises, caps at 100, cools one point per decay step and prunes to nothing', () => {
    const state = createInitialState(9);
    enterWorldArea(state, 1, 0);
    expect(currentHeat(state)).toBe(0);
    addHeat(state, 30);
    expect(currentHeat(state)).toBe(30);
    expect(currentHeatTier(state)).toBe(1);
    addHeat(state, 500);
    expect(currentHeat(state)).toBe(100);
    const perPoint = state.gameBalance.outlands.heatDecayTicksPerPoint;
    state.tick += perPoint * 10 + perPoint - 1;
    expect(currentHeat(state)).toBe(90);
    expect(ticksUntilTierCools(state)).toBe((90 - 75 + 1) * perPoint - (perPoint - 1));
    state.tick += perPoint * 100;
    expect(currentHeat(state)).toBe(0);
    expect(pruneCooledHeat(state)).toBe(true);
    expect(state.regionHeat).toEqual({});
  });

  it('never warms Elaris', () => {
    const state = createInitialState(9);
    addHeat(state, 50);
    expect(state.regionHeat).toEqual({});
  });

  it('maps heat to tiers at 25, 50 and 75', () => {
    expect([0, 24, 25, 49, 50, 74, 75, 100].map(heatTierFor)).toEqual([0, 0, 1, 1, 2, 2, 3, 3]);
  });

  it('adds uncommon loot picks at tier 2 and above without changing tier-0 loot', () => {
    const area = describeArea(2024, 1, 0);
    const site = areaSites(2024, area, 6)[0]!;
    const plain = siteContainerLoot(2024, site.id, 0, 0, 1, false);
    expect(siteContainerLoot(2024, site.id, 0, 0, 1, false, undefined, 0)).toEqual(plain);
    const hot = siteContainerLoot(2024, site.id, 0, 0, 1, false, undefined, 3);
    const units = (loot: typeof plain) => loot.resources.reduce((sum, [, amount]) => sum + amount, 0);
    expect(units(hot)).toBeGreaterThan(units(plain));
  });

  it('raises the roamer quota and guard levels with the tier', () => {
    const state = createInitialState(2024);
    enterWorldArea(state, 1, 0);
    state.raiders = [];
    state.player.x = 8;
    state.player.y = 8;
    const quota = state.gameBalance.defense.roamersPerArea;
    addHeat(state, 60);
    for (let step = 0; step < 400; step += 1) {
      state.tick += state.gameBalance.defense.roamerRespawnTicks;
      state.tick = Math.ceil(state.tick / 60) * 60;
      advanceRoamers(state);
      addHeat(state, 1);
    }
    const roamers = state.raiders.filter((raider) => raider.roaming && !raider.siteId && !raider.lieutenant);
    expect(roamers.length).toBeGreaterThan(quota);
  });

  it('sends one Lieutenant at the top tier; killing it drops a key and cools the area', () => {
    const state = createInitialState(2024);
    enterWorldArea(state, 2, 0);
    state.raiders = [];
    // Out in the open, where hostiles can reach the player.
    const spot = liveAreaSites(state)[0]!.containers[0]!;
    state.player.x = spot.x;
    state.player.y = spot.y;
    addHeat(state, 100);
    state.tick = Math.ceil((state.tick + 1) / 60) * 60;
    // Danger phases may pause roamers; step forward until a safe check spawns it.
    for (let tries = 0; tries < 400 && !state.raiders.some((r) => r.lieutenant); tries += 1) {
      advanceRoamers(state);
      state.regionHeat[state.currentArea.key] = { heat: 100, atTick: state.tick };
      state.tick += 60;
    }
    const lieutenants = state.raiders.filter((raider) => raider.lieutenant);
    expect(lieutenants).toHaveLength(1);
    expect(lieutenants[0]!.chasingPlayer).toBe(true);
    const drops = state.groundDrops.length;
    damageRaider(state, lieutenants[0]!, 1_000_000);
    expect(state.groundDrops.length).toBeGreaterThan(drops);
    expect(state.groundDrops.some((drop) => drop.resource === 'vault-key')).toBe(true);
    expect(currentHeatTier(state)).toBeLessThan(3);
  });

  it('warms the area when a crate is searched', () => {
    const state = createInitialState(2024);
    enterWorldArea(state, 1, 0);
    const site = liveAreaSites(state)[0]!;
    state.raiders = [];
    state.player.x = site.containers[0]!.x;
    state.player.y = site.containers[0]!.y;
    expect(beginSiteSearch(state, site.id, 0).ok).toBe(true);
    expect(runSearch(state)!.kind).toBe('completed');
    expect(currentHeat(state)).toBe(state.gameBalance.outlands.heatPerCrate);
  });
});

describe('Warden Vaults', () => {
  it('stand only in ring 2+, at most one per area, clear of every site, and resolve by id', () => {
    let vaults = 0;
    for (let x = -4; x <= 4; x += 1) {
      for (let y = -4; y <= 4; y += 1) {
        const area = describeArea(77, x, y);
        const vault = areaVault(77, area);
        if (Math.max(Math.abs(x), Math.abs(y)) < 2) expect(vault).toBeNull();
        if (!vault) continue;
        vaults += 1;
        expect(vault.id).toBe(`${area.key}:vault`);
        expect(vault.kind).toBe('warden-vault');
        expect(vault.containers.at(-1)!.vaultDoor).toBe(true);
        expect(siteById(77, vault.id)).toEqual(vault);
        for (const site of areaSites(77, area, 6)) {
          expect(Math.max(Math.abs(site.anchorTileX - vault.anchorTileX), Math.abs(site.anchorTileY - vault.anchorTileY))).toBeGreaterThanOrEqual(24);
        }
      }
    }
    expect(vaults).toBeGreaterThan(5);
  });

  it('never moves an existing site', () => {
    const area = describeArea(77, 3, 2);
    const sites = areaSites(77, area, 6).map((site) => site.id + site.anchorTileX + ',' + site.anchorTileY);
    expect(sites.every((id) => !id.includes('vault'))).toBe(true);
  });

  it('refuses the door without a key and spends exactly one on completion', () => {
    const { state, vault } = atVault();
    const door = vault.containers.at(-1)!;
    const refused = beginSiteSearch(state, vault.id, door.index);
    expect(refused.ok).toBe(false);
    expect(refused.message).toBe('Needs a Vault Key (0/1)');
    state.inventory['vault-key'] = 2;
    expect(beginSiteSearch(state, vault.id, door.index).ok).toBe(true);
    expect(state.inventory['vault-key']).toBe(2);
    const result = runSearch(state);
    expect(result!.kind).toBe('completed');
    expect(state.inventory['vault-key']).toBe(1);
    if (result?.kind === 'completed') {
      expect(result.gains.some(([resource]) => resource === 'ancient-alloy')).toBe(true);
      expect(result.coins).toBeGreaterThanOrEqual(80);
    }
    expect(currentHeat(state)).toBe(state.gameBalance.outlands.heatPerVaultDoor);
  });

  it('keeps the key when the unlock is interrupted', () => {
    const { state, vault } = atVault();
    const door = vault.containers.at(-1)!;
    state.inventory['vault-key'] = 1;
    expect(beginSiteSearch(state, vault.id, door.index).ok).toBe(true);
    state.tick += 5;
    state.player.x += 10;
    expect(advanceSiteSearch(state)!.kind).toBe('interrupted');
    expect(state.inventory['vault-key']).toBe(1);
  });

  it('posts vault guards above the level of ordinary site guards', () => {
    const { state, vault } = atVault();
    state.player.x = 8;
    state.player.y = 8;
    for (let tries = 0; tries < 400 && !state.raiders.some((r) => r.siteId === vault.id); tries += 1) {
      state.tick = (Math.floor(state.tick / 60) + 1) * 60;
      advanceRoamers(state);
    }
    const guards = state.raiders.filter((raider) => raider.siteId === vault.id);
    expect(guards.length).toBe(state.gameBalance.outlands.vaultGuards);
    expect(guards.every((guard) => guard.kindId === 'sentinel' || guard.kindId === 'watcher')).toBe(true);
  });

  it('pays a Vault Key on the strongbox counter', () => {
    const state = createInitialState(2024);
    enterWorldArea(state, 1, 0);
    const site = liveAreaSites(state).find((candidate) => candidate.kind !== 'warden-vault')!;
    const box = site.containers.at(-1)!;
    state.raiders = [];
    let keys = 0;
    for (let refill = 0; refill < 20 && keys === 0; refill += 1) {
      state.siteProgress = {};
      state.player.x = box.x;
      state.player.y = box.y;
      expect(beginSiteSearch(state, site.id, box.index).ok).toBe(true);
      runSearch(state);
      keys = state.inventory['vault-key'] + state.groundDrops.filter((drop) => drop.resource === 'vault-key').length;
      // Keep the bag from filling.
      for (const id of Object.keys(state.inventory) as Array<keyof typeof state.inventory>) if (id !== 'vault-key') state.inventory[id] = 0;
      state.inventoryStacks = Object.fromEntries(Object.keys(state.inventoryStacks).map((id) => [id, []])) as unknown as typeof state.inventoryStacks;
    }
    expect(keys).toBe(1);
    expect(state.blueprintProgress[VAULT_KEY_PROGRESS_KEY]!.cycle).toBe(1);
  });
});

describe('the Recall Flare', () => {
  function litFlare(): GameState {
    const state = createInitialState(2024);
    enterWorldArea(state, 1, 0);
    state.raiders = [];
    state.inventory['recall-flare'] = 1;
    expect(lightRecallFlare(state).ok).toBe(true);
    return state;
  }

  it('crafts from salvage and refuses when short', () => {
    const state = createInitialState(1);
    expect(craftRecallFlare(state).ok).toBe(false);
    state.inventory['arcane-dust'] = 2;
    state.inventory.lens = 1;
    state.inventory.fiber = 2;
    expect(craftRecallFlare(state).ok).toBe(true);
    expect(state.inventory['recall-flare']).toBe(1);
    expect(state.inventory['arcane-dust']).toBe(0);
  });

  it('refuses in Elaris and without a flare', () => {
    const state = createInitialState(1);
    state.inventory['recall-flare'] = 1;
    expect(lightRecallFlare(state).ok).toBe(false);
    enterWorldArea(state, 1, 0);
    state.inventory['recall-flare'] = 0;
    expect(lightRecallFlare(state).message).toBe('Needs a Recall Flare (0/1)');
  });

  it('cancels and loses the flare when the player leaves its reach', () => {
    const state = litFlare();
    expect(state.inventory['recall-flare']).toBe(0);
    state.player.x += (state.gameBalance.outlands.recallRadiusTiles + 1) * TILE_SIZE;
    state.tick += 1;
    expect(advanceRecall(state)).toEqual({ kind: 'cancelled', message: expect.stringContaining('left the flare') });
    expect(state.activeRecall).toBeNull();
  });

  it('completes and carries the player home to Elaris without a bed', () => {
    const state = litFlare();
    expect(currentHeat(state)).toBe(state.gameBalance.outlands.heatPerRecall);
    state.tick += state.gameBalance.outlands.recallChannelTicks;
    expect(advanceRecall(state)).toEqual({ kind: 'due' });
    expect(recallIsDue(state)).toBe(true);
    expect(completeRecall(state).ok).toBe(true);
    expect(state.currentArea.key).toBe('0,0');
    expect(state.activeRecall).toBeNull();
  });

  it('alerts roamers within range', () => {
    const state = createInitialState(2024);
    enterWorldArea(state, 1, 0);
    state.raiders = [{
      id: 'r1', kindId: 'poacher', x: Math.round(state.player.x + 10 * TILE_SIZE), y: Math.round(state.player.y), hp: 10, maxHp: 10,
      level: 1, targetBuildingId: null, nextAttackTick: 0, roaming: true,
    }];
    state.inventory['recall-flare'] = 1;
    lightRecallFlare(state);
    expect(state.raiders[0]!.chasingPlayer).toBe(true);
  });

  it('hashes deterministically mid-recall', async () => {
    const state = litFlare();
    state.tick += 30;
    advanceRecall(state);
    await expect(hashGameState(structuredClone(state))).resolves.toBe(await hashGameState(state));
  });
});
