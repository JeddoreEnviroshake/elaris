import { describe, expect, it } from 'vitest';
import { completeAllCivic } from './civicHelpers';
import { TILE_SIZE } from '../../src/config/platform';
import { CONTENT_VERSION, SAVE_SCHEMA_VERSION, WORLD_GEN_VERSION } from '../../src/config/versions';
import { RESIDENT_CHAPTERS } from '../../src/content/residentRestoration';
import { townBuildingsInArea } from '../../src/content/townBuildings';
import { isWithinTownSafeZoneWorldPosition } from '../../src/content/townDefences';
import { assertValidPortableSave, migrateToCurrent } from '../../src/persistence/migrations';
import { enterWorldArea } from '../../src/simulation/areas';
import { canonicalizeGameState } from '../../src/simulation/determinism';
import { isTownBuildingServing } from '../../src/simulation/elarisFall';
import { terrainAtWithBuildings, terrainCapabilities } from '../../src/simulation/landscape';
import { advanceRaid, canRaidEmergeAt, raidEmergenceWarnings, raidPursuitPoint, RAID_EMERGENCE_WARNING_TICKS } from '../../src/simulation/raids';
import { survivalSchedule } from '../../src/simulation/survivalCycle';
import { townBuildingContaining, townShellFor } from '../../src/simulation/town';
import { shellDoorstep } from '../../src/content/interiors';
import type { GameState, RaiderKindId, RaiderState } from '../../src/simulation/state';
import { RaidEmergenceArt } from '../../src/three/raidEmergenceArt';
import { enclosedEnvironment } from './helpers/buildings';
import { createOrdinaryState } from './helpers/ordinaryWorld';

function night(): GameState {
  const state = createOrdinaryState(731);
  const raid = state.gameBalance.raid;
  state.tick = (raid.safePhaseSeconds * 2 + raid.dangerPhaseSecondsByThreat.fog + raid.spawnDelaySeconds) * 60;
  state.player.x = 85.5 * TILE_SIZE; state.player.y = 85.5 * TILE_SIZE;
  state.resourceNodes = []; state.wildCreatures = [];
  return state;
}
function enemy(state: GameState, kindId: RaiderKindId, x: number, y: number): RaiderState {
  const raider: RaiderState = { id: `raider-${state.nextEntityId++}`, kindId, level: 1, x, y,
    hp: 100, maxHp: 100, nextAttackTick: state.tick, targetBuildingId: null };
  state.raiders = [raider]; state.raidCycleIndex = survivalSchedule(state).cycleIndex;
  state.raidSettledAreaKeys = [state.currentArea.key]; state.raidEmergences = [];
  return raider;
}
function portable(state: GameState, saveVersion = SAVE_SCHEMA_VERSION) {
  return { meta: { saveVersion, contentVersion: CONTENT_VERSION, worldGenVersion: WORLD_GEN_VERSION, appVersion: 'test', savedAt: 1 }, state };
}

