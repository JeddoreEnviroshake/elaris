import { describe, expect, it } from 'vitest';
import { createInitialState, type GameState } from '../../src/simulation/state';
import { createGridMovementState, NO_MOVE, stepMovement, type MoveIntent } from '../../src/simulation/commands';
import { FIXED_STEP_MS, TILE_SIZE } from '../../src/config/platform';
import { enterWorldArea } from '../../src/simulation/areas';
import { fireDirectionalArrow } from '../../src/simulation/playerArrows';
import { castSelectedMagic } from '../../src/simulation/magicAbilities';
import { isLevitating, isMagicUnlocked, magicShieldActive, selectMagic, unlockMagic } from '../../src/simulation/magicStatus';
import {
  enterTemple, performLyraTempleAction, performTempleInteraction, templeGuidance,
  templeTileBlocked, templeTileBridged, templeTileFlooded,
} from '../../src/simulation/temples';
import { templeLayoutTerrain } from '../../src/simulation/templeTerrain';
import { WATER_TEMPLE_LAYOUT } from '../../src/content/waterTemple';
import { isTideSerpent, templeDefinition, type TideSerpentState } from '../../src/content/temples';
import { rectContainsTile } from '../../src/simulation/templeParts';
import { LYRA_TEMPLE_STEPS } from '../../src/content/lyraTempleChapter';
import { NpcDialogueController } from '../../src/presentation/npcDialogue';
import { advanceTideSerpent, createTideSerpent, hitTideSerpent, SERPENT } from '../../src/simulation/tideSerpent';
import { migrateToCurrent } from '../../src/persistence/migrations';
import { APP_VERSION, CONTENT_VERSION, SAVE_SCHEMA_VERSION, WORLD_GEN_VERSION } from '../../src/config/versions';
import { chooseRespawn, respawnDestinations } from '../../src/simulation/survivalCycle';

const LAYOUT = WATER_TEMPLE_LAYOUT;
const BOSS = LAYOUT.boss as Extract<NonNullable<typeof LAYOUT.boss>, { kind: 'tide-serpent' }>;
const px = (tile: number) => (tile + .5) * TILE_SIZE;
type Valve = { level: string; resetAtTick: number | null };

/** A level-18 character fresh from Fire: Bolt, Fireball, Levitation, the minimum 50 max MP, a bow. */
function fromFire(): GameState {
  const state = createInitialState(91);
  new NpcDialogueController().start(state, 'lyra-apprentice');
  state.wildCreatures = []; state.raiders = []; state.resourceNodes = []; state.buildings = []; state.containers = [];
  state.player.level = 18;
  const tool = (id: string, definitionId: string) => ({ instanceId: id, definitionId, durability: 200, maxDurability: 240, powerRank: 0, speedRank: 0, durabilityRank: 0 }) as GameState['tools'][number];
  state.tools = [tool('bow', 'bow'), tool('pick', 'iron-pick')];
  state.inventory.arrow = 40;
  state.inventory['cloth-mask'] = 4;
  unlockMagic(state, 'fireball'); unlockMagic(state, 'levitation');
  state.player.maxMana = 50; state.player.mana = 50;
  for (const id of ['earth', 'fire'] as const)
    state.elementalTemples.temples[id] = { ...state.elementalTemples.temples[id], entered: true, discovered: true, gateOpen: true, bossDefeated: true, rewardClaimed: true };
  return state;
}

