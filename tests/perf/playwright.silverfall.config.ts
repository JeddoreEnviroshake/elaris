import { defineConfig } from '@playwright/test';
import baseline from './playwright.perf.config';

/** Real movement/save walkthrough on the same hardware path as art review. */
export default defineConfig({
  ...baseline,
  testDir: '../e2e',
  testMatch: /silverfall\.spec\.ts$/,
  outputDir: '../../tmp/silverfall-realism/gameplay',
});
