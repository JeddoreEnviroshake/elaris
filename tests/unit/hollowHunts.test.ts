import { describe, expect, it } from 'vitest';
import { TILE_SIZE } from '../../src/config/platform';
import { CONTENT_VERSION, WORLD_GEN_VERSION } from '../../src/config/versions';
import { HOLLOW_HUNTS, hollowHunt, hollowHuntFor, hollowHuntInArea, huntPlaces, type HollowHuntKind } from '../../src/content/hollowHunts';
import { authoredWorldAreaByKey } from '../../src/content/world';
import { raiderDefinition } from '../../src/content/raiders';
import { migrateToCurrent, SaveValidationError } from '../../src/persistence/migrations';
import { SAVE_VERSION } from '../../src/persistence/types';
import { enterAdjacentArea, enterWorldArea } from '../../src/simulation/areas';
import { canonicalizeGameState } from '../../src/simulation/determinism';
import { ELARIUM_SOURCES_TEXT } from '../../src/simulation/civicBuild';
import { takeHuntRewards } from '../../src/simulation/hollowHunts';
import { createHollowRaidPlaytest } from '../../src/simulation/hollowRaidPlaytest';
import { advanceRaid, advanceRoamers, canRaidEmergeAt, damageRaider, regionalPostCandidates, ROAMER_KIND_IDS } from '../../src/simulation/raids';
import { currentSiteProgress, liveAreaSites, siteRestockIndex, type SiteDefinition } from '../../src/simulation/sites';
import type { GameState, RaiderState, ResourceId } from '../../src/simulation/state';
import { survivalSchedule } from '../../src/simulation/survivalCycle';
import { createOrdinaryState } from './helpers/ordinaryWorld';

/** The player far from every ruin of a region, with no loose roamers about. */
function inRegion(key: string, seed = 2024): GameState {
  const state = createOrdinaryState(seed);
  travel(state, key);
  return state;
}
function travel(state: GameState, key: string): void {
  const [x, y] = key.split(',').map(Number) as [number, number];
  enterWorldArea(state, x, y);
  state.gameBalance.defense.roamersPerArea = 0;
  state.wildCreatures = [];
  state.player.x = 8; state.player.y = 8;
}
const ruins = (state: GameState) => liveAreaSites(state).filter((site) => site.kind !== 'warden-vault');
const guardsOf = (state: GameState, site: SiteDefinition) => state.raiders.filter((raider) => raider.siteId === site.id);
const regionalOf = (state: GameState, site: SiteDefinition) => guardsOf(state, site).filter((raider) => raider.encounter === 'regional');
/** Run the once-a-second post check. */
function postCheck(state: GameState): void {
  state.tick = (Math.floor(state.tick / 60) + 1) * 60;
  advanceRoamers(state);
}
const kill = (state: GameState, raider: RaiderState, source?: Parameters<typeof damageRaider>[3]) => damageRaider(state, raider, 1_000_000, source);
const dropped = (state: GameState, resource: ResourceId) => state.groundDrops.filter((drop) => drop.resource === resource).reduce((sum, drop) => sum + drop.amount, 0);
const portable = (state: GameState, saveVersion: number = SAVE_VERSION) => ({
  meta: { saveVersion, contentVersion: CONTENT_VERSION, worldGenVersion: WORLD_GEN_VERSION, appVersion: 'test', savedAt: 1 }, state: structuredClone(state) });
const reload = (state: GameState): GameState => migrateToCurrent(portable(state)).save.state;
/** A Hollow placed by hand, for reward rules that do not care where it stood. */
function place(state: GameState, kindId: RaiderState['kindId'], overrides: Partial<RaiderState> = {}): RaiderState {
  const raider: RaiderState = { id: `placed-${state.nextEntityId++}`, kindId, x: 800, y: 800, hp: 5, maxHp: 5, level: 1,
    targetBuildingId: null, nextAttackTick: 0, ...overrides };
  state.raiders.push(raider);
  return raider;
}
const regional = (state: GameState, kindId: HollowHuntKind, overrides: Partial<RaiderState> = {}) => place(state, kindId, {
  roaming: true, homeX: 800, homeY: 800, encounter: 'regional', siteId: '1,0:site-1', ...overrides });
