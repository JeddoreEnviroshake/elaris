import { describe, expect, it } from 'vitest';
import { TILE_SIZE } from '../../src/config/platform';
import { createInitialState, type GameState, type RaiderState } from '../../src/simulation/state';
import { newWildCreature } from '../../src/simulation/worldGeneration';
import { canonicalizeGameState } from '../../src/simulation/determinism';
import { advancePlayerArrows, fireDirectionalArrow, fireFireball, fireLightningBolt, homingFor, playerArrows } from '../../src/simulation/playerArrows';
import { castAreaSpell, takeSpellVisuals } from '../../src/simulation/spellAreas';
import { migrateToCurrent } from '../../src/persistence/migrations';
import { distanceToSegment } from '../../src/presentation/tapLock';
import { APP_VERSION, CONTENT_VERSION, SAVE_SCHEMA_VERSION, WORLD_GEN_VERSION } from '../../src/config/versions';

function world(): GameState {
  const state = createInitialState(77);
  state.unlockedMagic = ['lightning', 'fireball'];
  state.player.x = 600; state.player.y = 600;
  state.wildCreatures = []; state.raiders = []; state.resourceNodes = []; state.buildings = [];
  state.tools = [{ instanceId: 'bow-test', definitionId: 'bow', durability: 120, maxDurability: 120, powerRank: 0, speedRank: 0, durabilityRank: 0 }];
  state.equippedToolId = 'bow-test'; state.inventory.arrow = 10;
  return state;
}
function raider(state: GameState, x: number, y = 0): RaiderState {
  const enemy: RaiderState = { id: `raider-${state.raiders.length}`, kindId: 'scavenger', x: 600 + x, y: 600 + y, hp: 100, maxHp: 100, level: 1, targetBuildingId: null, nextAttackTick: 0 };
  state.raiders.push(enemy);
  return enemy;
}
function run(state: GameState, ticks: number): void {
  for (let tick = 0; tick < ticks; tick++) { state.tick++; advancePlayerArrows(state); }
}
/** A unit vector `degrees` off due east. */
const off = (degrees: number) => ({ x: Math.cos(degrees * Math.PI / 180), y: Math.sin(degrees * Math.PI / 180) });

describe('locked projectiles curve toward their target', () => {
  it('a locked arrow fired a little wide curves in and hits; the same shot unlocked misses', () => {
    for (const locked of [true, false]) {
      const state = world(), target = raider(state, TILE_SIZE * 5);
      fireDirectionalArrow(state, off(14), 0, locked ? { kind: 'raider', id: target.id } : null);
      run(state, 40);
      expect(target.hp < 100).toBe(locked);
    }
  });

  it('follows a raider that steps aside after release', () => {
    const state = world(), target = raider(state, TILE_SIZE * 6);
    fireDirectionalArrow(state, { x: 1, y: 0 }, 0, { kind: 'raider', id: target.id });
    run(state, 3); target.y += TILE_SIZE; run(state, 40);
    expect(target.hp).toBeLessThan(100);
  });

  it('is not a guaranteed hit: a target far off the flight is given up on', () => {
    const state = world(), target = raider(state, TILE_SIZE * 2, TILE_SIZE * 3);
    fireDirectionalArrow(state, { x: 1, y: 0 }, 0, { kind: 'raider', id: target.id });
    run(state, 2);
    expect(playerArrows(state)[0]?.homing).toBeDefined();
    target.x = 600 - TILE_SIZE * 3; target.y = 600; // now behind the arrow
    run(state, 1);
    expect(playerArrows(state)[0]?.homing).toBeUndefined();
    run(state, 40);
    expect(target.hp).toBe(100);
  });

  it('pulls an arrow aimed too high back down to body height', () => {
    for (const locked of [true, false]) {
      const state = world(), target = raider(state, TILE_SIZE * 6);
      fireDirectionalArrow(state, { x: 1, y: 0 }, 16, locked ? { kind: 'raider', id: target.id } : null);
      run(state, 40);
      expect(target.hp < 100).toBe(locked);
    }
  });

  it.each(['lightning', 'fireball'] as const)('a locked %s curves onto a creature', (kind) => {
    const state = world();
    const creature = newWildCreature('locked', 'snarlfox', 600 + TILE_SIZE * 2.5, 600);
    state.wildCreatures = [creature]; const hp = creature.hp;
    state.player.mana = state.player.maxMana;
    const fire = kind === 'lightning' ? fireLightningBolt : fireFireball;
    expect(fire(state, off(13), 0, { kind: 'creature', id: creature.id }).ok).toBe(true);
    run(state, 30);
    expect(creature.hp).toBeLessThan(hp);
  });

  it('bow arrows ignore resource locks; spells follow them', () => {
    expect(homingFor({ kind: 'resource', id: 'tree-1' }, 'arrow')).toBeUndefined();
    expect(homingFor({ kind: 'resource', id: 'tree-1' }, 'fireball')).toEqual({ kind: 'resource', id: 'tree-1' });
    expect(homingFor({ kind: 'facility', id: 'bench' }, 'lightning')).toBeUndefined();
  });

  it('stays integer-only and deterministic through save and reload mid-curve', () => {
    const state = world(), target = raider(state, TILE_SIZE * 7, TILE_SIZE);
    fireDirectionalArrow(state, { x: 1, y: 0 }, 5, { kind: 'raider', id: target.id });
    run(state, 5);
    expect(() => canonicalizeGameState(state)).not.toThrow();
    const save = { meta: { saveVersion: SAVE_SCHEMA_VERSION, worldGenVersion: WORLD_GEN_VERSION, contentVersion: CONTENT_VERSION, appVersion: APP_VERSION, savedAt: 0 }, state };
    const loaded = migrateToCurrent(JSON.parse(JSON.stringify(save))).save.state;
    run(state, 30); run(loaded, 30);
    expect(canonicalizeGameState(loaded)).toBe(canonicalizeGameState(state));
  });
});

describe('Chain Lightning with a lock', () => {
  it('arcs to the locked enemy first even when another is nearer the aim', () => {
    const state = world();
    state.player.mana = state.player.maxMana;
    raider(state, TILE_SIZE * 2);
    const locked = raider(state, 0, TILE_SIZE * 3);
    expect(castAreaSpell(state, 'chain-lightning', { x: 1, y: 0 }, 0, { kind: 'raider', id: locked.id }).ok).toBe(true);
    const chain = takeSpellVisuals(state).find(visual => visual.kind === 'chain')!;
    expect(chain.points[1]).toEqual({ x: locked.x, y: locked.y });
  });
});

describe('tap-lock picking geometry', () => {
  it('measures distance to a body span, clamped to its ends', () => {
    expect(distanceToSegment(5, 5, { x: 0, y: 0 }, { x: 0, y: 10 })).toBe(5);
    expect(distanceToSegment(0, 13, { x: 0, y: 0 }, { x: 0, y: 10 })).toBe(3);
    expect(distanceToSegment(3, 4, { x: 0, y: 0 }, { x: 0, y: 0 })).toBe(5);
  });
});
