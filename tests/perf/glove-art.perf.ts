import { test, expect } from '@playwright/test';

test('first-person gloves in open and gripping poses', async ({ page }, info) => {
  await page.route('**/glove-review', route => route.fulfill({ contentType: 'text/html',
    body: '<meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0;background:#384a46">' }));
  await page.goto('/glove-review');
  const stats = await page.evaluate(async () => {
    const load = (path: string) => import(/* @vite-ignore */ path);
    const { FirstPersonHands } = await load('/src/three/firstPersonHands.ts');
    const { WebGLRenderer } = await load('/node_modules/three/build/three.module.js');
    const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    const hands = new FirstPersonHands();
    const { innerWidth: w, innerHeight: h } = window;
    renderer.setSize(w, h);
    renderer.setClearColor(0x384a46);
    hands.resize(w, h);
    hands.setVisible(true);
    const stats = [];
    for (const glovesId of [undefined, 'cloth-gloves', 'salvager-gloves', 'iron-gauntlets', 'slagforged-gauntlets', 'spellwoven-wraps']) {
      hands.update({ glovesId, tool: 'hands', motion: 'idle', progress: 0 });
      hands.right.open.visible = false;
      hands.right.grip.visible = true;
      hands.right.root.rotation.x = .08;
      renderer.render(hands.scene, hands.camera);
      const { calls, triangles } = renderer.info.render;
      stats.push({ glovesId, calls, triangles });
      const crop = document.createElement('canvas');
      crop.width = Math.min(w, h);
      crop.height = Math.ceil(h * .32);
      crop.style.display = 'block';
      crop.getContext('2d')!.drawImage(renderer.domElement, (crop.width - w) / 2, crop.height - h);
      document.body.append(crop);
    }
    hands.dispose();
    renderer.dispose();
    return stats;
  });
  console.log(info.project.name, JSON.stringify(stats));
  await page.screenshot({ path: info.outputPath('gloves.png'), fullPage: true, scale: 'css' });
  for (const { calls, triangles } of stats) {
    expect(calls).toBe(4);
    expect(triangles).toBeLessThanOrEqual(10440);
  }
});
