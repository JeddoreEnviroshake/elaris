import { execSync } from 'node:child_process';
import { defineConfig } from 'vitest/config';
import { VitePWA } from 'vite-plugin-pwa';

/**
 * Build identity, surfaced in the About/Diagnostics panel and used to detect
 * updates. Falls back gracefully when git is unavailable (fresh clone / CI
 * shallow checkout without history).
 */
function resolveBuildInfo(): { commit: string; builtAt: string } {
  let commit = 'unknown';
  try {
    commit = execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim();
  } catch {
    commit = 'local';
  }
  return { commit, builtAt: new Date().toISOString() };
}

const build = resolveBuildInfo();

export default defineConfig({
  // Stable origin is a root domain (elaris-abb6d.web.app), so base/scope/start_url all agree at '/'.
  base: '/',
  define: {
    __APP_COMMIT__: JSON.stringify(build.commit),
    __APP_BUILT_AT__: JSON.stringify(build.builtAt),
  },
  plugins: [
    VitePWA({
      // Manual registration + prompt flow so we control the "Update ready" UX
      // and never call skipWaiting()/clients.claim() unconditionally.
      registerType: 'prompt',
      injectRegister: null,
      includeAssets: ['icons/apple-touch-icon.png'],
      manifest: {
        id: '/',
        name: 'Elaris',
        short_name: 'Elaris',
        description: 'A top-down creature-taming survival-builder.',
        start_url: '/',
        scope: '/',
        // Supported phones hide system bars; others fall back to standalone.
        display: 'fullscreen',
        // Rotation is never forced; both orientations are supported.
        orientation: 'any',
        background_color: '#0f1512',
        theme_color: '#0f1512',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Shared GLB textures are WebP (scripts/webp-shared-textures.py); the
        // models reference them by uri, so they must be precached for offline.
        globPatterns: ['**/*.{js,css,html,png,svg,ico,woff2,glb,txt,hdr}', 'assets/3d/**/*.webp', 'assets/residents/*.webp',
          'build/elaris-globe-*.webp',
          'build/{rock_face_03,weathered_brown_planks,rocky_terrain_02,forest_ground_04}_*.jpg'],
        // Rollup can join the character rigs into the main 3D game bundle
        // (currently ~5.3 MB). Cache that entry too so offline installs work.
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        cleanupOutdatedCaches: true,
        // Keep the previous build serving old clients until the user consents.
        clientsClaim: false,
        skipWaiting: false,
        navigateFallback: 'index.html',
      },
      devOptions: {
        // Keep the SW out of `vite dev` so HMR isn't fighting a cache.
        enabled: false,
      },
    }),
  ],
  build: {
    outDir: 'dist',
    // Vite's content-hashed files get their own folder. Everything in it is cached
    // forever, here and in firebase.json. public/assets keeps its names when a
    // model changes, so sharing a folder left players on the old models for good.
    assetsDir: 'build',
    target: 'es2022',
    sourcemap: true,
  },
  server: {
    host: true,
    port: 5173,
  },
  test: {
    // Vitest config lives here so a single tsconfig covers app + tests.
    environment: 'jsdom',
    include: ['tests/unit/**/*.test.ts', 'src/**/*.test.ts'],
    globals: true,
  },
});
