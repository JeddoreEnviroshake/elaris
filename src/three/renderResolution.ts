/** Bound offscreen colour, depth and MSAA storage on large/high-DPI displays.
 * UI is DOM-rendered and stays at the display's native resolution. */
export const MAX_WORLD_RENDER_PIXELS = 2560 * 1440;
export const PERFORMANCE_WORLD_RENDER_PIXELS = 960 * 540;

export function worldRenderPixelRatio(width: number, height: number, deviceRatio: number, coarsePointer: boolean, performanceMode = false): number {
  const density = Number.isFinite(deviceRatio) && deviceRatio > 0 ? deviceRatio : 1;
  const pixels = Math.max(1, width) * Math.max(1, height);
  const budget = performanceMode ? PERFORMANCE_WORLD_RENDER_PIXELS : MAX_WORLD_RENDER_PIXELS;
  return Math.min(density, performanceMode ? 1 : coarsePointer ? 1.25 : 1.5, Math.sqrt(budget / pixels));
}