const wave = (state: GameState, kindId: RaiderState['kindId']) => place(state, kindId, { encounter: 'wave' });

describe('the hunt table', () => {
  it('names eight different named regions and the drops the plan sets', () => {
    expect(HOLLOW_HUNTS.map((hunt) => [hunt.kindId, hunt.drop.resource, hunt.drop.amount])).toEqual([
      ['scavenger', 'scrap-iron', 2], ['stalker', 'lens', 1], ['breaker', 'clockwork', 1], ['spitter', 'arcane-dust', 1]]);
    const keys = HOLLOW_HUNTS.flatMap((hunt) => [...hunt.regions]);
    expect(new Set(keys).size).toBe(8);
    expect(keys.map((key) => authoredWorldAreaByKey(key)?.name)).toEqual([
      'Verdant Reach', 'Fallowmere', 'Sylvaren', 'Kestrel Crossing', 'Cinderpost', 'Ironwatch', 'Hollowmarch', 'Stillwater']);
    for (const key of ['0,0', '0,-1', '3,3']) expect(hollowHuntInArea(key)).toBeNull();
    expect(huntPlaces(hollowHunt('breaker'))).toBe('Cinderpost (−3, 0) or Ironwatch (0, −3)');
    expect(hollowHuntFor('cornerstone')?.kindId).toBe('spitter');
    expect(hollowHuntFor('wood')).toBeNull();
    expect(ELARIUM_SOURCES_TEXT).toContain('Hollowmarch (−2, −2) or Stillwater (−1, 3)');
  });

  it('leaves the four kinds in raid waves and out of the loose roamers', () => {
    for (const hunt of HOLLOW_HUNTS) {
      expect(raiderDefinition(hunt.kindId).roaming).not.toBe(true);
      expect(raiderDefinition(hunt.kindId).loot).toBeUndefined();
      expect(ROAMER_KIND_IDS).not.toContain(hunt.kindId);
    }
  });
});

