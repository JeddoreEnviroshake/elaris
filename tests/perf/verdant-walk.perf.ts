import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { chromium, expect, test as base, type Page } from '@playwright/test';
import { APP_URL, openApp, reloadApp, waitForDebugHandles } from '../e2e/app';
import { TEST_SKIP_TUTORIAL_KEY } from '../../src/content/tutorial';

// Optional physical Android run. Use a dedicated localhost port forwarded
// with adb reverse and a fresh tab. Never resume an existing phone save.
const phonePort = Number(process.env.VERDANT_ANDROID_CDP ?? 0);
const soak = Number(process.env.WALK_MINUTES ?? 0);
function phoneVitals() {
  const read = (service:string) => execFileSync('adb',['shell','dumpsys',service],{encoding:'utf8',timeout:5000});
  const battery = read('battery');
  const level = /^\s*level: (\d+)/m.exec(battery)?.[1];
  const temperature = /^\s*temperature: (\d+)/m.exec(battery)?.[1];
  const thermal = /^Thermal Status: (\d+)/m.exec(read('thermalservice'))?.[1];
  return {at:new Date().toISOString(),level, batteryC:temperature ? Number(temperature)/10 : null, thermal};
}
const test = base.extend({
  page: async ({page}, use) => {
    if (!phonePort) return use(page);
    const url = 'http://127.0.0.1:' + Number(process.env.ELARIS_PERF_PORT) + '/?verdantWalk=' + Date.now();
    // A CDP-created tab can report visible on Android but receive no vsync.
    execFileSync('adb',['shell','am','start','-a','android.intent.action.VIEW','-d',url,'com.android.chrome']);
    const browser = await chromium.connectOverCDP('http://127.0.0.1:' + phonePort);
    let tab: Page | undefined;
    try {
      const findTab = () => browser.contexts()[0]!.pages().find(p=>p.url()===url);
      await expect.poll(()=>!!findTab(),{timeout:20000}).toBe(true);
      tab = findTab()!;
      await tab.bringToFront();
      await use(tab);
    } finally {
      await tab?.close().catch(()=>{});
      await browser.close();
    }
  },
});

// V7: play The slipped belt start to finish on foot from Elaris and back, with
// held keys and turned view only. Nothing moves the player after the start.
// WALK_RATE throttles the CPU, WALK_QUALITY picks the graphics mode, PASS labels output.
const RATE = Number(process.env.WALK_RATE ?? 1), QUALITY = process.env.WALK_QUALITY ?? 'quality';
const SPRINT = process.env.WALK_SPRINT === '1';
// WALK_QUEST=0 walks the same path without the job, so a build without it can be compared.
const QUEST = process.env.WALK_QUEST !== '0';

type Row = { ms: number; x: number; z: number; area: string; leg: string; cover: boolean; parts: Record<string, number> };

