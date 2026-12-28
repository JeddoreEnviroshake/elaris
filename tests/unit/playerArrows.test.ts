import { spendAttributePoint } from '../../src/simulation/characterProgression';
import { describe, expect, it } from 'vitest';
import { RESOURCE_NODE_KINDS } from '../../src/config/balance';
import { advanceResourceRenewal } from '../../src/simulation/gameplayCommands';
import { applyGameBalance, validateGameBalance } from '../../src/simulation/admin';
import { TILE_SIZE } from '../../src/config/platform';
import { createInitialState, type GameState, type RaiderState } from '../../src/simulation/state';
import { newWildCreature } from '../../src/simulation/worldGeneration';
import { canonicalizeGameState } from '../../src/simulation/determinism';
import { firePlayerShot, playerShotDamage, playerShotRangePx } from '../../src/simulation/raids';
import { advancePlayerArrows, fireLightningBolt, lightningDamage, autoTargetLightningAim, autoTargetArrowAim, fireDirectionalArrow, playerArrows, playerArrowDropSlope, takePlayerArrowHits } from '../../src/simulation/playerArrows';
import { migrateToCurrent } from '../../src/persistence/migrations';
import { APP_VERSION, CONTENT_VERSION, SAVE_SCHEMA_VERSION, WORLD_GEN_VERSION } from '../../src/config/versions';

function world(): GameState {
  const state = createInitialState(77);
  state.unlockedMagic = ['lightning'];
  state.player.x = 600; state.player.y = 600;
  state.wildCreatures = []; state.raiders = []; state.resourceNodes = []; state.buildings = [];
  state.tools = [{ instanceId: 'bow-test', definitionId: 'bow', durability: 120, maxDurability: 120, powerRank: 0, speedRank: 0, durabilityRank: 0 }];
  state.equippedToolId = 'bow-test'; state.inventory.arrow = 10;
  return state;
}
function raider(state: GameState, offsetX: number, offsetY = 0): RaiderState {
  const enemy: RaiderState = { id: `raider-${state.raiders.length}`, kindId: 'drifter', x: 600 + offsetX, y: 600 + offsetY, hp: 100, maxHp: 100, level: 1, targetBuildingId: null, nextAttackTick: 0 };
  state.raiders.push(enemy);
  return enemy;
}
function run(state: GameState, ticks: number): void {
  for (let tick = 0; tick < ticks; tick++) { state.tick++; advancePlayerArrows(state); }
}
function portable(state: GameState, version = SAVE_SCHEMA_VERSION) {
  return { meta: { saveVersion: version, worldGenVersion: WORLD_GEN_VERSION, contentVersion: CONTENT_VERSION, appVersion: APP_VERSION, savedAt: 0 }, state };
}

