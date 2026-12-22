import { describe, expect, it } from 'vitest';
import { TILE_SIZE } from '../../src/config/platform';
import { createDefaultGameBalance } from '../../src/config/balance';
import { APP_VERSION, WORLD_GEN_VERSION } from '../../src/config/versions';
import { RAIDER_BODY, raiderDefinition } from '../../src/content/raiders';
import { migrateToCurrent } from '../../src/persistence/migrations';
import { enterWorldArea } from '../../src/simulation/areas';
import { hashGameState } from '../../src/simulation/determinism';
import { ROAMER_KIND_IDS, advanceRoamers, damageRaider, raidWaveFor } from '../../src/simulation/raids';
import { areaHoldsVault, liveAreaSites, type SiteDefinition } from '../../src/simulation/sites';
import { createInitialState, type GameState, type RaiderKindId, type RaiderState } from '../../src/simulation/state';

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

function guard(state: GameState, kindId: RaiderKindId, siteId: string, dx: number, dy: number): RaiderState {
  const definition = raiderDefinition(kindId);
  const x = state.player.x + dx;
  const y = state.player.y + dy;
  const raider: RaiderState = {
    id: `test-${kindId}-${state.nextEntityId++}`, kindId, x, y, hp: definition.maxHp, maxHp: definition.maxHp, level: 1,
    targetBuildingId: null, nextAttackTick: state.tick + 999, roaming: true, homeX: x, homeY: y, siteId,
  };
  state.raiders.push(raider);
  return raider;
}

describe('Warden constructs', () => {
  it('are a slow heavy Sentinel and a fast far-sighted Watcher', () => {
    const sentinel = raiderDefinition('sentinel');
    const watcher = raiderDefinition('watcher');
    expect(sentinel.maxHp).toBe(raiderDefinition('breaker').maxHp * 3);
    expect(sentinel.speedTenthsPerTick).toBeLessThan(10);
    expect(sentinel.windupTicks).toBeGreaterThan(0);
    expect(watcher.speedPxPerTick).toBe(2);
    expect(watcher.aggroRangePx).toBeGreaterThan(raiderDefinition('poacher').aggroRangePx);
    expect(watcher.maxHp).toBeLessThan(raiderDefinition('drifter').maxHp + 10);
    expect(RAIDER_BODY.sentinel.top).toBeGreaterThan(RAIDER_BODY.watcher.top);
  });

  it('never join a raid wave or the ambient roamer quota', () => {
    const balance = createDefaultGameBalance();
    expect(ROAMER_KIND_IDS).not.toContain('sentinel');
    expect(ROAMER_KIND_IDS).not.toContain('watcher');
    for (let raid = 0; raid < 40; raid += 1) {
      const wave = raidWaveFor(77, '1,0', raid, 50, balance, 3, 3);
      expect(wave.filter((kind) => kind === 'sentinel' || kind === 'watcher')).toEqual([]);
    }
  });

  it('guard every Warden Vault, two Sentinels and two Watchers', () => {
    const { state, vault } = atVault();
    state.player.x = 8;
    state.player.y = 8;
    for (let tries = 0; tries < 400 && !state.raiders.some((r) => r.siteId === vault.id); tries += 1) {
      state.tick = (Math.floor(state.tick / 60) + 1) * 60;
      advanceRoamers(state);
    }
    const kinds = state.raiders.filter((raider) => raider.siteId === vault.id).map((raider) => raider.kindId).sort();
    expect(kinds).toEqual(['sentinel', 'sentinel', 'watcher', 'watcher']);
  });

  it('a Watcher that spots the player wakes every guard of its vault', () => {
    const { state, vault } = atVault();
    state.gameBalance.outlands.vaultGuards = 0;
    state.tick = 61;
    // The Sentinel stands past its own sight; only the Watcher can see the player.
    const sentinel = guard(state, 'sentinel', vault.id, 0, 9 * TILE_SIZE);
    const watcher = guard(state, 'watcher', vault.id, 10 * TILE_SIZE, 0);
    const stranger = guard(state, 'sentinel', 'elsewhere', -9 * TILE_SIZE, 0);
    advanceRoamers(state);
    expect(watcher.chasingPlayer).toBe(true);
    expect(sentinel.chasingPlayer).toBe(true);
    expect(stranger.chasingPlayer).toBeFalsy();
  });

  it('a Sentinel alone does not wake the vault', () => {
    const { state, vault } = atVault();
    state.gameBalance.outlands.vaultGuards = 0;
    state.tick = 61;
    const near = guard(state, 'sentinel', vault.id, TILE_SIZE, 0);
    const far = guard(state, 'sentinel', vault.id, 0, 9 * TILE_SIZE);
    advanceRoamers(state);
    expect(near.chasingPlayer).toBe(true);
    expect(far.chasingPlayer).toBeFalsy();
  });

  it('drop the Warden parts they are built from', () => {
    const { state, vault } = atVault();
    const sentinel = guard(state, 'sentinel', vault.id, TILE_SIZE, 0);
    const watcher = guard(state, 'watcher', vault.id, -TILE_SIZE, 0);
    expect(damageRaider(state, sentinel, 9_999).killed).toBe(true);
    expect(damageRaider(state, watcher, 9_999).killed).toBe(true);
    const dropped = (resource: string) => state.groundDrops.filter((drop) => drop.resource === resource).reduce((sum, drop) => sum + drop.amount, 0);
    expect(dropped('construct-core')).toBe(1);
    expect(dropped('clockwork')).toBe(2);
    expect(dropped('arcane-dust')).toBe(1);
  });

  it('a version 154 save gains the construct balance rows', () => {
    const state = createInitialState(5);
    const raw = structuredClone(state) as unknown as Record<string, unknown>;
    const raiders = (raw['gameBalance'] as Record<string, Record<string, unknown>>)['raiders']!;
    delete raiders['sentinel'];
    delete raiders['watcher'];
    const save = { meta: { saveVersion: 154, worldGenVersion: WORLD_GEN_VERSION, contentVersion: 124, appVersion: APP_VERSION, savedAt: 0 }, state: raw };
    expect(migrateToCurrent(save).save.state).toEqual(state);
  });

  it('play out the same on every run', async () => {
    const run = async () => {
      const { state, vault } = atVault(31);
      guard(state, 'watcher', vault.id, 4 * TILE_SIZE, 0);
      guard(state, 'sentinel', vault.id, 0, 4 * TILE_SIZE);
      for (let step = 0; step < 300; step += 1) {
        state.tick += 1;
        advanceRoamers(state);
      }
      return await hashGameState(state);
    };
    expect(await run()).toBe(await run());
  });
});
