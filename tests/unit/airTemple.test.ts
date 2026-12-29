import { describe, expect, it } from 'vitest';
import { createInitialState, type GameState } from '../../src/simulation/state';
import { createGridMovementState, NO_MOVE, stepMovement, type MoveIntent } from '../../src/simulation/commands';
import { FIXED_STEP_MS, TILE_SIZE } from '../../src/config/platform';
import { enterWorldArea } from '../../src/simulation/areas';
import { fireDirectionalArrow } from '../../src/simulation/playerArrows';
import { castSelectedMagic } from '../../src/simulation/magicAbilities';
import { galeDashing, isLevitating, isMagicUnlocked, magicShieldActive, selectMagic, unlockMagic, type MagicAbility } from '../../src/simulation/magicStatus';
import {
  performLyraTempleAction, performTempleInteraction, templeGuidance, templeTileBlocked, templeTileBridged, templeTileFlooded, templeTileWindWall,
} from '../../src/simulation/temples';
import { templeLayoutTerrain } from '../../src/simulation/templeTerrain';
import { AIR_TEMPLE_LAYOUT } from '../../src/content/airTemple';
import { templeDefinition, type StormSovereignState } from '../../src/content/temples';
import { rectContainsTile } from '../../src/simulation/templeParts';
import { LYRA_SHOP_REBUILD, LYRA_TEMPLE_STEPS } from '../../src/content/lyraTempleChapter';
import { NpcDialogueController } from '../../src/presentation/npcDialogue';
import { advanceStormSovereign, createStormSovereign, hitStormSovereign, SOVEREIGN, strikeSovereignAnchor } from '../../src/simulation/stormSovereign';
import { migrateToCurrent } from '../../src/persistence/migrations';
import { APP_VERSION, CONTENT_VERSION, SAVE_SCHEMA_VERSION, WORLD_GEN_VERSION } from '../../src/config/versions';
import { chooseRespawn, respawnDestinations } from '../../src/simulation/survivalCycle';
import { GALE } from '../../src/content/spells';

const LAYOUT = AIR_TEMPLE_LAYOUT;
const BOSS = LAYOUT.boss as Extract<NonNullable<typeof LAYOUT.boss>, { kind: 'storm-sovereign' }>;
const px = (tile: number) => (tile + .5) * TILE_SIZE;
type Ring = { nextStrikeTick: number; warning: boolean };

/** A level-22 character fresh from Water: Bolt, Fireball, Levitation, Shield, the minimum 60 max MP, a bow. */
function fromWater(): GameState {
  const state = createInitialState(91);
  new NpcDialogueController().start(state, 'lyra-apprentice');
  state.wildCreatures = []; state.raiders = []; state.resourceNodes = []; state.buildings = []; state.containers = [];
  state.player.level = 22;
  const tool = (id: string, definitionId: string) => ({ instanceId: id, definitionId, durability: 200, maxDurability: 240, powerRank: 0, speedRank: 0, durabilityRank: 0 }) as GameState['tools'][number];
  state.tools = [tool('bow', 'bow'), tool('pick', 'iron-pick')];
  state.inventory.arrow = 40;
  state.inventory['cloth-mask'] = 8;
  unlockMagic(state, 'fireball'); unlockMagic(state, 'levitation'); unlockMagic(state, 'shield');
  state.player.maxMana = 60; state.player.mana = 60;
  for (const id of ['earth', 'fire', 'water'] as const)
    state.elementalTemples.temples[id] = { ...state.elementalTemples.temples[id], entered: true, discovered: true, gateOpen: true, bossDefeated: true, rewardClaimed: true };
  return state;
}

