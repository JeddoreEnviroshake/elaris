import { test, expect } from '@playwright/test';

/** KIND=snarlfox (default) or any kind in CREATURE_BODIES. Pictures land in tmp/<kind>/review.png. */
const KIND = process.env.KIND ?? 'snarlfox';

test(`the Blender ${KIND} draws once and never costs more than the old one`, async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop');
  await page.setViewportSize({ width: 2400, height: 900 });
  await page.route('**/creature-review', route => route.fulfill({ contentType: 'text/html', body: '<body style="margin:0"></body>' }));
  const problems: string[] = [];
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') problems.push(m.text()); });
  await page.goto('/creature-review');
  const stats: Record<string, [number, number]> = await page.evaluate(async (kind) => {
    const path = '/tests/perf/creatureModelStage.ts';
    return (await import(/* @vite-ignore */ path)).renderCreatureModel(kind);
  }, KIND);
  console.log(JSON.stringify(stats));
  await page.screenshot({ path: `tmp/${KIND}/review.png` });
  expect(problems.filter(text => !/GPU stall|GL Driver|Multiple instances/.test(text))).toEqual([]);
  // Counts include the shadow pass. The far copy casts none.
  for (const pose of ['front', 'walk', 'attack']) {
    expect(stats[`1:${pose}`]![0]).toBe(2);
    expect(stats[`2:${pose}`]![0]).toBe(1);
    expect(stats[`1:${pose}`]![1]).toBeLessThanOrEqual(stats[`0:${pose}`]![1]);
    expect(stats[`2:${pose}`]![1]).toBeLessThan(stats[`1:${pose}`]![1] / 3);
  }
});