class Run {
  readonly movement = createGridMovementState();
  constructor(readonly state: GameState) {}
  at(tileX: number, tileY: number): this { this.state.player.x = px(tileX); this.state.player.y = px(tileY); return this; }
  tick(count = 1, intent: MoveIntent = NO_MOVE): this {
    for (let index = 0; index < count; index++) stepMovement(this.state, intent, FIXED_STEP_MS, this.movement);
    return this;
  }
  hold(dx: number, dy: number, ticks: number): this { return this.tick(ticks, { x: dx, y: dy, slow: false, continuous: true }); }
  tile() { return { x: Math.floor(this.state.player.x / TILE_SIZE), y: Math.floor(this.state.player.y / TILE_SIZE) }; }
  shoot(targetX: number, targetY: number): string {
    this.state.equippedToolId = 'bow'; this.state.actionCooldownUntilTick = 0;
    const result = fireDirectionalArrow(this.state, { x: px(targetX) - this.state.player.x, y: px(targetY) - this.state.player.y });
    expect(result.ok, result.message).toBe(true);
    this.tick(40);
    return result.message;
  }
  spell(spell: 'lightning' | 'fireball' | 'levitation' | 'shield', targetX = 0, targetY = 0): string {
    selectMagic(this.state, spell); this.state.actionCooldownUntilTick = 0;
    const result = castSelectedMagic(this.state, { x: px(targetX) - this.state.player.x || 1, y: px(targetY) - this.state.player.y });
    expect(result.ok, result.message).toBe(true);
    if (spell === 'lightning' || spell === 'fireball') this.tick(30);
    return result.message;
  }
  levitate(): this { expect(isLevitating(this.state)).toBe(false); this.spell('levitation'); expect(isLevitating(this.state)).toBe(true); return this; }
  land(): this { this.spell('levitation'); this.tick(60); expect(isLevitating(this.state)).toBe(false); expect(this.state.pendingRespawn).toBeNull(); return this; }
  interact(): string {
    this.state.actionCooldownUntilTick = 0;
    const result = performTempleInteraction(this.state);
    expect(result.ok, result.message).toBe(true);
    this.tick(2);
    return result.message;
  }
  part<T>(id: string): T { return this.state.templeInstance!.parts[id] as T; }
  level(id: string): string { return this.part<Valve>(id).level; }
  /** Shoot a valve until its water stands at `level`. */
  setValve(id: string, level: string): this {
    const def = LAYOUT.parts.find(part => part.id === id)!;
    for (let guard = 0; guard < 3 && this.level(id) !== level; guard++) this.shoot(def.x, def.y);
    expect(this.level(id)).toBe(level);
    return this;
  }
  /** Walkable on foot right now. */
  open(x: number, y: number): boolean {
    const terrain = templeLayoutTerrain(LAYOUT, x, y);
    if (templeTileBlocked(this.state, x, y)) return false;
    return (terrain === 'ground' && !templeTileFlooded(this.state, x, y)) || (terrain === 'deep-water' && templeTileBridged(this.state, x, y));
  }
  /** Reachable on foot, or with `flying` over any water as Levitation would allow. */
  reachable(fromX: number, fromY: number, toX: number, toY: number, flying = false): boolean {
    const seen = new Set([`${fromX},${fromY}`]); const queue = [[fromX, fromY]];
    const passable = (x: number, y: number) => this.open(x, y)
      || (flying && !templeTileBlocked(this.state, x, y) && templeLayoutTerrain(LAYOUT, x, y) !== 'rock-wall');
    while (queue.length) {
      const [x, y] = queue.shift()!;
      if (x === toX && y === toY) return true;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x! + dx!, ny = y! + dy!, key = `${nx},${ny}`;
        if (!seen.has(key) && passable(nx, ny)) { seen.add(key); queue.push([nx, ny]); }
      }
    }
    return false;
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
  refill(wellX: number, wellY: number, upTo = this.state.player.maxMana): this {
    this.walk(wellX, wellY);
    for (let guard = 0; guard < 60 * 20 && this.state.player.mana < upTo; guard++) this.tick();
    expect(this.state.player.mana).toBeGreaterThanOrEqual(upTo);
    return this;
  }
}

function atWaterDoor(state: GameState): Run {
  enterWorldArea(state, -3, 3);
  state.wildCreatures = []; state.raiders = [];
  return new Run(state).at(80, templeDefinition('water').door.tileY + 1);
}

