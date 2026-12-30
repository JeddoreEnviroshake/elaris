import { expect, test, type Page } from '@playwright/test';
import { openApp, reloadApp, swipeJump, waitForDebugHandles } from './app';
import { createInitialState, type GameState } from '../../src/simulation/state';
import { createOpeningChapter } from '../../src/content/onboarding';
import { enterWorldArea } from '../../src/simulation/areas';
import { enterTemple } from '../../src/simulation/temples';
import { templeDefinition } from '../../src/content/temples';

function watchShaders(page: Page, errors: string[]) {
  page.on('console', msg => {
    if (msg.type() === 'error' && /Shader Error|VALIDATE_STATUS|WebGLProgram/.test(msg.text())) errors.push(msg.text());
  });
}

const player = (page: Page) => page.evaluate(() => ({ ...(globalThis as any).__game.scene.getScene('world').state.player }));
async function setup(page: Page, x: number, y: number) {
  const state = createInitialState(731); state.onboarding = createOpeningChapter(731, true);
  enterWorldArea(state, 3, 3);
  const door = templeDefinition('earth').door;
  state.player.x = (door.tileX + .5) * 16; state.player.y = (door.tileY + .5) * 16;
  expect(enterTemple(state, 'earth').ok).toBe(true);
  state.player.x = x * 16; state.player.y = y * 16;
  await page.evaluate(async (fixture: GameState) => {
    Object.assign((globalThis as any).__game.scene.getScene('world').state, fixture);
    const path = '/src/three/firstPersonView.ts';
    (await import(/* @vite-ignore */ path)).firstPersonView.setRequested('first-person');
  }, state);
  await page.waitForTimeout(300);
  await page.evaluate(async () => {
    const path = '/src/three/firstPersonView.ts';
    const { firstPersonView } = await import(/* @vite-ignore */ path);
    firstPersonView.look.yawDegrees = 0; firstPersonView.look.pitchDegrees = -12;
  });
  const reward = page.getByTestId('quest-complete-banner');
  if (await reward.isVisible()) { await reward.click(); await expect(reward).toBeHidden(); }
}
async function walkX(page: Page, target: number, direction: 'left' | 'right') {
  const key = direction === 'left' ? 'a' : 'd'; await page.keyboard.down(key);
  try {
    await page.waitForFunction(({ target, direction }) => {
      const x = (globalThis as any).__game.scene.getScene('world').state.player.x / 16;
      return direction === 'left' ? x <= target : x >= target;
    }, { target, direction }, { timeout: 12000, polling: 'raf' });
  } finally { await page.keyboard.up(key); }
}

test('Earth gallery climbing, safe recovery, bidirectional jumping and elevated reload', async ({ page, isMobile }, info) => {
  test.setTimeout(120000);
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  await openApp(page, 'templeText=1', 45000); await waitForDebugHandles(page);
  await setup(page, 70.5, 91.5); await walkX(page, 63.5, 'left');
  expect((await player(page)).elevation).toBe(2200);
  await expect(page.locator('[data-temple-objective]')).toContainText('The Miners’ Road');
  await page.evaluate(async () => {
    const path = '/src/three/firstPersonView.ts';
    const view = (await import(/* @vite-ignore */ path)).firstPersonView;
    view.look.yawDegrees = 90; view.look.pitchDegrees = -30;
  });
  await page.waitForTimeout(100);
  await page.screenshot({ path: info.outputPath('gallery-first-person.png') });
  await page.evaluate(async () => {
    const path = '/src/three/firstPersonView.ts';
    (await import(/* @vite-ignore */ path)).firstPersonView.look.yawDegrees = 0;
  });
  await page.keyboard.down('a');
  await expect.poll(async () => (await player(page)).elevation).toBeLessThan(1900);
  await page.keyboard.up('a');
  await expect.poll(async () => (await player(page)).elevation).toBe(2200);
  expect((await player(page)).x / 16).toBeGreaterThanOrEqual(63);
  if (isMobile) await swipeJump(page);
  else await page.keyboard.press('Space');
  await walkX(page, 61, 'left');
  await expect.poll(async () => (await player(page)).elevation).toBe(2200);
  await page.keyboard.press('Space'); await walkX(page, 64, 'right');
  await expect.poll(async () => (await player(page)).elevation).toBe(2200);
  await page.evaluate(async () => { await (globalThis as any).__controller.flush(); });
  await reloadApp(page, 45000); await waitForDebugHandles(page);
  expect((await player(page)).elevation).toBe(2200);
  expect((await player(page)).x / 16).toBeGreaterThan(63);
  expect(errors).toEqual([]);
});

