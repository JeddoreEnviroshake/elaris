import { expect, test } from '@playwright/test';

test('headwear from front, side and rear', async ({ page }, info) => {
  await page.route('**/headwear-review', route => route.fulfill({ contentType: 'text/html', body: '<body style="margin:0">' }));
  await page.goto('/headwear-review');
  const stats: Record<string, [number, number]> = await page.evaluate(async () => {
    const path = '/tests/perf/characterStage.ts';
    return (await import(/* @vite-ignore */ path)).renderStage(false, 'headwear');
  });
  console.log(JSON.stringify(stats));
  await page.locator('canvas').screenshot({ path: info.outputPath('headwear.png'), scale: 'css' });
  // Original head, eyes and headpiece budgets, including the base face.
  const limits = { starter: 3176, 'raider-helmet': 3096, 'beastkeeper-hood': 2816, 'arcanist-circlet': 2512, 'choirsilk-hood': 2512 };
  for (const [id, limit] of Object.entries(limits)) {
    for (let row = 0; row < 3; row++) {
      const [draws, triangles] = stats[id + '-' + row]!;
      expect(draws, id).toBe(3);
      expect(triangles, id).toBeLessThanOrEqual(limit);
    }
  }
});
