import { expect, test } from '@playwright/test';
import { openApp, swipeJump, waitForDebugHandles } from '../e2e/app';

test('third-person jumps tuck, land and return to rest', async ({ page, isMobile }) => {
  await openApp(page, 'graphics=performance', 90000);
  await waitForDebugHandles(page);
  await page.evaluate(async () => {
    const { firstPersonView } = await import('/src/three/firstPersonView.ts' as string);
    firstPersonView.setRequested('first-person');
    firstPersonView.setThirdPerson(true);
  });
  await page.waitForTimeout(600);
  await page.evaluate(() => {
    const g = globalThis as any;
    const player = g.__game.scene.getScene('world').state.player;
    const joints = g.__renderer3d.playerRig.joints;
    const samples: number[][] = [];
    g.jumpSamples = samples;
    const until = performance.now() + 1800;
    const sample = () => {
      samples.push([player.verticalVelocity ?? 0, joints.leftKnee.rotation.x, joints.hips.position.y]);
      if (performance.now() < until) requestAnimationFrame(sample);
    };
    sample();
  });
  if (isMobile) await swipeJump(page);
  else await page.keyboard.press('Space');
  await page.waitForTimeout(1900);
  const samples: number[][] = await page.evaluate(() => (globalThis as any).jumpSamples);
  expect(samples.some(([v, knee]) => v! > 0 && knee! > .75)).toBe(true);
  expect(samples.some(([v, knee]) => v! < -60 && knee! < .6)).toBe(true);
  expect(samples.some(([v, , hips]) => v === 0 && hips! < .63)).toBe(true);
  expect(samples.at(-1)![2]).toBeCloseTo(.68);
});