describe('regional guards', () => {
  it('stand one to a ruin beside an ordinary guard that alternates, on seeds 1 to 100', () => {
    const keys = HOLLOW_HUNTS.flatMap((hunt) => [...hunt.regions]);
    for (let seed = 1; seed <= 100; seed += 1) {
      const state = createOrdinaryState(seed);
      // Two regions a seed: every region is checked on 25 different worlds.
      for (const key of [keys[(seed * 2) % 8]!, keys[(seed * 2 + 1) % 8]!]) {
        travel(state, key); state.raiders = [];
        postCheck(state);
        const sites = ruins(state);
        expect(sites).toHaveLength(2);
        const others = sites.map((site) => {
          const guards = guardsOf(state, site);
          expect(guards, `${seed} ${site.id}`).toHaveLength(2);
          expect(regionalOf(state, site)).toHaveLength(1);
          expect(regionalOf(state, site)[0]).toMatchObject({ kindId: hollowHuntInArea(key)!.kindId, roaming: true });
          for (const guard of guards) expect(canRaidEmergeAt(state, guard.x, guard.y, 0)).toBe(true);
          return guards.find((guard) => guard.encounter !== 'regional')!.kindId;
        });
        expect([...others].sort()).toEqual(['drifter', 'poacher']);
      }
    }
  }, 30_000);

  it('leaves other regions, vaults and Silverfall with their own guards', () => {
    for (const key of ['0,-1', '1,1', '3,1', '-3,3']) {
      const state = inRegion(key);
      postCheck(state);
      expect(state.raiders.every((raider) => raider.encounter === undefined)).toBe(true);
      expect(state.raiders.every((raider) => !['scavenger', 'stalker', 'breaker', 'spitter'].includes(raider.kindId))).toBe(true);
    }
    for (const hunt of HOLLOW_HUNTS) for (const key of hunt.regions) {
      const state = inRegion(key);
      postCheck(state);
      const vault = liveAreaSites(state).find((site) => site.kind === 'warden-vault');
      if (vault) expect(guardsOf(state, vault).every((guard) => ['sentinel', 'watcher'].includes(guard.kindId))).toBe(true);
    }
  });

  it.each(['regional', 'ordinary'] as const)('keeps both places right when the %s guard falls first, through travel and reload', (first) => {
    let state = inRegion('-3,0');
    postCheck(state);
    const site = ruins(state)[0]!;
    const pick = (who: 'regional' | 'ordinary') => guardsOf(state, site).find((guard) => (guard.encounter === 'regional') === (who === 'regional'))!;
    kill(state, pick(first));
    expect(currentSiteProgress(state, site.id)).toMatchObject({ guardsDefeated: 1 });
    for (let trip = 0; trip < 3; trip += 1) {
      state = reload(state);
      travel(state, '-2,0'); travel(state, '-3,0');
      if (trip === 1) state.raiders = [];
      postCheck(state);
      expect(regionalOf(state, site)).toHaveLength(first === 'regional' ? 0 : 1);
      expect(guardsOf(state, site)).toHaveLength(1);
    }
    kill(state, guardsOf(state, site)[0]!);
    expect(dropped(state, 'clockwork') + Object.values(state.visitedAreas).flatMap((area) => area.groundDrops)
      .filter((drop) => drop.resource === 'clockwork' && !state.groundDrops.includes(drop)).length).toBe(1);
    postCheck(state);
    expect(guardsOf(state, site)).toHaveLength(0);
    expect(currentSiteProgress(state, site.id)).toMatchObject({ guardsDefeated: 2, regionalDefeated: true });

    const refill = siteRestockIndex(state);
    while (siteRestockIndex(state) === refill || survivalSchedule(state).phase === 'danger') state.tick += 600;
    postCheck(state);
    expect(regionalOf(state, site)).toHaveLength(1);
    expect(guardsOf(state, site)).toHaveLength(2);
  });

  it('never appears where it would already see the player, by its own kind’s sight', () => {
    const state = inRegion('-2,-2');
    const site = ruins(state)[0]!;
    // Closer than any post can be to a Spitter's sixteen-tile sight.
    state.player.x = site.x; state.player.y = site.y;
    postCheck(state);
    expect(regionalOf(state, site)).toHaveLength(0);
    for (const guard of guardsOf(state, site)) expect(Math.hypot(guard.x - site.x, guard.y - site.y)).toBeGreaterThanOrEqual(11 * TILE_SIZE);
    state.player.x = 8; state.player.y = 8;
    postCheck(state);
    const spitter = regionalOf(state, site)[0]!;
    expect(spitter.kindId).toBe('spitter');
  });

  it('respects every guard limit, zero included', () => {
    for (const [limit, regionalCount, total] of [[0, 0, 0], [1, 1, 1], [2, 1, 2], [4, 1, 4]] as const) {
      const state = inRegion('2,0');
      state.gameBalance.outlands.guardsPerSite = limit;
      postCheck(state); postCheck(state);
      for (const site of ruins(state)) {
        expect(regionalOf(state, site)).toHaveLength(regionalCount);
        expect(guardsOf(state, site)).toHaveLength(total);
      }
    }
  });

  it('moves to a wider post when the ruin’s own four are taken, and skips a ruin the player built on', () => {
    const state = inRegion('1,0');
    const [first, second] = ruins(state) as [SiteDefinition, SiteDefinition];
    state.resourceNodes.push(...first.guardPosts.map((post, index) => ({ id: `rock-${index}`, kind: 'stone' as const,
      x: post.x, y: post.y, hp: 60, maxHp: 60, respawnAtTick: null })));
    state.buildings.push({ id: 'lot', definitionId: 'wood-floor', tileX: second.anchorTileX, tileY: second.anchorTileY });
    postCheck(state);
    const guard = regionalOf(state, first)[0]!;
    expect(first.guardPosts.some((post) => post.x === guard.x && post.y === guard.y)).toBe(false);
    expect(regionalPostCandidates(first, 0)).toContainEqual({ x: guard.x, y: guard.y });
    expect(canRaidEmergeAt(state, guard.x, guard.y, 0)).toBe(true);
    expect(state.raiders.some((raider) => raider.siteId === second.id)).toBe(false);
  });

  it('gives fixed drops however high the guard stands', () => {
    const state = inRegion('1,2');
    for (const level of [1, 40]) {
      state.groundDrops = [];
      kill(state, regional(state, 'scavenger', { level, x: 700 + level }));
      expect(state.groundDrops.map((drop) => [drop.resource, drop.amount, drop.x])).toEqual([['scrap-iron', 2, 700 + level]]);
    }
  });
});

