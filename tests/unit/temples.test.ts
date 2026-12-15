import { describe, expect, it } from 'vitest';
import { createInitialState, type GameState } from '../../src/simulation/state';
import { createGridMovementState, NO_MOVE, stepMovement, type MoveIntent } from '../../src/simulation/commands';
import { FIXED_STEP_MS, TILE_SIZE } from '../../src/config/platform';
import { enterWorldArea } from '../../src/simulation/areas';
import { autoTargetArrowAim, fireDirectionalArrow, playerArrows } from '../../src/simulation/playerArrows';
import { castSelectedMagic } from '../../src/simulation/magicAbilities';
import { isMagicUnlocked, magicForRuneKey, selectedMagic, selectMagic, unlockMagic } from '../../src/simulation/magicStatus';
import {
  activeTemple, enterTemple, inTempleSanctuary, nearbyTempleInteraction, performLyraTempleAction,
  performTempleInteraction, templeAimAssist, templeTileBlocked, templeTileBridged, MAGIC_FADE_NOTICE,
} from '../../src/simulation/temples';
import { templeLayoutTerrain } from '../../src/simulation/templeTerrain';
import { EARTH_TEMPLE_LAYOUT } from '../../src/content/earthTemple';
import { templeDefinition, WATER_CAUSEWAY, WATER_ISLAND } from '../../src/content/temples';
import { LYRA_TEMPLE_STEPS } from '../../src/content/lyraTempleChapter';
import { isPlayerSheltered, respawnDestinations, chooseRespawn } from '../../src/simulation/survivalCycle';
import { terrainAt } from '../../src/simulation/landscape';
import { describeArea } from '../../src/simulation/areas';
import { migrateToCurrent } from '../../src/persistence/migrations';
import { APP_VERSION, CONTENT_VERSION, SAVE_SCHEMA_VERSION, WORLD_GEN_VERSION } from '../../src/config/versions';
import { NpcDialogueController } from '../../src/presentation/npcDialogue';
import { WARDEN } from '../../src/simulation/stoneWarden';
import { Hotbar } from '../../src/ui/hotbar';
import { acquireWildCreature } from '../../src/simulation/creatureAcquisition';
import { setCreatureRole } from '../../src/simulation/gameplayCommands';
import { newWildCreature } from '../../src/simulation/worldGeneration';
import { followerCreaturePlacements } from '../../src/presentation/followerCreatures';
import { takeTempleEvents, templeGuidance } from '../../src/simulation/temples';