class Run {
  readonly movement = createGridMovementState();
  /** Called before every tick (the boss fight raises Shield against strikes here). */
  guard: (() => void) | null = null;
  constructor(readonly state: GameState) {}
  at(tileX: number, tileY: number): this { this.state.player.x = px(tileX); this.state.player.y = px(tileY); return this; }
  tick(count = 1, intent: MoveIntent = NO_MOVE): this {
    for (let index = 0; index < count; index++) { this.guard?.(); stepMovement(this.state, intent, FIXED_STEP_MS, this.movement); }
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
  spell(spell: MagicAbility, targetX = 0, targetY = 0): string {
    selectMagic(this.state, spell); this.state.actionCooldownUntilTick = 0;
    const result = castSelectedMagic(this.state, { x: px(targetX) - this.state.player.x || 1, y: px(targetY) - this.state.player.y });
    expect(result.ok, result.message).toBe(true);
    if (spell === 'lightning' || spell === 'fireball') this.tick(30);
    return result.message;
  }
  shield(): this { if (!magicShieldActive(this.state)) this.spell('shield'); return this; }
  levitate(): this { expect(isLevitating(this.state)).toBe(false); this.spell('levitation'); expect(isLevitating(this.state)).toBe(true); return this; }
  land(): this { this.spell('levitation'); this.tick(60); expect(isLevitating(this.state)).toBe(false); expect(this.state.pendingRespawn).toBeNull(); return this; }
  /** Levitate along (dx, dy) until `done`, then land. */
  fly(dx: number, dy: number, done: () => boolean, seconds = 8): this {
    this.levitate();
    for (let index = 0; index < 60 * seconds && !done(); index++) this.hold(dx, dy, 1);
    expect(done(), `flew ${dx},${dy} to ${this.tile().x},${this.tile().y}`).toBe(true);
    return this.land();
  }
  interact(): string {
    this.state.actionCooldownUntilTick = 0;
    const result = performTempleInteraction(this.state);
    expect(result.ok, result.message).toBe(true);
    this.tick(2);
    return result.message;
  }
  part<T>(id: string): T { return this.state.templeInstance!.parts[id] as T; }
  open(x: number, y: number): boolean {
    const terrain = templeLayoutTerrain(LAYOUT, x, y);
    if (templeTileBlocked(this.state, x, y) || templeTileWindWall(this.state, x, y)) return false;
    return (terrain === 'ground' && !templeTileFlooded(this.state, x, y)) || (terrain === 'deep-water' && templeTileBridged(this.state, x, y));
  }
  /** Reachable on foot, or with `flying` over any chasm as Levitation would allow. */
  reachable(fromX: number, fromY: number, toX: number, toY: number, flying = false): boolean {
    const seen = new Set([`${fromX},${fromY}`]); const queue = [[fromX, fromY]];
    const passable = (x: number, y: number) => this.open(x, y)
      || (flying && !templeTileBlocked(this.state, x, y) && !templeTileWindWall(this.state, x, y) && templeLayoutTerrain(LAYOUT, x, y) !== 'rock-wall');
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
  /** Wait for a storm ring to strike, so a full period lies ahead. */
  afterStrike(id: string): this {
    const before = this.part<Ring>(id).nextStrikeTick;
    for (let guard = 0; guard < 400 && this.part<Ring>(id).nextStrikeTick === before; guard++) this.tick();
    return this;
  }
}

function atAirDoor(state: GameState): Run {
  enterWorldArea(state, 3, -3);
  state.wildCreatures = []; state.raiders = [];
  return new Run(state).at(80, templeDefinition('air').door.tileY + 1);
}
/** Through the storm on the threshold: Shield up, then the door. */
function enterAir(run: Run): string {
  run.spell('shield');
  const message = run.interact();
  // The threshold Shield is spent by the time you are through the door.
  run.state.magicShieldUntilTick = 0;
  return message;
}

describe('Air Temple layout', () => {
  const ground = (x: number, y: number) => templeLayoutTerrain(LAYOUT, x, y) === 'ground';
  const bridged = (x: number, y: number) => LAYOUT.parts.some(def => def.kind === 'bridge' && rectContainsTile(def.rect, x, y));
  it('puts every part on floor (or on arena floor that can fall away) and every water floor where it belongs', () => {
    for (const def of LAYOUT.parts) {
      if (def.kind === 'wind-vent' || def.kind === 'bridge' || def.kind === 'storm-ring') continue;
      for (let y = def.y; y < def.y + (def.h ?? 1); y++) for (let x = def.x; x < def.x + (def.w ?? 1); x++)
        expect(ground(x, y) || bridged(x, y), `${def.id} at ${x},${y}`).toBe(true);
    }
    for (const floor of LAYOUT.waterFloors!) {
      expect(LAYOUT.parts.find(def => def.id === floor.valve)?.kind, floor.id).toBe('water-valve');
      for (let y = floor.rect.y; y < floor.rect.y + floor.rect.h; y++) for (let x = floor.rect.x; x < floor.rect.x + floor.rect.w; x++)
        expect(templeLayoutTerrain(LAYOUT, x, y), `${floor.id} at ${x},${y}`).toBe('ground');
    }
    // The islands stay; everything else in the arena falls away.
    for (const anchor of BOSS.anchors) { expect(ground(anchor.x, anchor.y)).toBe(true); expect(bridged(anchor.x, anchor.y)).toBe(false); }
    expect(ground(BOSS.center.x, BOSS.center.y)).toBe(true);
    for (const chamber of LAYOUT.chambers) if (chamber.solvedBy) expect(LAYOUT.parts.some(def => def.id === chamber.solvedBy), chamber.id).toBe(true);
    const ids = LAYOUT.parts.map(def => def.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('cannot be flown past: the summit needs both Crown Stones and four sockets, the way home needs Gale', () => {
    const run = atAirDoor(fromWater()); enterAir(run);
    run.tick(2);
    // From the Spire, flying: not the hall, not the summit, not the sanctum.
    expect(run.reachable(80, 110, 80, 79, true)).toBe(false);
    expect(run.reachable(80, 110, 80, 52, true)).toBe(false);
    // Both Crown Stone alcoves are behind their doors.
    expect(run.reachable(80, 110, 21, 57, true)).toBe(false);
    expect(run.reachable(80, 110, 132, 57, true)).toBe(false);
    // The Gust Bridge's far bank is sky away: flying reaches it, feet do not.
    expect(run.reachable(80, 110, 6, 105, true)).toBe(true);
    expect(run.reachable(80, 110, 6, 105)).toBe(false);
    // The east column home is sealed by wind walls from the sanctum side, and by the shortcut from the Spire.
    run.state.templeInstance!.parts['crown-door'] = { kind: 'door', open: true };
    expect(run.reachable(80, 5, 111, 50, true)).toBe(false);
    expect(run.reachable(80, 110, 111, 50, true)).toBe(false);
  });
});

describe('Air Temple, grey version, start to finish', () => {
  it('can be completed solo at the minimum 60 max MP: the Storm Stair, both wings, the Hall of the Four, the Storm Sovereign, Gale, home through the wind walls', () => {
    const state = fromWater();
    const run = atAirDoor(state);
    expect(enterAir(run)).toContain('Air Temple');
    expect(state.currentArea.key).toBe('70,64');
    const ARROWS = state.inventory.arrow, MASKS = state.inventory['cloth-mask'];
    const startHp = state.player.hp;

    // ── Storm Stair ── two rings you can step between, then a gallery only a Shield crosses.
    run.at(76, 150); expect(run.interact()).toContain('Attuned');
    run.walk(80, 143);
    run.afterStrike('st-a').walk(80, 136);
    run.afterStrike('st-b').walk(80, 129);
    expect(state.player.hp).toBe(startHp);
    run.shield().walk(80, 116);
    expect(state.player.hp).toBe(startHp);
    run.walk(66, 113); run.interact();
    expect(state.elementalTemples.temples.air.lastShrine).toBe('shrine-hub');

    // ── Wing of Winds ── the Gust Bridge: ride the west lane, never the east.
    run.refill(93, 114);
    run.walk(53, 103);
    const beforeGust = state.player.mana;
    run.fly(-1, 0, () => run.tile().x <= 10);
    console.log(`AIR GUST: ${beforeGust - state.player.mana} MP for the 40-tile bridge`);
    expect(beforeGust - state.player.mana).toBeLessThan(20);
    run.walk(6, 109); run.interact();
    // The Chime Platforms: charge the south chain, fly the chasm, charge the north chain.
    run.walk(9, 77); run.spell('lightning', 6, 77);
    expect(run.part<{ chargedUntilTick: number | null }>('cA3').chargedUntilTick).not.toBeNull();
    run.walk(9, 76);
    run.fly(0, -1, () => run.tile().y <= 64);
    run.walk(38, 63); run.spell('lightning', 41, 63);
    run.tick(2);
    expect(run.part<{ open: boolean }>('chime-door').open).toBe(true);
    run.walk(21, 59); run.shoot(21, 57);
    expect(run.part<{ lit: boolean }>('w-crown').lit).toBe(true);
    // Home across the chasm and the east lane.
    run.walk(9, 65); run.fly(0, 1, () => run.tile().y >= 76);
    run.walk(8, 109); run.fly(1, 0, () => run.tile().x >= 53);

    // ── Wing of Thresholds ── the Storm Gap: Shield and Levitation together.
    run.refill(105, 102);
    run.walk(108, 105);
    const hpBeforeGap = state.player.hp;
    run.shield();
    run.fly(1, 0, () => run.tile().x >= 130);
    expect(state.player.hp).toBe(hpBeforeGap);
    // The Eye Seal: 40–55 inside a storm ring. A full 60 is too much: Shield first.
    run.refill(122, 78);
    run.walk(132, 72); run.shield();
    run.walk(132, 67);
    expect(state.player.mana).toBeGreaterThanOrEqual(40);
    expect(state.player.mana).toBeLessThanOrEqual(55);
    run.spell('fireball', 132, 64);
    expect(run.part<{ broken: boolean }>('th-seal').broken).toBe(true);
    run.walk(132, 59); run.shoot(132, 57);
    expect(run.part<{ lit: boolean }>('e-crown').lit).toBe(true);
    run.afterStrike('seal-storm').refill(122, 78);
    run.walk(130, 105); run.shield();
    run.fly(-1, 0, () => run.tile().x <= 107);

    // ── Hall of the Four ── each room lights one socket.
    run.walk(80, 100); run.tick(2);
    expect(run.part<{ open: boolean }>('four-door').open).toBe(true);
    run.walk(62, 78); run.interact();
    // Earth: clear the fog maze with the vent and light the socket.
    run.walk(61, 77); run.shoot(60, 75);
    run.walk(66, 61); run.shoot(64, 58);
    expect(run.part<{ lit: boolean }>('f4-earth').lit).toBe(true);
    // Fire: a 30–36 window. Spend MP until a Fireball lands in it.
    run.refill(97, 79); run.walk(74, 62);
    run.shield();
    while (state.player.mana > 34) run.spell('lightning', 77, 62);
    run.spell('fireball', 74, 59);
    expect(run.part<{ broken: boolean }>('f4-seal').broken).toBe(true);
    // Water: drain the passage, run in, light the socket before the sluice refills.
    run.walk(85, 77);
    run.shoot(85, 75); run.shoot(85, 75);
    expect(run.part<{ level: string }>('f4-valve').level).toBe('low');
    run.walk(85, 64); run.shoot(85, 58);
    expect(run.part<{ lit: boolean }>('f4-water').lit).toBe(true);
    run.tick(60 * 6);
    expect(run.tile().y).toBeGreaterThanOrEqual(74);
    // Air: Shield through two storm rings, light the socket, Shield back.
    run.refill(97, 79); run.walk(96, 76);
    run.shield().walk(96, 64); run.shoot(96, 58);
    expect(run.part<{ lit: boolean }>('f4-air').lit).toBe(true);
    run.shield().walk(96, 76);
    run.tick(2);
    expect(run.part<{ open: boolean }>('summit-door').open).toBe(true);
    expect(templeGuidance(state)?.status).toContain('Solved');

    // ── Antechamber ──
    run.walk(72, 53); run.interact();
    expect(state.elementalTemples.temples.air.lastShrine).toBe('shrine-ante');
    run.refill(88, 52);

    // ── The Storm Sovereign ──
    const sovereign = () => state.templeInstance!.boss as StormSovereignState;
    let shields = 0;
    run.guard = () => {
      const threat = sovereign().strikes.some(strike => strike.impactAtTick - state.tick <= 12
        && Math.hypot(strike.x - state.player.x, strike.y - state.player.y) <= SOVEREIGN.strikeRadiusTiles * TILE_SIZE + 8);
      if (threat && !magicShieldActive(state) && state.player.mana >= 10) {
        selectMagic(state, 'shield'); state.actionCooldownUntilTick = 0;
        if (castSelectedMagic(state, { x: 1, y: 0 }).ok) shields += 1;
      }
    };
    // Phase 1: the four pylons, all charged at once.
    run.walk(80, 42);
    expect(sovereign().awake).toBe(true);
    run.walk(74, 31); run.spell('lightning', 72, 30);
    run.walk(78, 23); run.spell('lightning', 80, 22);
    run.walk(86, 31); run.spell('lightning', 88, 30);
    run.walk(82, 36); run.spell('lightning', 80, 38);
    run.tick(2);
    expect(sovereign().phase).toBe('islands');
    expect(state.pendingRespawn).toBeNull();
    // Phase 2: the floor has fallen away. Ride the vents to each outer island.
    expect(run.open(80, 37)).toBe(false);
    // The fall left you on the centre island, where the well is.
    expect(run.tile().y).toBeLessThanOrEqual(34);
    run.refill(78, 32);
    run.walk(76, 28); run.fly(-1, 0, () => run.tile().x <= 63);
    run.walk(63, 30); run.spell('lightning', 61, 30);
    run.walk(64, 32); run.fly(1, 0, () => run.tile().x >= 77);
    run.refill(78, 32);
    run.walk(84, 28); run.fly(1, 0, () => run.tile().x >= 97);
    run.walk(97, 30); run.spell('lightning', 99, 30);
    run.walk(96, 32); run.fly(-1, 0, () => run.tile().x <= 83);
    run.refill(78, 32);
    run.walk(80, 26); run.fly(0, -1, () => run.tile().y <= 18);
    run.walk(80, 17); run.spell('lightning', 80, 15);
    run.tick(2);
    expect(sovereign().phase).toBe('fog');
    // Phase 3: masks on, light the three braziers in its fog, then an arrow in its eye.
    run.walk(84, 21); run.spell('lightning', 84, 24);
    run.walk(91, 33); run.spell('lightning', 88, 33);
    run.walk(72, 36); run.spell('lightning', 72, 33);
    run.tick(2);
    expect(sovereign().phase).toBe('stuck');
    run.walk(80, 35); run.shoot(80, 30);
    expect(sovereign().phase).toBe('defeated');
    run.guard = null;
    expect(state.elementalTemples.temples.air.bossDefeated).toBe(true);
    run.tick(2);
    expect(run.part<{ open: boolean }>('sanctum-door').open).toBe(true);
    expect(run.open(80, 37)).toBe(true);
    console.log(`AIR SOVEREIGN: ${shields} shields, ${state.player.hp}/${state.player.maxHp} HP left`);
    expect(state.player.hp).toBeGreaterThan(state.player.maxHp / 2);

    // ── The Storm Crown ── take Gale.
    run.walk(80, 5);
    const maxBefore = state.player.maxMana;
    expect(run.interact()).toContain('Gale');
    expect(isMagicUnlocked(state, 'gale')).toBe(true);
    expect(state.player.maxMana).toBe(maxBefore + 10);

    // ── The way out ── Gale through two walls of wind and the headwind between.
    run.tick(2);
    expect(run.part<{ open: boolean }>('crown-door').open).toBe(true);
    run.walk(95, 5);
    run.hold(1, 0, 60);
    expect(run.tile().x).toBe(95);
    selectMagic(state, 'gale');
    let dashes = 0;
    for (let index = 0; index < 60 * 10 && run.tile().x < 110; index++) {
      if (!galeDashing(state) && state.tick >= state.actionCooldownUntilTick && state.player.mana >= GALE.manaCost) {
        expect(castSelectedMagic(state, { x: 1, y: 0 }).ok).toBe(true); dashes += 1;
      }
      run.tick();
    }
    expect(run.tile().x).toBeGreaterThanOrEqual(109);
    console.log(`AIR GALE: ${dashes} dashes through the crown wind`);
    expect(dashes).toBeLessThanOrEqual(5);
    run.walk(94, 94);
    expect(run.interact()).toContain('shortcut');
    run.walk(80, 110);
    expect(state.elementalTemples.temples.air.solvedChambers).toEqual(expect.arrayContaining(
      ['winds-chime', 'thresholds-seal', 'four-earth', 'four-fire', 'four-water', 'four-air', 'four', 'sovereign']));
    console.log(`AIR RUN: ${ARROWS - state.inventory.arrow} arrows, ${MASKS - state.inventory['cloth-mask']} masks`);
    run.walk(80, 153); run.interact();
    expect(state.currentArea.key).toBe('3,-3');

    // Re-entering: solved rooms stay solved, the Sovereign stays down, the arena stays whole.
    run.at(80, templeDefinition('air').door.tileY + 1); enterAir(run);
    run.tick(2);
    expect(state.templeInstance!.boss).toBeNull();
    expect(run.reachable(80, 110, 80, 30)).toBe(true);
  }, 30_000); // Seconds locally; the shared CI runner exceeded the 5 s default.
});

describe('Gale and wind', () => {
  function inside(change: (state: GameState) => void = () => {}): Run {
    const state = fromWater();
    unlockMagic(state, 'gale');
    const run = atAirDoor(state); enterAir(run);
    change(state);
    run.tick(2);
    return run;
  }

  it('dashes five tiles in a quarter second for 15 MP, and stops at stone', () => {
    const run = inside();
    run.at(80, 110);
    const mana = run.state.player.mana;
    run.spell('gale', 90, 110);
    expect(run.state.player.mana).toBe(mana - GALE.manaCost);
    run.tick(GALE.ticks + 2);
    expect(run.tile().x).toBe(85);
    expect(galeDashing(run.state)).toBe(false);
    // Into the Spire's east wall: it stops there.
    run.at(94, 110); run.spell('gale', 99, 110); run.tick(GALE.ticks + 2);
    expect(run.tile().x).toBe(96);
  });

  it('carries you over a gap it clears and drops you back where you stood when it does not', () => {
    const run = inside();
    // Over the Storm Gap's west edge onto ... nothing: 5 tiles into a 20-tile chasm.
    run.at(107, 102).tick(5);
    run.spell('gale', 120, 102); run.tick(GALE.ticks + 4);
    expect(run.tile().x).toBe(107);
    expect(run.state.pendingRespawn).toBeNull();
  });

  it('walls of wind stop feet and Levitation; Gale goes through', () => {
    const run = inside(state => {
      state.elementalTemples.temples.air.bossDefeated = true;
      state.templeInstance!.parts['crown-door'] = { kind: 'door', open: true };
    });
    run.at(94, 5);
    run.hold(1, 0, 60);
    expect(run.tile().x).toBe(95);
    run.levitate(); run.hold(1, 0, 60);
    expect(run.tile().x).toBe(95);
    run.land();
    run.spell('gale', 99, 5); run.tick(GALE.ticks + 2);
    expect(run.tile().x).toBeGreaterThan(96);
  });

  it('a vent you levitate against holds you in place; with it you fly', () => {
    const run = inside();
    run.at(53, 110);
    run.levitate(); run.hold(-1, 0, 90);
    expect(run.tile().x).toBeGreaterThanOrEqual(52);
    run.land();
  });

  it('the storm gallery cannot be crossed without a Shield', () => {
    const run = inside();
    run.at(80, 129);
    run.afterStrike('st-gallery');
    const hp = run.state.player.hp;
    run.walk(80, 117);
    expect(run.state.player.hp).toBeLessThan(hp);
  });
});

describe('Air Temple rules', () => {
  it('wakes a defeated player at the summit shrine with the Sovereign, its braziers and its arena reset', () => {
    const state = fromWater();
    const run = atAirDoor(state); enterAir(run);
    const air = state.elementalTemples.temples.air;
    air.solvedChambers = ['winds-chime', 'thresholds-seal', 'four-earth', 'four-fire', 'four-water', 'four-air', 'four'];
    air.lastShrine = 'shrine-ante';
    run.walk(80, 153); run.interact();
    run.at(80, templeDefinition('air').door.tileY + 1); enterAir(run);
    run.at(80, 42).tick(2);
    const boss = state.templeInstance!.boss as StormSovereignState;
    expect(boss.awake).toBe(true);
    boss.phase = 'islands'; run.tick(2);
    expect(run.open(80, 37)).toBe(false);
    state.player.hp = 1;
    boss.strikes = [{ x: state.player.x, y: state.player.y, impactAtTick: state.tick + 1 }];
    run.tick(3);
    expect(state.pendingRespawn).not.toBeNull();
    const destination = respawnDestinations(state)[0]!;
    expect(destination.label).toContain('Summit Shrine');
    chooseRespawn(state, destination.id);
    expect(state.templeInstance!.boss).toMatchObject({ phase: 'storm', awake: false, anchors: [false, false, false] });
    run.tick(2);
    expect(run.open(80, 37)).toBe(true);
    expect(run.part<{ open: boolean }>('summit-door').open).toBe(true);
  });

  it('saves and reloads mid-fight and mid-dash', () => {
    const state = fromWater();
    const run = atAirDoor(state); enterAir(run);
    state.templeInstance!.boss = { ...createStormSovereign(BOSS), awake: true, phase: 'islands', anchors: [true, false, false],
      strikes: [{ x: 1280, y: 480, impactAtTick: state.tick + 40 }] };
    state.galeDash = { originX: 1280, originY: 1760, dx: 1000, dy: 0, startTick: state.tick, untilTick: state.tick + 16 };
    const save = { meta: { saveVersion: SAVE_SCHEMA_VERSION, worldGenVersion: WORLD_GEN_VERSION, contentVersion: CONTENT_VERSION, appVersion: APP_VERSION, savedAt: 0 }, state };
    const reloaded = migrateToCurrent(JSON.parse(JSON.stringify(save))).save.state;
    expect(reloaded.templeInstance!.boss).toMatchObject({ kind: 'storm-sovereign', phase: 'islands', anchors: [true, false, false] });
    expect(reloaded.galeDash).toMatchObject({ dx: 1000, dy: 0 });
    const broken = JSON.parse(JSON.stringify(save));
    broken.state.templeInstance.boss.phase = 'charging';
    expect(() => migrateToCurrent(broken)).toThrow(/temple boss/);
    const badDash = JSON.parse(JSON.stringify(save));
    badDash.state.galeDash.dx = 1.5;
    expect(() => migrateToCurrent(badDash)).toThrow(/Gale/);
  });

  it('continues Lyra’s chapter through the Air Temple to her report and the rebuild', () => {
    const state = fromWater();
    state.elementalTemples.lyraStep = LYRA_TEMPLE_STEPS.findIndex(step => step.id === 'air-door');
    const run = atAirDoor(state); enterAir(run);
    run.tick(60);
    expect(LYRA_TEMPLE_STEPS[state.elementalTemples.lyraStep]!.id).toBe('air-crown');
    state.elementalTemples.temples.air.rewardClaimed = true;
    run.tick(60);
    const step = state.elementalTemples.lyraStep;
    expect(LYRA_TEMPLE_STEPS[step]!.id).toBe('air-report');
    run.walk(80, 153); run.interact();
    enterWorldArea(state, 2, 0);
    const dialogue = new NpcDialogueController();
    expect(dialogue.start(state, 'selene-arcanist').nodeId).toBe(`lyra-temple-${step}`);
    dialogue.choose('lyra-temple-progress');
    expect(LYRA_TEMPLE_STEPS[state.elementalTemples.lyraStep]?.id).toBe(LYRA_SHOP_REBUILD);
    expect(performLyraTempleAction(state, step).ok).toBe(false);
  });

  it('turns away anyone without a Shield up at the storm-bound door', () => {
    const run = atAirDoor(fromWater());
    run.state.actionCooldownUntilTick = 0;
    expect(performTempleInteraction(run.state).ok).toBe(false);
  });
});

describe('Storm Sovereign', () => {
  const input = (tick: number, extra: Partial<Parameters<typeof advanceStormSovereign>[2]> = {}) => ({
    tick, playerX: px(80), playerY: px(42), playerInArena: true, pylonsCharged: false, braziersLit: false, ...extra,
  });

  it('goes storm → islands → fog → stuck, and only an arrow while stuck ends it', () => {
    const s = createStormSovereign(BOSS);
    advanceStormSovereign(s, BOSS, input(1));
    expect(s.awake).toBe(true);
    expect(hitStormSovereign(s, 'fireball')).toBe('charged');
    expect(advanceStormSovereign(s, BOSS, input(2, { pylonsCharged: true })).event).toBe('grounded');
    expect(s.phase).toBe('islands');
    expect(hitStormSovereign(s, 'arrow')).toBe('anchored');
    for (let index = 0; index < BOSS.anchors.length; index++) expect(strikeSovereignAnchor(s, index)).toBe('anchored');
    expect(strikeSovereignAnchor(s, 0)).toBe('already');
    advanceStormSovereign(s, BOSS, input(3));
    expect(s.phase).toBe('fog');
    expect(hitStormSovereign(s, 'arrow')).toBe('hidden');
    expect(advanceStormSovereign(s, BOSS, input(4, { braziersLit: true })).event).toBe('stuck');
    expect(hitStormSovereign(s, 'lightning')).toBe('arrows-only');
    expect(hitStormSovereign(s, 'arrow')).toBe('defeated');
  });

  it('breaks free if the arrow does not come in time', () => {
    const s = { ...createStormSovereign(BOSS), awake: true, phase: 'stuck' as const, stuckUntilTick: 100 };
    expect(advanceStormSovereign(s, BOSS, input(100)).event).toBe('unstuck');
    expect(s.phase).toBe('fog');
  });

  it('telegraphs strikes under the player that land a second later', () => {
    const s = createStormSovereign(BOSS);
    advanceStormSovereign(s, BOSS, input(1));
    advanceStormSovereign(s, BOSS, input(1 + SOVEREIGN.firstStrikeTicks));
    expect(s.strikes).toHaveLength(1);
    const impact = s.strikes[0]!.impactAtTick;
    expect(advanceStormSovereign(s, BOSS, input(impact)).playerDamage).toBe(SOVEREIGN.strikeDamage);
    expect(advanceStormSovereign(s, BOSS, input(impact + SOVEREIGN.strikePeriodTicks.storm + SOVEREIGN.strikeWarningTicks, { playerX: px(60) })).playerDamage).toBe(0);
  });
});
