import { defineConfig } from '@playwright/test';
import baseline from './playwright.perf.config';

export default defineConfig({
  ...baseline,
  testDir: '../e2e',
  testMatch: /wilderness\.spec\.ts$/,
  outputDir: '../../tmp/highland-trial',
});