describe('homes near a ruin', () => {
  it('never lose a wall to a ruin guard that is blocked or covered', () => {
    const state = inRegion('-3,0');
    const x = 80 * TILE_SIZE + 8, y = 80 * TILE_SIZE + 8;
    state.player.x = x; state.player.y = y;
    state.buildings = [];
    for (const [tileX, tileY, boundaryEdge] of [[80, 80, 'north'], [79, 80, 'north'], [81, 80, 'north']] as const)
      state.buildings.push({ id: `wall-${tileX}`, definitionId: 'wood-wall', tileX, tileY, boundaryEdge });
    const before = structuredClone(state.buildings);
    const breaker = regional(state, 'breaker', { x, y: y - 3 * TILE_SIZE, homeX: x, homeY: y - 3 * TILE_SIZE, chasingPlayer: true, siteId: '-3,0:site-1', hp: 90, maxHp: 90 });
    for (let tick = 0; tick < 600; tick += 1) { state.tick += 1; advanceRoamers(state); }
    expect(state.buildings).toEqual(before);
    expect(breaker.targetBuildingId).toBeNull();
    // The same Breaker without its post is still the wrecker a raid sends.
    delete breaker.encounter;
    for (let tick = 0; tick < 600; tick += 1) { state.tick += 1; advanceRoamers(state); }
    expect(state.buildings).not.toEqual(before);
  });
});

