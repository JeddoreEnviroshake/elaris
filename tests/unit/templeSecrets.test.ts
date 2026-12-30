import { describe, expect, it } from 'vitest';
import { createInitialState, type GameState } from '../../src/simulation/state';
import { createGridMovementState, NO_MOVE, stepMovement, type MoveIntent } from '../../src/simulation/commands';
import { FIXED_STEP_MS, TILE_SIZE } from '../../src/config/platform';
import { enterWorldArea } from '../../src/simulation/areas';
import { castSelectedMagic } from '../../src/simulation/magicAbilities';
import { isLevitating, magicShieldActive, selectMagic, unlockMagic, type MagicAbility } from '../../src/simulation/magicStatus';
import {
  enterTemple, leaveTemple, performTempleInteraction, templeGuidance, nearbyTempleInteraction, templeTileBlocked, templeTileBridged, templeTileFlooded, templeTileWindWall,
} from '../../src/simulation/temples';
import { templeLayoutTerrain } from '../../src/simulation/templeTerrain';
import { templeDefinition, type TempleLayout } from '../../src/content/temples';
import { EQUIPMENT } from '../../src/content/equipment';
import { GALE } from '../../src/content/spells';
import { migrateToCurrent } from '../../src/persistence/migrations';
import { APP_VERSION, CONTENT_VERSION, SAVE_SCHEMA_VERSION, WORLD_GEN_VERSION } from '../../src/config/versions';
import { BRANNOC_ARMOUR_STOCK } from '../../src/simulation/districtServices';
import { GARRICK_ARMOUR_STOCK } from '../../src/simulation/townServices';

/**
 * Elemental temples step 8b: the backtrack secrets. Each earlier temple keeps a
 * relic behind a room that needs a later temple's spell: Earth's lava vault
 * (Levitation), Fire's slag gallery (Shield), Water's choir loft (Gale).
 */
const px = (tile: number) => (tile + .5) * TILE_SIZE;
type SecretTemple = 'earth' | 'fire' | 'water';
const SECRETS: Record<SecretTemple, { relic: string; equipment: string }> = {
  earth: { relic: 'e-relic', equipment: 'deepstone-greaves' },
  fire: { relic: 'f-relic', equipment: 'slagforged-gauntlets' },
  water: { relic: 'w-relic', equipment: 'choirsilk-hood' },
};

/** A character back from the Air Temple: every spell, 70 max MP. */
function veteran(spells: readonly MagicAbility[] = ['fireball', 'levitation', 'shield', 'gale']): GameState {
  const state = createInitialState(91);
  state.wildCreatures = []; state.raiders = []; state.resourceNodes = []; state.buildings = []; state.containers = [];
  state.player.level = 24;
  for (const spell of spells) unlockMagic(state, spell);
  state.player.maxMana = 70; state.player.mana = 70;
  for (const id of ['earth', 'fire', 'water', 'air'] as const)
    state.elementalTemples.temples[id] = { ...state.elementalTemples.temples[id], entered: true, discovered: true, gateOpen: true, bossDefeated: true, rewardClaimed: true };
  return state;
}

