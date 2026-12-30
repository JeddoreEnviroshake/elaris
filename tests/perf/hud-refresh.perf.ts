import { test } from '@playwright/test';
import { openApp, waitForDebugHandles } from '../e2e/app';

/**
 * What one HUD refresh costs, isolated from the render: stands on the Verdant
 * Reach road, then calls `refreshHudNow` once per frame at THROTTLE× CPU
 * slowdown, nudging stamina and bag contents between calls the way a sprint
 * and a gather do. Reports per-call time and which panels took it.
 *
 * Run: THROTTLE=4 npx playwright test -c tests/perf/playwright.perf.config.ts hud-refresh --project=phone-viewport
 * MENU=quests (or magic, bag…) opens that menu page first, to price a refresh with it showing.
 * MODE=command times the full refresh a tap or command runs, instead of the timed one;
 * MODE=none measures the layout the rest of the frame causes, for a baseline.
 */

const THROTTLE = Number(process.env.THROTTLE ?? 4);
const CALLS = Number(process.env.CALLS ?? 120);
const MENU = process.env.MENU ?? '';
/** timed: the refresh play triggers (HUD one frame, menu pages the next). command: the full refresh a tap triggers. */
const MODE = process.env.MODE ?? 'timed';

test('hud refresh cost', async ({ page }, testInfo) => {
  await page.addInitScript(() => localStorage.setItem('elaris.testViewMode', 'first-person'));
  await openApp(page, 'render=3d');
  await waitForDebugHandles(page);
  await page.evaluate(async () => {
    const areas = await import('/src/simulation/areas.ts' as string);
    const scene = (globalThis as any).__game.scene.getScene('world');
    areas.enterWorldArea(scene.state, 1, 0);
    scene.state.player.x = 80 * 16 + 8; scene.state.player.y = 80 * 16 + 8;
    scene.snapRenderPoseToState();
    scene.beginAreaTransition();
  });
  await page.waitForFunction(() => {
    const g = globalThis as any; const scene = g.__game.scene.getScene('world');
    return !scene.transitioningArea && g.__renderer3d.areaKey === scene.state.currentArea.key;
  }, undefined, { timeout: 30_000 });
  await page.waitForTimeout(2_000);
  if (MENU) {
    await page.evaluate((tab) => {
      const scene = (globalThis as any).__game.scene.getScene('world');
      scene.inventoryPanel.openTab(tab);
    }, MENU);
  }
  if (THROTTLE > 1) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE });
  }
  const report = await page.evaluate(async ({ calls, mode }) => {
    const scene = (globalThis as any).__game.scene.getScene('world');
    const hud = scene.hud; const hotbar = scene.hotbar;
    const parts: Record<string, number[]> = {};
    const wrap = (owner: any, name: string, label: string) => {
      const original = owner[name];
      owner[name] = function (...args: unknown[]) {
        const t = performance.now();
        try { return original.apply(this, args); } finally { (parts[label] ??= []).push(performance.now() - t); }
      };
    };
    wrap(hud, 'refresh', 'gameplayHud');
    wrap(hotbar, 'refresh', 'hotbar');
    wrap(scene.inventoryPanel, 'refresh', 'inventory');
    wrap(scene.buildMenu, 'refreshAffordability', 'buildMenu');
    wrap(scene.blueprintsPanel, 'refresh', 'blueprints');
    const times: number[] = []; const scripts: number[] = []; const layouts: number[] = [];
    // Which nodes each refresh rewrites: a write that changes nothing still costs a style/layout pass.
    const mutations = new Map<string, number>();
    const describe = (node: Node | null): string => {
      const el = node instanceof Element ? node : node?.parentElement;
      if (!el) return '?';
      const tag = (e: Element) => `${e.tagName.toLowerCase()}${e.id ? `#${e.id}` : ''}${e.classList[0] ? `.${e.classList[0]}` : ''}${Object.keys((e as HTMLElement).dataset ?? {}).slice(0, 1).map((k) => `[${k}]`).join('')}`;
      return [el.parentElement?.parentElement?.parentElement, el.parentElement?.parentElement, el.parentElement, el].filter(Boolean).map((e) => tag(e!)).join(' > ');
    };
    const observer = new MutationObserver((records) => {
      for (const r of records) {
        const key = `${r.type === 'attributes' ? `@${r.attributeName}` : r.type} ${describe(r.target)}`;
        mutations.set(key, (mutations.get(key) ?? 0) + 1);
      }
    });
    const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
    for (let i = 0; i < calls; i += 1) {
      await frame();
      // A sprint drains stamina; every eighth call a gather lands in the bag.
      scene.state.player.stamina = Math.max(0, scene.state.player.stamina - 1);
      if (i % 8 === 0) scene.state.inventory.fiber = (scene.state.inventory.fiber ?? 0) + 1;
      if (i === 5) observer.observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });
      const t = performance.now();
      if (mode === 'none') { /* baseline: the frame's own DOM work, no HUD refresh */ }
      else if (mode === 'command') scene.refreshHudNow();
      else { scene.hudDirty = true; scene.lastHudRefreshAt = Number.NEGATIVE_INFINITY; scene.refreshHudIfDue(); }
      const s = performance.now();
      // Include the style/layout the writes cause, which lands in this frame.
      void document.body.offsetHeight;
      const e = performance.now();
      times.push(e - t); scripts.push(s - t); layouts.push(e - s);
    }
    const stat = (values: number[]) => {
      const s = [...values].sort((a, b) => a - b); const q = (p: number) => +(s[Math.min(s.length - 1, Math.floor(p * s.length))] ?? 0).toFixed(2);
      return { n: s.length, mean: +(s.reduce((a, b) => a + b, 0) / Math.max(1, s.length)).toFixed(2), p50: q(.5), p95: q(.95), max: q(1) };
    };
    observer.takeRecords(); observer.disconnect();
    const counted = calls - 5;
    const churn = [...mutations].sort((a, b) => b[1] - a[1]).slice(0, 40).map(([k, v]) => `${(v / counted).toFixed(1).padStart(5)}/refresh  ${k}`);
    const perRefresh = +([...mutations.values()].reduce((a, b) => a + b, 0) / counted).toFixed(1);
    return { mutationsPerRefresh: perRefresh, churn, refresh: stat(times.slice(5)), script: stat(scripts.slice(5)), layout: stat(layouts.slice(5)), parts: Object.fromEntries(Object.entries(parts).map(([k, v]) => [k, stat(v.slice(5))])) };
  }, { calls: CALLS, mode: MODE });
  console.log(JSON.stringify({ project: testInfo.project.name, throttle: THROTTLE, menu: MENU || null, mode: MODE, ...report }, null, 2));
});
