import { describe, expect, it } from 'vitest';
import { MAX_WORLD_RENDER_PIXELS, PERFORMANCE_WORLD_RENDER_PIXELS, worldRenderPixelRatio } from '../../src/three/renderResolution';

describe('world render resolution budget', () => {
  it('bounds CPU rendering at all desktop aspect ratios without supersampling phones', () => {
    for (const [width, height] of [[1707, 791], [2560, 1440], [390, 844]]) {
      const ratio = worldRenderPixelRatio(width!, height!, 1.5, false, true);
      expect(ratio).toBeLessThanOrEqual(1);
      expect(Math.floor(width! * ratio) * Math.floor(height! * ratio)).toBeLessThanOrEqual(PERFORMANCE_WORLD_RENDER_PIXELS);
    }
  });
  it('avoids rendering 4K on a scaled 1440p desktop', () => {
    expect(worldRenderPixelRatio(2560, 1440, 1.5, false)).toBe(1);
  });

  it('preserves phone density and ordinary desktop resolution', () => {
    expect(worldRenderPixelRatio(412, 915, 3, true)).toBe(1.25);
    expect(worldRenderPixelRatio(1920, 1080, 1, false)).toBe(1);
    expect(worldRenderPixelRatio(1280, 720, 2, false)).toBe(1.5);
  });

  it('bounds landscape, portrait, ultrawide and 4K buffers', () => {
    for (const [width, height] of [[3840, 2160], [2160, 3840], [5120, 1440]]) {
      const ratio = worldRenderPixelRatio(width!, height!, 2, false);
      expect(Math.floor(width! * ratio) * Math.floor(height! * ratio)).toBeLessThanOrEqual(MAX_WORLD_RENDER_PIXELS);
    }
  });
});
