import base from './playwright.config';

/**
 * The browser tests GitHub runs. Its machines have no graphics card, so the
 * full suite (`npm run test:e2e`) hits the six-hour job limit there; run that
 * one on a computer with a GPU. These specs passed first time there, with time
 * to spare, in December 2026. Check a spec's timing on GitHub before adding it.
 */
const SPECS: Record<string, RegExp> = {
  'desktop-chrome': /[\\/](?:desktop-controls|tutorial|sprint|town)\.spec\.ts$/,
  'mobile-chrome': /[\\/](?:smoke|local-worlds|tutorial|sprint|town|adminReset|bag-weight|fieldSites|gardenBed|holdGather|overworldCombat|elarisFall|temple-treasure)\.spec\.ts$/,
};

export default {
  ...base,
  // Takes its whole two-minute limit on a machine without a graphics card.
  grepInvert: /gathers wood, crafts a pick, and restores it after reload/,
  projects: base.projects!
    .filter((project) => project.name! in SPECS)
    .map((project) => ({ ...project, testMatch: SPECS[project.name!] })),
};
