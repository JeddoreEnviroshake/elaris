import { describe, expect, it } from 'vitest';
import { createInitialState, type GameState } from '../../src/simulation/state';
import { createGridMovementState, NO_MOVE, stepMovement, type MoveIntent } from '../../src/simulation/commands';
import { FIXED_STEP_MS, TILE_SIZE } from '../../src/config/platform';
import { enterWorldArea } from '../../src/simulation/areas';
import { fireDirectionalArrow } from '../../src/simulation/playerArrows';
import { castSelectedMagic } from '../../src/simulation/magicAbilities';
import { isLevitating, isMagicUnlocked, selectMagic, unlockMagic } from '../../src/simulation/magicStatus';
import {
  enterTemple, performLyraTempleAction, performTempleInteraction, takeTempleEvents, templeGuidance,
  templeTileBlocked, templeTileBridged,
} from '../../src/simulation/temples';
import { templeLayoutTerrain } from '../../src/simulation/templeTerrain';
import { FIRE_TEMPLE_LAYOUT } from '../../src/content/fireTemple';
import { isCinderColossus, templeDefinition, type CinderColossusState } from '../../src/content/temples';
import { rectContainsTile } from '../../src/simulation/templeParts';
import { LYRA_TEMPLE_STEPS } from '../../src/content/lyraTempleChapter';
import { NpcDialogueController } from '../../src/presentation/npcDialogue';
import { advanceCinderColossus, COLOSSUS, createCinderColossus, hitCinderColossus } from '../../src/simulation/cinderColossus';
import { migrateToCurrent } from '../../src/persistence/migrations';
import { APP_VERSION, CONTENT_VERSION, SAVE_SCHEMA_VERSION, WORLD_GEN_VERSION } from '../../src/config/versions';
import { chooseRespawn, respawnDestinations } from '../../src/simulation/survivalCycle';

const LAYOUT = FIRE_TEMPLE_LAYOUT;
const px = (tile: number) => (tile + .5) * TILE_SIZE;

