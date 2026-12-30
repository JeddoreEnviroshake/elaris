import { test, expect } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';

// Set EXPORT_PORTRAITS=1 to refresh the static dialogue assets after rig changes.
test('export resident portraits', async ({page},info)=>{
  test.skip(!process.env.EXPORT_PORTRAITS || info.project.name !== 'desktop');
  await page.route('**/portrait-review',route=>route.fulfill({contentType:'text/html',body:'<body></body>'}));
  await page.goto('/portrait-review');
  const portraits:Record<string,string>=await page.evaluate(async()=>{
    const path='/tests/perf/characterStage.ts';
    return (await import(/* @vite-ignore */ path)).renderPortraits();
  });
  mkdirSync('public/assets/residents',{recursive:true});
  for(const [id,url] of Object.entries(portraits)){
    expect(url).toMatch(/^data:image\/webp;base64,/);
    writeFileSync('public/assets/residents/'+id+'.webp',Buffer.from(url.split(',')[1]!,'base64'));
  }
});