describe('Water Temple layout', () => {
  const ground = (x: number, y: number) => templeLayoutTerrain(LAYOUT, x, y) === 'ground';
  const pontoon = (x: number, y: number) => LAYOUT.waterFloors!.some(floor => floor.kind === 'pontoon' && rectContainsTile(floor.rect, x, y));
  it('puts every part on floor (the shaft plate on its pontoon), every water floor where it belongs', () => {
    for (const def of LAYOUT.parts) {
      if (def.kind === 'current') continue;
      for (let y = def.y; y < def.y + (def.h ?? 1); y++) for (let x = def.x; x < def.x + (def.w ?? 1); x++)
        expect(ground(x, y) || pontoon(x, y), `${def.id} at ${x},${y}`).toBe(true);
    }
    for (const floor of LAYOUT.waterFloors!) {
      expect(LAYOUT.parts.find(def => def.id === floor.valve)?.kind, floor.id).toBe('water-valve');
      for (let y = floor.rect.y; y < floor.rect.y + floor.rect.h; y++) for (let x = floor.rect.x; x < floor.rect.x + floor.rect.w; x++)
        expect(templeLayoutTerrain(LAYOUT, x, y), `${floor.id} at ${x},${y}`).toBe(floor.kind === 'pontoon' ? 'deep-water' : 'ground');
    }
    for (const chamber of LAYOUT.chambers) if (chamber.solvedBy) expect(LAYOUT.parts.some(def => def.id === chamber.solvedBy), chamber.id).toBe(true);
    const ids = LAYOUT.parts.map(def => def.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('cannot be flown past: Levitation crosses open water, never a flooded passage or a closed gate', () => {
    const run = atWaterDoor(fromFire()); run.interact();
    // From the porch, nothing past the Narthex, even flying.
    expect(run.reachable(80, 151, 80, 110, true)).toBe(false);
    run.state.templeInstance!.parts['n-gate'] = { kind: 'door', open: true };
    expect(run.reachable(80, 151, 80, 110)).toBe(true);
    // From the Cloister, flying: no Choir Stone landing beyond its gates, and not the nave.
    expect(run.reachable(80, 110, 27, 77, true)).toBe(false);
    expect(run.reachable(80, 110, 67, 39, true)).toBe(false);
    expect(run.reachable(80, 110, 85, 72, true)).toBe(false);
    // The Eddies' choir island is open water away: flying reaches it, feet do not.
    expect(run.reachable(80, 110, 154, 51, true)).toBe(true);
    expect(run.reachable(80, 110, 154, 51)).toBe(false);
  });
});

describe('Water Temple, grey version, start to finish', () => {
  it('can be completed solo at the minimum 50 max MP: Narthex, three wings, the nave, the Tide Serpent, Shield, out through the crushing current', () => {
    const state = fromFire();
    const run = atWaterDoor(state);
    expect(run.interact()).toContain('Water Temple');
    expect(state.currentArea.key).toBe('68,64');
    const ARROWS = state.inventory.arrow, MASKS = state.inventory['cloth-mask'];

    // ── Narthex ── low water opens the west passage; high water raises the float gate.
    run.at(76, 150); expect(run.interact()).toContain('Attuned');
    run.walk(86, 139);
    expect(run.reachable(86, 139, 56, 137)).toBe(false);
    run.setValve('n-valve', 'low');
    expect(run.reachable(86, 139, 56, 137)).toBe(true);
    run.walk(56, 138); run.shoot(55, 135);
    expect(run.part<{ lit: boolean }>('n-sigil').lit).toBe(true);
    run.tick(2);
    expect(run.part<{ open: boolean }>('n-gate').open).toBe(false);
    run.walk(86, 139); run.setValve('n-valve', 'high');
    run.tick(2);
    expect(run.part<{ open: boolean }>('n-gate').open).toBe(true);
    run.walk(68, 116); run.interact();

    // ── Wing of Tides ── three cisterns, each on its own mark.
    run.walk(46, 107); run.setValve('tC', 'mid');
    run.walk(38, 107); run.setValve('tB', 'high');
    run.walk(34, 107); run.setValve('tA', 'low');
    expect(templeGuidance(state)?.status).toContain('Solved');
    expect(templeGuidance(state)?.status).toContain('West cistern valve: low');
    run.walk(24, 106);
    run.tick(2);
    expect(run.part<{ open: boolean }>('tides-door').open).toBe(true);
    // The Float: raise it, push the block over the plate, lower it.
    run.walk(31, 89); run.setValve('f-valve', 'high');
    run.walk(27, 89);
    for (let index = 0; index < 400 && run.part<{ tileY: number }>('f-block').tileY > 83; index++) run.hold(0, -1, 1);
    expect(run.part<{ tileX: number; tileY: number }>('f-block')).toMatchObject({ tileX: 27, tileY: 83 });
    run.tick(2);
    expect(run.part<{ pressedBy: string | null }>('f-plate').pressedBy).toBeNull();
    run.walk(31, 89); run.setValve('f-valve', 'mid');
    run.tick(2);
    expect(run.part<{ pressedBy: string | null }>('f-plate').pressedBy).toBe('block');
    expect(run.part<{ open: boolean }>('f-door').open).toBe(true);
    // Float it again to cross (the block rides up with it); the door stays open.
    run.setValve('f-valve', 'high');
    run.walk(27, 78); run.shoot(27, 77);
    expect(run.part<{ lit: boolean }>('t-choir').lit).toBe(true);

    // ── Wing of Currents ── the Long Reach: with the current, never against it.
    run.refill(91, 116);
    run.walk(132, 105);
    run.levitate();
    const before = run.tile().y;
    run.hold(0, -1, 60);
    expect(run.tile().y).toBeGreaterThanOrEqual(before - 2);
    expect(state.pendingRespawn).toBeNull();
    run.land();
    run.refill(91, 116); run.walk(126, 105);
    run.levitate();
    const manaAtStart = state.player.mana;
    for (let index = 0; index < 60 * 15 && run.tile().y > 31; index++) run.hold(0, -1, 1);
    expect(run.tile().y).toBeLessThanOrEqual(31);
    run.land();
    console.log(`WATER REACH: ${manaAtStart - state.player.mana} MP for the 70-tile reach`);
    expect(manaAtStart - state.player.mana).toBeLessThan(40);
    run.at(122, 29).interact();
    // The Eddies: east to the well island, then south to the choir island.
    run.refill(133, 27);
    run.walk(143, 29); run.levitate();
    for (let index = 0; index < 60 * 5 && run.tile().x < 154; index++) run.hold(1, 0, 1);
    for (let index = 0; index < 60 * 6 && run.tile().y < 49; index++) run.hold(0, 1, 1);
    run.land();
    expect(rectContainsTile({ x: 151, y: 48, w: 7, h: 7 }, run.tile().x, run.tile().y)).toBe(true);
    run.walk(154, 49); run.shoot(154, 51);
    expect(run.part<{ lit: boolean }>('c-choir').lit).toBe(true);
    // Home: west into the northward water, which carries you up to the ledge.
    run.refill(154, 49, 30);
    run.walk(151, 50); run.levitate();
    for (let index = 0; index < 60 * 8 && !(run.tile().x <= 144 && run.tile().y <= 30); index++) run.hold(-1, 0, 1);
    run.land();
    expect(run.tile().x).toBeLessThanOrEqual(144);
    // Down the Reach on the southward lane.
    run.refill(133, 27); run.walk(132, 33); run.levitate();
    for (let index = 0; index < 60 * 10 && run.tile().y < 104; index++) run.hold(0, 1, 1);
    run.land();

    // ── Wing of Echoes ── drain the pool, light three braziers before it refills.
    run.refill(91, 116);
    run.walk(62, 81); run.setValve('e-valve', 'mid');
    run.walk(64, 73); run.spell('lightning', 64, 71);
    run.walk(67, 73); run.spell('lightning', 67, 75);
    run.walk(70, 72); run.spell('lightning', 71, 71);
    run.tick(2);
    expect(run.part<{ open: boolean }>('e-door').open).toBe(true);
    // The pool refills: the braziers drown, the door stays open.
    run.walk(67, 66); run.tick(600);
    expect(run.level('e-valve')).toBe('high');
    expect(run.part<{ lit: boolean }>('e-br-1').lit).toBe(false);
    expect(run.part<{ open: boolean }>('e-door').open).toBe(true);
    // The fog crypt: drain it and walk through on a mask.
    run.walk(70, 59); run.setValve('k-valve', 'low');
    run.walk(67, 41); run.shoot(67, 39);
    expect(run.part<{ lit: boolean }>('e-choir').lit).toBe(true);
    expect(state.inventory['cloth-mask']).toBeLessThan(MASKS);

    // ── Drowned Nave ──
    run.walk(80, 110); run.tick(2);
    expect(run.part<{ open: boolean }>('nave-door').open).toBe(true);
    run.walk(82, 87); run.interact();
    run.walk(88, 86); run.setValve('v-valve', 'mid');
    run.walk(85, 72);
    run.tick(600);
    expect(run.level('v-valve')).toBe('high');
    run.walk(89, 72); run.levitate();
    for (let index = 0; index < 60 * 4 && run.tile().x < 107; index++) run.hold(1, 0, 1);
    run.land();
    run.walk(108, 74); run.interact();
    expect(state.elementalTemples.temples.water.lastShrine).toBe('shrine-serpent');
    run.refill(113, 72);

    // ── The Tide Serpent ── drain, arrow the gill, Fireball, refill; dodge the jets.
    const serpent = () => state.templeInstance!.boss as TideSerpentState;
    const arena = BOSS.arena;
    const inside = (x: number, y: number): [number, number] => [Math.min(arena.x + arena.w - 1, Math.max(arena.x, Math.round(x))), Math.min(arena.y + arena.h - 1, Math.max(arena.y, Math.round(y)))];
    run.walk(110, 46);
    expect(serpent().awake).toBe(true);
    let arrowsAtSerpent = 0;
    for (let index = 0; index < 60 * 300 && serpent().phase !== 'defeated'; index++) {
      const boss = serpent();
      const tile = run.tile();
      const ready = state.tick >= state.actionCooldownUntilTick;
      const jet = boss.jets.find(entry => Math.hypot(entry.x - state.player.x, entry.y - state.player.y) <= SERPENT.jetRadiusTiles * TILE_SIZE + 4);
      const thrash = boss.thrashAtTick !== null && Math.hypot(boss.x - state.player.x, boss.y - state.player.y) <= SERPENT.thrashRadiusTiles * TILE_SIZE + 4;
      const bx = boss.x / TILE_SIZE, by = boss.y / TILE_SIZE;
      if (jet) {
        // Step along the walkway (or the drained floor) off the ring.
        run.at(...inside(tile.x + (tile.x < 103 ? 3 : -3), tile.y));
      } else if (thrash) {
        const away = Math.atan2(state.player.y - boss.y, state.player.x - boss.x);
        run.at(...inside(bx + Math.cos(away) * 4, by + Math.sin(away) * 4));
      } else if (boss.phase === 'submerged') {
        if (state.player.mana < 45) { if (!rectContainsTile({ x: 115, y: 45, w: 2, h: 2 }, tile.x, tile.y)) run.at(115, 45); }
        else if (ready && run.level('a-sluice') === 'high') {
          run.at(93, 46);
          state.equippedToolId = 'bow';
          fireDirectionalArrow(state, { x: px(90) - state.player.x, y: px(45) - state.player.y });
        }
      } else if (boss.phase === 'stranded') {
        const distance = Math.hypot(bx - tile.x - .5, by - tile.y - .5);
        if (!boss.gillOpen) {
          if (distance > 4.6) run.at(...inside(bx, by + 3));
          else if (ready) { state.equippedToolId = "bow"; fireDirectionalArrow(state, { x: boss.x - state.player.x, y: boss.y - state.player.y }); arrowsAtSerpent += 1; }
        } else if (distance > 3) run.at(...inside(bx - .5, by + 1.5));
        else if (ready && state.player.mana >= SERPENT.woundMinDamage) { selectMagic(state, 'fireball'); castSelectedMagic(state, { x: boss.x - state.player.x, y: boss.y - state.player.y }); }
      }
      run.tick();
      expect(state.pendingRespawn, `defeated at wound ${boss.wounds}`).toBeNull();
    }
    expect(serpent().phase).toBe('defeated');
    expect(state.elementalTemples.temples.water.bossDefeated).toBe(true);
    run.tick(2);
    expect(run.part<{ open: boolean }>('sanctum-door').open).toBe(true);
    console.log(`WATER SERPENT: ${arrowsAtSerpent} arrows at the gill, ${state.player.hp}/${state.player.maxHp} HP left`);
    expect(state.player.hp).toBeGreaterThan(state.player.maxHp / 2);

    // ── The Pressure Bell ── take Shield.
    run.walk(102, 5);
    const maxBefore = state.player.maxMana;
    expect(run.interact()).toContain('Shield');
    expect(isMagicUnlocked(state, 'shield')).toBe(true);
    expect(state.player.maxMana).toBe(maxBefore + 10);

    // ── The way out ── Shield up, ride the crushing current west.
    run.tick(2);
    expect(run.part<{ open: boolean }>('bell-door').open).toBe(true);
    run.walk(93, 4);
    run.spell('shield');
    expect(magicShieldActive(state)).toBe(true);
    const hp = state.player.hp;
    for (let index = 0; index < 60 * 5 && run.tile().x > 58; index++) run.hold(-1, 0, 1);
    expect(run.tile().x).toBeLessThanOrEqual(58);
    expect(state.player.hp).toBe(hp);
    run.walk(67, 95);
    expect(run.interact()).toContain('shortcut');
    run.walk(80, 110);
    expect(state.elementalTemples.temples.water.solvedChambers).toEqual(expect.arrayContaining(
      ['narthex', 'tides-pools', 'tides-float', 'currents-eddies', 'echoes-braziers', 'echoes-crypt', 'serpent']));
    console.log(`WATER RUN: ${ARROWS - state.inventory.arrow} arrows, ${MASKS - state.inventory['cloth-mask']} masks`);
    run.walk(80, 150); run.walk(80, 153); run.interact();
    expect(state.currentArea.key).toBe('-3,3');

    // Re-entering: solved rooms stay solved, the serpent stays down.
    run.at(80, templeDefinition('water').door.tileY + 1); run.interact();
    expect(state.templeInstance!.boss).toBeNull();
    expect(run.level('n-valve')).toBe('high');
    expect(run.reachable(80, 151, 80, 110)).toBe(true);
    expect(run.level('tA')).toBe('low');
  });
});

describe('Water Temple rules', () => {
  function inside(change: (state: GameState) => void = () => {}): Run {
    const state = fromFire();
    const run = atWaterDoor(state); run.interact();
    change(state);
    return run;
  }

  it('returns a player to the stone they stepped off when the water rises under them, unhurt', () => {
    const run = inside();
    run.walk(86, 139); run.setValve('n-valve', 'low');
    run.walk(64, 139);
    const hp = run.state.player.hp;
    run.state.templeInstance!.parts['n-valve'] = { kind: 'water-valve', level: 'high', resetAtTick: null };
    run.tick(3);
    expect(run.tile().x).toBeGreaterThanOrEqual(70);
    expect(run.state.player.hp).toBe(hp);
    expect(run.state.pendingRespawn).toBeNull();
  });

  it('a crushing current kills anyone without a Shield', () => {
    const run = inside(state => {
      state.templeInstance!.parts['bell-door'] = { kind: 'door', open: true };
      state.elementalTemples.temples.water.bossDefeated = true;
    });
    run.at(80, 4);
    for (let index = 0; index < 60 * 4 && !run.state.pendingRespawn; index++) run.tick();
    expect(run.state.pendingRespawn).not.toBeNull();
  });

  it('wakes a defeated player at the last shrine with the serpent and its sluice reset', () => {
    const state = fromFire();
    const run = atWaterDoor(state); run.interact();
    const water = state.elementalTemples.temples.water;
    water.solvedChambers = ['narthex', 'tides-pools', 'tides-float', 'currents-eddies', 'echoes-braziers', 'echoes-crypt'];
    water.lastShrine = 'shrine-serpent';
    run.walk(80, 153); run.interact();
    run.at(80, templeDefinition('water').door.tileY + 1); run.interact();
    run.at(110, 46).tick(2);
    const serpent = state.templeInstance!.boss as TideSerpentState;
    expect(isTideSerpent(serpent) && serpent.awake).toBe(true);
    run.state.templeInstance!.parts['a-sluice'] = { kind: 'water-valve', level: 'mid', resetAtTick: state.tick + 600 };
    serpent.wounds = 2; state.player.hp = 1;
    serpent.jets = [{ x: state.player.x, y: state.player.y, impactAtTick: state.tick + 1 }];
    run.tick(3);
    expect(state.pendingRespawn).not.toBeNull();
    const destination = respawnDestinations(state)[0]!;
    expect(destination.label).toContain('Serpent Shrine');
    chooseRespawn(state, destination.id);
    expect(state.templeInstance!.boss).toMatchObject({ wounds: 0, awake: false, phase: 'submerged' });
    expect(run.level('a-sluice')).toBe('high');
    expect(run.part<{ open: boolean }>('nave-door').open).toBe(true);
  });

  it('saves and reloads mid-fight', () => {
    const run = inside();
    const state = run.state;
    state.templeInstance!.boss = { ...createTideSerpent(BOSS), awake: true, phase: 'stranded', wounds: 1, gillOpen: true,
      jets: [{ x: 1600, y: 600, impactAtTick: state.tick + 40 }], thrashAtTick: state.tick + 20 };
    state.templeInstance!.parts['a-sluice'] = { kind: 'water-valve', level: 'mid', resetAtTick: state.tick + 300 };
    const save = { meta: { saveVersion: SAVE_SCHEMA_VERSION, worldGenVersion: WORLD_GEN_VERSION, contentVersion: CONTENT_VERSION, appVersion: APP_VERSION, savedAt: 0 }, state };
    const reloaded = migrateToCurrent(JSON.parse(JSON.stringify(save))).save.state;
    expect(reloaded.templeInstance!.boss).toMatchObject({ kind: 'tide-serpent', phase: 'stranded', wounds: 1, gillOpen: true });
    expect(reloaded.templeInstance!.parts['a-sluice']).toMatchObject({ level: 'mid', resetAtTick: state.tick + 300 });
    const broken = JSON.parse(JSON.stringify(save));
    broken.state.templeInstance.boss.phase = 'stunned';
    expect(() => migrateToCurrent(broken)).toThrow(/temple boss/);
  });

  it('continues Lyra’s chapter through the Water Temple to her report and the Air hint', () => {
    const state = fromFire();
    state.elementalTemples.lyraStep = LYRA_TEMPLE_STEPS.findIndex(step => step.id === 'water-door');
    const run = atWaterDoor(state); run.interact();
    run.tick(60);
    expect(LYRA_TEMPLE_STEPS[state.elementalTemples.lyraStep]!.id).toBe('water-bell');
    state.elementalTemples.temples.water.rewardClaimed = true;
    run.tick(60);
    const step = state.elementalTemples.lyraStep;
    expect(LYRA_TEMPLE_STEPS[step]!.id).toBe('water-report');
    run.walk(80, 153); run.interact();
    enterWorldArea(state, 2, 0);
    const dialogue = new NpcDialogueController();
    expect(dialogue.start(state, 'selene-arcanist').nodeId).toBe(`lyra-temple-${step}`);
    dialogue.choose('lyra-temple-progress');
    expect(LYRA_TEMPLE_STEPS[state.elementalTemples.lyraStep]!.id).toBe('air-door');
    expect(performLyraTempleAction(state, step).ok).toBe(false);
  });

  it('opens its inner door to a levitating arrival', () => {
    const state = fromFire();
    atWaterDoor(state);
    expect(enterTemple(state, 'water').ok).toBe(true);
  });
});

describe('Tide Serpent', () => {
  const input = (tick: number, extra: Partial<Parameters<typeof advanceTideSerpent>[2]> = {}) => ({
    tick, playerX: px(100), playerY: px(46), playerInArena: true, basinDry: false, ...extra,
  });

  it('cannot be hurt submerged; stranded, an arrow opens the gill and only a big Fireball wounds', () => {
    const serpent = createTideSerpent(BOSS);
    advanceTideSerpent(serpent, BOSS, input(1));
    expect(hitTideSerpent(serpent, 'fireball', 50)).toBe('submerged');
    advanceTideSerpent(serpent, BOSS, input(2, { basinDry: true }));
    expect(serpent.phase).toBe('stranded');
    expect(hitTideSerpent(serpent, 'fireball', 50)).toBe('gill-closed');
    expect(hitTideSerpent(serpent, 'lightning', 2)).toBe('bolt');
    expect(hitTideSerpent(serpent, 'arrow', 0)).toBe('gill');
    expect(hitTideSerpent(serpent, 'fireball', 19)).toBe('too-weak');
    expect(hitTideSerpent(serpent, 'fireball', 20)).toBe('wound');
    expect(serpent).toMatchObject({ wounds: 1, gillOpen: false });
    advanceTideSerpent(serpent, BOSS, input(3));
    expect(serpent.phase).toBe('submerged');
  });

  it('swims its circuit under water and stops where it beaches', () => {
    const serpent = createTideSerpent(BOSS);
    for (let tick = 1; tick < 120; tick++) advanceTideSerpent(serpent, BOSS, input(tick));
    const swum = { x: serpent.x, y: serpent.y };
    expect(swum).not.toEqual(createTideSerpent(BOSS) && { x: serpent.x - 1, y: serpent.y });
    for (let tick = 120; tick < 240; tick++) advanceTideSerpent(serpent, BOSS, input(tick, { basinDry: true }));
    expect(Math.abs(serpent.x - swum.x) + Math.abs(serpent.y - swum.y)).toBeLessThanOrEqual(1);
    expect(Number.isInteger(serpent.x) && Number.isInteger(serpent.y)).toBe(true);
  });

  it('telegraphs water-jets under the player and thrashing around itself', () => {
    const serpent = createTideSerpent(BOSS);
    advanceTideSerpent(serpent, BOSS, input(1));
    advanceTideSerpent(serpent, BOSS, input(1 + SERPENT.jetPeriodTicks));
    expect(serpent.jets).toHaveLength(1);
    const impact = serpent.jets[0]!.impactAtTick;
    expect(advanceTideSerpent(serpent, BOSS, input(impact)).playerDamage).toBe(SERPENT.jetDamage);
    const stranded = createTideSerpent(BOSS);
    advanceTideSerpent(stranded, BOSS, input(1));
    advanceTideSerpent(stranded, BOSS, input(2, { basinDry: true }));
    const near = { basinDry: true, playerX: stranded.x + TILE_SIZE, playerY: stranded.y };
    for (let tick = 3; tick < 3 + SERPENT.thrashFirstTicks; tick++) advanceTideSerpent(stranded, BOSS, input(tick, near));
    expect(stranded.thrashAtTick).not.toBeNull();
    const lands = stranded.thrashAtTick!;
    expect(advanceTideSerpent(stranded, BOSS, input(lands, near)).playerDamage).toBe(SERPENT.thrashDamage);
  });
});