describe('Spitters by day', () => {
  function duel(): { state: GameState; spitter: RaiderState } {
    const state = inRegion('-2,-2');
    // Open, dry ground in the marsh for a clean lane.
    for (let tile = 20; tile < 140; tile += 1) {
      const x = tile * TILE_SIZE + 8, y = 60 * TILE_SIZE + 8;
      if (canRaidEmergeAt(state, x, y, 0) && canRaidEmergeAt(state, x, y - 5 * TILE_SIZE, 0)) { state.player.x = x; state.player.y = y; break; }
    }
    state.gameBalance.outlands.guardsPerSite = 0;
    const post = { x: state.player.x, y: state.player.y - 6 * TILE_SIZE };
    const spitter = regional(state, 'spitter', { ...post, homeX: post.x, homeY: post.y, siteId: '-2,-2:site-1', hp: 38, maxHp: 38 });
    return { state, spitter };
  }
  function run(state: GameState, ticks: number): void {
    for (let tick = 0; tick < ticks; tick += 1) { state.tick += 1; advanceRaid(state); advanceRoamers(state); }
  }

  it('wind up, fire once and hit a player who stands still', () => {
    const { state } = duel();
    expect(survivalSchedule(state).phase).toBe('safe');
    const hp = state.player.hp;
    run(state, 50);
    expect(state.hollowShards).toHaveLength(1);
    expect(state.hollowShards![0]).toMatchObject({ field: true });
    const fired = state.hollowShards![0]!.firedAtTick;
    run(state, 1);
    // One tick of flight, not two, although both steps run every tick.
    expect(state.tick - fired).toBeLessThanOrEqual(4);
    run(state, 30);
    expect(state.hollowShards).toHaveLength(0);
    expect(state.player.hp).toBeLessThan(hp);
    expect(() => canonicalizeGameState(state)).not.toThrow();
    expect(reload(state).raiders).toEqual(state.raiders);
  });

  it('miss a sidestep, stop at a wall and never reach a sheltered player', () => {
    const dodge = duel().state, hp = dodge.player.hp;
    run(dodge, 50);
    dodge.player.x += 2 * TILE_SIZE;
    run(dodge, 40);
    expect(dodge.player.hp).toBe(hp);

    const covered = duel().state;
    run(covered, 50);
    const wall = { id: 'cover', definitionId: 'stone-wall' as const, tileX: Math.floor(covered.player.x / TILE_SIZE),
      tileY: Math.floor(covered.player.y / TILE_SIZE) - 2, boundaryEdge: 'north' as const };
    covered.buildings.push(wall);
    run(covered, 40);
    expect(covered.player.hp).toBe(hp);
    expect(covered.buildings).toContainEqual(wall);
  });

  it('notice, close to firing range and hold the chase without flickering at the leash', () => {
    const { state, spitter } = duel();
    spitter.y = state.player.y - 14 * TILE_SIZE; spitter.homeY = spitter.y;
    run(state, 10);
    expect(spitter.chasingPlayer).toBe(true);
    let fired = false;
    for (let tick = 0; tick < 400 && !fired; tick += 1) { run(state, 1); fired = (state.hollowShards ?? []).length > 0; }
    expect(fired).toBe(true);
    // Walk far away: it gives up and goes home.
    state.player.x = 8; state.player.y = 150 * TILE_SIZE;
    run(state, 5);
    expect(spitter.chasingPlayer).toBe(false);
  });

  it('drop an aimed shot when raid night pauses them, while a shot in the air lands', () => {
    const { state, spitter } = duel();
    run(state, 50);
    const flying = structuredClone(state.hollowShards!);
    spitter.nextAttackTick = 0; delete spitter.openUntilTick;
    run(state, 1);
    expect(spitter.impactTick).toBeDefined();
    while (survivalSchedule(state).phase !== 'danger' || survivalSchedule(state).threat !== 'raid') state.tick += 60;
    state.hollowShards = [{ ...flying[0]!, firedAtTick: state.tick }, { ...flying[0]!, id: 9_999, firedAtTick: state.tick, field: undefined as never }];
    delete (state.hollowShards[1] as { field?: true }).field;
    state.raidCycleIndex = null; state.raidSettledAreaKeys = [];
    run(state, 1);
    expect(spitter.impactTick).toBeUndefined();
    // Night opened a new cycle here: the raid shot went with the old one, the ruin guard's flies on.
    expect(state.hollowShards!.map((shard) => shard.id)).toEqual([flying[0]!.id]);
  });
});