describe('directional bow arrows', () => {
  it('can shoot over a knee-high Scavenger or target its body', () => {
    const levelShot = world();
    const missed = raider(levelShot, 32);
    missed.kindId = 'scavenger';
    fireDirectionalArrow(levelShot, { x: 1, y: 0 });
    run(levelShot, 32);
    expect(missed.hp).toBe(100);

    const aimedShot = world();
    const target = raider(aimedShot, 32);
    target.kindId = 'scavenger';
    const aim = autoTargetArrowAim(aimedShot, { x: 1, y: 0 });
    fireDirectionalArrow(aimedShot, aim.direction, aim.pitchDegrees);
    run(aimedShot, 32);
    expect(target.hp).toBeLessThan(100);
  });
  it.each(['arrow', 'lightning'] as const)('aims an elevated %s down toward a selected ground enemy', (kind) => {
    const state = world(), enemy = raider(state, 48); state.player.elevation = 2200;
    const aim = autoTargetArrowAim(state, { x: 1, y: 0 }, 0, { kind: 'raider', id: enemy.id }, playerShotRangePx(state), kind);
    expect(aim.pitchDegrees).toBeLessThan(0);
    const result = kind === 'arrow' ? fireDirectionalArrow(state, aim.direction, aim.pitchDegrees) : fireLightningBolt(state, aim.direction, aim.pitchDegrees);
    expect(result.ok).toBe(true); run(state, 40); expect(enemy.hp).toBeLessThan(100);
  });
  it('spends ammunition, wear and cooldown even when firing at empty ground', () => {
    const state = world();
    expect(fireDirectionalArrow(state, { x: 1, y: 0 }).ok).toBe(true);
    expect(state.inventory.arrow).toBe(9);
    expect(state.tools[0]!.durability).toBe(119);
    expect(fireDirectionalArrow(state, { x: 1, y: 0 }).ok).toBe(false);
    expect(state.inventory.arrow).toBe(9);
    run(state, 60);
    expect(playerArrows(state)).toHaveLength(0);
  });

  it('hits during flight, rather than at release, and never steers toward a moving raider', () => {
    const state = world(); const target = raider(state, 64);
    fireDirectionalArrow(state, { x: 1, y: 0 });
    expect(target.hp).toBe(100);
    run(state, 3);
    target.y += TILE_SIZE * 2;
    run(state, 30);
    expect(target.hp).toBe(100);
    expect(takePlayerArrowHits(state)).toHaveLength(0);
  });

  it('hits the first body in its path across creatures and raiders', () => {
    const state = world(); const target = raider(state, 64);
    const creature = newWildCreature('interceptor', 'snarlfox', 632, 600);
    state.wildCreatures = [creature]; const before = creature.hp;
    fireDirectionalArrow(state, { x: 1, y: 0 }); run(state, 30);
    expect(creature.hp).toBeLessThan(before);
    expect(target.hp).toBe(100);
    expect(takePlayerArrowHits(state)).toEqual([expect.objectContaining({ kind: 'creature', id: creature.id })]);
  });

  it('can hit a raider that walks into the shot after release', () => {
    const state = world(); const target = raider(state, 64, 40);
    fireDirectionalArrow(state, { x: 1, y: 0 }); run(state, 3);
    target.y = 600; run(state, 20);
    expect(target.hp).toBeLessThan(100);
    expect(takePlayerArrowHits(state)).toHaveLength(1);
  });

  it('falls gradually throughout flight and keeps the bow range upgrade effective', () => {
    const state = world(); fireDirectionalArrow(state, { x: 1, y: 0 });
    const heights: number[] = [];
    for (let sample = 0; sample < 4; sample++) {
      run(state, 5); heights.push(playerArrows(state)[0]!.height);
    }
    expect(heights[0]).toBeLessThan(1.05);
    expect(heights[1]).toBeLessThan(heights[0]!);
    expect(heights[2]).toBeLessThan(heights[1]!);
    expect(heights[3]).toBeCloseTo(0.25);
    expect(playerArrows(state)[0]!.distance).toBeCloseTo(6 * TILE_SIZE);
    run(state, 6); expect(playerArrows(state)).toHaveLength(0);
    state.tools[0]!.powerRank = 2;
    expect(playerShotRangePx(state)).toBe(Math.round(6 * TILE_SIZE * 1.4));
    fireDirectionalArrow(state, { x: 1, y: 0 }); run(state, 20);
    expect(playerArrows(state)[0]!.height).toBeGreaterThan(heights[3]!);
    expect(playerArrows(state)[0]!.height).toBeLessThan(1.05);
  });

  it('turns down smoothly across the range boundary rather than pitching sharply', () => {
    const range = 6 * TILE_SIZE;
    expect(playerArrowDropSlope(0, range)).toBeCloseTo(0);
    const before = playerArrowDropSlope(range - 0.01, range);
    const at = playerArrowDropSlope(range, range);
    const after = playerArrowDropSlope(range + 0.01, range);
    expect(before).toBeLessThan(0);
    expect(before).toBeCloseTo(at, 3);
    expect(after).toBeCloseTo(at, 3);
    expect(playerArrowDropSlope(range, range * 1.4)).toBeGreaterThan(at);
  });

  it('still hits an auto-targeted enemy at the base and upgraded bow range', () => {
    for (const rank of [0, 2]) {
      const state = world(); state.tools[0]!.powerRank = rank;
      const target = raider(state, playerShotRangePx(state));
      const aim = autoTargetArrowAim(state, { x: 0, y: 1 });
      fireDirectionalArrow(state, aim.direction, aim.pitchDegrees);
      run(state, 40);
      expect(target.hp).toBeLessThan(100);
      expect(takePlayerArrowHits(state)).toHaveLength(1);
    }
  });

  it('uses the view pitch without snapping a shot onto a body below it', () => {
    const state = world(); const target = raider(state, 64);
    fireDirectionalArrow(state, { x: 1, y: 0 }, 45); run(state, 30);
    expect(target.hp).toBe(100);
  });

  it('does not switch to melee or spend anything with an empty quiver', () => {
    const state = world(); state.inventory.arrow = 0; const target = raider(state, 8);
    expect(fireDirectionalArrow(state, { x: 1, y: 0 }).ok).toBe(false);
    expect(target.hp).toBe(100); expect(state.tools[0]!.durability).toBe(120);
    expect(playerArrows(state)).toHaveLength(0);
  });

  it('discards arrows on travel and protects the opening Tuftle', () => {
    const state = world(); fireDirectionalArrow(state, { x: 1, y: 0 });
    state.currentArea.key = '1,0'; run(state, 1);
    expect(playerArrows(state)).toHaveLength(0);
    const opening = createInitialState(77);
    const tuftle = opening.wildCreatures.find((creature) => creature.id.includes('opening'));
    expect(tuftle).toBeDefined();
    state.currentArea.key = '0,0'; state.tick = state.actionCooldownUntilTick;
    state.onboarding = opening.onboarding;
    state.wildCreatures = [{ ...tuftle!, x: 632, y: 600 }];
    const hp = state.wildCreatures[0]!.hp;
    fireDirectionalArrow(state, { x: 1, y: 0 }); run(state, 30);
    expect(state.wildCreatures[0]!.hp).toBe(hp);
  });

  it('preserves integer-only deterministic flight through save and reload', () => {
    const state = world(); raider(state, 64);
    fireDirectionalArrow(state, { x: 5, y: 0 }); run(state, 4);
    expect(() => canonicalizeGameState(state)).not.toThrow();
    const loaded = migrateToCurrent(JSON.parse(JSON.stringify(portable(state)))).save.state;
    run(state, 20); run(loaded, 20);
    expect(canonicalizeGameState(loaded)).toBe(canonicalizeGameState(state));
    const old = world();
    delete (old as Partial<GameState>).playerArrowFlight;
    expect(migrateToCurrent(portable(old, 94)).save.state.playerArrowFlight).toBeNull();
  });
});


