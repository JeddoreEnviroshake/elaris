// Cold start of two production builds, alternating, each in a brand new browser.
// node scripts/verdant-cold-start.mjs OLD_ROOT NEW_ROOT [pairs] [cpuRate]
// Each root needs dist/ and tmp/verdant-route/v7-cold/save.json (verdant-save.perf.ts).
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { chromium, devices } from '@playwright/test';

const [oldRoot, newRoot, pairs = '4', rate = '4'] = process.argv.slice(2);
const PORT = 5390, ORIGIN = `http://127.0.0.1:${PORT}`;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.json': 'application/json', '.glb': 'model/gltf-binary' };
let root = '', served = [];
const zipped = new Map();
const server = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, ORIGIN).pathname);
  let file = join(root, 'dist', path);
  if (path.includes('..') || !existsSync(file) || statSync(file).isDirectory()) file = join(root, 'dist', 'index.html');
  if (!zipped.has(file)) zipped.set(file, gzipSync(readFileSync(file)));
  const body = zipped.get(file); served.push({ path, bytes: body.length });
  res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream', 'content-encoding': 'gzip', 'content-length': body.length }); res.end(body);
}).listen(PORT, '127.0.0.1');

async function run(which, kind, view) {
  root = which; served = [];
  const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-gpu-shader-disk-cache'] });
  try {
    const state = kind === 'verdant' ? JSON.parse(readFileSync(join(which, 'tmp/verdant-route/v7-cold/save.json'), 'utf8')) : undefined;
    if (state) for (const o of state.origins) { o.origin = ORIGIN; o.localStorage = o.localStorage.filter(i => i.name !== 'elaris.testViewMode'); }
    // Service worker blocked so the count is what the game itself asks for.
    const context = await browser.newContext({ ...devices[view === 'phone' ? 'Pixel 7' : 'Desktop Chrome'], ...(state ? { storageState: state } : {}), serviceWorkers: 'block' });
    await context.addInitScript(() => localStorage.setItem('elaris.testSkipTutorial', '1'));
    const page = await context.newPage(), errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const cdp = await context.newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: +rate });
    const t0 = performance.now();
    await page.goto(`${ORIGIN}/?localBalance=1`);
    const menu = page.getByRole('main', { name: 'World menu' });
    await menu.waitFor({ timeout: 60_000 });
    const menuMs = performance.now() - t0;
    let enter;
    if (kind === 'verdant') enter = menu.getByRole('button', { name: /^Continue / }).first();
    else {
      await menu.getByRole('button', { name: 'New Game', exact: true }).click();
      await menu.getByLabel('World name', { exact: true }).fill('Cold');
      enter = menu.getByRole('button', { name: 'Create world', exact: true });
    }
    await enter.waitFor(); const t1 = performance.now(); await enter.click();
    await menu.waitFor({ state: 'hidden', timeout: 120_000 });
    const worldMs = performance.now() - t1, bytes = served.reduce((s, r) => s + r.bytes, 0), files = served.length;
    // Worst frame and slow frames in the first five seconds of play.
    const frames = await page.evaluate(() => new Promise(done => { const out = []; let last = performance.now(); const end = last + 5000; const tick = now => { out.push(now - last); last = now; now < end ? requestAnimationFrame(tick) : done(out); }; requestAnimationFrame(tick); }));
    await page.waitForTimeout(1000);
    if (process.env.SHOT) await page.screenshot({ path: `tmp/verdant-route/v7-cold/${which === newRoot ? 'new' : 'old'}-${kind}-${view}.png` });
    return { menuMs, worldMs, mb: bytes / 1e6, files, laterMb: served.reduce((s, r) => s + r.bytes, 0) / 1e6, worst: Math.max(...frames), over50: frames.filter(f => f > 50).length, errors };
  } finally { await browser.close(); }
}
const mid = a => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
await run(newRoot, 'new-world', 'desktop'); // warm the gzip cache and the disk
await run(oldRoot, 'new-world', 'desktop');
for (const view of ['desktop', 'phone']) for (const kind of ['new-world', 'verdant']) {
  const rows = { old: [], new: [] };
  for (let i = 0; i < +pairs; i++) for (const side of i % 2 ? ['new', 'old'] : ['old', 'new']) rows[side].push(await run(side === 'old' ? oldRoot : newRoot, kind, view));
  for (const side of ['old', 'new']) { const r = rows[side], m = k => mid(r.map(x => x[k]));
    console.log(`${view} ${kind} ${side}: menu ${m('menuMs').toFixed(0)} ms, world ${m('worldMs').toFixed(0)} ms [${r.map(x => x.worldMs.toFixed(0)).join(' ')}], ${m('mb').toFixed(2)} MB gz in ${m('files')} files, ${m('laterMb').toFixed(2)} MB after 6 s, worst frame ${m('worst').toFixed(0)}, over 50 ms ${m('over50')}, errors ${r.flatMap(x => x.errors).length}`); }
}
server.close();
