import { expect, test } from '@playwright/test';

test('outfit silhouettes at rest and running', async ({ page }, info) => {
  await page.route('**/outfit-review', route => route.fulfill({ contentType: 'text/html', body: '<body style="margin:0">' }));
  await page.goto('/outfit-review');
  const stats: Record<string, [number, number]> = await page.evaluate(async () => {
    const path = '/tests/perf/characterStage.ts';
    return (await import(/* @vite-ignore */ path)).renderStage(false, 'outfits');
  });
  console.log(JSON.stringify(stats));
  await page.locator('canvas').screenshot({ path: info.outputPath('outfits.png'), scale: 'css' });
  const limits = {
    'raider-breastplate': [9856, 10016],
    'trailfinder-jacket': [9232, 9352],
    'arcanist-robes': [9352, 9280],
  };
  for (const [id, limitsByCloak] of Object.entries(limits)) {
    for (const row of [0, 1, 2]) {
      const [draws, triangles] = stats[id + '-' + row]!;
      expect(draws, id).toBeLessThanOrEqual(11);
      expect(triangles, id).toBeLessThanOrEqual(limitsByCloak[row ? 1 : 0]!);
    }
  }
});
