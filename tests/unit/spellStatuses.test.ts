import { describe, expect, it } from 'vitest';
import { TILE_SIZE } from '../../src/config/platform';
import { APP_VERSION, CONTENT_VERSION, SAVE_SCHEMA_VERSION, WORLD_GEN_VERSION } from '../../src/config/versions';
import { migrateToCurrent } from '../../src/persistence/migrations';
import { advanceRoamers, damageRaider } from '../../src/simulation/raids';
import { advanceSpellField, areaSpellDamage, launchAreaPacket } from '../../src/simulation/spellAreas';
import { buildSpellPacket, castWithPacket, type PacketEffect } from '../../src/simulation/spellPacket';
import {
  SPELL_CONTROL_IMMUNITY_TICKS, SPELL_SHOVE_TICKS, hasSpellStatus, spellMoveStep, spellStatusTargets, spellStatusesOn, spellWeakenedDamage,
} from '../../src/simulation/spellStatus';
import { createInitialState, type GameState, type RaiderState } from '../../src/simulation/state';

function world(): GameState {
  const state = createInitialState(91);
  state.player.x = 600; state.player.y = 600; state.player.mana = 60; state.player.maxMana = 60;
  state.wildCreatures = []; state.raiders = []; state.resourceNodes = []; state.buildings = [];
  return state;
}

function raider(id: string, x: number, y: number, extra: Partial<RaiderState> = {}): RaiderState {
  return { id, kindId: 'drifter', x, y, hp: 500, maxHp: 500, level: 1, targetBuildingId: null, nextAttackTick: 0, ...extra };
}

/** A damage-free nova around the player that applies `onHit` to everything inside two tiles. */
function pulse(state: GameState, ...onHit: PacketEffect[]): void {
  const packet = { ...buildSpellPacket(state, 'flame-nova', definition => areaSpellDamage(state, definition)),
    damage: { kind: 'flat', hp: 0 } as const, onHit };
  state.actionCooldownUntilTick = 0;
  expect(castWithPacket(state, packet, ready => launchAreaPacket(state, ready, { x: 1, y: 0 }, 0)).ok).toBe(true);
}

function run(state: GameState, ticks: number, roam = false): void {
  for (let i = 0; i < ticks; i++) { state.tick += 1; advanceSpellField(state); if (roam) advanceRoamers(state); }
}

describe('movement statuses', () => {
  it('chill moves a body at 60% of its speed, exactly, even at 1 px a tick', () => {
    const state = world();
    state.raiders.push(raider('r', 616, 600));
    pulse(state, { kind: 'chill', ticks: 600 });
    let one = 0, two = 0;
    for (let i = 0; i < 10; i++) { one += spellMoveStep(state, 'raider', 'r', 1); two += spellMoveStep(state, 'raider', 'r', 2); state.tick += 1; }
    expect(one).toBe(6);
    expect(two).toBe(12);
    expect(spellMoveStep(state, 'raider', 'other', 2)).toBe(2);
  });

  it('a rooted roamer stays put for the root, then has its full stride back', () => {
    const state = world();
    // Open ground east of the town walls; the player walks off so it heads home.
    state.player.x = 700;
    const roamer = raider('roam', 700 + TILE_SIZE, 600, { roaming: true, homeX: 700 + TILE_SIZE * 12, homeY: 600 });
    state.raiders.push(roamer);
    pulse(state, { kind: 'root', ticks: 60 });
    state.player.x = 3000;
    const before = { x: roamer.x, y: roamer.y };
    run(state, 59, true);
    expect({ x: roamer.x, y: roamer.y }).toEqual(before);
    run(state, 2, true);
    expect(spellMoveStep(state, 'raider', 'roam', 2)).toBe(2);
  });

  it('knockback pushes a body away over a tenth of a second; pull drags it in but never past', () => {
    const state = world();
    const pushed = raider('push', 600 + TILE_SIZE, 600);
    state.raiders.push(pushed);
    pulse(state, { kind: 'knockback', px: 30 });
    expect(spellMoveStep(state, 'raider', 'push', 2)).toBe(0);
    run(state, SPELL_SHOVE_TICKS + 2);
    expect(pushed.x).toBe(600 + TILE_SIZE + 30);
    expect(hasSpellStatus(state, 'raider', 'push', 'shove')).toBe(false);

    const pulled = world();
    const near = raider('pull', 600 + 12, 600);
    pulled.raiders.push(near);
    pulse(pulled, { kind: 'pull', px: 60 });
    run(pulled, SPELL_SHOVE_TICKS + 2);
    expect(near.x).toBeGreaterThanOrEqual(600);
    expect(near.x).toBeLessThan(612);
  });

  it('a wall stops a knockback where it is', () => {
    const state = world();
    state.buildings = [{ id: 'wall', definitionId: 'wood-wall', tileX: 39, tileY: 37, boundaryEdge: 'west', hp: 10 }];
    const body = raider('r', 616, 600);
    state.raiders.push(body);
    pulse(state, { kind: 'knockback', px: 48 });
    run(state, SPELL_SHOVE_TICKS + 2);
    expect(body.x).toBeGreaterThan(616);
    expect(body.x).toBeLessThanOrEqual(39 * TILE_SIZE);
  });
});

