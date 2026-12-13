import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_SOUND_PREFERENCE, parseSoundPreference, soundSettings } from '../../src/audio/soundSettings';
import { SfxPlayer, type SfxBackend } from '../../src/audio/sfxPlayer';
import { SFX_CATALOG } from '../../src/audio/sfxCatalog';

class FakeBackend implements SfxBackend {
  readonly supported = true;
  readonly volumes: number[] = [];
  unlock(): void {}
  play(_url: string, volume: number): void { this.volumes.push(volume); }
  dispose(): void {}
}

afterEach(() => soundSettings.set(DEFAULT_SOUND_PREFERENCE));

describe('sound preference', () => {
  it('falls back to on at 80% for missing or broken values', () => {
    expect(parseSoundPreference(null)).toEqual(DEFAULT_SOUND_PREFERENCE);
    expect(parseSoundPreference('not json')).toEqual(DEFAULT_SOUND_PREFERENCE);
    expect(parseSoundPreference('{"volume":"loud"}')).toEqual(DEFAULT_SOUND_PREFERENCE);
  });

  it('clamps and rounds the volume', () => {
    expect(parseSoundPreference('{"enabled":false,"volume":140}')).toEqual({ enabled: false, volume: 100 });
    expect(parseSoundPreference('{"volume":-3.4}')).toEqual({ enabled: true, volume: 0 });
  });

  it('gains zero when off and notifies listeners on change', () => {
    let calls = 0;
    const unsubscribe = soundSettings.subscribe(() => { calls += 1; });
    soundSettings.set({ volume: 50 });
    expect(soundSettings.gain()).toBe(0.5);
    soundSettings.set({ enabled: false });
    expect(soundSettings.gain()).toBe(0);
    unsubscribe();
    soundSettings.set({ enabled: true });
    expect(calls).toBe(2);
  });
});

describe('sfx player volume', () => {
  it('scales by the setting and stays silent when muted', () => {
    const backend = new FakeBackend();
    let level = 0.5;
    let now = 0;
    const player = new SfxPlayer(backend, () => now, () => 0, () => level);
    player.unlock();
    expect(player.play('coins')).toBe(true);
    expect(backend.volumes[0]).toBeCloseTo(SFX_CATALOG.coins.volume * 0.8 * 0.5);
    level = 0;
    now += 1_000;
    expect(player.play('coins')).toBe(false);
    expect(backend.volumes).toHaveLength(1);
  });
});