class Run {
  readonly movement = createGridMovementState();
  constructor(readonly state: GameState) {}
  get layout(): TempleLayout { return templeDefinition(this.state.templeInstance!.templeId).layout!; }
  at(tileX: number, tileY: number): this { this.state.player.x = px(tileX); this.state.player.y = px(tileY); return this.tick(5); }
  tick(count = 1, intent: MoveIntent = NO_MOVE): this {
    for (let index = 0; index < count; index++) stepMovement(this.state, intent, FIXED_STEP_MS, this.movement);
    return this;
  }
  hold(dx: number, dy: number, ticks: number): this { return this.tick(ticks, { x: dx, y: dy, slow: false, continuous: true }); }
  tile() { return { x: Math.floor(this.state.player.x / TILE_SIZE), y: Math.floor(this.state.player.y / TILE_SIZE) }; }
  spell(spell: MagicAbility, targetX = 0, targetY = 0): this {
    selectMagic(this.state, spell); this.state.actionCooldownUntilTick = 0;
    const result = castSelectedMagic(this.state, { x: px(targetX) - this.state.player.x || 1, y: px(targetY) - this.state.player.y });
    expect(result.ok, result.message).toBe(true);
    return this;
  }
  gale(dx: number): this { return this.spell('gale', this.tile().x + dx * 5, this.tile().y).tick(GALE.ticks + 2); }
  interact(): string {
    this.state.actionCooldownUntilTick = 0;
    const result = performTempleInteraction(this.state);
    expect(result.ok, result.message).toBe(true);
    this.tick(2);
    return result.message;
  }
  open(x: number, y: number): boolean {
    const terrain = templeLayoutTerrain(this.layout, x, y);
    if (templeTileBlocked(this.state, x, y) || templeTileWindWall(this.state, x, y)) return false;
    return (terrain === 'ground' && !templeTileFlooded(this.state, x, y)) || (terrain === 'deep-water' && templeTileBridged(this.state, x, y));
  }
  /** Walk a 4-neighbour path with the real movement code. */
  walk(toX: number, toY: number): this {
    const from = this.tile();
    const parent = new Map<string, string | null>([[`${from.x},${from.y}`, null]]); const queue = [[from.x, from.y]];
    while (queue.length) {
      const [x, y] = queue.shift()!;
      if (x === toX && y === toY) break;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const key = `${x! + dx!},${y! + dy!}`;
        if (!parent.has(key) && this.open(x! + dx!, y! + dy!)) { parent.set(key, `${x},${y}`); queue.push([x! + dx!, y! + dy!]); }
      }
    }
    expect(parent.has(`${toX},${toY}`), `no path from ${from.x},${from.y} to ${toX},${toY}`).toBe(true);
    const path: Array<[number, number]> = [];
    for (let key: string | null = `${toX},${toY}`; key; key = parent.get(key) ?? null) path.unshift(key.split(',').map(Number) as [number, number]);
    for (const [x, y] of path.slice(1)) {
      for (let guard = 0; guard < 120; guard++) {
        const dx = px(x) - this.state.player.x, dy = px(y) - this.state.player.y;
        if (Math.abs(dx) <= 1 && Math.abs(dy) <= 1) break;
        this.tick(1, { x: dx, y: dy, slow: false, continuous: true });
        expect(this.state.pendingRespawn, 'fell while walking').toBeNull();
      }
    }
    return this;
  }
  reachable(fromX: number, fromY: number, toX: number, toY: number): boolean {
    const seen = new Set([`${fromX},${fromY}`]); const queue = [[fromX, fromY]];
    while (queue.length) {
      const [x, y] = queue.shift()!;
      if (x === toX && y === toY) return true;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x! + dx!, ny = y! + dy!, key = `${nx},${ny}`;
        if (!seen.has(key) && this.open(nx, ny)) { seen.add(key); queue.push([nx, ny]); }
      }
    }
    return false;
  }
}

function inside(id: SecretTemple, state = veteran()): Run {
  const temple = templeDefinition(id);
  const [areaX, areaY] = temple.areaKey.split(',').map(Number);
  enterWorldArea(state, areaX!, areaY!);
  state.wildCreatures = []; state.raiders = [];
  state.player.x = px(temple.door.tileX); state.player.y = px(temple.door.tileY + 1);
  const result = enterTemple(state, id);
  expect(result.ok, result.message).toBe(true);
  return new Run(state).tick(2);
}

function takeRelic(run: Run, id: SecretTemple): void {
  const { relic, equipment } = SECRETS[id];
  const def = run.layout.parts.find(part => part.id === relic)!;
  run.walk(def.x, def.y + 1);
  expect(nearbyTempleInteraction(run.state)?.label).toContain(EQUIPMENT.find(item => item.id === equipment)!.name);
  expect(run.interact()).toContain('temple relic');
  expect(run.state.equipment.map(item => item.definitionId)).toContain(equipment);
  expect(run.state.elementalTemples.temples[id].secretClaimed).toBe(true);
  expect(run.state.elementalTemples.temples[id].solvedChambers).toContain('secret');
  expect(nearbyTempleInteraction(run.state)).toBeNull();
}