describe('staggered ground emergence', () => {
  it('warns for two seconds, then creates only the first burst; later bursts remain queued', () => {
    const state = night(); advanceRaid(state);
    const total = state.raidEmergences!.length;
    expect(total).toBeGreaterThan(2); expect(state.raiders).toHaveLength(0);
    expect(raidEmergenceWarnings(state)).toHaveLength(2);
    const now = state.tick;
    state.tick = now + RAID_EMERGENCE_WARNING_TICKS - 1; advanceRaid(state);
    expect(state.raiders).toHaveLength(0);
    state.tick++; advanceRaid(state);
    expect(state.raiders).toHaveLength(2);
    expect(state.raidEmergences).toHaveLength(total - 2);
    expect(new Set([...state.raiders, ...state.raidEmergences!].map(entry => `${entry.x},${entry.y}`)).size).toBe(total);
    expect(state.raidEmergences!.every(entry => entry.emergesAtTick > state.tick)).toBe(true);
  });

  it('uses deterministic, valid outdoor positions without changing shared RNG', () => {
    const first = night(), second = night(); const rng = first.rngState;
    advanceRaid(first); advanceRaid(second);
    expect(first.raidEmergences).toEqual(second.raidEmergences); expect(first.rngState).toBe(rng);
    for (const entry of first.raidEmergences!) {
      expect(canRaidEmergeAt(first, entry.x, entry.y)).toBe(true);
      expect(isWithinTownSafeZoneWorldPosition(entry.x, entry.y)).toBe(false);
      expect(terrainCapabilities(terrainAtWithBuildings(first.seed, first.currentArea, first.buildings, Math.floor(entry.x / 16), Math.floor(entry.y / 16))).spawnable).toBe(true);
    }
    expect(() => canonicalizeGameState(first)).not.toThrow();
  });

  it('continues the same queue after a validated save/reload, without duplicating a wave', () => {
    const state = night(); advanceRaid(state);
    const restored = assertValidPortableSave(JSON.parse(JSON.stringify(portable(state)))).state;
    const tick = Math.max(...state.raidEmergences!.map(entry => entry.emergesAtTick));
    state.tick = restored.tick = tick; advanceRaid(state); advanceRaid(restored);
    expect(canonicalizeGameState(restored)).toEqual(canonicalizeGameState(state));
    expect(restored.raiders.length).toBeGreaterThan(2);
  });

  it('cancels a location newly enclosed during its warning and never spawns indoors', () => {
    const state = night(); advanceRaid(state);
    const entry = state.raidEmergences![0]!;
    state.buildings = enclosedEnvironment(Math.floor(entry.x / 16) - 1, Math.floor(entry.y / 16) - 1, 3, 3, 'indoor');
    state.tick = entry.emergesAtTick; advanceRaid(state);
    expect(state.raiders.some(raider => raider.id === entry.id)).toBe(false);
  });

  it('cleans pending waves at dawn and on travel, with no replay on returning', () => {
    const state = night(); advanceRaid(state);
    enterWorldArea(state, 1, 0); expect(state.raidEmergences).toEqual([]);
    enterWorldArea(state, 0, 0); advanceRaid(state);
    expect(state.raidEmergences).toEqual([]); expect(state.raiders).toEqual([]);
    const fresh = night(); advanceRaid(fresh);
    fresh.tick += fresh.gameBalance.raid.dangerPhaseSecondsByThreat.raid * 60;
    advanceRaid(fresh); expect(fresh.raidEmergences).toEqual([]);
  });

  it('draws cracks and dust only for visible warnings and disposes them after emergence', () => {
    const state = night(); advanceRaid(state); const art = new RaidEmergenceArt();
    const before = canonicalizeGameState(state); art.sync(state, false);
    expect(art.root.children).toHaveLength(2);
    expect(art.root.children[0]!.children.length).toBeGreaterThan(8);
    expect(canonicalizeGameState(state)).toEqual(before);
    state.tick += RAID_EMERGENCE_WARNING_TICKS; advanceRaid(state); art.sync(state, true);
    expect(art.root.children).toHaveLength(0); art.clear();
  });
});

describe('pursuit and permanent Elaris rebuilding', () => {
  it('keeps chasing toward intact Elaris while the player stays protected', () => {
    const state = night();
    advanceRaid(state);
    const spawn = state.raidEmergences![0]!;
    const raider = enemy(state, 'scavenger', spawn.x, spawn.y); raider.chasingPlayer = true;
    const target = raidPursuitPoint(state, raider);
    const hp = state.player.hp; const start = Math.hypot(raider.x - target.x, raider.y - target.y);
    for (let i = 0; i < 180; i++) { state.tick++; advanceRaid(state); }
    expect(Math.hypot(raider.x - target.x, raider.y - target.y)).toBeLessThan(start);
    expect(isWithinTownSafeZoneWorldPosition(raider.x, raider.y)).toBe(false);
    expect(state.player.hp).toBe(hp); expect(raider.chasingPlayer).toBe(true);
  });

  it('chases through fallen Elaris and can hit the player in its open streets', () => {
    const state = night(); state.restoration.fallenAtTick = 1; state.player.level = 8;
    const raider = enemy(state, 'scavenger', 85 * 16, 85 * 16); raider.chasingPlayer = true;
    const hp = state.player.hp; advanceRaid(state);
    // A Scavenger telegraphs: run on to the impact of the swing it began.
    state.tick = raider.impactTick ?? state.tick; advanceRaid(state);
    expect(state.player.hp).toBeLessThan(hp);
  });

  it('approaches a restored shop entrance without damaging residents or undoing any chapter', () => {
    const state = night(); state.restoration.fallenAtTick = 1; state.player.level = 8;
    state.restoration.maraStage = 'returned';
    for (const chapter of RESIDENT_CHAPTERS) { state.restoration.residents[chapter.id].step = chapter.steps.length; state.restoration.residents[chapter.id].challengeWinsAtStart = 0; }
    completeAllCivic(state);
    const forge = townBuildingsInArea('0,0').find(building => building.id === 'weaponsmith')!;
    let indoor: { x: number; y: number } | undefined;
    for (let y = forge.footprint.tileY; y < forge.footprint.tileY + forge.footprint.tilesHigh; y++)
      for (let x = forge.footprint.tileX; x < forge.footprint.tileX + forge.footprint.tilesWide; x++)
        if (townBuildingContaining('0,0', x * 16 + 8, y * 16 + 8)?.id === forge.id) indoor = { x: x * 16 + 8, y: y * 16 + 8 };
    Object.assign(state.player, indoor!);
    const door = shellDoorstep(townShellFor(forge));
    const entrance = { x: Math.round((forge.footprint.tileX + door.x) * 16), y: Math.round((forge.footprint.tileY + door.y) * 16) };
    const raider = enemy(state, 'stalker', entrance.x, entrance.y + 4 * 16); raider.chasingPlayer = true;
    expect(raidPursuitPoint(state, raider)).toEqual(entrance);
    const before = structuredClone(state.restoration); const hp = state.player.hp;
    for (let i = 0; i < 240; i++) { state.tick++; advanceRaid(state); }
    expect(Math.hypot(raider.x - entrance.x, raider.y - entrance.y)).toBeLessThan(4 * 16);
    expect(state.player.hp).toBe(hp); expect(state.restoration).toEqual(before);
    expect(isTownBuildingServing(state, forge)).toBe(true);
    const restored = assertValidPortableSave(JSON.parse(JSON.stringify(portable(state)))).state;
    expect(restored.restoration).toEqual(before);
  });

  it('routes around an authored building instead of freezing at its wall', () => {
    const state = night(); state.restoration.fallenAtTick = 1; state.player.level = 8;
    state.player.x = 80.5 * 16; state.player.y = 77.5 * 16;
    const raider = enemy(state, 'scavenger', 70.5 * 16, 77.5 * 16); raider.chasingPlayer = true;
    const hp = state.player.hp;
    for (let i = 0; i < 900 && state.player.hp === hp; i++) { state.tick++; advanceRaid(state); }
    expect(state.player.hp).toBeLessThan(hp);
  });

  it('migrates schema 106 without changing restored chapters, property, or active raiders', () => {
    const state = night(); state.restoration.fallenAtTick = 1; state.restoration.maraStage = 'returned';
    enemy(state, 'scavenger', 40 * 16, 40 * 16); delete state.raidEmergences;
    const before = structuredClone(state);
    const result = migrateToCurrent(portable(state, 106));
    expect(result.migrated).toBe(true); expect(result.save.state.raidEmergences).toEqual([]);
    expect(result.save.state.restoration).toEqual(before.restoration);
    expect(result.save.state.buildings).toEqual(before.buildings); 
    // Save 170 names the wave as the source of its hunt bundle and changes nothing else.
    expect(result.save.state.raiders).toEqual(before.raiders.map((raider) => ({ ...raider, encounter: 'wave' })));
  });
});

