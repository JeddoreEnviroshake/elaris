import { test, expect } from '@playwright/test';

test('character silhouettes and material budget', async ({page}, info) => {
  test.skip(info.project.name !== 'desktop');
  await page.route('**/character-review', route => route.fulfill({contentType:'text/html', body:'<body style="margin:0"></body>'}));
  const errors: string[] = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  const limits: Record<string, number> = { warden:10928, back:10928, smith:10928, mage:11008,
    tuftle:7192, snarlfox:4976, 'glade-stag':6768, craghopper:3840, slingtail:4212, masonmole:5322,
    quillfinch:4704, mistmoth:7436 };
  for (const residents of [false, true]) {
    await page.goto('/character-review');
    const stats: Record<string,[number,number]> = await page.evaluate(async residents => {
      const path = '/tests/perf/characterStage.ts';
      return (await import(/* @vite-ignore */ path)).renderStage(residents);
    }, residents);
    const name = residents ? 'residents' : 'characters';
    console.log(name, JSON.stringify(stats));
    expect(errors).toEqual([]);
    for (const [id, [draws, triangles]] of Object.entries(stats)) {
      expect(triangles, id).toBeLessThanOrEqual(residents ? 10928 : limits[id]!);
      expect(draws, id).toBeLessThanOrEqual(id === 'mage' ? 12 : 11);
    }
    await page.screenshot({path: 'tmp/wood-' + (process.env.ART_RUN || 'current') + '/' + name + '.png',fullPage:true});
  }
});