const px = (tile: number) => (tile + .5) * TILE_SIZE;
function portable(state: GameState, version = SAVE_SCHEMA_VERSION) {
  return { meta: { saveVersion: version, worldGenVersion: WORLD_GEN_VERSION, contentVersion: CONTENT_VERSION, appVersion: APP_VERSION, savedAt: 0 }, state };
}
function adventurer(): GameState {
  const state = createInitialState(77);
  new NpcDialogueController().start(state, 'lyra-apprentice');
  state.wildCreatures = []; state.raiders = []; state.resourceNodes = []; state.buildings = []; state.containers = [];
  state.player.level = 10;
  const tool = (id: string, definitionId: string) => ({ instanceId: id, definitionId, durability: 200, maxDurability: 240, powerRank: 0, speedRank: 0, durabilityRank: 0 }) as GameState['tools'][number];
  state.tools = [tool('bow', 'bow'), tool('pick', 'iron-pick'), tool('axe', 'iron-axe'), tool('sickle', 'iron-sickle')];
  state.inventory.arrow = 20; state.inventory['cloth-mask'] = 6;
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
  equip(id: string | null): this { this.state.equippedToolId = id; return this; }
  shoot(targetX: number, targetY: number): void {
    this.equip('bow'); this.state.actionCooldownUntilTick = 0;
    const dx = px(targetX) - this.state.player.x, dy = px(targetY) - this.state.player.y;
    expect(fireDirectionalArrow(this.state, { x: dx, y: dy }).ok).toBe(true);
    this.tick(40);
  }
  cast(targetX: number, targetY: number): void {
    this.state.actionCooldownUntilTick = 0;
    expect(castSelectedMagic(this.state, { x: px(targetX) - this.state.player.x, y: px(targetY) - this.state.player.y }).ok).toBe(true);
    this.tick(30);
  }
  interact(times = 1): string {
    let message = '';
    for (let index = 0; index < times; index++) {
      this.state.actionCooldownUntilTick = 0;
      const result = performTempleInteraction(this.state);
      message = result.message;
      expect(result.ok, message).toBe(true);
      this.tick(2);
    }
    return message;
  }
  /** Breadth-first walk over what the simulation lets the player stand on. */
  reachable(fromX: number, fromY: number, toX: number, toY: number): boolean {
    const open = (x: number, y: number) => {
      const terrain = templeLayoutTerrain(EARTH_TEMPLE_LAYOUT, x, y);
      return !templeTileBlocked(this.state, x, y) && (terrain === 'ground' || (terrain === 'deep-water' && templeTileBridged(this.state, x, y)));
    };
    const seen = new Set([`${fromX},${fromY}`]); const queue = [[fromX, fromY]];
    while (queue.length) {
      const [x, y] = queue.shift()!;
      if (x === toX && y === toY) return true;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x! + dx!, ny = y! + dy!, key = `${nx},${ny}`;
        if (!seen.has(key) && open(nx, ny)) { seen.add(key); queue.push([nx, ny]); }
      }
    }
    return false;
  }
  part<T>(id: string): T { return this.state.templeInstance!.parts[id] as T; }
  /** Walk a 4-neighbour path with the real movement code (fog, masks and all). */
  walk(toX: number, toY: number): this {
    const from = { x: Math.floor(this.state.player.x / TILE_SIZE), y: Math.floor(this.state.player.y / TILE_SIZE) };
    const open = (x: number, y: number) => {
      const terrain = templeLayoutTerrain(EARTH_TEMPLE_LAYOUT, x, y);
      return !templeTileBlocked(this.state, x, y) && (terrain === 'ground' || (terrain === 'deep-water' && templeTileBridged(this.state, x, y)));
    };
    const parent = new Map<string, string | null>([[`${from.x},${from.y}`, null]]); const queue = [[from.x, from.y]];
    while (queue.length) {
      const [x, y] = queue.shift()!;
      if (x === toX && y === toY) break;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const key = `${x! + dx!},${y! + dy!}`;
        if (!parent.has(key) && open(x! + dx!, y! + dy!)) { parent.set(key, `${x},${y}`); queue.push([x! + dx!, y! + dy!]); }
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
}
function atEarthDoor(state: GameState): Run {
  enterWorldArea(state, 3, 3);
  state.wildCreatures = []; state.raiders = [];
  return new Run(state).at(80, templeDefinition('earth').door.tileY-1);
}

describe('spell locking', () => {
  it('starts new characters without spells and no fade notice', () => {
    const state = createInitialState(5);
    expect(state.unlockedMagic).toEqual([]);
    expect(state.elementalTemples.fadeNoticePending).toBe(false);
    expect(selectMagic(state, 'fireball')).toEqual({ ok: false, message: 'Fireball is locked · Earned at the Earth Temple' });
    expect(selectedMagic(state)).toBe('lightning');
  });

  it('learns Bolt immediately from Lyra at level 1, once, and saves it', () => {
    const state = createInitialState(5);
    const aim = { x: 1, y: 0 };
    const mana = state.player.mana;
    expect(castSelectedMagic(state, aim).ok).toBe(false);
    expect(magicForRuneKey(state, 0)).toBeNull();
    const controller = new NpcDialogueController();
    controller.start(state, 'selene-arcanist');
    expect(state.unlockedMagic).toEqual([]);
    const first = controller.start(state, 'lyra-apprentice');
    expect(first.text).toContain('Bolt learned!');
    expect(state.unlockedMagic).toEqual(['lightning']);
    expect(state.player.mana).toBe(mana);
    expect(controller.start(state, 'lyra-apprentice').text).not.toContain('Bolt learned!');
    const reloaded = migrateToCurrent(portable(state)).save.state;
    expect(reloaded.unlockedMagic).toEqual(['lightning']);
    expect(castSelectedMagic(reloaded, aim).ok).toBe(true);
  });

  it('teaches Bolt through Lyra at Sylvaren after the fall', () => {
    const state = createInitialState(5);
    state.player.level = 8;
    const view = new NpcDialogueController().start(state, 'selene-arcanist');
    expect(view.text).toContain('Bolt learned!');
    expect(state.unlockedMagic).toEqual(['lightning']);
  });

  it('migrates Bolt according to Lyra meetings while retaining temple rewards', () => {
    for (const metLyra of [false, true]) {
      const state = createInitialState(5);
      state.unlockedMagic = ['lightning', 'fireball'];
      if (metLyra) state.npcMemory.visits['lyra-apprentice'] = 1;
      const migrated = migrateToCurrent(portable(state, 105)).save.state;
      expect(migrated.unlockedMagic).toEqual(metLyra ? ['lightning', 'fireball'] : ['fireball']);
      expect(migrateToCurrent(portable(migrated)).save.state.unlockedMagic).toEqual(migrated.unlockedMagic);
    }
  });

  it('falls back to Bolt when the selected spell is locked', () => {
    const state = createInitialState(5);
    unlockMagic(state, 'lightning');
    state.selectedMagic = 'shield';
    expect(selectedMagic(state)).toBe('lightning');
    state.player.mana = 20;
    expect(castSelectedMagic(state, { x: 1, y: 0 }).message).toBe('Bolt fired');
  });

  it('keys 6–9 count unlocked runes only, so locked runes are skipped', () => {
    const state = createInitialState(5);
    unlockMagic(state, 'lightning');
    expect([0, 1, 2, 3].map(key => magicForRuneKey(state, key))).toEqual(['lightning', null, null, null]);
    unlockMagic(state, 'fireball'); unlockMagic(state, 'fireball');
    expect(state.unlockedMagic).toEqual(['lightning', 'fireball']);
    expect(magicForRuneKey(state, 1)).toBe('fireball');
    unlockMagic(state, 'levitation');
    expect(state.unlockedMagic).toEqual(['lightning', 'levitation', 'fireball']);
  });

  it('keeps locked runes in the spellbook and fills the bar as runes are earned', () => {
    const state = createInitialState(5);
    unlockMagic(state, 'lightning');
    const hotbar = new Hotbar(document.body, state, {
      onEquipTool: () => {}, onEquipBareHands: () => {}, onSelectMagic: ability => { selectMagic(state, ability); },
    });
    expect(document.querySelector('[data-magic-rune="fireball"]')).toBeNull();
    const second = document.querySelector<HTMLButtonElement>('[data-rune-slot="1"]')!;
    expect(second.dataset.magicRune).toBe('');
    hotbar.selectRuneKey(1);
    expect(selectedMagic(state)).toBe('lightning');
    second.click();
    expect(hotbar.spellbook.isOpen).toBe(true);
    const locked = document.querySelector<HTMLElement>('[data-spellbook-spell="fireball"]')!;
    expect(locked.dataset.locked).toBe('true');
    expect(locked.textContent).toContain('Earned at the Earth Temple');
    unlockMagic(state, 'fireball'); hotbar.refresh();
    expect(second.dataset.magicRune).toBe('fireball');
    expect(second.title.startsWith('7: Fireball')).toBe(true);
    expect(document.querySelector<HTMLElement>('[data-spellbook-spell="fireball"]')!.dataset.equipped).toBe('true');
    hotbar.selectRuneKey(1);
    expect(selectedMagic(state)).toBe('fireball');
    hotbar.destroy();
  });

  function oldSave(setup: (state: GameState) => void) {
    const state = createInitialState(9);
    state.player.mana = 30;
    setup(state);
    const raw = portable(structuredClone(state), 104) as unknown as { meta: unknown; state: Record<string, unknown> };
    for (const field of ['unlockedMagic', 'elementalTemples', 'templeInstance']) delete raw.state[field];
    return migrateToCurrent(raw).save.state;
  }
  it('migrates an old save with Fireball selected to no spells before meeting Lyra', () => {
    const state = oldSave(s => { s.selectedMagic = 'fireball'; });
    expect(state.unlockedMagic).toEqual([]);
    expect(state.selectedMagic).toBe('lightning');
    expect(state.elementalTemples.fadeNoticePending).toBe(true);
  });
  it('migrates an old save that was mid-levitation, shielded, with a fireball in flight: nothing timed survives', () => {
    const state = oldSave(s => {
      s.selectedMagic = 'fireball'; s.unlockedMagic = ['lightning', 'levitation', 'fireball', 'shield'];
      castSelectedMagic(s, { x: 1, y: 0 });
      s.selectedMagic = 'levitation'; s.levitationPaidUntilTick = s.tick + 12; s.magicShieldUntilTick = s.tick + 300;
    });
    expect(state.levitationPaidUntilTick).toBe(0);
    expect(state.magicShieldUntilTick).toBe(0);
    expect(state.playerArrowFlight?.arrows.some(arrow => arrow.kind === 'fireball') ?? false).toBe(false);
    expect(isMagicUnlocked(state, 'levitation')).toBe(false);
  });
  it('shows the fade notice exactly once', () => {
    const state = oldSave(() => {});
    expect(state.elementalTemples.fadeNoticePending).toBe(true);
    // The scene clears the flag when it shows MAGIC_FADE_NOTICE; a current save never re-arms it.
    state.elementalTemples.fadeNoticePending = false;
    const reloaded = migrateToCurrent(portable(state));
    expect(reloaded.migrated).toBe(false);
    expect(reloaded.save.state.elementalTemples.fadeNoticePending).toBe(false);
    expect(MAGIC_FADE_NOTICE).toBe('The elemental magic has faded. Lyra believes the old temples can restore it.');
  });
  it('rejects saves with unknown or missing spell unlocks', () => {
    const state = createInitialState(3);
    state.unlockedMagic = ['unknown' as never];
    expect(() => migrateToCurrent(portable(state))).toThrow();
  });
});

describe('Lyra’s temple chapter', () => {
  it('starts at Lyra, follows the Earth temple, and returns to her', () => {
    // Before the fall Lyra is in her Elaris shop.
    const early = createInitialState(4);
    expect(new NpcDialogueController().start(early, 'lyra-apprentice').nodeId).not.toBe('lyra-temple-0');
    early.player.level = 4;
    expect(new NpcDialogueController().start(early, 'lyra-apprentice').nodeId).toBe('lyra-temple-0');
    // After it (level > 5) she studies beside Selene at Sylvaren.
    const state = adventurer();
    expect(performLyraTempleAction(state, 1).ok).toBe(false);
    const dialogue = new NpcDialogueController();
    const view = dialogue.start(state, 'selene-arcanist');
    expect(view.nodeId).toBe('lyra-temple-0');
    expect(view.text).toContain('Lyra looks up');
    const result = dialogue.choose('lyra-temple-progress');
    expect(result.kind).toBe('view');
    expect(state.elementalTemples.lyraStep).toBe(1);
    expect(LYRA_TEMPLE_STEPS[1]!.id).toBe('earth-door');
    // Entering the Earth temple and taking Fireball advance the world steps on their own.
    const run = atEarthDoor(state);
    run.interact();
    expect(state.elementalTemples.lyraStep).toBe(2);
    state.elementalTemples.temples.earth.rewardClaimed = true;
    run.tick(60);
    expect(state.elementalTemples.lyraStep).toBe(3);
    run.at(80, 145); run.interact();
    const report = new NpcDialogueController();
    expect(report.start(state, 'selene-arcanist').nodeId).toBe('lyra-temple-3');
    report.choose('lyra-temple-progress');
    // The chapter carries on into the Fire Temple (fireTemple.test.ts).
    expect(LYRA_TEMPLE_STEPS[state.elementalTemples.lyraStep]!.id).toBe('fire-seal');
  });
});

describe('temple interior instance', () => {
  it('is a Sanctuary: sheltered, no raids, no storm', () => {
    const run = atEarthDoor(adventurer());
    expect(nearbyTempleInteraction(run.state)?.label).toBe('Enter the Earth Temple');
    expect(run.interact()).toContain('You enter the Earth Temple');
    expect(activeTemple(run.state)?.id).toBe('earth');
    expect(inTempleSanctuary(run.state)).toBe(true);
    expect(isPlayerSheltered(run.state)).toBe(true);
    expect(run.state.templeInstance!.returnAreaKey).toBe('3,3');
    expect(run.state.elementalTemples.temples.earth.entered).toBe(true);
    // Hours of world clock: no raider ever spawns inside.
    run.tick(60 * 60 * 6);
    expect(run.state.raiders).toEqual([]);
    expect(run.state.wildCreatures).toEqual([]);
    expect(run.state.arcaneStorm.strikes).toEqual([]);
    expect(run.state.player.hp).toBeGreaterThan(0);
  });

  it('discards an instance stranded by leaving some other way, so the door works again', () => {
    const run = atEarthDoor(adventurer());
    run.interact();
    enterWorldArea(run.state, 0, 0);
    run.tick();
    expect(run.state.templeInstance).toBeNull();
    expect(Object.keys(run.state.visitedAreas)).not.toContain('64,64');
    const back = atEarthDoor(run.state);
    expect(back.interact()).toContain('You enter');
  });

  it('aim assist snaps a camera-relative or coarse shot onto a nearby temple target, never through a wall', () => {
    const run = atEarthDoor(adventurer());
    run.interact();
    run.at(55, 91).equip('bow');
    // 20° off due west (the overhead camera's yaw): still the far sigil.
    const rad = 20 * Math.PI / 180;
    const aim = autoTargetArrowAim(run.state, { x: -Math.cos(rad), y: Math.sin(rad) });
    expect(fireDirectionalArrow(run.state, aim.direction).ok).toBe(true);
    run.tick(40);
    expect(run.part<{ lit: boolean }>('fs-far-sigil').lit).toBe(true);
    // A brazier behind a closed door is not offered.
    run.at(35, 71);
    expect(templeAimAssist(run.state, { x: 0, y: -1 }, 'lightning', 48)).toBeNull();
  });

  it('a following companion (no battle pick needed) holds a plate where you can see it until called back', () => {
    const state = adventurer();
    const wild = newWildCreature('wild-pip', 'tuftle', state.player.x, state.player.y);
    state.wildCreatures.push(wild);
    const companion = acquireWildCreature(state, wild)!;
    companion.name = 'Pip';
    setCreatureRole(state, companion.id, 'follow');
    state.battleCompanionId = null;
    const run = atEarthDoor(state);
    run.interact();
    // Two tiles from the plate, not on it: the command is offered.
    run.at(38, 80);
    expect(nearbyTempleInteraction(state)?.label).toBe('Send Pip to hold the plate');
    expect(run.interact()).toContain('Pip stays on the counterweight plate');
    run.tick(2);
    expect(run.part<{ pressedBy: string }>('fs-weight-plate').pressedBy).toBe('companion');
    expect(run.part<{ open: boolean }>('fs-brazier-door').open).toBe(true);
    expect(takeTempleEvents(state).join(' ')).toContain('your companion holds it down');
    // The model stands on the plate, not behind the player, and stays as the player walks away.
    run.at(35, 72).tick(120);
    const placed = followerCreaturePlacements(state).find(entry => entry.id === companion.id)!;
    expect([Math.floor(placed.x / TILE_SIZE), Math.floor(placed.y / TILE_SIZE)]).toEqual([40, 80]);
    expect(run.part<{ pressedBy: string }>('fs-weight-plate').pressedBy).toBe('companion');
    expect(templeGuidance(state)?.status).toContain('Pip is holding the counterweight plate');
    // Called back: the plate rises and the door shuts again.
    run.at(38, 80);
    expect(nearbyTempleInteraction(state)?.label).toBe('Call Pip back');
    run.interact(); run.tick(2);
    expect(run.part<{ pressedBy: string | null }>('fs-weight-plate').pressedBy).toBeNull();
    expect(run.part<{ open: boolean }>('fs-brazier-door').open).toBe(false);
  });

  it('shows each chamber’s goal with live progress and a countdown for timed sigils', () => {
    const run = atEarthDoor(adventurer());
    run.interact();
    expect(templeGuidance(run.state)?.title).toBe('The Entry Hall');
    run.at(35, 91);
    run.shoot(31, 91);
    const guidance = templeGuidance(run.state)!;
    expect(guidance.title).toBe('Three Eyes');
    expect(guidance.status).toMatch(/^1 \/ 3 sigils lit · first fades in \d s/);
    run.tick(400);
    expect(takeTempleEvents(run.state).join(' ')).toContain('A sigil fades (0 / 3 sigils lit)');
  });

  it('keeps player progress apart from instance state and survives a save round trip', () => {
    const run = atEarthDoor(adventurer());
    run.interact();
    run.at(80, 140);
    expect(migrateToCurrent(portable(run.state)).save.state).toEqual(run.state);
    run.at(80, 145);
    expect(run.interact()).toContain('step out');
    expect(run.state.templeInstance).toBeNull();
    expect(run.state.currentArea.key).toBe('3,3');
    expect(Object.keys(run.state.visitedAreas)).not.toContain('64,64');
  });

  it('temple fog bites at once without a mask and spends masks when you have them', () => {
    const run = atEarthDoor(adventurer());
    run.interact();
    run.state.inventory['cloth-mask'] = 0;
    run.at(80, 125).tick(30);
    expect(run.state.player.hp).toBeLessThan(run.state.player.maxHp);
    run.tick(400);
    expect(run.state.pendingRespawn).not.toBeNull();
    // Defeat inside: nothing lost, wake at the last shrine (the entrance before any shrine).
    expect(run.state.pendingRespawn!.lostItemCount).toBe(0);
    expect(run.state.deathCache).toBeNull();
    const destinations = respawnDestinations(run.state);
    expect(destinations.map(destination => destination.kind)).toEqual(['shrine']);
    expect(chooseRespawn(run.state, destinations[0]!.id).ok).toBe(true);
    expect(run.state.currentArea.key).toBe('64,64');
    expect(run.state.player.hp).toBe(run.state.player.maxHp);
    run.state.inventory['cloth-mask'] = 2;
    run.at(80, 125).tick(120);
    expect(run.state.inventory['cloth-mask']).toBe(1);
    expect(run.state.player.hp).toBe(run.state.player.maxHp);
  });
});

describe('outer gates', () => {
  it('Fire: the Cold-Iron Seal needs Fireball and one blow of at least 30', () => {
    const state = adventurer();
    enterWorldArea(state, -3, -3); state.wildCreatures = []; state.raiders = [];
    const run = new Run(state).at(80, 134);
    expect(enterTemple(state, 'fire').message).toContain('answers only to Fireball');
    unlockMagic(state, 'fireball'); selectMagic(state, 'fireball');
    expect(enterTemple(state, 'fire').message).toContain('Cold-Iron Seal');
    state.player.mana = 29; run.cast(80, 132);
    expect(state.elementalTemples.temples.fire.gateOpen).toBe(false);
    state.player.maxMana = 40; state.player.mana = 30; run.cast(80, 132);
    expect(state.elementalTemples.temples.fire.gateOpen).toBe(true);
    // Through the gate, the Fire Temple's grey version waits (fireTemple.test.ts).
    expect(enterTemple(state, 'fire').ok).toBe(true);
  });

  it('Water: the door sits on an island about eight tiles of deep water past the causeway', () => {
    const area = describeArea(77, -3, 3);
    const door = templeDefinition('water').door;
    expect(terrainAt(77, area, door.tileX, door.tileY)).toBe('ground');
    let water = 0;
    for (let y = WATER_ISLAND.y + WATER_ISLAND.h; y < WATER_CAUSEWAY.y; y++) { expect(terrainAt(77, area, 80, y)).toBe('deep-water'); water++; }
    expect(water).toBe(8);
    expect(terrainAt(77, area, 80, WATER_CAUSEWAY.y + 4)).toBe('ground');
    const state = adventurer();
    expect(templeDefinition('water').requires).toBe('levitation');
    unlockMagic(state, 'fireball');
    expect(isMagicUnlocked(state, 'levitation')).toBe(false);
  });

  it('Air: storm rings fall on the approach unless Shield is up, and the threshold needs Shield', () => {
    const state = adventurer();
    enterWorldArea(state, 3, -3); state.wildCreatures = []; state.raiders = [];
    const run = new Run(state).at(80, 138);
    run.tick(120);
    expect(state.player.hp).toBeLessThan(state.player.maxHp);
    state.player.hp = state.player.maxHp; unlockMagic(state, 'shield'); selectMagic(state, 'shield'); state.player.mana = 30;
    state.actionCooldownUntilTick = 0; castSelectedMagic(state, { x: 0, y: -1 });
    const shielded = state.player.hp;
    run.tick(200);
    expect(state.player.hp).toBeGreaterThanOrEqual(shielded);
    run.at(80, 133);
    state.magicShieldUntilTick = 0;
    expect(enterTemple(state, 'air').message).toContain('Raise a Shield');
  });
});

describe('Earth Temple, grey version, start to finish', () => {
  it.each([
    [50, 53, 'axe', 'r-root', 'tree'],
    [52, 50, 'pick', 'r-crack', 'stone'],
    [51, 45, 'sickle', 'r-bramble-1b', 'plant'],
  ] as const)('requires an aimed %s,%s %s swing and reports each impact', (x, y, tool, id, material) => {
    const state = adventurer();
    const run = atEarthDoor(state);
    run.interact();
    run.at(x, y).equip(tool);
    const north = { x: 0, y: -1, minDot: Math.cos(35 * Math.PI / 180) };
    expect(performTempleInteraction(state, { ...north, y: 1 }).barrierHit).toBeUndefined();
    expect(run.part<{ hitsLeft: number }>(id).hitsLeft).toBe(3);
    for (let i = 1; i <= 3; i++) {
      state.tick = Math.max(state.tick, state.actionCooldownUntilTick);
      expect(performTempleInteraction(state, north).barrierHit).toEqual({ id, material, done: i === 3 });
      expect(performTempleInteraction(state, north).barrierHit).toBeUndefined();
      expect(run.part<{ hitsLeft: number }>(id).hitsLeft).toBe(3 - i);
    }
  });

  it('can be completed solo: three wings, the shaft, the Stone Warden, Fireball, and out through the bramble', () => {
    const state = adventurer();
    const run = atEarthDoor(state);
    run.interact();
    const spawn = EARTH_TEMPLE_LAYOUT.spawn;
    expect(run.reachable(spawn.x, spawn.y, 80, 90)).toBe(true);

    // No caches anywhere: the run below starts with this stack and never refills it.
    const MASKS = 12, ARROWS = 25;
    state.inventory['cloth-mask'] = MASKS; state.inventory.arrow = ARROWS;
    run.at(77, 142); expect(run.interact()).toContain('Attuned');
    // Entry Hall, walked for real.
    run.at(80, 143).walk(80, 97);
    const masksAfterHall = state.inventory['cloth-mask'];

    // ── Wing of Far Sight ──
    // Walking reaches each side; the new gallery break between them requires
    // the real jump arc, covered by earthElevation.test.ts.
    expect(run.reachable(80, 90, 64, 91)).toBe(true);
    expect(run.reachable(61, 91, 55, 91)).toBe(true);
    expect(run.reachable(80, 90, 47, 91)).toBe(false);
    run.at(55, 91); run.shoot(49, 91);
    expect(run.part<{ lowered: boolean }>('fs-bridge').lowered).toBe(true);
    expect(run.reachable(61, 91, 35, 91)).toBe(true);
    run.at(35, 91);
    run.shoot(31, 91); run.shoot(35, 87); run.shoot(35, 95);
    expect(run.part<{ open: boolean }>('fs-timed-door').open).toBe(true);
    expect(run.reachable(35, 91, 35, 75)).toBe(true);
    expect(run.reachable(35, 91, 35, 66)).toBe(false);
    run.at(30, 77); run.shoot(30, 72);
    expect(run.part<{ pressedBy: string }>('fs-weight-plate').pressedBy).toBe('weight');
    expect(run.reachable(35, 75, 35, 67)).toBe(true);
    run.at(35, 67); run.cast(35, 65);
    expect(run.part<{ lit: boolean }>('fs-brazier').lit).toBe(true);

    // ── Wing of Held Breath ── push the block onto the plate; it holds vent B open.
    run.at(97, 95);
    for (let index = 0; index < 400 && run.part<{ tileX: number }>('hb-block').tileX !== 92; index++) run.tick(1, { x: -1, y: 0, slow: false, continuous: true });
    run.tick(2);
    expect(run.part<{ pressedBy: string }>('hb-plate').pressedBy).toBe('block');
    expect(run.part<{ active: boolean }>('hb-fog-b').active).toBe(false);
    // Vent A's valve is only reachable from inside the fog: mask up and shoot it.
    run.at(97, 91).walk(104, 89);
    run.shoot(104, 84);
    expect(run.part<{ active: boolean }>('hb-fog-a').active).toBe(false);
    run.walk(129, 92); run.cast(131, 92);
    expect(run.part<{ lit: boolean }>('hb-brazier').lit).toBe(true);
    // And back out through the maze once vent A has closed again.
    run.tick(720);
    run.walk(95, 91);

    // ── Wing of Roots ── axe the root, pick the right wall (not the pale decoy), sickle the brambles.
    expect(run.reachable(80, 90, 51, 53)).toBe(true);
    run.at(51, 53).equip('axe'); run.interact(3);
    run.at(51, 50).equip('pick'); expect(run.interact(3)).toBe('The wall crumbles.');
    expect(run.part<{ broken: boolean }>('r-decoy').broken).toBe(false);
    expect(run.part<{ active: boolean }>('r-flood').active).toBe(false);
    run.at(51, 48).equip('sickle').walk(51, 45);
    for (let swing = 0; swing < 3; swing++) { run.tick(state.actionCooldownUntilTick - state.tick + 1); expect(performTempleInteraction(state).ok).toBe(true); }
    expect(run.part<{ phase: string }>('r-bramble-1b').phase).toBe('gone');
    run.walk(51, 40);
    for (let swing = 0; swing < 3; swing++) { run.tick(state.actionCooldownUntilTick - state.tick + 1); expect(performTempleInteraction(state).ok).toBe(true); }
    run.walk(51, 34);
    expect(run.reachable(51, 53, 46, 27)).toBe(true);
    run.at(46, 27); run.cast(46, 25);
    expect(run.part<{ lit: boolean }>('r-brazier').lit).toBe(true);
    // The thick bramble cannot be cut.
    run.at(49, 24);
    expect(nearbyTempleInteraction(state)?.label).toContain('too thick');

    // ── Central Shaft ── walk it for real: the seal opened, masks carry you through the fog.
    run.tick(2);
    expect(run.part<{ open: boolean }>('shaft-door').open).toBe(true);
    state.player.hp = state.player.maxHp;
    run.at(80, 85).walk(80, 57);
    expect(state.pendingRespawn).toBeNull();
    run.at(76, 57); run.interact();
    expect(state.elementalTemples.temples.earth.lastShrine).toBe('shrine-warden');

    // ── The Stone Warden ── dodge each charge, shoot a seam while it is stuck in the wall.
    const masksBeforeWarden = state.inventory['cloth-mask'];
    run.at(80, 48);
    const boss = () => state.templeInstance!.boss!;
    const clampX = (x: number) => Math.min(96, Math.max(64, Math.round(x)));
    const clampY = (y: number) => Math.min(50, Math.max(28, Math.round(y)));
    for (let index = 0; index < 60 * 180 && boss().phase !== 'defeated'; index++) {
      const warden = boss();
      const wx = warden.x / TILE_SIZE, wy = warden.y / TILE_SIZE;
      if (warden.phase === 'windup' && state.tick === warden.phaseUntilTick - WARDEN.lockTicks) {
        // The lock is the tell: sidestep out of the charge lane.
        const perpendicular = { x: -warden.dirY / 1000, y: warden.dirX / 1000 };
        const px0 = state.player.x / TILE_SIZE, py0 = state.player.y / TILE_SIZE;
        const sign = clampX(px0 + perpendicular.x * 4) === Math.round(px0 + perpendicular.x * 4) && clampY(py0 + perpendicular.y * 4) === Math.round(py0 + perpendicular.y * 4) ? 1 : -1;
        run.at(clampX(px0 + sign * perpendicular.x * 4), clampY(py0 + sign * perpendicular.y * 4));
      }
      if (warden.phase === 'stunned' && !warden.seamHitThisStun) {
        // Behind it, where the seams are, and shoot.
        run.at(clampX(wx - warden.dirX / 1000 * 4), clampY(wy - warden.dirY / 1000 * 4));
        state.equippedToolId = 'bow';
        if (playerArrows(state).length === 0) fireDirectionalArrow(state, { x: warden.x - state.player.x, y: warden.y - state.player.y });
      }
      if ((warden.phase === 'stunned' || warden.phase === 'recover') && warden.seamHitThisStun) {
        // Back off before it wakes.
        run.at(clampX(wx - warden.dirX / 1000 * 12), clampY(wy - warden.dirY / 1000 * 12));
      }
      // Pebble-mites that come close get a Lightning bolt.
      const mite = state.wildCreatures.find(creature => creature.hp > 0 && Math.hypot(creature.x - state.player.x, creature.y - state.player.y) < TILE_SIZE * 2.8);
      if (mite && state.tick >= state.actionCooldownUntilTick && state.player.mana >= 2) castSelectedMagic(state, { x: mite.x - state.player.x, y: mite.y - state.player.y });
      run.tick();
    }
    expect(state.pendingRespawn).toBeNull();
    expect(boss().phase).toBe('defeated');
    expect(state.elementalTemples.temples.earth.bossDefeated).toBe(true);
    run.tick(2);
    expect(run.part<{ open: boolean }>('sanctum-door').open).toBe(true);

    // ── Sanctum ── take Fireball.
    expect(run.reachable(80, 50, 80, 17)).toBe(true);
    const mpBefore = state.player.maxMana;
    run.at(80, 17); expect(run.interact()).toContain('Fireball');
    expect(isMagicUnlocked(state, 'fireball')).toBe(true);
    expect(state.player.maxMana).toBe(mpBefore + 10);
    expect(state.elementalTemples.temples.earth.rewardClaimed).toBe(true);
    expect(state.elementalTemples.lyraStep).toBe(0);

    // ── The way out ── burn the thick bramble with the new spell.
    expect(run.reachable(80, 17, 49, 19)).toBe(true);
    expect(templeTileBlocked(state, 49, 21)).toBe(true);
    selectMagic(state, 'fireball');
    run.at(49, 19); run.cast(49, 23);
    run.tick(200);
    expect(['r-thick-1', 'r-thick-2', 'r-thick-3', 'r-thick-4', 'r-thick-5', 'r-thick-6']
      .every(id => run.part<{ phase: string }>(id).phase === 'gone')).toBe(true);
    expect(templeTileBlocked(state, 49, 21)).toBe(false);
    // Walk the shortcut home through the Roots wing (past the bramble fog again).
    run.walk(71, 85);
    // The shortcut door opens from the hub side only.
    expect(templeTileBlocked(state, 87, 100)).toBe(true);
    run.at(87, 102); expect(performTempleInteraction(state).message).toBe('It is barred from the other side.');
    run.at(87, 98); run.interact();
    expect(templeTileBlocked(state, 87, 100)).toBe(false);
    expect(run.reachable(87, 120, 80, 145)).toBe(true);
    expect(state.elementalTemples.temples.earth.solvedChambers).toEqual(expect.arrayContaining(
      ['far-sight-chasm', 'far-sight-timed', 'far-sight-weight', 'held-breath', 'roots', 'shaft', 'warden', 'exit']));
    run.walk(87, 141).walk(80, 145);
    const masksUsed = MASKS - state.inventory['cloth-mask'], arrowsUsed = ARROWS - state.inventory.arrow;
    console.log(`EARTH RUN: ${masksUsed} masks (${MASKS - masksAfterHall} in the Entry Hall, ${masksBeforeWarden - state.inventory['cloth-mask']} from the Warden on), ${arrowsUsed} arrows`);
    expect(masksUsed).toBeLessThanOrEqual(10);
    run.interact();
    expect(state.currentArea.key).toBe('3,3');
    expect(state.templeInstance).toBeNull();

    // Re-entering: solved chambers stay solved, the boss stays down.
    run.at(80, templeDefinition('earth').door.tileY-1); run.interact();
    expect(run.part<{ open: boolean }>('shaft-door').open).toBe(true);
    expect(state.templeInstance!.boss).toBeNull();
    expect(run.reachable(spawn.x, spawn.y, 80, 17)).toBe(true);
  });
});