describe('hunt rewards', () => {
  it('pays every regional kill, whatever lands it', () => {
    const state = inRegion('2,0');
    for (const source of ['tool:bow', 'spell:fireball', 'turret', 'companion', 'other'] as const) kill(state, regional(state, 'stalker'), source);
    expect(dropped(state, 'lens')).toBe(5);
    expect(takeHuntRewards(state).map((notice) => notice.message)).toEqual(Array(5).fill('Stalker dropped 1 Glass Lens'));
    expect(takeHuntRewards(state)).toEqual([]);
  });

  it('turns every second Spitter into Elarium, across regions, raids and reloads', () => {
    let state = inRegion('-2,-2');
    kill(state, regional(state, 'spitter'));
    expect(takeHuntRewards(state)[0]!.message).toBe('Spitter dropped 1 Arcane Dust · Elarium 1/2');
    expect([dropped(state, 'arcane-dust'), dropped(state, 'cornerstone'), state.hollowHunts.spitters]).toEqual([1, 0, 1]);
    state = reload(state);
    travel(state, '-1,3');
    state.raidCycleIndex = 3;
    kill(state, wave(state, 'spitter'));
    expect(takeHuntRewards(state)[0]!.message).toBe('Spitter dropped 1 Arcane Dust and 1 Elarium');
    expect([dropped(state, 'cornerstone'), state.hollowHunts.spitters]).toEqual([1, 0]);
    // Tonight's Spitter has paid: another adds nothing to the pair.
    kill(state, wave(state, 'spitter'));
    expect(state.hollowHunts.spitters).toBe(0);
  });

  it('pays one bundle per kind per raid night, through travel, reload, turrets and companions', () => {
    let state = inRegion('2,1');
    state.raidCycleIndex = 5;
    kill(state, wave(state, 'scavenger'), 'turret');
    state = reload(state);
    travel(state, '3,1');
    expect(state.raidCycleIndex).toBe(5);
    kill(state, wave(state, 'scavenger'), 'companion');
    kill(state, wave(state, 'breaker'));
    kill(state, wave(state, 'breaker'));
    const all = (resource: ResourceId) => [state.groundDrops, ...Object.entries(state.visitedAreas).filter(([key]) => key !== state.currentArea.key).map(([, area]) => area.groundDrops)]
      .flat().filter((drop) => drop.resource === resource).reduce((sum, drop) => sum + drop.amount, 0);
    expect([all('scrap-iron'), all('clockwork')]).toEqual([2, 1]);
    // A ruin guard the same night is its own encounter, and a new night starts afresh.
    kill(state, regional(state, 'breaker'));
    expect(all('clockwork')).toBe(2);
    state.raidCycleIndex = 7;
    kill(state, wave(state, 'breaker'));
    expect(all('clockwork')).toBe(3);
    expect(state.hollowHunts).toMatchObject({ raidCycle: 7, raidPaid: ['breaker'] });
  });

  it('pays nothing for challenges, bosses, the Lieutenant, vault constructs or ordinary guards', () => {
    const state = inRegion('1,1');
    state.raidCycleIndex = 3;
    kill(state, place(state, 'breaker', { roaming: true }));
    kill(state, place(state, 'breaker', { roaming: true, lieutenant: true }));
    kill(state, place(state, 'stalker'));
    kill(state, place(state, 'drifter', { roaming: true, siteId: '1,0:site-1' }));
    expect(takeHuntRewards(state)).toEqual([]);
    expect(dropped(state, 'clockwork') + dropped(state, 'lens') + dropped(state, 'cornerstone')).toBe(0);
    expect(state.hollowHunts).toEqual({ raidCycle: null, raidPaid: [], spitters: 0 });
    // The Lieutenant still leaves its key.
    expect(dropped(state, 'vault-key')).toBe(1);
  });

  it('stamps a real wave as the night’s source, and pays nothing in the practice raid', () => {
    const state = createHollowRaidPlaytest();
    for (let tick = 0; tick < 6 * 60 + 42; tick += 1) { state.tick += 1; advanceRaid(state); }
    expect(state.raiders.map((raider) => raider.encounter)).toEqual(['wave', 'wave', 'wave', 'wave']);
    for (const raider of [...state.raiders]) kill(state, raider);
    expect(takeHuntRewards(state)).toEqual([]);
    expect(state.groundDrops).toEqual([]);
  });

  it('still pays for a guard that followed the player over the border', () => {
    const state = inRegion('1,0');
    postCheck(state);
    const site = ruins(state)[0]!;
    const scavenger = regionalOf(state, site)[0]!;
    scavenger.chasingPlayer = true;
    enterAdjacentArea(state, 'right');
    expect(state.currentArea.key).toBe('2,0');
    const carried = state.raiders.find((raider) => raider.id === scavenger.id)!;
    kill(state, carried);
    expect(dropped(state, 'scrap-iron')).toBe(2);
    expect(state.groundDrops.every((drop) => drop.x >= 0 && drop.y >= 0)).toBe(true);
    travel(state, '1,0');
    postCheck(state);
    expect(regionalOf(state, site)).toHaveLength(0);
    expect(guardsOf(state, site)).toHaveLength(1);
  });
});