describe('bow automatic targeting', () => {
  it('aims at the selected creature ahead of a nearer raider and still resolves a physical hit', () => {
    const state = world(); raider(state, 24);
    const creature = newWildCreature('selected', 'craghopper', 600, 536);
    state.wildCreatures = [creature]; const hp = creature.hp;
    const aim = autoTargetArrowAim(state, { x: 1, y: 0 }, 45, { kind: 'creature', id: creature.id });
    expect(aim).toEqual({ direction: { x: 0, y: -1 }, pitchDegrees: 0, target: { kind: 'creature', id: 'selected' } });
    fireDirectionalArrow(state, aim.direction, aim.pitchDegrees);
    expect(creature.hp).toBe(hp);
    run(state, 20); expect(creature.hp).toBeLessThan(hp);
  });

  it('acquires the nearest raider before hostile wildlife when no target is selected', () => {
    const state = world(); raider(state, 64); raider(state, 0, -32);
    state.wildCreatures = [newWildCreature('nearby', 'snarlfox', 608, 600)];
    expect(autoTargetArrowAim(state, { x: -1, y: 0 }).direction).toEqual({ x: 0, y: -1 });
    state.raiders = [];
    expect(autoTargetArrowAim(state, { x: -1, y: 0 }).direction).toEqual({ x: 1, y: 0 });
  });

  it('does not acquire an out-of-range target until the bow range is upgraded', () => {
    const state = world(); const target = raider(state, 0, -112);
    const preferred = { kind: 'raider' as const, id: target.id };
    expect(autoTargetArrowAim(state, { x: 1, y: 0 }, 30, preferred)).toEqual({ direction: { x: 1, y: 0 }, pitchDegrees: 30 });
    state.tools[0]!.powerRank = 1;
    expect(autoTargetArrowAim(state, { x: 1, y: 0 }, 30, preferred).direction).toEqual({ x: 0, y: -1 });
  });

  it('keeps the collision hitbox when aiming at a target behind another creature', () => {
    const state = world(); const target = raider(state, 0, -64);
    const creature = newWildCreature('interceptor', 'craghopper', 600, 568);
    state.wildCreatures = [creature]; const hp = creature.hp;
    const aim = autoTargetArrowAim(state, { x: 1, y: 0 }, 0, { kind: 'raider', id: target.id });
    fireDirectionalArrow(state, aim.direction, aim.pitchDegrees); run(state, 30);
    expect(creature.hp).toBeLessThan(hp); expect(target.hp).toBe(100);
  });

  it('leaves neutral wildlife alone unless selected', () => {
    const state = world();
    state.wildCreatures = [newWildCreature('neutral', 'tuftle', 600, 568)];
    expect(autoTargetArrowAim(state, { x: 1, y: 0 }).direction).toEqual({ x: 1, y: 0 });
    expect(autoTargetArrowAim(state, { x: 1, y: 0 }, 0, { kind: 'creature', id: 'neutral' }).direction).toEqual({ x: 0, y: -1 });
  });
});