/** A level-14 character fresh from Earth: Bolt, Fireball, the minimum 40 max MP, a bow. */
function fromEarth(): GameState {
  const state = createInitialState(91);
  new NpcDialogueController().start(state, 'lyra-apprentice');
  state.wildCreatures = []; state.raiders = []; state.resourceNodes = []; state.buildings = []; state.containers = [];
  state.player.level = 14;
  const tool = (id: string, definitionId: string) => ({ instanceId: id, definitionId, durability: 200, maxDurability: 240, powerRank: 0, speedRank: 0, durabilityRank: 0 }) as GameState['tools'][number];
  state.tools = [tool('bow', 'bow'), tool('pick', 'iron-pick')];
  state.inventory.arrow = 30;
  unlockMagic(state, 'fireball');
  state.player.maxMana = 40; state.player.mana = 40;
  state.elementalTemples.temples.earth = { ...state.elementalTemples.temples.earth, entered: true, discovered: true, bossDefeated: true, rewardClaimed: true };
  state.elementalTemples.temples.fire.gateOpen = true;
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
  tile() { return { x: Math.floor(this.state.player.x / TILE_SIZE), y: Math.floor(this.state.player.y / TILE_SIZE) }; }
  shoot(targetX: number, targetY: number): void {
    this.state.equippedToolId = 'bow'; this.state.actionCooldownUntilTick = 0;
    expect(fireDirectionalArrow(this.state, { x: px(targetX) - this.state.player.x, y: px(targetY) - this.state.player.y }).ok).toBe(true);
    this.tick(40);
  }
  spell(spell: 'lightning' | 'fireball', targetX: number, targetY: number): string {
    selectMagic(this.state, spell); this.state.actionCooldownUntilTick = 0;
    const result = castSelectedMagic(this.state, { x: px(targetX) - this.state.player.x, y: px(targetY) - this.state.player.y });
    expect(result.ok, result.message).toBe(true);
    this.tick(30);
    return result.message;
  }
  bolt(targetX: number, targetY: number): void { this.spell('lightning', targetX, targetY); }
  fireball(targetX: number, targetY: number): void { this.spell('fireball', targetX, targetY); }
  interact(): string {
    this.state.actionCooldownUntilTick = 0;
    const result = performTempleInteraction(this.state);
    expect(result.ok, result.message).toBe(true);
    this.tick(2);
    return result.message;
  }
  part<T>(id: string): T { return this.state.templeInstance!.parts[id] as T; }
  private open(x: number, y: number): boolean {
    const terrain = templeLayoutTerrain(LAYOUT, x, y);
    return !templeTileBlocked(this.state, x, y) && (terrain === 'ground' || (terrain === 'deep-water' && templeTileBridged(this.state, x, y)));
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
    expect(parent.has(`${toX},${toY}`), `no path to ${toX},${toY}`).toBe(true);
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
  /** Stand in a Mana Well until MP is full (or reaches `upTo`). */
  refill(wellX: number, wellY: number, upTo = this.state.player.maxMana): this {
    this.walk(wellX, wellY);
    for (let guard = 0; guard < 60 * 20 && this.state.player.mana < upTo; guard++) this.tick();
    expect(this.state.player.mana).toBeGreaterThanOrEqual(upTo);
    return this;
  }
}

function atFireDoor(state: GameState): Run {
  enterWorldArea(state, -3, -3);
  state.wildCreatures = []; state.raiders = [];
  return new Run(state).at(80, templeDefinition('fire').door.tileY + 1);
}

describe('Fire Temple layout', () => {
  const floor = (x: number, y: number) => templeLayoutTerrain(LAYOUT, x, y) === 'ground';
  it('puts every part on floor (lava for crusts, the slit braziers in their alcoves)', () => {
    for (const def of LAYOUT.parts) {
      if (def.kind === 'bridge') {
        for (let y = def.rect.y; y < def.rect.y + def.rect.h; y++) for (let x = def.rect.x; x < def.rect.x + def.rect.w; x++)
          expect(templeLayoutTerrain(LAYOUT, x, y), `${def.id} at ${x},${y}`).toBe('deep-water');
        continue;
      }
      for (let y = def.y; y < def.y + (def.h ?? 1); y++) for (let x = def.x; x < def.x + (def.w ?? 1); x++)
        expect(floor(x, y), `${def.id} at ${x},${y}`).toBe(true);
    }
    for (const rect of LAYOUT.lava!) expect(LAYOUT.chasms).toContain(rect);
    for (const chamber of LAYOUT.chambers) if (chamber.solvedBy) expect(LAYOUT.parts.some(def => def.id === chamber.solvedBy), chamber.id).toBe(true);
    const ids = LAYOUT.parts.map(def => def.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('keeps every brazier no spell can reach out of reach: the chain furnace burns only by the bramble', () => {
    const furnace = LAYOUT.parts.find(def => def.id === 'b-furnace')!;
    const run = new Run(fromEarth());
    atFireDoor(run.state).interact();
    // The chain walkway is the only floor near it; every tile there is more than Fireball's 3 tiles away.
    for (let y = 78; y < 84; y++) for (let x = 44; x < 56; x++)
      expect(Math.hypot(x - furnace.x, y - furnace.y)).toBeGreaterThan(4);
    expect(run.reachable(80, 143, 37, 75)).toBe(false);
  });
});

describe('Fire Temple, grey version, start to finish', () => {
  it('can be completed solo at the minimum 40 max MP: Ash Gate, three wings, the Forge Floor, the Colossus, Levitation, out over the moat', () => {
    const state = fromEarth();
    const run = atFireDoor(state);
    expect(run.interact()).toContain('Fire Temple');
    expect(state.currentArea.key).toBe('66,64');
    const ARROWS = state.inventory.arrow;

    // ── Ash Gate ── the moat east of the vestibule needs Levitation; the seal needs 30.
    expect(run.reachable(80, 143, 100, 138)).toBe(false);
    expect(run.reachable(80, 143, 80, 110)).toBe(false);
    run.at(82, 141); run.fireball(84, 141);
    run.tick(2);
    expect(run.part<{ open: boolean }>('ash-door').open).toBe(true);
    expect(state.player.mana).toBeLessThan(3);
    run.at(76, 143); expect(run.interact()).toContain('Attuned');
    run.walk(80, 112);

    // ── Wing of Braziers ──
    run.refill(88, 116);
    run.walk(52, 104); run.bolt(52, 102);
    run.walk(52, 110); run.bolt(52, 112);
    // Two braziers sit beyond lava slits in the west wall: cast through the slit.
    run.walk(40, 104); run.bolt(37, 104);
    run.walk(40, 110); run.bolt(37, 110);
    run.tick(2);
    expect(run.part<{ open: boolean }>('b-slit-door').open).toBe(true);
    // The mural: Ember, Ash, Flame. Out of order puts the row out.
    run.refill(88, 116);
    run.walk(53, 90); run.bolt(53, 88);
    run.walk(44, 88); run.bolt(42, 88);
    expect(run.part<{ lit: boolean }>('b-ember').lit).toBe(false);
    expect(run.part<{ lit: boolean }>('b-flame').lit).toBe(false);
    run.walk(53, 90); run.bolt(53, 88);
    run.walk(44, 95); run.bolt(42, 95);
    run.walk(44, 88); run.bolt(42, 88);
    run.tick(2);
    expect(run.part<{ open: boolean }>('b-mural-door').open).toBe(true);
    // The chain: Fireball the dry bramble across the lava; the fire runs to the furnace.
    run.walk(54, 78); run.fireball(54, 75);
    run.tick(400);
    expect(run.part<{ lit: boolean }>('b-furnace').lit).toBe(true);

    // ── Wing of Measure ── the window: too much heat cracks and resets it.
    run.refill(88, 116);
    run.walk(114, 104);
    takeTempleEvents(state);
    selectMagic(state, 'fireball'); state.actionCooldownUntilTick = 0;
    castSelectedMagic(state, { x: px(116) - state.player.x, y: 0 }); run.tick(30);
    expect(run.part<{ broken: boolean; lastDamage: number }>('m-seal-1')).toMatchObject({ broken: false, lastDamage: 40 });
    expect(templeGuidance(state)?.status).toContain('MP');
    // Come back up into the window on regeneration alone, then strike.
    for (let guard = 0; guard < 60 * 30 && state.player.mana < 22; guard++) run.tick();
    run.fireball(116, 104);
    expect(run.part<{ broken: boolean }>('m-seal-1').broken).toBe(true);
    // Two seals, one well: the high one at full MP, then the low one on the way back up.
    run.tick(2);
    run.refill(111, 93);
    run.walk(114, 86); run.fireball(116, 86);
    expect(run.part<{ broken: boolean }>('m-seal-high').broken).toBe(true);
    run.walk(109, 86);
    for (let guard = 0; guard < 60 * 30 && state.player.mana < 9; guard++) run.tick();
    run.fireball(107, 86);
    expect(run.part<{ broken: boolean }>('m-seal-low').broken).toBe(true);
    run.tick(2);
    for (let guard = 0; guard < 60 * 5 && state.player.mana < 2; guard++) run.tick();
    run.walk(111, 79); run.bolt(111, 77);
    expect(run.part<{ lit: boolean }>('m-furnace').lit).toBe(true);

    // ── Wing of Cooling ── shoot a valve; the lava crusts over for 8 s.
    run.walk(68, 80);
    expect(run.reachable(68, 80, 68, 72)).toBe(false);
    run.shoot(68, 75);
    expect(run.part<{ lowered: boolean }>('c-crust-a').lowered).toBe(true);
    // Stand on the crust as it melts: back to the bank, never stuck, never hurt.
    run.walk(68, 77);
    const hp = state.player.hp;
    run.tick(480);
    expect(run.part<{ lowered: boolean }>('c-crust-a').lowered).toBe(false);
    expect(run.tile().y).toBeGreaterThanOrEqual(79);
    expect(state.player.hp).toBe(hp);
    expect(state.pendingRespawn).toBeNull();
    run.shoot(68, 75); run.walk(68, 72);
    run.walk(74, 69); run.shoot(74, 65); run.walk(71, 60);
    run.walk(68, 50);
    // Pushing the block onto bare lava is refused; onto the crust it goes, and sinks if the crust melts.
    run.at(64, 52);
    for (let index = 0; index < 120; index++) run.tick(1, { x: 0, y: -1, slow: false, continuous: true });
    expect(run.part<{ tileY: number }>('c-block').tileY).toBe(49);
    run.at(68, 50); run.shoot(68, 45);
    run.at(64, 50);
    for (let index = 0; index < 400 && run.part<{ tileY: number }>('c-block').tileY > 47; index++) run.tick(1, { x: 0, y: -1, slow: false, continuous: true });
    expect(run.part<{ tileY: number }>('c-block').tileY).toBe(47);
    run.at(64, 52);
    run.tick(500);
    expect(run.part<{ tileX: number; tileY: number }>('c-block')).toMatchObject({ tileX: 64, tileY: 51 });
    // Now for real: crust the lane and push it all the way to the plate.
    run.at(68, 50); run.shoot(68, 45);
    run.at(64, 52);
    for (let index = 0; index < 470 && run.part<{ tileY: number }>('c-block').tileY > 43; index++) run.tick(1, { x: 0, y: -1, slow: false, continuous: true });
    run.tick(2);
    expect(run.part<{ pressedBy: string }>('c-plate').pressedBy).toBe('block');
    expect(run.part<{ open: boolean }>('c-furnace-door').open).toBe(true);
    for (let guard = 0; guard < 60 * 5 && state.player.mana < 2; guard++) run.tick();
    run.walk(63, 37); run.bolt(63, 35);
    expect(run.part<{ lit: boolean }>('c-furnace').lit).toBe(true);
    expect(templeGuidance(run.at(80, 110).state)?.status).toContain('3 / 3 furnaces lit');

    // ── Forge Floor ──
    run.tick(2);
    expect(run.part<{ open: boolean }>('forge-door').open).toBe(true);
    run.walk(80, 74); run.interact();
    expect(state.elementalTemples.temples.fire.lastShrine).toBe('shrine-forge');
    run.walk(85, 66); run.shoot(85, 61); run.walk(85, 59);
    run.refill(81, 58);
    run.walk(93, 58); run.fireball(95, 58);
    run.tick(2);
    expect(run.part<{ open: boolean }>('f-door').open).toBe(true);
    run.walk(85, 49); run.interact();
    run.refill(92, 50);

    // ── The Cinder Colossus ── light, strike, refill; dodge the slag and the shell.
    const boss = () => state.templeInstance!.boss as CinderColossusState;
    const arena = LAYOUT.boss!.arena;
    const clamp = (x: number, y: number): [number, number] => [Math.min(arena.x + arena.w - 2, Math.max(arena.x + 1, Math.round(x))), Math.min(arena.y + arena.h - 2, Math.max(arena.y + 1, Math.round(y)))];
    const braziers = [['a-brazier-w', 79, 38, 77, 38], ['a-brazier-n', 89, 25, 89, 23], ['a-brazier-e', 99, 38, 101, 38]] as const;
    run.walk(89, 42);
    expect(boss().awake).toBe(true);
    let imps = 0;
    for (let index = 0; index < 60 * 240 && boss().phase !== 'defeated'; index++) {
      const colossus = boss();
      const tile = run.tile();
      const cx = colossus.x / TILE_SIZE, cy = colossus.y / TILE_SIZE;
      const ready = state.tick >= state.actionCooldownUntilTick;
      // Slag rings land where you stood: step off them.
      const ring = colossus.slag.find(entry => Math.hypot(entry.x - state.player.x, entry.y - state.player.y) <= COLOSSUS.slagRadiusTiles * TILE_SIZE + 4);
      // Imps near you get a Bolt first: they smother braziers.
      const imp = state.wildCreatures.find(creature => creature.hp > 0 && Math.hypot(creature.x - state.player.x, creature.y - state.player.y) < TILE_SIZE * 2.8);
      if (ring) {
        // Step off the ring, and away from the shell rather than into it.
        const away = Math.sign(state.player.x - colossus.x) || 1;
        run.at(...clamp(tile.x + away * 3, tile.y + (Math.sign(state.player.y - colossus.y) || 1) * 2));
      } else if (Math.hypot(cx - tile.x - .5, cy - tile.y - .5) < 3 && colossus.phase === 'armored') {
        // Too close to the shell: back off to the far side of the arena.
        run.at(...clamp(cx < 89 ? cx + 8 : cx - 8, cy < 32 ? cy + 6 : cy - 6));
      } else if (colossus.phase === 'overheated' && state.player.mana >= COLOSSUS.coreMinDamage) {
        run.at(...clamp(cx, cy + 2.5));
        if (ready) { selectMagic(state, 'fireball'); castSelectedMagic(state, { x: colossus.x - state.player.x, y: colossus.y - state.player.y }); }
      } else if (imp && ready && state.player.mana >= 2) {
        selectMagic(state, 'lightning'); castSelectedMagic(state, { x: imp.x - state.player.x, y: imp.y - state.player.y });
        imps += 1;
      } else if (colossus.phase === 'armored' && state.player.mana >= 34) {
        const unlit = braziers.find(([id]) => !run.part<{ lit: boolean }>(id).lit);
        if (unlit && ready) {
          run.at(unlit[1], unlit[2]);
          selectMagic(state, 'lightning'); castSelectedMagic(state, { x: px(unlit[3]) - state.player.x, y: px(unlit[4]) - state.player.y });
        }
      } else if (!rectContainsTile({ x: 87, y: 41, w: 5, h: 3 }, tile.x, tile.y)) {
        run.at(89, 42);
      }
      run.tick();
      expect(state.pendingRespawn, `defeated at core ${colossus.cracks}`).toBeNull();
    }
    expect(boss().phase).toBe('defeated');
    expect(state.elementalTemples.temples.fire.bossDefeated).toBe(true);
    run.tick(2);
    expect(run.part<{ open: boolean }>('sanctum-door').open).toBe(true);
    console.log(`FIRE COLOSSUS: ${imps} bolts at imps, ${state.player.hp}/${state.player.maxHp} HP left`);
    // A player who steps off the telegraphed rings keeps most of their health.
    expect(state.player.hp).toBeGreaterThan(state.player.maxHp / 2);

    // ── The Updraft ── take Levitation.
    run.walk(89, 10);
    const maxBefore = state.player.maxMana;
    expect(run.interact()).toContain('Levitation');
    expect(isMagicUnlocked(state, 'levitation')).toBe(true);
    expect(state.player.maxMana).toBe(maxBefore + 10);

    // ── The way out ── the Long Flue, then levitate over the moat.
    run.walk(94, 138);
    for (let index = 0; index < 60; index++) run.tick(1, { x: -1, y: 0, slow: false, continuous: true });
    expect(run.tile().x).toBeGreaterThanOrEqual(93);
    selectMagic(state, 'levitation'); state.actionCooldownUntilTick = 0;
    expect(castSelectedMagic(state, { x: -1, y: 0 }).ok).toBe(true);
    expect(isLevitating(state)).toBe(true);
    // Levitation drifts at half walking speed: about 3 tiles a second, 5 MP a second.
    for (let index = 0; index < 400 && run.tile().x > 86; index++) run.tick(1, { x: -1, y: 0, slow: false, continuous: true });
    expect(run.tile().x).toBeLessThanOrEqual(86);
    state.actionCooldownUntilTick = 0; castSelectedMagic(state, { x: -1, y: 0 });
    run.tick(60);
    expect(isLevitating(state)).toBe(false);
    expect(state.pendingRespawn).toBeNull();
    expect(state.elementalTemples.temples.fire.solvedChambers).toEqual(expect.arrayContaining(
      ['vestibule', 'b-slits', 'b-mural', 'b-chain', 'm-window', 'm-pair', 'c-block', 'forge', 'colossus']));
    console.log(`FIRE RUN: ${ARROWS - state.inventory.arrow} arrows`);
    run.walk(80, 145); run.interact();
    expect(state.currentArea.key).toBe('-3,-3');

    // Re-entering: solved rooms stay solved, the colossus stays down.
    run.at(80, templeDefinition('fire').door.tileY + 1); run.interact();
    expect(state.templeInstance!.boss).toBeNull();
    expect(run.part<{ lit: boolean }>('b-furnace').lit).toBe(true);
    // The forge lane is a crust: cool it again and the sanctum is a walk away.
    expect(run.reachable(80, 143, 85, 66)).toBe(true);
    expect(run.reachable(80, 143, 89, 10)).toBe(false);
    run.at(85, 66).shoot(85, 61);
    expect(run.reachable(80, 143, 89, 10)).toBe(true);
  });
});

describe('Cinder Colossus', () => {
  const boss = LAYOUT.boss!;
  if (boss.kind !== 'cinder-colossus') throw new Error('Fire boss');
  const input = (tick: number, extra: Partial<Parameters<typeof advanceCinderColossus>[1]> = {}) => ({
    tick, playerX: px(89), playerY: px(42), playerInArena: true, braziersLit: false, solidAt: () => false, impsAlive: 0, ...extra,
  });

  it('cannot be hurt while armoured, opens when every brazier burns, and takes only a big Fireball', () => {
    const colossus = createCinderColossus(boss);
    advanceCinderColossus(colossus, input(1));
    expect(hitCinderColossus(colossus, 'fireball', 40, 2)).toBe('shell-closed');
    advanceCinderColossus(colossus, input(3, { braziersLit: true }));
    expect(colossus.phase).toBe('overheated');
    expect(hitCinderColossus(colossus, 'lightning', 2, 4)).toBe('fire-only');
    expect(hitCinderColossus(colossus, 'fireball', 29, 5)).toBe('too-weak');
    expect(hitCinderColossus(colossus, 'fireball', 30, 6)).toBe('crack');
    expect(colossus.phase).toBe('armored');
    expect(colossus.cracks).toBe(1);
  });

  it('closes its shell after 10 s, quenching the braziers and loosing imps', () => {
    const colossus = createCinderColossus(boss);
    advanceCinderColossus(colossus, input(1));
    advanceCinderColossus(colossus, input(2, { braziersLit: true }));
    const closed = advanceCinderColossus(colossus, input(2 + COLOSSUS.openTicks, { braziersLit: true, impsAlive: 3 }));
    expect(closed).toMatchObject({ quench: true, impsToSpawn: 1 });
    expect(colossus.phase).toBe('armored');
  });

  it('telegraphs slag under the player and burns only if you stay', () => {
    const colossus = createCinderColossus(boss);
    advanceCinderColossus(colossus, input(1));
    advanceCinderColossus(colossus, input(1 + COLOSSUS.slagPeriodTicks));
    expect(colossus.slag).toHaveLength(1);
    const impact = colossus.slag[0]!.impactAtTick;
    expect(advanceCinderColossus(colossus, input(impact)).playerDamage).toBe(COLOSSUS.slagDamage);
    advanceCinderColossus(colossus, input(impact + COLOSSUS.slagPeriodTicks));
    const next = colossus.slag[0]!.impactAtTick;
    expect(advanceCinderColossus(colossus, input(next, { playerX: px(95) })).playerDamage).toBe(0);
  });
});

describe('Fire Temple around the run', () => {
  it('wakes a defeated player at the last shrine with the colossus and its braziers reset', () => {
    const state = fromEarth();
    const run = atFireDoor(state); run.interact();
    state.elementalTemples.temples.fire.solvedChambers = ['vestibule', 'b-slits', 'b-mural', 'b-chain', 'm-window', 'm-pair', 'c-block', 'forge'];
    state.elementalTemples.temples.fire.lastShrine = 'shrine-colossus';
    // Leave and come back so the instance is rebuilt from that progress.
    run.at(80, 145); run.interact();
    run.at(80, templeDefinition('fire').door.tileY + 1); run.interact();
    run.at(89, 42).tick(2);
    const colossus = state.templeInstance!.boss as CinderColossusState;
    expect(isCinderColossus(colossus) && colossus.awake).toBe(true);
    run.part<{ lit: boolean }>('a-brazier-w').lit = true;
    colossus.cracks = 2;
    state.player.hp = 1; colossus.contactReadyTick = 0;
    colossus.x = state.player.x; colossus.y = state.player.y;
    run.tick(2);
    expect(state.pendingRespawn).not.toBeNull();
    const destination = respawnDestinations(state)[0]!;
    expect(destination.label).toContain('Colossus Shrine');
    chooseRespawn(state, destination.id);
    const reset = state.templeInstance!.boss as CinderColossusState;
    expect(reset).toMatchObject({ cracks: 0, awake: false });
    expect(run.part<{ lit: boolean }>('a-brazier-w').lit).toBe(false);
    expect(run.part<{ open: boolean }>('f-door').open).toBe(true);
  });

  it('saves and reloads mid-fight', () => {
    const state = fromEarth();
    const run = atFireDoor(state); run.interact();
    state.templeInstance!.boss = { ...createCinderColossus(LAYOUT.boss as Extract<typeof LAYOUT.boss, { kind: 'cinder-colossus' }>), awake: true,
      phase: 'overheated', phaseUntilTick: state.tick + 300, cracks: 1, slag: [{ x: 100, y: 200, impactAtTick: state.tick + 40 }] };
    const save = { meta: { saveVersion: SAVE_SCHEMA_VERSION, worldGenVersion: WORLD_GEN_VERSION, contentVersion: CONTENT_VERSION, appVersion: APP_VERSION, savedAt: 0 }, state };
    const reloaded = migrateToCurrent(JSON.parse(JSON.stringify(save))).save.state;
    expect(reloaded.templeInstance!.boss).toMatchObject({ kind: 'cinder-colossus', phase: 'overheated', cracks: 1 });
    const broken = JSON.parse(JSON.stringify(save));
    broken.state.templeInstance.boss.phase = 'stunned';
    expect(() => migrateToCurrent(broken)).toThrow(/temple boss/);
  });

  it('continues Lyra’s chapter through the Fire Temple to her report', () => {
    const state = fromEarth();
    state.elementalTemples.lyraStep = LYRA_TEMPLE_STEPS.findIndex(step => step.id === 'fire-seal');
    state.elementalTemples.temples.fire.gateOpen = false;
    const run = atFireDoor(state);
    run.at(80, 134); state.player.mana = 40;
    selectMagic(state, 'fireball'); run.fireball(80, 132);
    expect(state.elementalTemples.temples.fire.gateOpen).toBe(true);
    run.tick(60);
    expect(LYRA_TEMPLE_STEPS[state.elementalTemples.lyraStep]!.id).toBe('fire-updraft');
    state.elementalTemples.temples.fire.rewardClaimed = true;
    run.tick(60);
    const step = state.elementalTemples.lyraStep;
    expect(LYRA_TEMPLE_STEPS[step]!.id).toBe('fire-report');
    enterWorldArea(state, 2, 0);
    const dialogue = new NpcDialogueController();
    expect(dialogue.start(state, 'selene-arcanist').nodeId).toBe(`lyra-temple-${step}`);
    dialogue.choose('lyra-temple-progress');
    expect(LYRA_TEMPLE_STEPS[state.elementalTemples.lyraStep]!.id).toBe('water-door');
    expect(performLyraTempleAction(state, step).ok).toBe(false);
  });

  it('opens its inner door once the seal is broken', () => {
    const state = fromEarth();
    atFireDoor(state);
    expect(enterTemple(state, 'fire').ok).toBe(true);
  });
});
