import { ambienceInputFrom } from '../../src/audio/gameSounds';
import { createInitialState } from '../../src/simulation/state';
import { TILE_SIZE } from '../../src/config/platform';
import { afterEach, describe, expect, it } from 'vitest';
import {
  AMBIENCE_FILES,
  AMBIENCE_LAYERS,
  AmbienceBeds,
  ambienceMixFor,
  synthBirds,
  synthCrickets,
  synthMusicBox,
  type AmbienceBackend,
  type AmbienceInput,
  type AmbienceLayer,
} from '../../src/audio/ambienceBeds';
import { DEFAULT_SOUND_PREFERENCE, soundSettings } from '../../src/audio/soundSettings';
import { existsSync } from 'node:fs';

const day: AmbienceInput = { phase: 'safe', threat: 'raid', safeProgress: 0.3, indoors: false, inTemple: false, sheltered: false };

class FakeBackend implements AmbienceBackend {
  readonly supported = true;
  unlocked = 0;
  readonly calls: Array<{ layer: AmbienceLayer; gain: number }> = [];
  unlock(): void { this.unlocked += 1; }
  setLayer(layer: AmbienceLayer, gain: number): void { this.calls.push({ layer, gain }); }
  dispose(): void {}
}

afterEach(() => soundSettings.set(DEFAULT_SOUND_PREFERENCE));

describe('ambience mix', () => {
  it('gives day birds and no wind, then hands birds over to crickets at dusk', () => {
    const noon = ambienceMixFor(day);
    expect(AMBIENCE_LAYERS).not.toContain('wind');
    expect(noon.birds).toBeCloseTo(0.35);
    expect(noon.crickets).toBe(0);
    const dusk = ambienceMixFor({ ...day, safeProgress: 1 });
    expect(dusk.birds).toBe(0);
    expect(dusk.crickets).toBeGreaterThan(0.6);
  });

  it('fades local sounds with distance and leaves danger cues clear', () => {
    const state = createInitialState(42);
    const tileX = Math.floor(state.player.x / TILE_SIZE);
    const tileY = Math.floor(state.player.y / TILE_SIZE);
    const tree = { id: 'oak', kind: 'tree' as const, x: state.player.x, y: state.player.y, hp: 1, maxHp: 1, respawnAtTick: null };
    state.resourceNodes = [tree];
    const furnace = { queue: [{ recipe: 'iron-ingot' as const, remainingWorkMs: 1000, reservedInputs: {}, completedOutput: 0, blocked: false }] };
    state.buildings = [
      { id: 'channel', definitionId: 'water', tileX, tileY },
      { id: 'kiln', definitionId: 'furnace', tileX: tileX + 1, tileY, furnace },
    ];
    const input = ambienceInputFrom(state, false);
    const near = ambienceMixFor(input);
    expect(near.brook).toBeCloseTo(0.18);
    expect(near.embers).toBeCloseTo(0.165);
    expect(near.leaves).toBeCloseTo(0.32);
    expect(ambienceMixFor({ ...input, indoors: true }).brook).toBeCloseTo(near.brook * 0.2);
    const raid = ambienceMixFor({ ...input, phase: 'danger', threat: 'raid' });
    expect(raid.leaves + raid.brook + raid.embers).toBe(0);
    tree.x += TILE_SIZE * 3;
    furnace.queue.length = 0;
    const farther = ambienceMixFor(ambienceInputFrom(state, false));
    expect(farther.leaves).toBeCloseTo(near.leaves / 2);
    expect(farther.embers).toBe(0);
    tree.hp = 0;
    expect(ambienceMixFor(ambienceInputFrom(state, false)).leaves).toBe(0);
  });

  it('gives each danger night its own bed', () => {
    const fog = ambienceMixFor({ ...day, phase: 'danger', threat: 'fog' });
    expect(fog.fog).toBeGreaterThan(0.5);
    expect(fog.birds + fog.crickets).toBe(0);
    const storm = ambienceMixFor({ ...day, phase: 'danger', threat: 'storm' });
    expect(storm.gale).toBeGreaterThan(0.5);
    expect(storm.arcane).toBeGreaterThan(0.5);
    const raid = ambienceMixFor({ ...day, phase: 'danger', threat: 'raid' });
    expect(raid.crickets).toBeGreaterThan(0);
    expect(raid.fog + raid.arcane + raid.gale + raid.birds).toBe(0);
  });

  it('softens the fog hiss in clean air, ducks indoors and goes silent in temples', () => {
    const outside = ambienceMixFor({ ...day, phase: 'danger', threat: 'fog' });
    const sheltered = ambienceMixFor({ ...day, phase: 'danger', threat: 'fog', sheltered: true });
    expect(sheltered.fog).toBeLessThan(outside.fog);
    const indoors = ambienceMixFor({ ...day, indoors: true });
    expect(indoors.birds).toBeCloseTo(ambienceMixFor(day).birds * 0.2);
    const temple = ambienceMixFor({ ...day, inTemple: true });
    expect(AMBIENCE_LAYERS.every((layer) => temple[layer] === 0)).toBe(true);
  });
});