describe('Bolt', () => {
  it('cannot fire before learning from Lyra', () => {
    const state = createInitialState(77);
    const mana = state.player.mana;
    expect(fireLightningBolt(state, { x: 1, y: 0 }).ok).toBe(false);
    expect(state.player.mana).toBe(mana);
    expect(playerArrows(state)).toEqual([]);
  });
  it('costs 2 MP per shot, works bare-handed, and repeats after a quarter second', () => {
    const state = world(); state.equippedToolId = null; state.player.mana = 4;
    const stamina = state.player.stamina;
    expect(fireLightningBolt(state, { x: 1, y: 0 }).ok).toBe(true);
    expect(state.player.mana).toBe(2);
    expect(state.player.stamina).toBe(stamina);
    expect(state.inventory.arrow).toBe(10);
    expect(fireLightningBolt(state, { x: 1, y: 0 }).message).toBe('Not ready yet');
    run(state, state.gameBalance.lightning.cooldownTicks);
    expect(fireLightningBolt(state, { x: 1, y: 0 }).ok).toBe(true);
    expect(state.player.mana).toBe(0);
    run(state, state.gameBalance.lightning.cooldownTicks);
    expect(fireLightningBolt(state, { x: 1, y: 0 }).message).toBe('Not enough MP');
    expect(playerArrows(state)).toHaveLength(0);
  });

  it('hits only the first body, and points left in the retired Magic stat add nothing', () => {
    const state = world(); state.player.attributes.magic = 3;
    const first = raider(state, TILE_SIZE * 2);
    const second = raider(state, TILE_SIZE * 3);
    fireLightningBolt(state, { x: 1, y: 0 });
    expect(first.hp).toBe(100);
    run(state, 10);
    expect(first.hp).toBe(92); expect(second.hp).toBe(100);
    expect(state.tools[0]!.durability).toBe(120);
    expect(takePlayerArrowHits(state)).toEqual([expect.objectContaining({ damage: 8, projectileKind: 'lightning' })]);
  });

  it('expires at three tiles without the bow gravity or overrun, and uses its own aiming range', () => {
    const state = world(); const distant = raider(state, state.gameBalance.lightning.rangePx + TILE_SIZE);
    const aim = autoTargetArrowAim(state, { x: 0, y: 1 }, 0, { kind: 'raider', id: distant.id }, state.gameBalance.lightning.rangePx);
    expect(aim.direction).toEqual({ x: 0, y: 1 });
    fireLightningBolt(state, { x: 1, y: 0 }); run(state, 5);
    expect(playerArrows(state)[0]!.height).toBe(1.05);
    run(state, 1); expect(playerArrows(state)).toHaveLength(0);
    expect(distant.hp).toBe(100);
  });

  it('damages and provokes wildlife and preserves spell flight through a save', () => {
    const state = world(); const creature = newWildCreature('spell-target', 'snarlfox', 632, 600);
    state.wildCreatures = [creature]; const hp = creature.hp;
    fireLightningBolt(state, { x: 1, y: 0 });
    const saved = migrateToCurrent(JSON.parse(JSON.stringify(portable(state)))).save.state;
    expect(saved.playerArrowFlight!.arrows[0]!.kind).toBe('lightning');
    run(saved, 8);
    expect(saved.wildCreatures[0]!.hp).toBe(hp - 8);
    expect(saved.wildCreatures[0]!.aggroUntilTick).toBeGreaterThan(saved.tick);
    expect(() => canonicalizeGameState(saved)).not.toThrow();
  });

  it('does not cast on defeat or invalid aim, and clears spells on travel', () => {
    const state = world(); const mana = state.player.mana;
    expect(fireLightningBolt(state, { x: NaN, y: 0 }).ok).toBe(false);
    expect(state.player.mana).toBe(mana);
    fireLightningBolt(state, { x: 1, y: 0 });
    state.currentArea.key = '1,0'; run(state, 1);
    expect(playerArrows(state)).toHaveLength(0);
    state.pendingRespawn = { cause: 'creature' } as GameState['pendingRespawn'];
    expect(fireLightningBolt(state, { x: 1, y: 0 }).message).toBe('Cannot cast while defeated');
  });
});


