import { defineConfig } from 'vite';
import appConfig from '../../vite.config.ts';

// Live edits in another chat must not reload the page during a measurement.
export default defineConfig({
  ...appConfig,
  server: { ...appConfig.server, watch: null, hmr: false },
});
