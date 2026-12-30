import { test, expect } from '@playwright/test';
import { mkdirSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { compareModels } from './modelComparison';

/**
 * Copy the pre-edit GLB under tmp/realism/base/<library>/ first. Compare with
 * LIBRARY=elaris-town MODEL=street PART=stalls (actors default to their own
 * names). This is the isolated WebGL measurement. Also check real gameplay.
 */
const library = process.env.LIBRARY ?? 'elaris-town';
const asset = process.env.MODEL ?? 'street';
const part = process.env.PART ?? (library === 'elaris-town' ? asset === 'street' ? 'stalls' : 'whole' : asset);
const reference = path.resolve(process.env.REFERENCE ?? 'tmp/realism/base', library, asset + '.glb');
test(`compare ${asset} against its previous Blender file`, async ({ page }) => {
  test.skip(process.env.REFERENCE === undefined && process.env.MODEL === undefined, 'Supply a local pre-edit model.');
  const relative = '/assets/3d/' + library + '/' + asset + '.glb';
  const before = statSync(reference).size, after = statSync('public' + relative).size;
  const out = 'tmp/realism/' + (process.env.PASS ?? asset);
  mkdirSync(out, { recursive: true });
  const errors: string[] = [];
  page.on('console', m => { if (/Shader Error|VALIDATE_STATUS|WebGL.*INVALID/.test(m.text())) errors.push(m.text()); });
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/__original.glb', route => route.fulfill({ path: reference, contentType: 'model/gltf-binary' }));
  await page.route('**/__compare.html', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Model comparison</title>' }));
  await page.goto('/__compare.html');
  const { image, ...result } = await page.evaluate(async args => {
    const run: typeof compareModels = (await import('/tests/perf/modelComparison.ts' as string)).compareModels;
    return run(args);
  }, { relative, part, actors: library !== 'elaris-town', rounds: Number(process.env.ROUNDS ?? 48) });
  writeFileSync(out + '/' + part + '-paired.png', Buffer.from(image.split(',')[1]!, 'base64'));
  writeFileSync(out + '/' + part + '-paired.json', JSON.stringify({ before, after, ...result }));
  console.log(asset, part, before, after, JSON.stringify(result.summary));
  expect(errors).toEqual([]);
  expect(after).toBeLessThanOrEqual(before);
  expect(result.summary.calls[1]).toBe(result.summary.calls[0]);
  expect(result.summary.triangles[1]).toBeLessThanOrEqual(result.summary.triangles[0]!);
  if (library !== 'elaris-town') expect(result.summary.meanRGB).toBeLessThan(1);
});