describe('lightning objects and Global settings', () => {
  it.each(RESOURCE_NODE_KINDS)('damages %s without tool requirements, and awards normal harvest and renewal on depletion', kind => {
    const state = world(); state.equippedToolId = null;
    const node = { id: 'spell-node', kind, x: 632, y: 600, hp: 1, maxHp: 1, respawnAtTick: null as number | null };
    state.resourceNodes = [node];
    const object = state.gameBalance.objects[kind];
    const collected = state.resourcesCollected[object.resource];
    const mana = state.player.mana;
    expect(autoTargetLightningAim(state, { x: 0, y: 1 }, 0, { kind: 'resource', id: node.id }).direction).toEqual({ x: 1, y: 0 });
    fireLightningBolt(state, { x: 1, y: 0 }); run(state, 8);
    expect(node.hp).toBe(0);
    expect(node.respawnAtTick).toBeGreaterThan(state.tick);
    expect(state.resourcesCollected[object.resource]).toBeGreaterThan(collected);
    expect(state.player.mana).toBe(mana - 2);
    expect(takePlayerArrowHits(state)[0]).toMatchObject({ kind: 'resource', damage: 1, killed: true });
    state.tick = node.respawnAtTick!;
    expect(advanceResourceRenewal(state)).toBe(true);
    expect(node.hp).toBe(1);
  });

  it('stops at a wall before an enemy, and destroys storage through the normal spill path', () => {
    const state = world();
    state.buildings = [{ id: 'wall', definitionId: 'wood-wall', tileX: 39, tileY: 37, boundaryEdge: 'west', hp: 1 }];
    const enemy = raider(state, 44);
    fireLightningBolt(state, { x: 1, y: 0 }); run(state, 8);
    expect(state.buildings).toHaveLength(0); expect(enemy.hp).toBe(100);
    expect(takePlayerArrowHits(state)[0]).toMatchObject({ kind: 'structure', damage: 1, killed: true });
    state.tick = state.actionCooldownUntilTick;
    state.raiders = [];
    state.buildings = [{ id: 'box', definitionId: 'field-cache', tileX: 39, tileY: 37,
      hp: 1, storage: { wood: 4, stone: 0, fiber: 0 } }];
    fireLightningBolt(state, { x: 1, y: 0 }); run(state, 8);
    expect(state.buildings).toHaveLength(0);
    expect(state.groundDrops.some(drop => drop.resource === 'wood' && drop.amount === 4)).toBe(true);
  });

  it('honours range, speed, MP, cooldown and per-target damage from Global values', () => {
    const state = world(); state.player.mana = 10;
    const draft = structuredClone(state.gameBalance);
    Object.assign(draft.lightning, { manaCost: 3, cooldownTicks: 6, rangePx: 128, speedPxPerSecond: 60 });
    draft.lightning.damageByTarget.tree = 7;
    expect(applyGameBalance(state, draft).ok).toBe(true);
    const node = { id: 'tree', kind: 'tree' as const, x: 680, y: 600, hp: 20, maxHp: 20, respawnAtTick: null };
    state.resourceNodes = [node];
    fireLightningBolt(state, { x: 1, y: 0 }); run(state, 10);
    expect(state.player.mana).toBe(7); expect(state.actionCooldownUntilTick).toBe(6);
    expect(playerArrows(state)[0]!.distance).toBe(10); expect(node.hp).toBe(20);
    run(state, 100); expect(node.hp).toBe(13);
    expect(state.tools[0]!.durability).toBe(120);
    expect(validateGameBalance({ ...draft, lightning: { ...draft.lightning, cooldownTicks: 0 } })).toContain('Bolt');
    expect(validateGameBalance({ ...draft, lightning: { ...draft.lightning, manaCost: -1 } })).toContain('Bolt');
    expect(validateGameBalance({ ...draft, lightning: { ...draft.lightning, damageByTarget: { ...draft.lightning.damageByTarget, stone: .5 } } })).toContain('Bolt');
  });

  it('adds spell settings to older saves without changing existing balance edits', () => {
    const state = world(); state.gameBalance.hands.actionTicks = 47;
    const previous = portable(state, 97);
    delete (previous.state.gameBalance as unknown as Record<string, unknown>)['lightning'];
    const loaded = migrateToCurrent(JSON.parse(JSON.stringify(previous))).save.state;
    expect(loaded.gameBalance.lightning.manaCost).toBe(2);
    expect(loaded.gameBalance.lightning.damageByTarget.metal).toBe(1);
    expect(loaded.gameBalance.hands.actionTicks).toBe(47);
  });
});