describe('damage statuses', () => {
  it('weaken cuts the damage a body deals to three quarters, never to nothing', () => {
    const state = world();
    state.raiders.push(raider('r', 616, 600));
    pulse(state, { kind: 'weaken', ticks: 120 });
    expect(spellWeakenedDamage(state, 'raider', 'r', 20)).toBe(15);
    expect(spellWeakenedDamage(state, 'raider', 'r', 1)).toBe(1);
    expect(spellWeakenedDamage(state, 'raider', 'other', 20)).toBe(20);
  });

  it('mark makes the next hit from any source 30% harder, then is spent', () => {
    const state = world();
    const body = raider('r', 616, 600);
    state.raiders.push(body);
    pulse(state, { kind: 'mark', ticks: 300 });
    damageRaider(state, body, 10, 'other');
    expect(body.hp).toBe(487);
    damageRaider(state, body, 10, 'other');
    expect(body.hp).toBe(477);
  });

  it('a burn pulse does not spend a mark', () => {
    const state = world();
    const body = raider('r', 616, 600);
    state.raiders.push(body);
    pulse(state, { kind: 'mark', ticks: 300 }, { kind: 'burn', damage: 2, pulses: 2 });
    run(state, 31);
    expect(body.hp).toBe(498);
    expect(hasSpellStatus(state, 'raider', 'r', 'mark')).toBe(true);
  });
});

describe('status bookkeeping', () => {
  it('root, like stun, will not take again inside its immunity window; other statuses refresh', () => {
    const state = world();
    state.raiders.push(raider('r', 616, 600));
    pulse(state, { kind: 'root', ticks: 30 }, { kind: 'soak', ticks: 30 });
    run(state, 31);
    expect(hasSpellStatus(state, 'raider', 'r', 'root')).toBe(false);
    pulse(state, { kind: 'root', ticks: 30 }, { kind: 'soak', ticks: 30 });
    expect(hasSpellStatus(state, 'raider', 'r', 'root')).toBe(false);
    expect(hasSpellStatus(state, 'raider', 'r', 'soak')).toBe(true);
    run(state, SPELL_CONTROL_IMMUNITY_TICKS);
    pulse(state, { kind: 'root', ticks: 30 });
    expect(hasSpellStatus(state, 'raider', 'r', 'root')).toBe(true);
  });

  it('lists each affected body once with its statuses, for the markers', () => {
    const state = world();
    state.raiders.push(raider('a', 616, 600), raider('b', 600, 616));
    pulse(state, { kind: 'chill', ticks: 60 }, { kind: 'shock', ticks: 60 }, { kind: 'mark', ticks: 60 });
    expect(spellStatusesOn(state, 'raider', 'a')).toEqual(['chill', 'shock', 'mark']);
    expect(spellStatusTargets(state).map(entry => entry.id).sort()).toEqual(['a', 'b']);
  });

  it('saves and reloads every status, and rejects a step on anything but a shove', () => {
    const state = world();
    state.raiders.push(raider('r', 616, 600));
    pulse(state, { kind: 'chill', ticks: 60 }, { kind: 'root', ticks: 60 }, { kind: 'soak', ticks: 60 }, { kind: 'shock', ticks: 60 },
      { kind: 'mark', ticks: 60 }, { kind: 'weaken', ticks: 60 }, { kind: 'knockback', px: 30 });
    const portable = (s: unknown) => ({
      meta: { saveVersion: SAVE_SCHEMA_VERSION, worldGenVersion: WORLD_GEN_VERSION, contentVersion: CONTENT_VERSION, appVersion: APP_VERSION, savedAt: 0 }, state: s });
    expect(migrateToCurrent(portable(state)).save.state).toEqual(state);
    const bad = structuredClone(state);
    bad.spellField!.effects.find(effect => effect.kind === 'chill')!.dx = 3;
    expect(() => migrateToCurrent(portable(bad))).toThrow();
  });
});
