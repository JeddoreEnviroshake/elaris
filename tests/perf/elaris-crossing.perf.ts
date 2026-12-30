import { test } from '@playwright/test';
import { openApp, waitForDebugHandles } from '../e2e/app';

/**
 * Flying east out of the western thicket into Elaris, standing or fallen:
 * when the town starts building, whether it is ready at the border, and what
 * the slow frames were doing. FALLEN=0|1, THROTTLE, FROM (start tile x).
 */
const THROTTLE = Number(process.env.THROTTLE ?? 2);
const FALLEN = process.env.FALLEN !== '0';
const FROM = Number(process.env.FROM ?? 70);
const SPRINT = process.env.SPRINT !== '0';

test('crossing into Elaris', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => localStorage.setItem('elaris.testViewMode', 'first-person'));
  await openApp(page, 'render=3d&flight=1');
  await waitForDebugHandles(page);
  if (process.env.ELARIS_PERF_PORT && !page.url().includes(`:${process.env.ELARIS_PERF_PORT}/`)) throw new Error('Wrong server');
  await page.evaluate(async ([fallen, from, base]) => {
    const areas = await import('/src/simulation/areas.ts' as string);
    const view = await import('/src/three/firstPersonView.ts' as string);
    const scene = (globalThis as any).__game.scene.getScene('world');
    if (fallen) scene.state.player.level = 9;
    // A home by the west border with one of everything, as a long-played save has.
    if (base) {
      const parts = await import('/src/content/buildingParts.ts' as string);
      const add = (definitionId: string, tileX: number, tileY: number, extra = {}) => scene.state.buildings.push({ id: `perf-${scene.state.buildings.length}`, definitionId, tileX, tileY, ...extra });
      let n = 0;
      for (const def of parts.BUILDABLES) {
        if (/marker|totem|storm/i.test(def.id)) continue;
        const edge = { ...(def.boundaryClass ? { boundaryEdge: 'north' } : {}), ...(def.id.endsWith('-ceiling') ? { ceilingLevel: 1 } : {}) };
        add(def.id, 3 + (n % 7) * 4, 74 + Math.floor(n / 7) * 4, edge); n++;
      }
    }
    areas.enterWorldArea(scene.state, -1, 0);
    const flight = await import('/src/simulation/flight.ts' as string);
    scene.state.player.y = 86 * 16 + 8;
    for (let x = from as number; x < 120; x++) { scene.state.player.x = x * 16 + 8; if (flight.canTakeOff(scene.state)) break; }
    scene.snapRenderPoseToState(); scene.beginAreaTransition();
    view.firstPersonView.look.yawDegrees = -90;
  }, [FALLEN, FROM, process.env.BASE !== '0'] as const);
  await page.waitForFunction(() => {
    const g = globalThis as any, scene = g.__game.scene.getScene('world');
    return !scene.transitioningArea && g.__renderer3d.areaKey === scene.state.currentArea.key;
  }, undefined, { timeout: 30_000 });
  await page.waitForTimeout(2_000);
  await page.keyboard.down('Space'); await page.waitForTimeout(2_800); await page.keyboard.up('Space');
  console.log('airborne', await page.evaluate(() => { const s = (globalThis as any).__game.scene.getScene('world'); return JSON.stringify([s.gridMovement.flight, s.state.player.elevation, s.state.player.x / 16, s.state.player.hp, s.openingPanel.isOpen]); }));
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE });
  await page.waitForTimeout(600);
  await page.evaluate(() => {
    const g = globalThis as any, r = g.__renderer3d, scene = g.__game.scene.getScene('world');
    g.__rows = []; g.__events = []; let cur: Record<string, number> = {};
    const start = performance.now(), at = () => `${(performance.now() - start).toFixed(0)}ms x${(scene.state.player.x / 16).toFixed(0)} ${scene.state.currentArea.key}`;
    const wrap = (target: any, name: string): void => {
      const fn = target[name]; if (typeof fn !== 'function') { g.__events.push(`missing ${name}`); return; }
      target[name] = function (...a: unknown[]) { const t = performance.now(); try { return fn.apply(this, a); } finally { cur[name] = (cur[name] ?? 0) + performance.now() - t; } };
    };
    for (const name of ['buildAhead', 'streamEntities', 'streamTownRooms', 'syncShownNeighbour', 'maintainShownNeighbour', 'swapToSpare', 'rebuildWorld', 'prepareArea']) wrap(r, name);
    wrap(r.finish, 'render'); wrap(r.finish, 'compileAsync'); wrap(r.renderer, 'initTexture'); wrap(scene.loop, 'advance'); wrap(scene, 'refreshHudNow'); wrap(scene, 'rebuildAreaWorld');
    for (const [name, label] of [['startBuildAhead', 'start build'], ['retireSpare', 'retire'], ['swapToSpare', 'swap'], ['rebuildWorld', 'REBUILD']] as const) {
      const fn = r[name]; r[name] = function (...a: unknown[]) { if (name !== 'retireSpare' || r.spare) g.__events.push(`${at()} ${label} ${r.spare ? `spare ${r.spare.areaKey} steps ${!!r.spare.steps} ready ${r.spare.ready}` : ''}`); return fn.apply(this, a); };
    }
    // Work a phone's driver does inside the frame: linking shaders, uploading textures and buffers.
    const gl = r.renderer.getContext(); let drawing = false; g.__gl = [];
    const paint = r.finish.render; r.finish.render = function (...a: unknown[]) { drawing = true; try { return paint.apply(this, a); } finally { drawing = false; } };
    const note = (kind: string, detail: string): void => { g.__gl.push({ kind, detail, drawing, at: at(), f: g.__rows.length }); };
    const link = gl.linkProgram; gl.linkProgram = function (...a: unknown[]) { note('link', new Error().stack?.split('\n').slice(2, 9).map((l) => l.trim().split(' ')[1]).join('<') ?? ''); return link.apply(this, a); };
    for (const name of ['texImage2D', 'texSubImage2D', 'texStorage2D', 'generateMipmap']) { const fn = gl[name]; gl[name] = function (...a: any[]) { const image = a.at(-1); note(name, name === 'texStorage2D' ? `${a[3]}x${a[4]}` : `${image?.width ?? a[3] ?? ''}x${image?.height ?? a[4] ?? ''}`); return fn.apply(this, a); }; }
    { const fn = gl.bufferData; gl.bufferData = function (...a: any[]) { note('bufferData', String(a[1]?.byteLength ?? a[1])); return fn.apply(this, a); }; }
    const make = r.renderer.renderBufferDirect; let drawn = '';
    r.renderer.renderBufferDirect = function (cam: any, sc: any, geo: any, mat: any, obj: any, grp: any) { const before = r.renderer.info.programs.length; const out = make.call(this, cam, sc, geo, mat, obj, grp); if (r.renderer.info.programs.length > before) { const path = []; let o = obj; while (o && path.length < 5) { if (o.name) path.push(o.name); o = o.parent; } drawn = `${mat.type} ${mat.name} :: ${path.join('<')} :: ${mat.customProgramCacheKey?.().slice(0, 90)}`; g.__events.push(`${at()} NEW PROGRAM WHILE DRAWING ${drawn}`); } return out; };
    let last = performance.now(), built = false, ready = false;
    const tick = (now: number): void => {
      const spare = r.spare;
      if (spare?.areaKey === '0,0') {
        if (!built && !spare.steps) { built = true; g.__events.push(`${at()} built`); }
        if (!ready && spare.ready) { ready = true; g.__events.push(`${at()} ready`); }
      }
      g.__rows.push({ frame: now - last, at: at(), cover: scene.transitioningArea, parts: cur }); cur = {}; last = now; requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  if (SPRINT) await page.keyboard.press('Shift');
  await page.keyboard.down('KeyW'); await page.waitForTimeout(9_000); await page.keyboard.up('KeyW');
  const { rows, events, gl } = await page.evaluate(() => ({ rows: (globalThis as any).__rows, events: (globalThis as any).__events, gl: (globalThis as any).__gl })) as { rows: Array<{ frame: number; at: string; cover: boolean; parts: Record<string, number> }>; events: string[]; gl: Array<{ kind: string; detail: string; drawing: boolean; at: string; f: number }> };
  const sum = new Map<string, { n: number; bytes: number; first: string; last: string }>();
  for (const e of gl) {
    const area = e.at.split(' ').slice(1).join(' '), key = `${e.kind} ${e.drawing ? 'IN FRAME' : 'ahead'} ${area.split(' ')[1]}`;
    const row = sum.get(key) ?? { n: 0, bytes: 0, first: area, last: area }; row.n++; row.last = area;
    if (e.kind === 'bufferData') row.bytes += Number(e.detail) || 0; else { const [w, h] = e.detail.split('x').map(Number); row.bytes += (w! * h! * 4) || 0; } sum.set(key, row);
  }
  console.log([...sum].map(([k, v]) => `${k}: ${v.n}, ${(v.bytes / 1e6).toFixed(1)} MB, ${v.first} .. ${v.last}`).join('\n'));
  console.log(gl.filter((e) => e.drawing && (e.kind === 'link' || e.kind === 'texStorage2D')).slice(0, 25).map((e) => `${e.at} ${e.kind} ${e.detail.slice(0, 150)}`).join('\n'));
  // The heaviest single frames: what a phone's driver would have to swallow at once.
  const frames = new Map<number, { at: string; links: number; tex: number; texMb: number; buf: number; bufMb: number }>();
  for (const e of gl) {
    const row = frames.get(e.f) ?? { at: e.at, links: 0, tex: 0, texMb: 0, buf: 0, bufMb: 0 }; frames.set(e.f, row);
    if (e.kind === 'link') row.links++;
    else if (e.kind === 'texStorage2D') { const [w, h] = e.detail.split('x').map(Number); row.tex++; row.texMb += w! * h! * 4 / 1e6; }
    else if (e.kind === 'bufferData') { row.buf++; row.bufMb += (Number(e.detail) || 0) / 1e6; }
  }
  for (const key of ['links', 'texMb', 'buf', 'bufMb'] as const) console.log(`most ${key} in one frame: ` + [...frames.values()].filter((r) => r[key]).sort((a, b) => b[key] - a[key]).slice(0, 4).map((r) => `${r[key].toFixed(1)} @${r.at}`).join(' | '));
  console.log('total links', gl.filter((e) => e.kind === 'link').length, 'programs', await page.evaluate(() => (globalThis as any).__renderer3d.renderer.info.programs.length));
  const slow = rows.map((row, i) => ({ row, work: rows[i - 1]?.parts ?? {} })).filter(({ row }) => row.frame > 45).sort((a, b) => b.row.frame - a.row.frame).slice(0, 14);
  console.log(`fallen ${FALLEN} ${THROTTLE}x: ${rows.length} frames, cover frames ${rows.filter((r) => r.cover).length}, over 33 ms ${rows.filter((r) => r.frame > 33.4).length}, slow time ${rows.filter((r) => r.frame > 33.4).reduce((s, r) => s + r.frame, 0).toFixed(0)} ms, errors ${errors.length} ${errors[0] ?? ''}\n${events.join('\n')}\n`
    + slow.map(({ row, work }) => `${row.frame.toFixed(0)} ms @${row.at}${row.cover ? ' COVER' : ''}: ${Object.entries({ ...work }).filter(([, ms]) => ms > 3).map(([k, ms]) => `${k} ${ms.toFixed(0)}`).join(', ')} | this ${Object.entries(row.parts).filter(([, ms]) => ms > 8).map(([k, ms]) => `${k} ${ms.toFixed(0)}`).join(', ')}`).join('\n'));
});
