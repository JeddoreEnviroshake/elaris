import { describe, expect, it } from 'vitest';
import type * as THREE from 'three';
import { TILE_SIZE } from '../../src/config/platform';
import { NpcDialogueController } from '../../src/presentation/npcDialogue';
import { FIRE_TEMPLE_LAYOUT } from '../../src/content/fireTemple';
import { templeDefinition, type CinderColossusState } from '../../src/content/temples';
import { enterWorldArea } from '../../src/simulation/areas';
import { createCinderColossus } from '../../src/simulation/cinderColossus';
import { unlockMagic } from '../../src/simulation/magicStatus';
import { createInitialState, type GameState } from '../../src/simulation/state';
import { enterTemple, templeRouteTarget, templeTelegraphs } from '../../src/simulation/temples';
import { templeLayoutTerrain } from '../../src/simulation/templeTerrain';
import { FireCues, GAUGE_TOP, gaugeHeight, inBand } from '../../src/three/templePlaceholders/fireCues';

/** temple-signs-plan.md Phase 4: Fire has no goal text, so the beacon and gauges must be right. */
function insideFire(): GameState {
  const state = createInitialState(91);
  new NpcDialogueController().start(state, 'lyra-apprentice');
  state.player.level = 14; state.player.maxMana = 40; state.player.mana = 40;
  unlockMagic(state, 'fireball');
  state.elementalTemples.temples.earth.rewardClaimed = true;
  state.elementalTemples.temples.fire.gateOpen = true;
  enterWorldArea(state, -3, -3);
  const door = templeDefinition('fire').door;
  state.player.x = (door.tileX + .5) * TILE_SIZE; state.player.y = (door.tileY + 1.5) * TILE_SIZE;
  expect(enterTemple(state, 'fire').ok).toBe(true);
  return state;
}
const set = (state: GameState, changes: Record<string, object>) => {
  for (const [id, change] of Object.entries(changes)) Object.assign(state.templeInstance!.parts[id]!, change);
};
const from = (state: GameState, x: number, y: number, mana = 40) => {
  state.player.x = (x + .5) * TILE_SIZE; state.player.y = (y + .5) * TILE_SIZE; state.player.mana = mana;
  return templeRouteTarget(state);
};
const broken = { broken: true }, open = { open: true }, lit = { lit: true }, lowered = { lowered: true };

