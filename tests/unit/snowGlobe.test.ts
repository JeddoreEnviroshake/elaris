import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import {
  GLOBE_CENTRE_HEIGHT_TILES,
  GLOBE_CORNER_RADIUS_TILES,
  GLOBE_RIM_GAP_TILES,
  globeCentreInAreaTiles,
  globeGlassRadiusTiles,
  globeGroundRadiusTiles,
  worldHalfSpanTiles,
} from '../../src/content/snowGlobe';
import { WORLD_BOUNDS } from '../../src/content/world';
import { TEMPLES } from '../../src/content/temples';
import { WORLD_TILES } from '../../src/config/platform';
import { globeRoomCue } from '../../src/three/globeSky';
import { WoodlandSky } from '../../src/three/woodlandSky';

describe('snow globe geometry', () => {
  it('puts the world centre in the middle of Elaris and shifts it one area width per area', () => {
    expect(globeCentreInAreaTiles(0, 0)).toEqual({ x: WORLD_TILES / 2, y: WORLD_TILES / 2 });
    expect(globeCentreInAreaTiles(1, 0)).toEqual({ x: WORLD_TILES / 2 - WORLD_TILES, y: WORLD_TILES / 2 });
    expect(globeCentreInAreaTiles(-3, 2)).toEqual({ x: WORLD_TILES / 2 + 3 * WORLD_TILES, y: WORLD_TILES / 2 - 2 * WORLD_TILES });
  });

  it('rings the rounded world with glass, just beyond the farthest land', () => {
    const half = worldHalfSpanTiles();
    expect(half).toBe((WORLD_BOUNDS.maxX - WORLD_BOUNDS.minX + 1) * WORLD_TILES / 2);
    const ground = globeGroundRadiusTiles();
    // Farthest point of the rounded outline is the middle of a corner arc.
    const farthestLand = Math.hypot(half - GLOBE_CORNER_RADIUS_TILES, half - GLOBE_CORNER_RADIUS_TILES) + GLOBE_CORNER_RADIUS_TILES;
    expect(ground).toBeGreaterThan(farthestLand);
    expect(ground - farthestLand).toBeCloseTo(GLOBE_RIM_GAP_TILES, 9);
    expect(globeGlassRadiusTiles()).toBeCloseTo(Math.hypot(ground, GLOBE_CENTRE_HEIGHT_TILES), 6);
  });

  it('keeps every temple door inside the glass', () => {
    const ground = globeGroundRadiusTiles();
    for (const temple of TEMPLES) {
      const [ax, ay] = temple.areaKey.split(',').map(Number) as [number, number];
      const centre = globeCentreInAreaTiles(ax, ay);
      const distance = Math.hypot(temple.door.tileX - centre.x, temple.door.tileY - centre.y);
      expect(distance, temple.id).toBeLessThan(ground);
    }
  });
});

describe('Far Room lighting', () => {
  it('shows the day painting by day and the night painting at night', () => {
    expect(globeRoomCue(0, 0, null, 0)).toEqual({ dayMix: 1, brightness: 1, keeperEye: 0 });
    expect(globeRoomCue(1, 0, null, 0).dayMix).toBe(0);
    expect(globeRoomCue(0, 1, null, 0).dayMix).toBeCloseTo(.65, 6);
  });

  it('dims for fog and raids, and opens the eye only for the Shake', () => {
    expect(globeRoomCue(1, 0, 'fog', 1).brightness).toBeCloseTo(.5, 6);
    expect(globeRoomCue(1, 0, 'raid', 1).brightness).toBeCloseTo(.45, 6);
    expect(globeRoomCue(1, 0, 'raid', 1).keeperEye).toBe(0);
    expect(globeRoomCue(1, 0, 'storm', .4)).toMatchObject({ brightness: 1, keeperEye: .4 });
    expect(globeRoomCue(0, 0, 'storm', 7).keeperEye).toBe(1);
  });
});

describe('globe sky dome', () => {
  afterEach(() => vi.restoreAllMocks());

  it('compiles the globe only when asked, and aims the glass from the camera', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const plain = new WoodlandSky();
    expect(plain.globe).toBe(false);
    expect(plain.mesh.material.defines).not.toHaveProperty('GLOBE_SKY');
    plain.dispose();

    const sky = new WoodlandSky({ globe: true });
    expect(sky.mesh.material.defines).toHaveProperty('GLOBE_SKY');
    const camera = new THREE.PerspectiveCamera();
    camera.position.set(80, 2, 80);
    sky.update(camera, new THREE.Color(), 0, null, 0, 0, new THREE.Vector3(0, 1, 0), 0);
    sky.updateGlobe(0, 0, globeRoomCue(0, 0, 'storm', .5));
    const uniforms = sky.mesh.material.uniforms;
    expect((uniforms.globeFromCentre!.value as THREE.Vector3).toArray()).toEqual([0, 2 - GLOBE_CENTRE_HEIGHT_TILES, 0]);
    expect(uniforms.globeRadius!.value).toBeCloseTo(globeGlassRadiusTiles(), 6);
    expect(uniforms.keeperEye!.value).toBe(.5);
    sky.dispose();
  });
});
