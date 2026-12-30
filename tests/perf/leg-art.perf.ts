import { expect, test } from '@playwright/test';

test('leg silhouettes at rest and running', async ({ page }, info) => {
  await page.route('**/leg-review', route => route.fulfill({ contentType: 'text/html', body: '<body style="margin:0">' }));
  await page.goto('/leg-review');
  const stats: Record<string, [number, number]> = await page.evaluate(async () => {
    const path = '/tests/perf/characterStage.ts';
    return (await import(/* @vite-ignore */ path)).renderStage(false, 'legs');
  });
  console.log(JSON.stringify(stats));
  await page.locator('canvas').screenshot({ path: info.outputPath('legs.png'), scale: 'css' });
  expect(Object.keys(stats)).toHaveLength(12);
  for (const [id, [draws, triangles]] of Object.entries(stats)) {
    expect(draws, id).toBe(2);
    expect(triangles, id).toBeLessThanOrEqual(1900);
  }
});