describe('the old 25-kill Elarium', () => {
  it('is never counted in a new world', () => {
    const state = inRegion('1,1');
    for (let index = 0; index < 60; index += 1) kill(state, place(state, 'drifter', { roaming: true }));
    expect(dropped(state, 'cornerstone')).toBe(0);
    expect(state.civic.raiderKills).toBe(0);
  });

  it.each([[1, 24], [24, 1]])('finishes a save at %i kills after %i more, once', (kills, left) => {
    const state = inRegion('1,1');
    state.civic.raiderKills = kills;
    for (let index = 0; index < left - 1; index += 1) kill(state, place(state, 'drifter', { roaming: true }));
    expect(dropped(state, 'cornerstone')).toBe(0);
    kill(state, place(state, 'poacher', { roaming: true }));
    expect(dropped(state, 'cornerstone')).toBe(1);
    expect(takeHuntRewards(state).at(-1)!.message).toBe('Poacher dropped 1 Elarium');
    for (let index = 0; index < 30; index += 1) kill(state, place(state, 'drifter', { roaming: true }));
    expect(dropped(state, 'cornerstone')).toBe(1);
  });

  it.each([1, 24])('is settled early by the first rewarded Spitter at %i kills, which starts no new pair', (kills) => {
    const state = inRegion('-2,-2');
    state.civic.raiderKills = kills;
    kill(state, regional(state, 'spitter'));
    expect([dropped(state, 'cornerstone'), state.civic.raiderKills, state.hollowHunts.spitters]).toEqual([1, 0, 0]);
    kill(state, regional(state, 'spitter'));
    expect([dropped(state, 'cornerstone'), state.hollowHunts.spitters]).toEqual([1, 1]);
    kill(state, regional(state, 'spitter'));
    expect(dropped(state, 'cornerstone')).toBe(2);
  });
});

