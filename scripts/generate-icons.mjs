/**
 * Resize the Elaris artwork used at https://jeddore.com/apps/elaris/icon.webp.
 * The checked-in source and generated icons keep builds independent of the site.
 * Run manually with `npm run icons` (requires Playwright Chromium).
 */
import { chromium } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const outDir = fileURLToPath(new URL('../public/icons/', import.meta.url));
const source = readFileSync(new URL('../public/icons/elaris-source.webp', import.meta.url));
const targets = [
  { file: 'favicon-32.png', size: 32 },
  { file: 'icon-192.png', size: 192 },
  { file: 'icon-512.png', size: 512 },
  { file: 'icon-maskable-192.png', size: 192, maskable: true },
  { file: 'icon-maskable-512.png', size: 512, maskable: true },
  { file: 'apple-touch-icon.png', size: 180, opaque: true },
];

mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage();
  for (const target of targets) {
    const data = await page.evaluate(async ({ source, size, maskable, opaque }) => {
      const image = new Image();
      image.src = `data:image/webp;base64,${source}`;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (maskable || opaque) {
        ctx.fillStyle = '#0f1512';
        ctx.fillRect(0, 0, size, size);
      }
      ctx.imageSmoothingQuality = 'high';
      // A centered 70% square fits wholly inside the circular maskable safe zone.
      const scale = Math.min(size / image.width, size / image.height) * (maskable ? 0.7 : 1);
      const width = image.width * scale;
      const height = image.height * scale;
      ctx.drawImage(image, (size - width) / 2, (size - height) / 2, width, height);
      return canvas.toDataURL('image/png').split(',')[1];
    }, { source: source.toString('base64'), ...target });
    const png = Buffer.from(data, 'base64');
    writeFileSync(new URL(`../public/icons/${target.file}`, import.meta.url), png);
    console.log(`wrote icons/${target.file} (${png.length} bytes)`);
  }
} finally {
  await browser.close();
}