async function watch(page: Page) {
  await page.evaluate(() => {
    const g = globalThis as any, r = g.__renderer3d, scene = g.__game.scene.getScene('world');
    g.__rows = []; g.__leg = 'start'; let cur: Record<string, number> = {};
    const wrap = (target: any, name: string) => {
      const fn = target?.[name]; if (typeof fn !== 'function') return;
      target[name] = function (...a: unknown[]) { const t = performance.now(); try { return fn.apply(this, a); } finally { cur[name] = (cur[name] ?? 0) + performance.now() - t; } };
    };
    for (const n of ['buildAhead', 'streamEntities', 'streamTownRooms', 'maintainShownNeighbour', 'swapToSpare', 'rebuildWorld', 'prepareSlot']) wrap(r, n);
    wrap(r.finish, 'render'); wrap(r.finish, 'compileAsync'); wrap(r.renderer, 'initTexture'); wrap(scene.loop, 'advance'); wrap(scene, 'refreshHudNow');
    let last = performance.now(), programs = r.renderer.info.programs.length;
    const tick = (now: number) => {
      const count = r.renderer.info.programs.length;
      if (count > programs) cur.newPrograms = count - programs;
      programs = count;
      const p = scene.state.player;
      g.__rows.push({ ms: now - last, x: +(p.x / 16).toFixed(1), z: +(p.y / 16).toFixed(1), area: scene.state.currentArea.key, leg: g.__leg, cover: !!scene.transitioningArea, parts: cur });
      cur = {}; last = now; requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

test('The slipped belt on foot, Elaris to the orchard and home', async ({ page }, info) => {
  test.setTimeout(900_000 + soak * 60_000);
  const out = `tmp/verdant-route/${process.env.PASS ?? 'v7-walk'}/${phonePort ? 'android' : info.project.name}-${QUALITY}-${RATE}x`;
  mkdirSync(out, { recursive: true });
  function recordVitals() {
    if (!phonePort) return;
    const sample=phoneVitals();
    appendFileSync(out+'/heat.ndjson',JSON.stringify(sample)+'\n');
    console.log('Android',sample);
    if (Number(sample.thermal)>=3 || Number(sample.level)<=5) throw Error('Stopped at high thermal status or low battery');
  }
  recordVitals();
  const errors: string[] = [], notes: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (/Shader Error|VALIDATE_STATUS|WebGL.*INVALID/.test(m.text())) errors.push(m.text()); });
  await page.addInitScript(() => localStorage.setItem('elaris.testViewMode', 'first-person'));
  const start = Date.now();
  if (phonePort) {
    expect(RATE).toBe(1);
    const port=Number(process.env.ELARIS_PERF_PORT);
    await page.goto('http://127.0.0.1:' + port + APP_URL + '&render=3d&frames=1&graphics=' + QUALITY);
    const menu=page.getByRole('main', { name: 'World menu' });
    await expect(menu).toBeVisible({timeout:60_000});
    await expect(menu.getByRole('button',{name:/^Continue /})).toHaveCount(0);
    await page.evaluate(async()=>{await navigator.wakeLock.request('screen');});
    await page.evaluate(key=>localStorage.setItem(key,'1'),TEST_SKIP_TUTORIAL_KEY);
    await menu.getByRole('button',{name:'New Game',exact:true}).evaluate(b=>(b as HTMLElement).click());
    await menu.getByLabel('World name',{exact:true}).fill('Verdant test',{force:true});
    await menu.getByRole('button',{name:'Create world',exact:true}).evaluate(b=>(b as HTMLElement).click());
    await expect(menu).toBeHidden({timeout:120_000});
  } else {
    // Compare the real saved graphics preference separately from the older
    // stress route which switches after boot and pays for shader variants.
    const mode=process.env.WALK_BOOT==='1' ? '&graphics='+QUALITY : '';
    await openApp(page, 'render=3d'+mode);
  }
  await waitForDebugHandles(page);
  console.log('World ready ms',Date.now()-start);
  await page.evaluate(async quality => {
    const scene = (globalThis as any).__game.scene.getScene('world');
    (await import('/src/three/graphicsSettings.ts' as string)).graphicsSettings.set(quality);
    const { enterWorldArea } = await import('/src/simulation/areas.ts' as string);
    (globalThis as any).__view = (await import('/src/three/firstPersonView.ts' as string)).firstPersonView;
    enterWorldArea(scene.state, 0, 0);
    scene.state.player.level = 5;
    Object.assign(scene.state.player, { x: 118 * 16, y: 85 * 16 });
    scene.gridMovement.lastSafe = null; scene.snapRenderPoseToState(); scene.beginAreaTransition();
  }, QUALITY);
  await page.waitForFunction(() => !(globalThis as any).__game.scene.getScene('world').transitioningArea);
  await page.waitForTimeout(3000);
  const cdp = await page.context().newCDPSession(page);
  if (!phonePort) await cdp.send('Emulation.setCPUThrottlingRate', { rate: RATE });
  await watch(page);
  const where = () => page.evaluate(() => { const s = (globalThis as any).__game.scene.getScene('world').state;
    return { x: s.player.x / 16, z: s.player.y / 16, area: s.currentArea.key, hp: s.player.hp, mill: s.regionalProgress.windmill as string | undefined }; });
  const shot = async (name: string) => QUEST && !soak && process.env.WALK_SHOTS!=='0'
    && page.screenshot({ path: `${out}/${name}.png` });

  // Steer inside the page every 60 ms and hold W, as a hand on the mouse would.
  async function walk(name: string, points: Array<[number, number]>, area = '1,0', reach = .8) {
    if (SPRINT && !await page.evaluate(() => (globalThis as any).__game.scene.getScene('world').keyboardSprint)) await page.keyboard.press('Shift');
    for (const [x, z] of points) {
      await page.evaluate(([x, z, name, reach]) => {
        const g = globalThis as any, s = g.__game.scene.getScene('world').state;
        g.__leg = name; g.__there = false; clearInterval(g.__steer);
        g.__steer = setInterval(() => {
          const dx = (x as number) - s.player.x / 16, dz = (z as number) - s.player.y / 16;
          if (Math.hypot(dx, dz) < (reach as number)) { g.__there = true; return; }
          g.__view.look.yawDegrees = Math.atan2(-dx, -dz) * 180 / Math.PI; g.__view.look.pitchDegrees = 0;
        }, 60);
      }, [x, z, name, reach] as const);
      await page.keyboard.down('KeyW');
      let last = await where(), still = 0;
      for (;;) {
        await page.waitForTimeout(100);
        if (await page.evaluate(() => (globalThis as any).__there)) break;
        const now = await where();
        if (now.hp <= 0) throw Error(`Died on ${name} at ${JSON.stringify(now)}`);
        if (area === '1,0' && now.area === '0,0' && last.area === '1,0') break;
        still = Math.hypot(now.x - last.x, now.z - last.z) < .03 ? still + 1 : 0; last = now;
        if (still === 12) {
          notes.push(`blocked on ${name} at ${now.area} ${now.x.toFixed(1)},${now.z.toFixed(1)}`);
          await shot(`blocked-${notes.length}`);
          const side = notes.length % 2 ? 'KeyD' : 'KeyA';
          await page.keyboard.down(side); await page.waitForTimeout(700); await page.keyboard.up(side); still = 0;
          if (notes.length > 12) throw Error(notes.join('\n'));
        }
      }
      await page.keyboard.up('KeyW');
    }
    await page.evaluate(() => clearInterval((globalThis as any).__steer));
  }
  async function cross(name: string, east: boolean) {
    await page.evaluate(([name, yaw]) => { const g = globalThis as any; g.__leg = name; g.__view.look.yawDegrees = yaw; }, [name, east ? 270 : 90] as const);
    await page.keyboard.down('KeyW');
    await page.waitForFunction(key => (globalThis as any).__game.scene.getScene('world').state.currentArea.key === key, east ? '1,0' : '0,0', { timeout: 60_000 });
    await page.waitForTimeout(1200); await page.keyboard.up('KeyW');
  }
  async function ledger(action: string, name: string) {
    await page.evaluate(name => { (globalThis as any).__leg = name; }, name);
    await page.evaluate(() => { const g = globalThis as any, s = g.__game.scene.getScene('world').state; const dx = 80.7 - s.player.x / 16, dz = 77.9 - s.player.y / 16; g.__view.look.yawDegrees = Math.atan2(-dx, -dz) * 180 / Math.PI; g.__view.look.pitchDegrees = -8; });
    await page.waitForTimeout(600);
    await shot(name + '-inside');
    const button = page.locator('[data-action-button]');
    notes.push(`${name} button: ${(await button.innerText().catch(() => '?')).trim()}`);
    await page.keyboard.press('KeyE');
    const offer = page.locator(`[data-action-id="${action}"]`);
    for (let i = 0; i < 8 && !await offer.isVisible(); i++) {
      await page.waitForTimeout(400);
      if (await offer.isVisible()) break;
      const card = page.getByRole('dialog', { name: /^Conversation with/ });
      if (!await card.isVisible()) continue;
      const choices = await card.getByRole('button').allInnerTexts();
      notes.push(`${name} choices: ${choices.join(' | ')}`);
      const service = card.getByRole('button', { name: /ledger|farm|service|stock|work/i }).first();
      const choice=await service.count() ? service : card.getByRole('button').first();
      if (phonePort) await choice.evaluate(b=>(b as HTMLElement).click()); else await choice.click();
    }
    await expect(offer).toBeVisible();
    await shot(name + '-ledger');
    if (phonePort) await offer.evaluate(b=>(b as HTMLElement).click()); else await offer.click();
    await page.waitForTimeout(300);
    await page.keyboard.press('Escape'); await page.waitForTimeout(500);
    for (let i = 0; i < 3 && await page.getByRole('dialog').first().isVisible().catch(() => false); i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(300); }
  }

  const began = Date.now();
  await cross('leave Elaris', true);
  await walk('west road', [[9, 85], [24, 85]]); await shot('mill-from-road');
  await walk('road to farm', [[48, 85], [79, 85]]); await shot('farm-door');
  await walk('into farm', [[79, 82.4], [79.2, 80], [80.4, 79.3]], '1,0', .35);
  if (QUEST) { await ledger('find-belt', 'accept'); expect((await where()).mill).toBe('searching'); }
  await walk('out of farm', [[79.1, 80.2], [79, 84]], '1,0', .4);
  await walk('grain trail', [[88, 84.5], [96, 82.5], [99, 78], [102, 73]]); await shot('orchard');
  await walk('stone ring', [[103.2, 69.6]]);
  if (QUEST) await expect.poll(async () => (await where()).mill).toBe('belt'); await shot('belt-found');
  await walk('back to farm', [[102, 73], [99, 78], [96, 82.5], [88, 84.5], [79, 84.5]]);
  await walk('into farm again', [[79, 82.4], [79.2, 80], [80.4, 79.3]], '1,0', .35);
  if (QUEST) { await ledger('repair-mill', 'repair'); expect((await where()).mill).toBe('repaired'); }
  await walk('out again', [[79.1, 80.2], [79, 84]], '1,0', .4);
  await walk('home past the mill', [[60, 85], [42, 85], [24, 85]]);
  await page.evaluate(() => { const g = globalThis as any; g.__view.look.yawDegrees = 315; g.__view.look.pitchDegrees = 12; }); await page.waitForTimeout(400);
  await shot('sails-1'); await page.waitForTimeout(900); await shot('sails-2');
  await walk('last stretch', [[6, 85]]);
  await cross('home to Elaris', false);
  await cross('one more look', true);
  // Preserve completed legs if a wireless debugging session drops. Do not
  // collect a growing full trace from the phone at every turnaround.
  let saved=0;
  const checkpoint=async()=>{
    // CDP's recursive object serializer can stall Android at each stop.
    // Send a single JSON string instead and retain the original timestamps.
    const batch=await page.evaluate(from=>{
      const rows=(globalThis as any).__rows as Row[];
      return {end:rows.length,json:JSON.stringify(rows.slice(from))};
    },saved);
    appendFileSync(out+'/walk.ndjson',batch.json+'\n');
    saved=batch.end;
    recordVitals();
  };
  if (soak) {
    // Keep weather rendering while the unattended walker follows the route.
    // Only the isolated endurance world needs protection from the first fog.
    await page.evaluate(()=>{
      const raid=(globalThis as any).__game.scene.getScene('world').state.gameBalance.raid;
      raid.graceSeconds=Math.max(raid.graceSeconds,raid.dangerPhaseSecondsByThreat.fog);
    });
    writeFileSync(out+'/walk.ndjson','');
    await checkpoint();
  }
  const heatStart=Date.now();
  // Steering lives on the handset. A lost ADB transport must not leave W
  // chasing the same waypoint forever. Stop locally on completion or blur.
  if (phonePort && soak) {
    await page.keyboard.down('KeyW');
    await page.evaluate(minutes=>{
      const g=globalThis as any, world=g.__game.scene.getScene('world'), s=world.state;
      const path=[[24,85],[79,85],[88,84.5],[96,82.5],[99,78],[102,73],[103.2,69.6],
        [102,73],[99,78],[96,82.5],[88,84.5],[79,85],[42,85],[6,85],[-10,85],[118,85],[175,85]] as const;
      const started=performance.now();
      let i=0, lap=1, last=started;
      g.__leg='lap 1';
      g.__laps=[];
      const timer=setInterval(()=>{
        const now=performance.now();
        const stop=(reason:string)=>{
          clearInterval(timer);
          world.keys.up.reset();
          g.__finish={reason,elapsed:now-started,end:g.__rows.length};
        };
        if(document.hidden || s.player.hp<=0 || !world.keys.up.isDown || now-last>25000) {
          stop('interrupted');
          return;
        }
        const [x,z]=path[i]!;
        const dx=x-s.player.x/16, dz=z-s.player.y/16;
        if (x<0 ? s.currentArea.key==='0,0' : x>160 ? s.currentArea.key==='1,0' : Math.hypot(dx,dz)<.85) {
          last=now;
          i=(i+1)%path.length;
          if(!i){
            g.__laps.push({lap,elapsed:now-started,end:g.__rows.length});
            if(now-started>=minutes*60000) { stop('complete'); return; }
            g.__leg='lap '+(++lap);
          }
          return;
        }
        g.__view.look.yawDegrees=Math.atan2(-dx,-dz)*180/Math.PI;
        g.__view.look.pitchDegrees=0;
      },50);
    },soak);
    let done=0;
    for (;;) {
      await page.waitForTimeout(3000);
      const status=await page.evaluate(()=>({laps:(globalThis as any).__laps,finish:(globalThis as any).__finish}));
      if(status.laps.length>done){
        done=status.laps.length;
        console.log('Completed',status.laps.at(-1));
        await checkpoint();
      }
      if(status.finish){
        await page.keyboard.up('KeyW');
        console.log('Android walk',status.finish);
        expect(status.finish.reason).toBe('complete');
        expect(status.finish.elapsed).toBeGreaterThanOrEqual(soak*60000);
        break;
      }
    }
  }
  for (let lap=1; !phonePort && Date.now()-heatStart < soak*60_000; lap++) {
    const label='lap '+lap;
    await walk(label,[[24,85],[79,85],[88,84.5],[96,82.5],[99,78],[102,73],[103.2,69.6]]);
    await walk(label,[[102,73],[99,78],[96,82.5],[88,84.5],[79,85],[42,85],[6,85]]);
    await cross(label,false);
    await walk(label,[[118,85]],'0,0');
    await cross(label,true);
    const sample=await page.evaluate(label=>{
      const rows=((globalThis as any).__rows as Row[]).filter(r=>r.leg===label);
      const ms=rows.map(r=>r.ms).sort((a,b)=>a-b);
      return {n:ms.length,median:ms[Math.floor(ms.length/2)],p95:ms[Math.floor(ms.length*.95)],
        max:ms.at(-1),slow:ms.filter(t=>t>25).length,cover:rows.filter(r=>r.cover).length,hidden:document.hidden};
    },label);
    console.log(label,Math.round((Date.now()-heatStart)/1000),JSON.stringify(sample));
    expect(sample.hidden).toBe(false);
    expect(sample.n).toBeGreaterThan(0);
    await checkpoint();
  }
  const minutes = (Date.now() - began) / 60_000;
  if (!phonePort) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  const rows = (JSON.parse(await page.evaluate(() => JSON.stringify((globalThis as any).__rows))) as Row[]).slice(2);
  const final = await where();
  writeFileSync(`${out}/rows.json`, JSON.stringify(rows));
  const q = (a: number[], p: number) => [...a].sort((x, y) => x - y)[Math.floor(a.length * p)]!;
  const legs = [...new Set(rows.map(r => r.leg))];
  console.log(`\n${info.project.name} ${QUALITY} ${RATE}x: ${minutes.toFixed(1)} min, hp ${final.hp}, cover frames ${rows.filter(r => r.cover).length}\n${notes.join('\n')}`);
  for (const leg of [...legs, 'ALL']) {
    const ms = rows.filter(r => leg === 'ALL' || r.leg === leg).map(r => r.ms); if (!ms.length) continue;
    console.log(`${leg.padEnd(20)} n ${ms.length} p50 ${q(ms, .5).toFixed(1)} p95 ${q(ms, .95).toFixed(1)} p99 ${q(ms, .99).toFixed(1)} max ${Math.max(...ms).toFixed(0)} >25 ${(100 * ms.filter(v => v > 25).length / ms.length).toFixed(1)}% >50 ${ms.filter(v => v > 50).length}`);
  }
  console.log('Worst frames');
  rows.map((r, i) => ({ r, work: rows[i - 1]?.parts ?? {} })).sort((a, b) => b.r.ms - a.r.ms).slice(0, 14)
    .forEach(({ r, work }) => console.log(`${r.ms.toFixed(0)} ms ${r.leg} ${r.area} ${r.x},${r.z}${r.cover ? ' COVER' : ''} | before ${JSON.stringify(work, (_, v) => typeof v === 'number' ? +v.toFixed(1) : v)} | this ${JSON.stringify(r.parts, (_, v) => typeof v === 'number' ? +v.toFixed(1) : v)}`));
  if (RATE === 1 && QUEST && !phonePort) {
    await page.waitForTimeout(3000); await reloadApp(page); await waitForDebugHandles(page);
    expect((await where()).mill).toBe('repaired');
  }
  expect(errors).toEqual([]);
});