describe('save 170', () => {
  function older(state: GameState): ReturnType<typeof portable> {
    const save = portable(state, 169);
    delete (save.state as Partial<GameState>).hollowHunts;
    return save;
  }

  it('queues the parts that became free, once, and leaves other claims alone', () => {
    const state = createOrdinaryState(5);
    state.player.level = 13;
    state.unlockedItemIds.push('wood-floor', 'stone-wall');
    state.pendingBlueprintGrantIds = ['furnace', 'bed'];
    const loaded = migrateToCurrent(older(state)).save;
    const pending = loaded.state.pendingBlueprintGrantIds;
    expect(pending.slice(0, 2)).toEqual(['furnace', 'bed']);
    expect(new Set(pending).size).toBe(pending.length);
    expect(pending).toEqual(expect.arrayContaining(['wood-ceiling', 'stone-pick', 'stone-pillar', 'stone-floor']));
    for (const id of ['wood-floor', 'stone-wall', 'metal-wall', 'iron-pick']) expect(pending).not.toContain(id);
    // Loading the new save again adds nothing.
    expect(migrateToCurrent(structuredClone(loaded)).save.state.pendingBlueprintGrantIds).toEqual(pending);
    const young = createOrdinaryState(5); young.player.level = 5;
    expect(migrateToCurrent(older(young)).save.state.pendingBlueprintGrantIds).toEqual([]);
  });

  it.each([0, 1, 24])('keeps %i old kills and starts no Spitter count', (kills) => {
    const state = createOrdinaryState(6);
    state.civic.raiderKills = kills;
    const loaded = migrateToCurrent(older(state)).save.state;
    expect(loaded.civic.raiderKills).toBe(kills);
    expect(loaded.hollowHunts).toEqual({ raidCycle: null, raidPaid: [], spitters: 0 });
  });

  it('keeps standing guards, and brings the regional roster at the next refill', () => {
    const state = inRegion('0,-3');
    const [held, cleared] = ruins(state) as [SiteDefinition, SiteDefinition];
    for (const [index, kindId] of (['poacher', 'drifter'] as const).entries()) {
      const post = held.guardPosts[index]!;
      place(state, kindId, { roaming: true, siteId: held.id, x: post.x, y: post.y, homeX: post.x, homeY: post.y });
    }
    state.siteProgress[cleared.id] = { restockIndex: siteRestockIndex(state), searched: [], guardsDefeated: 1 };
    const before = structuredClone(state.raiders);
    const loaded = migrateToCurrent(older(state)).save.state;
    expect(loaded.raiders).toEqual(before);
    expect(loaded.hollowHunts.legacySites?.siteIds).toEqual([held.id, cleared.id].sort());
    postCheck(loaded);
    expect(guardsOf(loaded, held).map((guard) => guard.id)).toEqual(before.map((guard) => guard.id));
    expect(guardsOf(loaded, cleared)).toHaveLength(1);
    expect(loaded.raiders.some((raider) => raider.encounter)).toBe(false);
    // Those survivors pay no bundle: they are not the region's Hollow.
    const refill = siteRestockIndex(loaded);
    while (siteRestockIndex(loaded) === refill || survivalSchedule(loaded).phase === 'danger') loaded.tick += 600;
    postCheck(loaded);
    expect(loaded.hollowHunts.legacySites).toBeUndefined();
    for (const site of [held, cleared]) {
      expect(regionalOf(loaded, site)).toHaveLength(1);
      expect(guardsOf(loaded, site)).toHaveLength(2);
    }
  });

  it('lists a ruin whose guards wait in a saved region', () => {
    const state = inRegion('1,0');
    const site = ruins(state)[1]!;
    place(state, 'poacher', { roaming: true, siteId: site.id, x: 700, y: 700, homeX: 700, homeY: 700 });
    travel(state, '1,1');
    expect(migrateToCurrent(older(state)).save.state.hollowHunts.legacySites?.siteIds).toEqual([site.id]);
  });

  it('marks a raid under way as the night’s wave, but not its boss', () => {
    const state = inRegion('2,1');
    place(state, 'scavenger'); const boss = place(state, 'breaker');
    place(state, 'drifter', { roaming: true, homeX: 800, homeY: 800 });
    state.raidCycleIndex = 3;
    const save = older(state);
    (save.state as { homesteadDefense?: unknown }).homesteadDefense = undefined;
    delete (save.state as { homesteadDefense?: unknown }).homesteadDefense;
    expect(migrateToCurrent(save).save.state.raiders.map((raider) => raider.encounter)).toEqual(['wave', 'wave', undefined]);
    expect(boss.encounter).toBeUndefined();
  });

  it('round-trips every new record and rejects broken ones', () => {
    const state = inRegion('-3,0');
    postCheck(state);
    kill(state, state.raiders.find((raider) => raider.encounter === 'regional')!);
    state.hollowHunts = { raidCycle: 3, raidPaid: ['spitter', 'breaker'], spitters: 1, legacySites: { restockIndex: 1, siteIds: ['1,0:site-1'] } };
    expect(canonicalizeGameState(reload(state))).toBe(canonicalizeGameState(state));
    const site = Object.keys(state.siteProgress)[0]!;
    const broken: Array<(copy: GameState) => void> = [
      (copy) => { copy.hollowHunts.spitters = 2; },
      (copy) => { copy.hollowHunts.spitters = 0.5; },
      (copy) => { copy.hollowHunts.raidPaid = ['breaker', 'breaker']; },
      (copy) => { copy.hollowHunts.raidPaid = ['drifter']; },
      (copy) => { copy.hollowHunts.raidCycle = null; },
      (copy) => { copy.hollowHunts.legacySites!.siteIds = [1 as never]; },
      (copy) => { delete (copy as Partial<GameState>).hollowHunts; },
      (copy) => { copy.siteProgress[site]!.guardsDefeated = 0; },
      (copy) => { copy.civic.raiderKills = 25; },
      (copy) => { regional(copy, 'breaker', { siteId: undefined as never }); },
      (copy) => { place(copy, 'drifter', { roaming: true, siteId: '1,0:site-1', encounter: 'regional' }); },
      (copy) => { place(copy, 'scavenger', { roaming: true, encounter: 'wave' }); },
      (copy) => { copy.hollowShards = [{ id: 1, fromX: 0, fromY: 0, toX: 5, toY: 5, firedAtTick: 0, damage: 1, field: false as never }]; },
    ];
    for (const [index, spoil] of broken.entries()) {
      const save = portable(state); spoil(save.state);
      expect(() => migrateToCurrent(save), `case ${index}`).toThrow(SaveValidationError);
    }
  });
});