describe('distinct wave roles', () => {
  function fight(kindId: RaiderKindId) {
    const state = night(); state.restoration.fallenAtTick = 1;
    state.buildings = [...enclosedEnvironment(30, 82, 3, 3, 'indoor'),
      { id: 'base-purifier', definitionId: 'air-purifier', tileX: 31, tileY: 83 }];
    state.player.x = 45 * 16 + 8; state.player.y = 85 * 16 + 8;
    const raider = enemy(state, kindId, 35 * 16 + 8, 85 * 16 + 8);
    return { state, raider };
  }
  it('Scavengers converge directly and remember the player beyond detection range', () => {
    const { state, raider } = fight('scavenger'); raider.chasingPlayer = true;
    const before = raider.x; advanceRaid(state);
    expect(raider.x).toBeGreaterThan(before); expect(raider.y).toBe(85 * 16 + 8);
    state.player.x += 15 * 16; advanceRaid(state); expect(raider.chasingPlayer).toBe(true);
  });
  it('Breakers keep attacking the base rather than following a distant player', () => {
    const { state, raider } = fight('breaker'); raider.chasingPlayer = true;
    const before = raider.x; advanceRaid(state); expect(raider.x).toBeLessThan(before);
  });
  it('Breakers retaliate when the player comes within melee range', () => {
    const { state, raider } = fight('breaker'); state.player.x = raider.x + 16;
    const hp = state.player.hp; advanceRaid(state); expect(raider.impactTick).toBeGreaterThan(state.tick);
    state.tick = raider.impactTick!; advanceRaid(state); expect(state.player.hp).toBeLessThan(hp);
  });
  it('Stalkers detect from farther away and pick a flank rather than the player centre', () => {
    const { state, raider } = fight('stalker');
    const point = raidPursuitPoint(state, raider); expect(point.y).not.toBe(state.player.y);
    advanceRaid(state); expect(raider.chasingPlayer).toBe(true);
  });
  it('post-respawn protection prevents every role from landing a hit', () => {
    for (const kindId of ['scavenger', 'breaker', 'stalker'] as const) {
      const { state, raider } = fight(kindId); state.player.x = raider.x;
      state.respawnProtectionUntilTick = state.tick + 120;
      const hp = state.player.hp; advanceRaid(state); expect(state.player.hp).toBe(hp);
    }
  });
});
