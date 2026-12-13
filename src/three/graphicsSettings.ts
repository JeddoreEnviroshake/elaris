export type GraphicsPreference = 'auto' | 'performance' | 'quality';
const STORAGE_KEY = 'elaris.graphics';

export function isSoftwareRenderer(device: string): boolean {
  return /swiftshader|llvmpipe|softpipe|software rasterizer|microsoft basic render|\bwarp\b/i.test(device);
}

export function usePerformanceGraphics(preference: GraphicsPreference, device: string): boolean {
  return preference === 'performance' || (preference === 'auto' && isSoftwareRenderer(device));
}

function readPreference(): GraphicsPreference {
  try {
    const value = new URLSearchParams(globalThis.location?.search).get('graphics') ?? globalThis.localStorage?.getItem(STORAGE_KEY);
    if (value === 'performance' || value === 'quality') return value;
  } catch { /* Storage can be unavailable in private windows. */ }
  return 'auto';
}

/** Device preference only; never part of a world save or published balance. */
export const graphicsSettings = {
  preference: readPreference(),
  set(preference: GraphicsPreference): void {
    this.preference = preference;
    try { globalThis.localStorage?.setItem(STORAGE_KEY, preference); } catch { /* Session-only is fine. */ }
  },
};