it('a disabled lightning target relationship passes through to an enabled target', () => {
  const state = world();
  state.gameBalance.lightning.damageByTarget.tree = 0;
  const tree = { id: 'disabled-tree', kind: 'tree' as const, x: 616, y: 600, hp: 10, maxHp: 10, respawnAtTick: null };
  state.resourceNodes = [tree]; const enemy = raider(state, 36);
  fireLightningBolt(state, { x: 1, y: 0 }); run(state, 8);
  expect(tree.hp).toBe(10); expect(enemy.hp).toBe(92);
});


describe('damage progression and target multipliers', () => {
  it.each([[10_000, 8], [15_000, 12], [20_000, 16], [2_500, 2], [0, 0]])(
    'scales lightning by %i bps', (multiplier, expected) => {
      const state = world();
      state.gameBalance.lightning.damageMultiplierBpsByTarget.raider = multiplier;
      const enemy = raider(state, 32);
      fireLightningBolt(state, { x: 1, y: 0 }); run(state, 8);
      expect(enemy.hp).toBe(100 - expected);
    });

  it('applies a usable staff before object, structure and creature multipliers', () => {
    const state = world();
    state.tools.push({ instanceId: 'staff', definitionId: 'magic-staff', durability: 100, maxDurability: 240,
      powerRank: 0, speedRank: 0, durabilityRank: 0 });
    state.equippedToolId = 'staff';
    for (const target of ['tree', 'structure', 'creature'] as const) {
      state.gameBalance.lightning.damageMultiplierBpsByTarget[target] = 20_000;
      expect(lightningDamage(state, target)).toBe(target === 'creature' ? 52 : 38);
    }
    state.tools[1]!.durability = 0;
    expect(lightningDamage(state, 'tree')).toBe(2);
    state.resourceNodes = [{ id: 'magic-tree', kind: 'tree', x: 632, y: 600, hp: 40, maxHp: 40, respawnAtTick: null }];
    fireLightningBolt(state, { x: 1, y: 0 }); run(state, 8);
    expect(state.resourceNodes[0]!.hp).toBe(38);
  });

  it('scales arrows by the kind of body actually hit', () => {
    const state = world(); state.player.attributes.dexterity = 3;
    const base = playerShotDamage(state, null);
    state.gameBalance.tools.bow.damageMultiplierBpsByTarget.raider = 15_000;
    const enemy = raider(state, 32);
    fireDirectionalArrow(state, { x: 1, y: 0 }); run(state, 12);
    expect(enemy.hp).toBe(100 - Math.round(base * 1.5));
  });

  it('preserves old base rates and round-trips fractional multipliers in saves', () => {
    const state = world(); state.gameBalance.lightning.damageByTarget.tree = 9;
    const old = JSON.parse(JSON.stringify(portable(state, 98)));
    for (const loadout of [old.state.gameBalance.hands, old.state.gameBalance.lightning, ...Object.values(old.state.gameBalance.tools)]) {
      delete (loadout as Record<string, unknown>)['damageMultiplierBpsByTarget'];
    }
    const migrated = migrateToCurrent(old).save.state;
    expect(migrated.gameBalance.lightning.damageByTarget.tree).toBe(9);
    expect(migrated.gameBalance.tools['iron-axe'].damageMultiplierBpsByTarget.tree).toBe(10_000);
    migrated.gameBalance.lightning.damageMultiplierBpsByTarget.tree = 2_500;
    const restored = migrateToCurrent(JSON.parse(JSON.stringify(portable(migrated)))).save.state;
    expect(restored.gameBalance.lightning.damageMultiplierBpsByTarget.tree).toBe(2_500);
    expect(() => canonicalizeGameState(restored)).not.toThrow();
  });
});