describe('Fire Temple route beacon', () => {
  it('sends an empty player to the well, a full one to the Ash Seal, then up to the hall', () => {
    const state = insideFire();
    expect(from(state, 80, 143, 12)).toEqual({ x: 84, y: 143 });
    expect(from(state, 80, 143)).toEqual({ x: 84, y: 141 });
    set(state, { 'ash-seal': broken, 'ash-door': open });
    expect(from(state, 80, 143)).toEqual({ x: 80, y: 118 });
  });

  it('follows the wing the player chose, and points each finished wing back to the hall', () => {
    const state = insideFire();
    set(state, { 'ash-seal': broken, 'ash-door': open });
    expect(from(state, 80, 112)).toEqual({ x: 67, y: 107 });
    // Braziers
    expect(from(state, 50, 107)).toEqual({ x: 52, y: 102 });
    set(state, { 'b-slit-1': lit, 'b-slit-2': lit });
    expect(from(state, 50, 107)).toEqual({ x: 37, y: 104 });
    set(state, { 'b-slit-door': open });
    expect(from(state, 47, 92)).toEqual({ x: 53, y: 88 });
    set(state, { 'b-ember': lit });
    expect(from(state, 47, 92)).toEqual({ x: 42, y: 95 });
    set(state, { 'b-mural-door': open });
    expect(from(state, 47, 80)).toEqual({ x: 53, y: 75 });
    set(state, { 'b-furnace': lit });
    expect(from(state, 47, 80)).toEqual({ x: 67, y: 107 });
    expect(from(state, 80, 112)).toEqual({ x: 93, y: 107 });
    // Measure
    expect(from(state, 110, 107, 10)).toEqual({ x: 107, y: 112 });
    expect(from(state, 110, 107, 24)).toEqual({ x: 116, y: 104 });
    set(state, { 'm-door-1': open });
    expect(from(state, 111, 90)).toEqual({ x: 116, y: 86 });
    set(state, { 'm-seal-high': broken });
    expect(from(state, 111, 90, 0)).toEqual({ x: 111, y: 93 });
    expect(from(state, 111, 90, 10)).toEqual({ x: 107, y: 86 });
    set(state, { 'm-door-2': open });
    expect(from(state, 111, 80, 10)).toEqual({ x: 111, y: 77 });
    set(state, { 'm-furnace': lit });
    expect(from(state, 80, 112)).toEqual({ x: 71, y: 95 });
    // Cooling
    expect(from(state, 71, 82)).toEqual({ x: 68, y: 75 });
    expect(from(state, 71, 72)).toEqual({ x: 74, y: 65 });
    expect(from(state, 71, 60)).toEqual({ x: 71, y: 54 });
    expect(from(state, 68, 52)).toEqual({ x: 64, y: 51 });
    set(state, { 'c-block': { tileY: 49 } });
    expect(from(state, 68, 52)).toEqual({ x: 68, y: 45 });
    set(state, { 'c-crust-c': lowered });
    expect(from(state, 68, 52)).toEqual({ x: 64, y: 43 });
    set(state, { 'c-furnace-door': open });
    expect(from(state, 63, 42)).toEqual({ x: 63, y: 35 });
  });

  it('leads through the forge floor and the fight, then home', () => {
    const state = insideFire();
    set(state, { 'ash-seal': broken, 'ash-door': open, 'b-furnace': lit, 'm-furnace': lit, 'c-furnace': lit });
    expect(from(state, 80, 112)).toEqual({ x: 80, y: 95 });
    set(state, { 'forge-door': open });
    expect(from(state, 80, 80)).toEqual({ x: 85, y: 61 });
    expect(from(state, 90, 58, 5)).toEqual({ x: 81, y: 57 });
    expect(from(state, 90, 58)).toEqual({ x: 95, y: 58 });
    set(state, { 'f-seal': broken });
    expect(from(state, 90, 58)).toEqual({ x: 89, y: 55 });
    expect(from(state, 89, 50)).toEqual({ x: 89, y: 44 });
    const boss: CinderColossusState = { ...createCinderColossus(FIRE_TEMPLE_LAYOUT.boss as never), awake: true };
    state.templeInstance!.boss = boss;
    // Three Bolts and the blow: below that, refill first.
    expect(from(state, 89, 38, 33)).toEqual({ x: 89, y: 42 });
    expect(from(state, 89, 38, 36)).toEqual({ x: 77, y: 38 });
    set(state, { 'a-brazier-w': lit });
    expect(from(state, 89, 38, 34)).toEqual({ x: 89, y: 23 });
    boss.phase = 'overheated';
    expect(from(state, 89, 38, 34)).toBeNull();
    expect(templeTelegraphs(state).opening).toBe(true);
    const progress = state.elementalTemples.temples.fire;
    progress.bossDefeated = true;
    expect(from(state, 89, 18)).toEqual({ x: 89, y: 9 });
    progress.rewardClaimed = true;
    expect(from(state, 89, 10)).toEqual({ x: 122, y: 11 });
    expect(from(state, 122, 60)).toEqual({ x: 122, y: 138 });
    expect(from(state, 95, 138)).toEqual({ x: 86, y: 138 });
    // Back for the secret later: nothing points the wrong way.
    expect(from(state, 80, 143)).toBeNull();
  });

  it('never points at a wall, from any tile, before the boss falls', () => {
    const state = insideFire();
    for (const chamber of FIRE_TEMPLE_LAYOUT.chambers) for (const rect of chamber.rooms)
      for (let y = rect.y; y < rect.y + rect.h; y++) for (let x = rect.x; x < rect.x + rect.w; x++) {
        const target = from(state, x, y);
        if (target) expect(templeLayoutTerrain(FIRE_TEMPLE_LAYOUT, target.x, target.y), `${x},${y}`).toBe('ground');
      }
  });
});

describe('Fire Temple cues', () => {
  const mesh = (root: THREE.Object3D, name: string) => root.getObjectByName(name) as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;

  it('fits every seal on the gauge', () => {
    for (const def of FIRE_TEMPLE_LAYOUT.parts) if (def.kind === 'seal-stone') {
      expect(def.minDamage, def.id).toBeLessThan(GAUGE_TOP);
      expect(def.maxDamage ?? 0, def.id).toBeLessThan(GAUGE_TOP);
    }
    expect(gaugeHeight(200)).toBe(gaugeHeight(GAUGE_TOP));
    expect([19, 20, 26, 27].map(mp => inBand(mp, 20, 26))).toEqual([false, true, true, false]);
  });

  it('turns a gauge gold only when a Fireball would break the seal, and marks a failed blow', () => {
    const state = insideFire(); const cues = new FireCues(FIRE_TEMPLE_LAYOUT);
    const gauge = cues.root.getObjectByName('fire.gauge.m-seal-1')!;
    const fill = () => { cues.update(state, state.templeInstance!, null); return mesh(gauge, 'fill').material.color.getHex(); };
    state.player.mana = 40; const cold = fill();
    state.player.mana = 23; expect(fill()).not.toBe(cold);
    state.player.mana = 10; expect(fill()).toBe(cold);
    expect(mesh(gauge, 'miss').visible).toBe(false);
    set(state, { 'm-seal-1': { lastDamage: 40 } }); fill();
    expect(mesh(gauge, 'miss').visible).toBe(true);
    set(state, { 'm-seal-1': broken }); fill();
    expect(gauge.visible).toBe(false);
  });

  it('numbers the mural braziers one, two, three', () => {
    const cues = new FireCues(FIRE_TEMPLE_LAYOUT);
    const count = (id: string) => cues.root.children.filter(child => child.name === `fire.pip.${id}`).length;
    expect(['b-ember', 'b-ash', 'b-flame'].map(count)).toEqual([1, 2, 3]);
  });
});