describe('Backtrack secrets: layouts and relics', () => {
  it('puts one relic in each earlier temple, on floor, with a goal that names no spell', () => {
    for (const id of ['earth', 'fire', 'water'] as const) {
      const layout = templeDefinition(id).layout!;
      const relics = layout.parts.filter(def => def.kind === 'secret-relic');
      expect(relics.map(def => def.id), id).toEqual([SECRETS[id].relic]);
      expect(templeLayoutTerrain(layout, relics[0]!.x, relics[0]!.y)).toBe('ground');
      const chamber = layout.chambers.find(candidate => candidate.id === 'secret')!;
      expect(chamber.solvedBy).toBe(SECRETS[id].relic);
      // It names what fails, never the spell that works: that is for the player to find.
      expect(chamber.goal).not.toContain({ earth: 'Levitation', fire: 'Shield', water: 'Gale' }[id]);
      const ids = layout.parts.map(def => def.id);
      expect(new Set(ids).size, id).toBe(ids.length);
    }
    expect(templeDefinition('air').layout!.parts.some(def => def.kind === 'secret-relic')).toBe(false);
  });

  it('keeps the relics out of every shop, cache and drop', () => {
    const relics = EQUIPMENT.filter(item => item.templeRelic).map(item => item.id);
    expect(relics).toEqual(['deepstone-greaves', 'slagforged-gauntlets', 'choirsilk-hood']);
    for (const id of relics) { expect(BRANNOC_ARMOUR_STOCK).not.toContain(id); expect(GARRICK_ARMOUR_STOCK).not.toContain(id); }
  });
});

describe('Earth: the Lava Vault needs Levitation', () => {
  it('shows the vault across the lava from the hub, and feet or a Gale dash cannot cross it', () => {
    const run = inside('earth').at(88, 82);
    expect(run.reachable(88, 82, 90, 64)).toBe(false);
    run.hold(0, -1, 120);
    expect(run.tile().y).toBe(80);
    // One Gale dash lands in the lava: back on the lip.
    run.gale(0); run.spell('gale', 88, 70).tick(GALE.ticks + 6);
    expect(run.tile().y).toBeGreaterThanOrEqual(80);
    expect(run.state.pendingRespawn).toBeNull();
  });

  it('levitates over the moat to the Deepstone Greaves, once', () => {
    const run = inside('earth').at(88, 81);
    run.spell('levitation');
    expect(isLevitating(run.state)).toBe(true);
    for (let guard = 0; guard < 240 && run.tile().y > 67; guard++) run.hold(0, -1, 1);
    run.spell('levitation').tick(60);
    expect(isLevitating(run.state)).toBe(false);
    expect(run.state.pendingRespawn).toBeNull();
    expect(templeGuidance(run.state)?.title).toBe('The Lava Vault');
    takeRelic(run, 'earth');
    // Re-entering: the plinth stays bare.
    leaveTemple(run.state);
    const again = inside('earth', run.state);
    expect(again.state.templeInstance!.parts['e-relic']).toEqual({ kind: 'secret-relic', claimed: true });
  });
});

describe('Fire: the Slag Gallery needs Shield', () => {
  it('kills anyone who walks it unshielded', () => {
    const run = inside('fire').at(89, 123);
    run.hold(1, 0, 60 * 4);
    expect(run.state.pendingRespawn).not.toBeNull();
  });

  it('a Shield carries you through to the Slagforged Gauntlets', () => {
    const run = inside('fire').at(89, 123);
    // Just after a fall, so the whole Shield is spent walking.
    const before = (run.state.templeInstance!.parts['f-slag'] as { nextStrikeTick: number }).nextStrikeTick;
    for (let guard = 0; guard < 120 && (run.state.templeInstance!.parts['f-slag'] as { nextStrikeTick: number }).nextStrikeTick === before; guard++) run.tick();
    const hp = run.state.player.hp;
    run.spell('shield');
    expect(magicShieldActive(run.state)).toBe(true);
    run.walk(109, 123);
    expect(magicShieldActive(run.state)).toBe(true);
    expect(run.state.player.hp).toBe(hp);
    takeRelic(run, 'fire');
  });
});