it('Magic is retired: it takes no points and adds no lightning damage', () => {
  const state = world(); state.player.attributePoints = 1;
  const initial = lightningDamage(state, 'creature');
  expect(spendAttributePoint(state, 'magic')).toBe(false);
  state.player.attributes.magic = 5;
  expect(lightningDamage(state, 'creature')).toBe(initial);
});

it('arrows pass through a creature whose damage multiplier is disabled', () => {
  const state = world();
  state.gameBalance.tools.bow.damageMultiplierBpsByTarget.creature = 0;
  const creature = newWildCreature('disabled-creature', 'snarlfox', 616, 600);
  state.wildCreatures = [creature]; const hp = creature.hp;
  const enemy = raider(state, 36);
  fireDirectionalArrow(state, { x: 1, y: 0 }); run(state, 12);
  expect(creature.hp).toBe(hp);
  expect(enemy.hp).toBe(100 - playerShotDamage(state));
});

it('each bow deals its own damage, even when it breaks or is put away mid-flight', () => {
  const state = world();
  state.tools.push({ ...state.tools[0]!, instanceId: 'ancient', definitionId: 'ancient-bow', durability: 1 });
  state.gameBalance.tools.bow.shotDamage = 10;
  state.gameBalance.tools['ancient-bow'].shotDamage = 30;
  state.gameBalance.tools['ancient-bow'].damageMultiplierBpsByTarget.raider = 20_000;
  const enemy = raider(state, 32);
  fireDirectionalArrow(state, { x: 1, y: 0 }); run(state, 12);
  expect(enemy.hp).toBe(90);

  state.equippedToolId = 'ancient'; state.tick += 100;
  expect(fireDirectionalArrow(state, { x: 1, y: 0 }).message).toContain('Bow broke');
  state.equippedToolId = 'bow-test'; run(state, 12);
  expect(enemy.hp).toBe(30);
});

it('the instant shot that breaks a bow still deals that bow\'s damage', () => {
  const state = world();
  state.tools[0] = { ...state.tools[0]!, definitionId: 'ancient-bow', durability: 1 };
  state.gameBalance.tools['ancient-bow'].shotDamage = 30;
  const enemy = raider(state, 32);
  expect(firePlayerShot(state, enemy.id).ok).toBe(true);
  expect(state.equippedToolId).toBeNull();
  expect(enemy.hp).toBe(70);
});
