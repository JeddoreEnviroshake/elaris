import { afterEach, describe, expect, it } from 'vitest';
import { graphicsSettings, isSoftwareRenderer, usePerformanceGraphics } from '../../src/three/graphicsSettings';
import { createGraphicsControl } from '../../src/ui/graphicsControl';

afterEach(() => { graphicsSettings.set('auto'); localStorage.removeItem('elaris.graphics'); });

describe('device graphics preferences', () => {
  it('automatically uses Performance for software renderers, including Windows WARP', () => {
    for (const device of ['ANGLE (Microsoft, Microsoft Basic Render Driver (0x0000008C), D3D11)',
      'ANGLE (Google, SwiftShader Device)', 'llvmpipe (LLVM 17)', 'D3D11 WARP']) {
      expect(isSoftwareRenderer(device)).toBe(true);
      expect(usePerformanceGraphics('auto', device)).toBe(true);
    }
  });

  it('keeps integrated and dedicated GPUs on Quality unless the player chooses Performance', () => {
    for (const device of ['Intel Iris Xe Graphics', 'AMD Radeon Graphics', 'NVIDIA GeForce RTX 5080 Laptop GPU']) {
      expect(usePerformanceGraphics('auto', device)).toBe(false);
      expect(usePerformanceGraphics('performance', device)).toBe(true);
    }
    expect(usePerformanceGraphics('quality', 'Microsoft Basic Render Driver')).toBe(false);
  });

  it('lets a player change and remember graphics without modifying a world save', () => {
    const control = createGraphicsControl();
    const select = control.querySelector('select')!;
    select.value = 'performance'; select.dispatchEvent(new Event('change'));
    expect(graphicsSettings.preference).toBe('performance');
    expect(localStorage.getItem('elaris.graphics')).toBe('performance');
  });
});