test('hub stairs and passage underneath use the same platform', async ({ page }, info) => {
  test.setTimeout(90000);
  await openApp(page, 'templeText=1', 45000); await waitForDebugHandles(page);
  await setup(page, 86.5, 94.5); await page.keyboard.down('w');
  try { await expect.poll(async () => (await player(page)).elevation).toBe(2200); }
  finally { await page.keyboard.up('w'); }
  await page.screenshot({ path: info.outputPath('hub-stair-first-person.png') });
  await setup(page, 86.5, 88.5); await page.keyboard.press('Space');
  await page.waitForTimeout(450);
  expect((await player(page)).elevation ?? 0).toBeLessThanOrEqual(250);
  await page.evaluate(async () => {
    const path = '/src/three/firstPersonView.ts';
    (await import(/* @vite-ignore */ path)).firstPersonView.setRequested('overhead');
  });
  await page.waitForTimeout(250);
  await page.screenshot({ path: info.outputPath('hub-underpass-overhead.png') });
  expect((await player(page)).elevation ?? 0).toBe(0);
});

test('Buried Kingdom streets, homes and restored memorial', async ({ page }, info) => {
  test.setTimeout(120000);
  const errors: string[] = [];
  watchShaders(page, errors);
  page.on('pageerror', error => errors.push(error.message));
  await openApp(page, 'templeText=1', 45000);
  await waitForDebugHandles(page);
  await setup(page,80.5,94.5);
  for (const [name,x,z,pitch,mode] of [
    ['court',80.5,94.5,4,'first-person'],
    ['street',61.5,96.5,9,'first-person'],
    ['hall',98,94.5,1,'first-person'],
    ['house',57.5,83.5,0,'first-person'],
    ['home',57.5,79.5,-13,'first-person'],
    ['workshop',65.5,79.5,-10,'first-person'],
    ['memorial',97.5,88.5,0,'first-person'],
    ['awakened',97.5,88.5,0,'first-person'],
    ['crown',80.5,93,4,'first-person'],
    ['lit-hall',98,94.5,1,'first-person'],
    ['return',61.5,96.5,9,'first-person'],
    ['overview',62.5,94.5,0,'overhead'],
  ] as const) {
    await page.evaluate(async ({x,z,pitch,mode,name})=>{
      const state = (globalThis as any).__game.scene.getScene('world').state as GameState;
      state.player.x=x*16; state.player.y=z*16;
      if (name==='awakened') {
        for (const id of ['winch-left','winch-centre','winch-right']) {
          state.templeInstance!.parts[id]={kind:'bramble',hitsLeft:0,phase:'gone',burnsOutAtTick:null};
        }
      }
      const path = '/src/three/firstPersonView.ts';
      const {firstPersonView} = await import(/* @vite-ignore */ path);
      firstPersonView.setRequested(mode);
      firstPersonView.look.yawDegrees=0;
      firstPersonView.look.pitchDegrees=pitch;
    },{x,z,pitch,mode,name});
    await page.waitForTimeout(470);
    await page.screenshot({path:info.outputPath(name+'.png')});
    if (name==='home' || name==='workshop' || name==='memorial') {
      const action = page.locator('[data-action-button]');
      await expect(action).toHaveText(name==='home'?'Read note':name==='workshop'?'Read tally':'Read names');
      await action.click();
    }
  }
  expect(errors).toEqual([]);
});

test('miners remember the shift and the Last Foreman releases the flame', async ({page},info)=>{
  test.setTimeout(120000);
  const errors:string[]=[];
  watchShaders(page, errors);
  page.on('pageerror', error=>errors.push(error.message));
  await openApp(page,'templeText=1',45000);
  await waitForDebugHandles(page);
  await setup(page,73.5,97.5);
  const action=page.locator('[data-action-button]');
  const goal=page.locator('[data-temple-objective]');
  await expect(action).toHaveText('Listen');
  await page.screenshot({path:info.outputPath('orra.png')});
  await action.click();
  await expect(page.getByText(/See the red dust/)).toBeVisible();
  const stepTo=async(x:number,z:number)=>page.evaluate(({x,z})=>{
    const state=(globalThis as any).__game.scene.getScene('world').state as GameState;
    state.player.x=x*16;
    state.player.y=z*16;
  },{x,z});
  await stepTo(60.5,97.5);
  await expect(goal).toContainText('Road Sentinel');
  await page.waitForTimeout(450);
  await page.screenshot({path:info.outputPath('sentinel.png')});
  await stepTo(44.5,97.5);
  await expect(goal).toContainText('The Last Foreman');
  await page.waitForTimeout(600);
  await page.screenshot({path:info.outputPath('hammer.png')});
  for(const [x,z] of [[44.5,93.5],[46.5,93.5],[43.5,90.5]] as const){
    await expect(goal).toContainText('Step clear');
    await stepTo(x,z);
    await expect(goal).toContainText('Clear ·');
    await expect(action).toHaveText('Break seal');
    if (x===44.5) await page.screenshot({path:info.outputPath('exposed.png')});
    await action.click();
  }
  await stepTo(42.5,91.5);
  await expect(action).toHaveText('Learn Fireball');
  await action.click();
  await expect(goal).toContainText('Return east');
  expect(errors).toEqual([]);
});

