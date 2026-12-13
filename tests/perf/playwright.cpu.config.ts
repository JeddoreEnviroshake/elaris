import { defineConfig } from '@playwright/test';
import baseline from './playwright.perf.config';

/** Exercise Windows' CPU rasterizer, matching Microsoft Basic Render Driver. */
export default defineConfig({
  ...baseline,
  testMatch: /cpu-(?:graphics|detail)\.perf\.ts$/,
  projects: [{ name: 'cpu-warp', use: {
    viewport: { width: 1707, height: 791 }, deviceScaleFactor: 1.5,
    launchOptions: { args: ['--use-angle=d3d11-warp', '--enable-gpu', '--enable-unsafe-swiftshader'] },
  } }],
});
