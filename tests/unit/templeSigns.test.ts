import { describe, expect, it } from 'vitest';
import { createInitialState, type GameState } from '../../src/simulation/state';
import { TILE_SIZE } from '../../src/config/platform';
import { enterWorldArea } from '../../src/simulation/areas';
import { NpcDialogueController } from '../../src/presentation/npcDialogue';
import { EARTH_TEMPLE_LAYOUT, KINGDOM_RECORDS } from '../../src/content/earthTemple';
import { MINERS } from '../../src/simulation/earthKeepers';
import { TEMPLES, templeDefinition, type TempleLayout } from '../../src/content/temples';
import {
  activeTemple, nearbyTempleInteraction, performTempleInteraction, TEMPLE_SIGN_PREFIX, templeIsWordless,
} from '../../src/simulation/temples';
import { readTempleSign, syncTempleSignVisit, templeSignReadLevel } from '../../src/presentation/templeSigns';
import { templeRouteTarget, templeTelegraphs } from '../../src/simulation/temples';
import { unlockMagic } from '../../src/simulation/magicStatus';
import { createStoneWarden, WARDEN } from '../../src/simulation/stoneWarden';
import { StateSoundWatcher, soundFrameFrom } from '../../src/audio/stateSounds';
import type { StoneWardenState } from '../../src/content/temples';

/** temple-signs-plan.md: the words in a signed temple live on signs, read on demand. */
const px = (tile: number) => (tile + .5) * TILE_SIZE;
const inside = (rect: { x: number; y: number; w: number; h: number }, x: number, y: number) =>
  x >= rect.x && y >= rect.y && x < rect.x + rect.w && y < rect.y + rect.h;
const signsOf = (layout: TempleLayout) => layout.chambers.flatMap(chamber => (chamber.signs ?? []).map(sign => ({ chamber, sign })));

function insideEarth(): GameState {
  const state = createInitialState(77);
  new NpcDialogueController().start(state, 'lyra-apprentice');
  state.wildCreatures = []; state.raiders = []; state.resourceNodes = []; state.buildings = []; state.containers = [];
  enterWorldArea(state, 3, 3);
  state.wildCreatures = []; state.raiders = [];
  state.player.x = px(80); state.player.y = px(templeDefinition('earth').door.tileY - 1);
  expect(performTempleInteraction(state).ok).toBe(true);
  expect(activeTemple(state)?.id).toBe('earth');
  return state;
}

describe('Earth Temple signs', () => {
  const layout = EARTH_TEMPLE_LAYOUT;

  it('carries at most one sign per temple; the visuals do the rest', () => {
    for (const temple of Object.values(TEMPLES)) if (temple.layout)
      expect(signsOf(temple.layout).length, temple.id).toBeLessThanOrEqual(1);
    // Earth keeps the Warden's: luring a charge is the one step no beacon marks.
    expect(signsOf(layout).map(entry => entry.sign.id)).toEqual(['sign-warden']);
  });

  it('stands each sign on open floor inside its own chamber, with one to three hint lines', () => {
    const ids = new Set<string>();
    for (const { chamber, sign } of signsOf(layout)) {
      expect(ids.has(sign.id), `duplicate ${sign.id}`).toBe(false); ids.add(sign.id);
      expect(chamber.rooms.some(rect => inside(rect, sign.x, sign.y)), `${sign.id} outside ${chamber.id}`).toBe(true);
      expect(layout.walls.some(rect => inside(rect, sign.x, sign.y)), `${sign.id} on a wall`).toBe(false);
      expect(layout.chasms.some(rect => inside(rect, sign.x, sign.y)), `${sign.id} over a pit`).toBe(false);
      expect(sign.lines.length).toBeGreaterThanOrEqual(1);
      expect(sign.lines.length).toBeLessThanOrEqual(3);
    }
  });

  it('keeps signs clear of everything else the action button reaches', () => {
    const others = [
      ...layout.parts.map(part => ({ id: part.id, x: part.x, y: part.y })),
      ...MINERS.map(miner => ({ id: miner.id, x: miner.x, y: miner.y })),
      ...KINGDOM_RECORDS.map(record => ({ id: record.id, x: record.x, y: record.y })),
    ];
    for (const { sign } of signsOf(layout)) for (const other of others)
      expect(Math.hypot(sign.x - other.x, sign.y - other.y), `${sign.id} crowds ${other.id}`).toBeGreaterThanOrEqual(3);
  });

  it('turns the goal panel off only in temples whose rooms show what to do', () => {
    expect(templeIsWordless(layout)).toBe(true);
    for (const temple of Object.values(TEMPLES)) if (temple.layout)
      expect(templeIsWordless(temple.layout), temple.id).toBe(temple.id === 'earth' || temple.id === 'fire');
  });

  it('reads a sign with the action button', () => {
    const state = insideEarth();
    const warden = signsOf(layout).find(entry => entry.sign.id === 'sign-warden')!.sign;
    state.player.x = px(warden.x); state.player.y = px(warden.y + 1);
    expect(nearbyTempleInteraction(state)?.partId).toBe(TEMPLE_SIGN_PREFIX + 'sign-warden');
    const result = performTempleInteraction(state);
    expect(result.ok).toBe(true);
    expect(result.sign?.sign.id).toBe('sign-warden');
    expect(result.sign?.chamber).toBe('The Lower Landing');
    // Reading changes nothing in the simulation.
    expect(result.message).toBe('');
  });

  it('remembers how far each sign was read until the player leaves', () => {
    const state = insideEarth();
    syncTempleSignVisit(state);
    expect(templeSignReadLevel('sign-warden')).toBe(0);
    expect(readTempleSign('sign-warden', 3)).toBe(1);
    expect(readTempleSign('sign-warden', 3)).toBe(2);
    expect(readTempleSign('sign-warden', 3)).toBe(3);
    expect(readTempleSign('sign-warden', 3)).toBe(3);
    syncTempleSignVisit(state);
    expect(templeSignReadLevel('sign-warden')).toBe(3);
    state.templeInstance = null;
    syncTempleSignVisit(state);
    expect(templeSignReadLevel('sign-warden')).toBe(0);
  });
});