test('Warden arena charges, exposed veins and final core', async ({page},info)=>{
  // Keep the local simulation running if Vite broadcasts a reload during combat.
  await page.routeWebSocket(/^ws:\/\/127\.0\.0\.1:5173\/\?token=/, () => {});
  test.setTimeout(120000);
  const errors:string[]=[];
  watchShaders(page, errors);
  page.on('pageerror', error=>errors.push(error.message));
  await openApp(page,'templeText=1',45000);
  await waitForDebugHandles(page);
  await setup(page,80.5,55.5);
  const goal=page.locator('[data-temple-objective]');
  const cast=page.locator('[data-magic-attack]');
  const move=(x:number,z:number,pitch=0)=>page.evaluate(async ({x,z,pitch})=>{
    const state=(globalThis as any).__game.scene.getScene('world').state;
    const path='/src/three/firstPersonView.ts';
    (await import(/* @vite-ignore */ path)).firstPersonView.look.pitchDegrees=pitch;
    state.player.x=x*16;
    state.player.y=z*16;
  },{x,z,pitch});
  await page.evaluate(()=>{
    const state=(globalThis as any).__game.scene.getScene('world').state;
    state.unlockedMagic=['lightning','fireball'];
    state.magicSlots= [{ spell: 'lightning', runes: [] }, { spell: 'fireball', runes: [] }, null, null];
    state.selectedMagic='fireball';
    state.player.mana=state.player.maxMana;
  });
  for (const [z,target,plates] of [[48.5,44.5,1],[34.5,33.5,2]] as const) {
    await move(80.5,z);
    await expect(goal).toContainText('Charge locked',{timeout:15000});
    await move(84.5,z,-8);
    if (plates===1) await page.screenshot({path:info.outputPath('warden.png')});
    await expect(goal).toContainText('glowing pillar',{timeout:15000});
    await move(80.5,target,-20);
    await page.waitForTimeout(300);
    await page.screenshot({path:info.outputPath('vein'+plates+'.png')});
    await cast.click();
    await page.waitForFunction(n=>(globalThis as any).__game.scene.getScene('world').state.templeInstance.boss.seamsBroken===n,plates,{timeout:6000});
  }
  await expect(goal).toContainText('Falling stone');
  await move(80.5,37.5,-15);
  await expect(goal).toContainText('Clear');
  await page.screenshot({path:info.outputPath('collapse.png')});
  await move(80.5,37.5);
  await expect(goal).toContainText('Charge locked',{timeout:15000});
  await move(84.5,37.5);
  await expect(goal).toContainText('Core open',{timeout:15000});
  await page.evaluate(async ()=>{
    const path='/src/three/firstPersonView.ts';
    const { firstPersonView } = await import(/* @vite-ignore */ path);
    firstPersonView.look.yawDegrees=180;
    firstPersonView.look.pitchDegrees=16;
    const s=(globalThis as any).__game.scene.getScene('world').state;
    s.player.x=s.templeInstance.boss.x;
    s.player.y=s.templeInstance.boss.y-44;
  });
  await page.waitForTimeout(300);
  await page.screenshot({path:info.outputPath('core.png')});
  await cast.click();
  await expect(goal).toContainText('Enter the sanctum');
  await move(80.5,46.5,-6);
  await page.evaluate(async () => {
    const path='/src/three/firstPersonView.ts';
    (await import(/* @vite-ignore */ path)).firstPersonView.look.yawDegrees=0;
  });
  await page.waitForTimeout(2300);
  await page.screenshot({path:info.outputPath('peace.png')});
  expect(errors).toEqual([]);
});
