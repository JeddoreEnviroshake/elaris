import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  GLOBE_SNOW_CALM_DENSITY,
  GLOBE_SNOW_FIELD,
  GLOBE_SNOW_FLAKES,
  GlobeSnow,
  globeSnowLayout,
  globeSnowMotion,
} from '../../src/three/globeSnow';
import { StateSoundWatcher, type SoundFrame } from '../../src/audio/stateSounds';

describe('globe snow layout', () => {
  it('spreads any prefix evenly, so a thin calm fall still covers the field', () => {
    const { seeds } = globeSnowLayout(GLOBE_SNOW_FLAKES.quality);
    const calm = Math.ceil(GLOBE_SNOW_FLAKES.quality * GLOBE_SNOW_CALM_DENSITY);
    const cells = new Set<string>();
    for (let index = 0; index < calm; index += 1) {
      cells.add(`${Math.floor(seeds[index * 3]! * 4)},${Math.floor(seeds[index * 3 + 2]! * 4)}`);
    }
    expect(cells.size).toBe(16);
    for (const value of seeds) expect(value).toBeGreaterThanOrEqual(0), expect(value).toBeLessThan(1);
  });

  it('uses whole-eighth speeds so the shared offsets wrap without a jump', () => {
    const { motion } = globeSnowLayout(64);
    const speeds = new Set<number>();
    for (let index = 0; index < 64; index += 1) {
      const speed = motion[index * 3]!;
      expect(speed * 8).toBe(Math.round(speed * 8));
      expect(speed).toBeGreaterThanOrEqual(.625);
      expect(speed).toBeLessThanOrEqual(1.375);
      speeds.add(speed);
      // Wrapping the drift by 8 fields moves a flake by a whole number of fields.
      expect((GLOBE_SNOW_FIELD * 8 * speed) % GLOBE_SNOW_FIELD).toBe(0);
    }
    expect(speeds.size).toBe(7);
  });
});

describe('globe snow motion', () => {
  it('drifts gently when calm and gusts with every flake during the Shake', () => {
    const calm = globeSnowMotion(0, 10);
    expect(calm.density).toBe(GLOBE_SNOW_CALM_DENSITY);
    expect(Math.hypot(calm.windX, calm.windZ)).toBeLessThan(.3);
    const shake = globeSnowMotion(1, 10);
    expect(shake.density).toBe(1);
    expect(Math.hypot(shake.windX, shake.windZ)).toBeGreaterThan(.5);
    expect(globeSnowMotion(5, 10)).toEqual(shake);
  });

  it('holds still when the clock and frame time are held (reduced motion)', () => {
    const snow = new GlobeSnow();
    const camera = new THREE.PerspectiveCamera(70);
    snow.update(true, camera, 1, 1, 0, 0, 720);
    const uniforms = snow.mesh.material.uniforms;
    expect((uniforms.drift!.value as THREE.Vector2).toArray()).toEqual([0, 0]);
    expect(uniforms.fall!.value).toBe(0);
    snow.update(true, camera, 1, 1, .5, 0, 720);
    expect(uniforms.fall!.value).toBeGreaterThan(0);
    snow.dispose();
  });

  it('draws only the flakes the density shows, fewer on performance graphics', () => {
    const snow = new GlobeSnow();
    const camera = new THREE.PerspectiveCamera(70);
    snow.update(true, camera, 0, 1, .016, 1, 720);
    const calm = snow.mesh.geometry.drawRange.count;
    expect(calm).toBeLessThan(GLOBE_SNOW_FLAKES.quality / 2);
    snow.update(true, camera, 1, 1, .016, 1, 720);
    expect(snow.mesh.geometry.drawRange.count).toBe(GLOBE_SNOW_FLAKES.quality);
    snow.setPerformanceMode(true);
    snow.update(true, camera, 1, 1, .016, 1, 720);
    expect(snow.mesh.geometry.drawRange.count).toBe(GLOBE_SNOW_FLAKES.performance);
    snow.update(false, camera, 1, 1, .016, 1, 720);
    expect(snow.mesh.visible).toBe(false);
    snow.dispose();
  });
});

describe('Shake sounds', () => {
  const frame = (shaking: boolean): SoundFrame => ({
    x: 100, y: 100, offFoot: false, surface: 'grass', hp: 100, maxHp: 100, coins: 10, level: 1,
    claimedQuests: 0, knownBlueprints: 3, carriedBlueprints: 0, ownedCreatures: 0,
    gatheredWood: 0, gatheredStone: 0, gatheredFiber: 0, defeated: false,
    latestWindupTick: 0, latestOpenTick: 0, latestStaggerTick: 0, mana: 20, spell: 'lightning',
    strikeId: null, strikeKind: null, shaking,
  });

  it('rumbles when the Shake starts and chimes when it settles, only in the globe', () => {
    const globe = new StateSoundWatcher({ globe: true });
    expect([false, true, true, false].map(shaking => globe.observe(frame(shaking))))
      .toEqual([[], ['globe-shake'], [], ['globe-settle']]);
    const plain = new StateSoundWatcher();
    expect([false, true, false].map(shaking => plain.observe(frame(shaking)))).toEqual([[], [], []]);
  });

  it('stays quiet when a save loads mid-Shake', () => {
    const globe = new StateSoundWatcher({ globe: true });
    expect([true, true].map(shaking => globe.observe(frame(shaking)))).toEqual([[], []]);
  });
});

describe('globe haze', () => {
  it('fades day to dusk to night, then takes the danger colour by strength', async () => {
    const { globeHazeColor } = await import('../../src/three/globeHaze');
    const hex = (night: number, twilight: number, threat: 'fog' | 'raid' | 'storm' | null, strength: number) =>
      globeHazeColor(new THREE.Color(), night, twilight, threat, strength).getHexString();
    expect(hex(0, 0, null, 0)).toBe('c7c2b9');
    expect(hex(0, 1, null, 0)).toBe('c99986');
    expect(hex(1, 0, null, 0)).toBe('50434b');
    expect(hex(1, 0, 'storm', 1)).toBe('61547e');
    expect(hex(0, 0, 'fog', 1)).toBe('64795c');
    expect(hex(1, 0, 'raid', 1)).toBe('334b68');
    expect(hex(0, 0, 'raid', 0)).toBe('c7c2b9');
  });
});