describe('Earth route beacon and telegraphs (Phase 2)', () => {
  const lower = (state: GameState, id: string) => { state.templeInstance!.parts[id] = { kind: 'bridge', lowered: true }; };
  const at = (state: GameState, x: number, y: number) => { state.player.x = px(x); state.player.y = px(y); };
  function awakeWarden(state: GameState): StoneWardenState {
    const warden = createStoneWarden(EARTH_TEMPLE_LAYOUT);
    warden.awake = true;
    state.templeInstance!.boss = warden;
    return warden;
  }

  it('walks the beacon along the solve order', () => {
    const state = insideEarth();
    expect(templeRouteTarget(state)).toEqual({ x: 55, y: 91 });
    lower(state, 'fs-bridge');
    expect(templeRouteTarget(state)).toEqual({ x: 41, y: 91 });
    unlockMagic(state, 'fireball');
    expect(templeRouteTarget(state)).toEqual({ x: 80, y: 84 });
    lower(state, 'lift-bridge');
    expect(templeRouteTarget(state)).toEqual({ x: 80, y: 77 });
    at(state, 80, 57);
    expect(templeRouteTarget(state)).toEqual({ x: 80, y: 51 });
    const progress = state.elementalTemples.temples.earth;
    progress.bossDefeated = true;
    expect(templeRouteTarget(state)).toEqual({ x: 80, y: 15 });
    progress.rewardClaimed = true;
    at(state, 80, 18);
    expect(templeRouteTarget(state)).toEqual({ x: 85, y: 16 });
  });

  it('points at a glowing stump, or the well once MP runs dry', () => {
    const state = insideEarth();
    lower(state, 'lift-bridge');
    at(state, 80, 44);
    const warden = awakeWarden(state);
    expect(templeRouteTarget(state)).toBeNull();
    warden.fallen = 1 << 2;
    expect(templeRouteTarget(state)).toEqual({ x: 71, y: 36 });
    state.player.mana = 0;
    expect(templeRouteTarget(state)).toEqual({ x: 80, y: 47 });
  });

  it('marks a locked charge as danger and a glowing vein as an opening', () => {
    const state = insideEarth();
    expect(templeTelegraphs(state)).toEqual({ danger: false, opening: false });
    const warden = awakeWarden(state);
    warden.phase = 'windup'; warden.phaseUntilTick = state.tick + WARDEN.lockTicks + 30;
    expect(templeTelegraphs(state).danger).toBe(false);
    warden.phaseUntilTick = state.tick + WARDEN.lockTicks;
    expect(templeTelegraphs(state).danger).toBe(true);
    warden.phase = 'idle'; warden.fallen = 1;
    expect(templeTelegraphs(state)).toEqual({ danger: false, opening: true });
    warden.seamsBroken = WARDEN.plates; warden.phase = 'stunned';
    expect(templeTelegraphs(state).opening).toBe(true);
  });

  it('sounds each telegraph once, on its rising edge', () => {
    const state = insideEarth();
    const warden = awakeWarden(state);
    const watcher = new StateSoundWatcher();
    const frame = () => watcher.observe(soundFrameFrom(state, { indoors: false, strike: null }));
    frame();
    warden.phase = 'charge';
    expect(frame()).toContain('enemy-windup');
    expect(frame()).not.toContain('enemy-windup');
    warden.phase = 'idle'; warden.fallen = 1;
    expect(frame()).toContain('hollow-shard');
    expect(frame()).not.toContain('hollow-shard');
  });
});
