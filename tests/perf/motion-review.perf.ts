import { test, expect } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';

// A timed preview of the production rigs and effects, independent of save state.
test('review stride, alert, cast and impact timing', async ({page}, info) => {
  test.skip(info.project.name !== 'desktop');
  const errors: string[] = [];
  page.on('console', msg => { if (msg.type()==='error') errors.push(msg.text()); });
  await page.route('**/motion-review', route => route.fulfill({contentType:'text/html',body:'<body style="margin:0"></body>'}));
  await page.goto('/motion-review');
  const folder = 'tmp/wood-' + (process.env.ART_RUN || 'current');
  mkdirSync(folder,{recursive:true});
  const video = await page.evaluate(async () => {
    const path='/tests/perf/motionStage.ts';
    return (await import(/* @vite-ignore */ path)).recordMotion();
  });
  expect(errors).toEqual([]);
  for(const [name,url] of [['motion.webm',video.clip],['impact.png',video.still],['jump.png',video.jump],['landing.png',video.landing]] as const) {
    const data=Buffer.from(url.split(',')[1]!,'base64');
    expect(data.length).toBeGreaterThan(10000);
    writeFileSync(folder+'/'+name,data);
  }
});