describe('Water: the Choir Loft needs Gale', () => {
  it('walls of wind turn back feet and Levitation', () => {
    const run = inside('water').at(95, 115);
    expect(run.reachable(95, 115, 109, 116)).toBe(false);
    run.hold(1, 0, 60);
    expect(run.tile().x).toBe(96);
    run.spell('levitation').hold(1, 0, 60);
    expect(run.tile().x).toBe(96);
  });

  it('Gale dashes through both walls and the headwind to the Choirsilk Hood, and back out', () => {
    const run = inside('water').at(96, 115);
    let dashes = 0;
    for (let guard = 0; guard < 60 * 10 && run.tile().x < 105; guard++) {
      if (run.state.tick >= run.state.actionCooldownUntilTick && run.state.player.mana >= GALE.manaCost) { run.gale(1); dashes += 1; } else run.tick();
    }
    expect(run.tile().x).toBeGreaterThanOrEqual(105);
    expect(dashes).toBeLessThanOrEqual(3);
    takeRelic(run, 'water');
    // Home again, with the headwind at your back.
    run.walk(105, 115);
    for (let guard = 0; guard < 60 * 10 && run.tile().x > 96; guard++) {
      if (run.state.tick >= run.state.actionCooldownUntilTick && run.state.player.mana >= GALE.manaCost) run.gale(-1); else run.tick();
    }
    expect(run.tile().x).toBeLessThanOrEqual(96);
  });
});

describe('Backtrack secrets: saves', () => {
  it('fills the new rooms into a save made inside an older temple instance', () => {
    const run = inside('water');
    const save = { meta: { saveVersion: SAVE_SCHEMA_VERSION, worldGenVersion: WORLD_GEN_VERSION, contentVersion: CONTENT_VERSION, appVersion: APP_VERSION, savedAt: 0 }, state: run.state };
    const old = JSON.parse(JSON.stringify(save));
    old.meta.saveVersion = 142; old.meta.contentVersion = 112;
    for (const id of ['w-loft-1', 'w-loft-headwind', 'w-loft-2', 'w-relic']) delete old.state.templeInstance.parts[id];
    const loaded = migrateToCurrent(old).save.state;
    expect(loaded.templeInstance!.parts['w-relic']).toEqual({ kind: 'secret-relic', claimed: false });
    expect(loaded.templeInstance!.parts['w-loft-1']).toEqual({ kind: 'wind-wall' });
    // Without the migration the missing part is refused, not silently loaded.
    const unmigrated = JSON.parse(JSON.stringify(save));
    delete unmigrated.state.templeInstance.parts['w-relic'];
    expect(() => migrateToCurrent(unmigrated)).toThrow(/temple part/);
  });
});

describe('temple treasure messages', () => {
  it.each(Object.keys(SECRETS) as SecretTemple[])('marks the %s relic as treasure, so its message waits for the player', id => {
    const state = veteran();
    const temple = templeDefinition(id);
    const [areaX, areaY] = temple.areaKey.split(',').map(Number);
    enterWorldArea(state, areaX!, areaY!);
    state.player.x = px(temple.door.tileX); state.player.y = px(temple.door.tileY + 1);
    expect(enterTemple(state, id).ok).toBe(true);
    const relic = temple.layout!.parts.find(part => part.id === SECRETS[id].relic)!;
    state.player.x = px(relic.x); state.player.y = px(relic.y + 1);
    const result = performTempleInteraction(state);
    expect(result.ok, result.message).toBe(true);
    expect(result.treasure).toEqual({ name: EQUIPMENT.find(item => item.id === SECRETS[id].equipment)!.name, place: temple.name });
    // Only the find itself: pressing again is an ordinary line.
    expect(performTempleInteraction(state).treasure).toBeUndefined();
  });
});
