import { expect, test } from '@playwright/test';
import { openApp, waitForDebugHandles } from '../e2e/app';

test('GPU terrain heights agree with CPU placement on slopes and seams', async ({ page }) => {
  await page.route('**/__heights.html', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }));
  await page.goto('/__heights.html');
  const result = await page.evaluate(async () =>
    (await import('/tests/perf/terrainHeightProbe.ts' as string)).probeTerrainHeights());
  console.log('Terrain sample errors', result);
  expect(result.drawn).toBe(result.total);
  expect(result.maxMillionths).toBeLessThan(10);
});

// Render twice in the same JS task so time, wind, lighting and actors stay fixed.
test('terrain clipping preserves the framebuffer at borders and in town', async ({ page }, info) => {
  await openApp(page, 'graphics=performance', 90000);
  await waitForDebugHandles(page);
  for (const [name, x, z, yaw, third] of [
    ['town', 85.5, 84.5, 0, false],
    ['lake', 24.5, 43.5, -55, true],
    ['north', 80.5, 4.5, 0, false],
  ] as const) {
    await page.evaluate(async ({ x, z, yaw, third }) => {
      const { firstPersonView: view } = await import('/src/three/firstPersonView.ts' as string);
      const world = (globalThis as any).__game.scene.getScene('world');
      Object.assign(world.state.player, { x: x * 16, y: z * 16 });
      world.gridMovement.lastSafe = null;
      world.snapRenderPoseToState();
      view.setRequested('first-person');
      view.setThirdPerson(third);
      await new Promise(requestAnimationFrame);
      view.look.yawDegrees = yaw;
      view.look.pitchDegrees = third ? -15 : -4;
    }, { x, z, yaw, third });
    if (name === 'north') await page.waitForFunction(() => !!(globalThis as any).__renderer3d.shownNeighbour,
      undefined, { timeout: 45000 });
    await page.waitForTimeout(1000);
    const result = await page.evaluate(() => {
      const r = (globalThis as any).__renderer3d;
      const gl = r.renderer.getContext() as WebGL2RenderingContext;
      const { drawingBufferWidth: w, drawingBufferHeight: h } = gl;
      const slots = [r.world, r.shownNeighbour].filter(Boolean);
      function draw(clipped: boolean) {
        for (const slot of slots) {
          const visibility = slot.terrainVisibility;
          if (clipped) visibility.update(r.activeCamera(), slot.origin);
          else {
            for (const mesh of visibility.grids) {
              mesh.visible = true;
              mesh.geometry.setDrawRange(0, Infinity);
            }
            for (const { mesh } of visibility.overlays) mesh.visible = true;
          }
        }
        r.finish.render();
        const pixels = new Uint8Array(w * h * 4);
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
        return { pixels, triangles: r.finish.stats.triangles, calls: r.finish.stats.drawCalls };
      }
      const full = draw(false), clipped = draw(true);
      r.reliefGround.geometry.setDrawRange(0, Infinity);
      let changed = 0;
      for (let i = 0; i < full.pixels.length; i++) if (full.pixels[i] !== clipped.pixels[i]) changed++;
      return { changed, full: full.triangles, clipped: clipped.triangles, savedCalls: full.calls - clipped.calls,
        error: gl.getError(), rendered: full.pixels.some((v, i) => i % 4 !== 3 && v !== 0) };
    });
    console.log(info.project.name, name, result);
    expect(result.error).toBe(0);
    expect(result.rendered).toBe(true);
    expect(result.changed).toBe(0);
    expect(result.clipped).toBeLessThan(result.full);
    expect(result.savedCalls).toBeGreaterThanOrEqual(0);
    await page.screenshot({ path: info.outputPath(name + '.png'), scale: 'css' });
  }
});
