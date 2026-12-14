import { expect, test } from '@playwright/test';

test('cloak silhouettes at rest and running', async ({ page }, info) => {
  await page.route('**/cloak-review', route => route.fulfill({ contentType: 'text/html', body: '<body style="margin:0">' }));
  await page.goto('/cloak-review');
  const stats: Record<string, [number, number]> = await page.evaluate(async () => {
    const path = '/tests/perf/characterStage.ts';
    return (await import(/* @vite-ignore */ path)).renderStage(false, 'cloaks');
  });
  console.log(JSON.stringify(stats));
  await page.screenshot({ path: info.outputPath('cloaks.png'), fullPage: true, scale: 'css' });
  for (const [id, [draws, triangles]] of Object.entries(stats)) {
    expect(draws, id).toBeLessThanOrEqual(11);
    expect(triangles, id).toBeLessThanOrEqual(10712);
  }
});
