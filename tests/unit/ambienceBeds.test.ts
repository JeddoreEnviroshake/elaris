import { afterEach, describe, expect, it } from 'vitest';
import {
  AMBIENCE_FILES,
  AMBIENCE_LAYERS,
  AmbienceBeds,
  ambienceMixFor,
  synthBirds,
  synthCrickets,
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
    expect(noon.birds).toBeGreaterThan(0.7);
    expect(noon.crickets).toBe(0);
    const dusk = ambienceMixFor({ ...day, safeProgress: 1 });
    expect(dusk.birds).toBe(0);
    expect(dusk.crickets).toBeGreaterThan(0.6);
  });

  it('gives each danger night its own bed', () => {
    const fog = ambienceMixFor({ ...day, phase: 'danger', threat: 'fog' });
    expect(fog.fog).toBeGreaterThan(0.5);
    expect(fog.birds + fog.crickets).toBe(0);
    const storm = ambienceMixFor({ ...day, phase: 'danger', threat: 'storm' });
    expect(storm.gale).toBeGreaterThan(0.5);
    expect(storm.rain).toBeGreaterThan(0.5);
    const raid = ambienceMixFor({ ...day, phase: 'danger', threat: 'raid' });
    expect(raid.crickets).toBeGreaterThan(0);
    expect(raid.fog + raid.rain + raid.birds).toBe(0);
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
    expect(sent.get('rain')).toBeGreaterThan(0);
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
  });
});
