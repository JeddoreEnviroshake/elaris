import { existsSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

/**
 * A model in public/assets keeps its name when it changes. Only Vite's own
 * folder, where a changed file gets a new name, may be cached forever; the
 * service worker tracks everything outside that folder by content.
 */
it('never tells a browser to keep a model that can change under the same name', () => {
  const folder = /assetsDir: '([^']+)'/.exec(readFileSync('vite.config.ts', 'utf8'))![1]!;
  expect(existsSync(`public/${folder}`)).toBe(false);
  const { headers } = JSON.parse(readFileSync('firebase.json', 'utf8')).hosting as { headers: { source: string; headers: { key: string; value: string }[] }[] };
  const cache = (source: string) => headers.find(rule => rule.source === source)?.headers.find(header => header.key === 'Cache-Control')?.value;
  expect(cache(`/${folder}/**`)).toContain('immutable');
  expect(cache('/assets/**')).toBe('no-cache');
});
