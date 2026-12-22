import { writeFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

for (const start of ['empty', 'approach']) test('Frostmere ' + start, async ({ page }, info) => {
  const errors: string[] = [];
  page.on('pageerror', error => { errors.push(error.message); console.log(error.message); });
  await page.addInitScript(() => localStorage.setItem('elaris.testViewMode', 'first-person'));
  await page.goto('/?render=3d&frostmere=' + start);
  await page.waitForFunction(() => document.documentElement.dataset.frostmerePlaytest, undefined, { timeout: 30000 });
  const pose = () => page.evaluate(() => {
    const g = globalThis as any;
    const s = g.__game.scene.getScene('world').state;
    return { x: s.player.x / 16, y: s.player.y / 16, height: s.player.elevation, save: !!g.__controller };
  });
  expect((await pose()).save).toBe(false);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await page.waitForTimeout(1000);
  const duration = Number(process.env.WALK_MS ?? 30000);
  await page.screenshot({ path: info.outputPath('approach.png'), scale: 'css' });
  await page.waitForTimeout(1000);
  await page.keyboard.down('Shift');
  await page.keyboard.down('KeyW');
  // Repeat the same approach in both fixtures without running off the pier.
  let north = true, turns = 0;
  let running = true;
  const steer = async () => {
    while (running) {
      await page.waitForTimeout(120);
      const { y } = await pose();
      if (north ? y > 106 : y < 137) continue;
      north = !north;
      turns++;
      await page.keyboard.up(north ? 'KeyS' : 'KeyW');
      await page.keyboard.down(north ? 'KeyW' : 'KeyS');
    }
  };
  const steering = steer();
  const frames = await page.evaluate(async ms => {
    const times: number[] = [];
    let last = 0;
    const start = performance.now();
    while (performance.now() - start < ms) {
      const t = await new Promise<number>(resolve => requestAnimationFrame(resolve));
      if (last) times.push(t - last);
      last = t;
    }
    return times;
  }, duration);
  writeFileSync(info.outputPath('frame-times.json'), JSON.stringify(frames));
  frames.sort((a, b) => a - b);
  running = false;
  await steering;
  await page.keyboard.up('KeyW');
  await page.keyboard.up('KeyS');
  await page.keyboard.up('Shift');
  console.log(start, await pose(), { frames: frames.length, p95: frames[Math.floor(frames.length * .95)],
    max: frames.at(-1), over25: frames.filter(t => t > 25).length });
  await page.screenshot({ path: info.outputPath('route.png'), scale: 'css' });

  expect(errors).toEqual([]);
  expect(turns).toBeGreaterThan(0);
});