describe('ambience router', () => {
  it('stays silent until the first gesture, then only sends changes', () => {
    const backend = new FakeBackend();
    const beds = new AmbienceBeds(backend, () => 1);
    beds.update(day);
    expect(backend.calls).toEqual([]);
    beds.unlock();
    beds.unlock();
    expect(backend.unlocked).toBe(1);
    const started = backend.calls.map((call) => call.layer).sort();
    expect(started).toEqual(['birds']);
    backend.calls.length = 0;
    beds.update({ ...day, safeProgress: 0.301 });
    expect(backend.calls).toEqual([]);
    beds.update({ ...day, phase: 'danger', threat: 'storm' });
    const sent = new Map(backend.calls.map((call) => [call.layer, call.gain]));
    expect(sent.get('birds')).toBe(0);
    expect(sent.get('gale')).toBeGreaterThan(0);
    expect(sent.get('arcane')).toBeGreaterThan(0);
    beds.dispose();
  });

  it('follows the volume setting and fades out when muted', () => {
    const backend = new FakeBackend();
    const beds = new AmbienceBeds(backend);
    beds.update(day);
    beds.unlock();
    const full = beds.getSnapshot().birds!;
    soundSettings.set({ volume: 40 });
    expect(beds.getSnapshot().birds!).toBeLessThan(full);
    soundSettings.set({ enabled: false });
    expect(AMBIENCE_LAYERS.every((layer) => (beds.getSnapshot()[layer] ?? 0) === 0)).toBe(true);
    beds.dispose();
  });
});

describe('ambience sources', () => {
  it('ships every recorded loop it names', () => {
    for (const file of Object.values(AMBIENCE_FILES)) expect(existsSync(`public${file}`)).toBe(true);
  });

  it('synthesises the same quiet, unclipped beds every time', () => {
    for (const make of [synthBirds, synthCrickets]) {
      const first = make();
      expect(first).toEqual(make());
      let peak = 0;
      let energy = 0;
      for (const sample of first) { peak = Math.max(peak, Math.abs(sample)); energy += sample * sample; }
      expect(peak).toBeLessThan(1);
      expect(energy).toBeGreaterThan(0);
    }
  }, 30_000); // Seconds locally; the shared CI runner exceeded the 5 s default.
});

describe('the globe music box', () => {
  it('plays faintly underground, a little clearer in a mended Elaris, and never in temples', () => {
    expect(ambienceMixFor(day).musicBox).toBe(0);
    const below = ambienceMixFor({ ...day, musicBox: 'underground' }).musicBox;
    const home = ambienceMixFor({ ...day, musicBox: 'sanctuary' }).musicBox;
    expect(below).toBeGreaterThan(0);
    expect(home).toBeGreaterThan(below);
    expect(home).toBeLessThan(0.3);
    expect(ambienceMixFor({ ...day, musicBox: 'sanctuary', inTemple: true }).musicBox).toBe(0);
    expect(ambienceMixFor({ ...day, musicBox: 'sanctuary', indoors: true }).musicBox).toBeCloseTo(home * 0.2);
  });

  it('is heard in Elaris only once the fall is mended', async () => {
    const { protectionCivicBuilding } = await import('../../src/content/civicBuild');
    const { PROTECTION_IDS } = await import('../../src/content/elarisProtections');
    const { completeCivic } = await import('./civicHelpers');
    const state = createInitialState(415);
    expect(ambienceInputFrom(state, false).musicBox).toBeUndefined();
    state.player.level = 8;
    expect(ambienceInputFrom(state, false).musicBox).toBeUndefined();
    for (const id of PROTECTION_IDS) completeCivic(state, protectionCivicBuilding(id).id);
    expect(ambienceInputFrom(state, false).musicBox).toBe('sanctuary');
  });

  it('synthesises a seamless, unclipped waltz', () => {
    const samples = synthMusicBox();
    let peak = 0;
    for (const value of samples) peak = Math.max(peak, Math.abs(value));
    expect(peak).toBeGreaterThan(0.05);
    expect(peak).toBeLessThan(1);
    expect(samples.length / 22_050).toBeGreaterThan(30);
    // The last sample flows into the first: tails wrap, so the seam has no jump.
    expect(Math.abs(samples[samples.length - 1]! - samples[0]!)).toBeLessThan(0.2);
  });
});
