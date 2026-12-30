import { RESIDENT_CHAPTERS } from '../../src/content/residentRestoration';
import { expect, test, type Page } from '@playwright/test';
import { openApp, reloadApp } from './app';
import { collectPageErrors, readSavedState, releaseSaveWriter } from './save';
import { openGuide, readResult, readStory, workHere } from './story';
import { createInitialState, type GameState } from '../../src/simulation/state';
import { createOpeningChapter } from '../../src/content/onboarding';
import { enterWorldArea } from '../../src/simulation/areas';
import { MARA_OLD_FORGE, MARA_REFUGE } from '../../src/content/restoration';
import { LYRA_SHOP_REBUILD, LYRA_TEMPLE_STEPS } from '../../src/content/lyraTempleChapter';
import { lyraMissionTarget } from '../../src/simulation/npcQuestLocations';
import { civicOneLayShort } from '../unit/civicHelpers';

test.beforeEach(async ({ page }) => { page.setDefaultTimeout(20_000); });

async function loadState(page: Page, state: GameState) {
  await releaseSaveWriter(page);
  await page.evaluate(async (state) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(document.documentElement.dataset.worldDatabase ?? 'elaris:default', 1);
      request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('snapshots', 'readwrite'); const store = tx.objectStore('snapshots');
      const request = store.get('current');
      request.onsuccess = () => store.put({ ...request.result, state }, 'current');
      tx.oncomplete = () => { db.close(); resolve(); }; tx.onerror = () => reject(tx.error);
    });
  }, state);
  await reloadApp(page, 45_000);
}

/** Travel fixtures skip the long walk; every quest event uses real game controls. */
async function travel(page: Page, target: { areaKey: string; tileX: number; tileY: number }) {
  await releaseSaveWriter(page);
  const state = await readSavedState(page) as unknown as GameState;
  const [x, y] = target.areaKey.split(',').map(Number);
  expect(enterWorldArea(state, x!, y!)).toBe(true);
  state.player.x = (target.tileX + .5) * 16; state.player.y = (target.tileY + .5) * 16;
  state.wildCreatures = []; state.raiders = [];
  await loadState(page, state);
}

async function expectStage(page: Page, stage: string) {
  await expect.poll(async () => ((await readSavedState(page)) as unknown as GameState)?.restoration?.maraStage).toBe(stage);
}

/** Start the timed fight at a worksite and beat it with the action button alone. */
async function winFight(page: Page): Promise<void> {
  const action = page.locator('[data-action-button]');
  await workHere(page, 'Start challenge');
  const card = page.locator('[data-quest-challenge-card]');
  await card.getByRole('button', { name: 'Begin', exact: true }).click();
  const won = card.getByText('Challenge complete', { exact: true });
  await expect(async () => {
    if (!await won.isVisible()) await action.click({ timeout: 1_000 });
    await expect(won).toBeVisible({ timeout: 250 });
  }).toPass({ timeout: 70_000, intervals: [100] });
  await card.getByRole('button', { name: 'Continue', exact: true }).click();
}

test('Lyra opens the rebuilt Magic Shop and sells elemental stock', async ({ page }, testInfo) => {
  test.setTimeout(150_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openApp(page, '', 45_000);
  const state = createInitialState(415);
  state.onboarding = createOpeningChapter(415, true);
  state.player.level = 8;
  state.claimedQuestRewardIds.push('level-5');
  state.restoration.fallenAtTick = 0;
  civicOneLayShort(state, 'magic-shop');
  state.elementalTemples.lyraStep = LYRA_TEMPLE_STEPS.findIndex(step => step.id === LYRA_SHOP_REBUILD);
  state.inventory.cornerstone = 1;
  state.inventory.wood = 50;
  state.coins = 500;
  state.player.x = 98.5 * 16;
  state.player.y = 80.5 * 16;
  state.wildCreatures = [];
  state.raiders = [];
  await loadState(page, state);

  const action = page.locator('[data-action-button]');
  await expect(action).toHaveText('Lay: Timber the roof');
  await action.click();
  const returnStep = LYRA_TEMPLE_STEPS.length - 1;
  await expect.poll(async () => (await readSavedState(page) as unknown as GameState).elementalTemples.lyraStep).toBe(returnStep);
  const rebuilt = await readSavedState(page) as unknown as GameState;
  await travel(page, lyraMissionTarget(rebuilt, returnStep)!);
  await expect(action).toHaveText('Talk to Lyra');
  await page.screenshot({ path: testInfo.outputPath('lyra-restored-shop.png') });
  await action.click();
  const dialogue = page.getByRole('dialog', { name: 'Conversation with Lyra' });
  await dialogue.getByRole('button', { name: 'Open the shop with Lyra' }).click();
  await expect(dialogue).toContainText('elemental shelves are open');
  await dialogue.getByRole('button', { name: 'Show me your services' }).click();
  await expect(page.getByText('Greater Mana Potion · 120 coins')).toBeVisible();
  await expect(page.getByLabel('Arcane Dust stock row')).toBeAttached();
  await expect(page.getByLabel('Glass Lens stock row', { exact: true })).toBeAttached();
  await page.getByRole('button', { name: 'Buy 1 Greater Mana Potion', exact: true }).click();
  await expect.poll(async () => (await readSavedState(page) as unknown as GameState).inventory['greater-mana-potion']).toBe(1);
  await page.screenshot({ path: testInfo.outputPath('lyra-elemental-stock.png') });
  await page.getByRole('button', { name: 'Return to Elaris Magic Shop' }).click();
  await releaseSaveWriter(page);
  await reloadApp(page, 45_000);
  await expect(action).toHaveText('Talk to Lyra');
  await action.click();
  await expect(dialogue).toContainText('elemental shelves are open');
  await dialogue.getByRole('button', { name: 'Show me your services' }).click();
  await expect(page.getByText('Greater Mana Potion · 120 coins')).toBeVisible();
});

test('the forge reopens from the street and both stations answer touch movement', async ({ page, isMobile }, testInfo) => {
  test.skip(!isMobile, 'Checks the portrait touch controls');
  test.setTimeout(150_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openApp(page, '', 45_000);
  await page.evaluate(() => localStorage.setItem('elaris.testViewMode', 'first-person'));
  const state = createInitialState(415);
  state.onboarding = createOpeningChapter(415, true);
  state.player.level = 8;
  state.restoration = { ...state.restoration, fallenAtTick: 0, maraStage: 'hearth' };
  state.civic.lays.weaponsmith = 4;
  state.gameBalance.camera.yawTenths = 0;
  state.player.x = 76 * 16;
  state.player.y = 82.5 * 16;
  state.wildCreatures = [];
  state.raiders = [];
  state.claimedQuestRewardIds.push('level-5');
  await loadState(page, state);

  // No joystick is drawn in first person: a thumb dragged on the lower left walks, facing north here.
  await expect(page.locator('[data-dpad-base]')).toBeHidden();
  const touch = await page.context().newCDPSession(page);
  const thumb = { x: 90, y: page.viewportSize()!.height - 170 };
  /** Drag the thumb one way in short strokes until the player has arrived. */
  async function walk(dx: number, dy: number, arrived: () => Promise<boolean>) {
    for (let stroke = 0; stroke < 12 && !await arrived(); stroke++) {
      await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [thumb] });
      await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: thumb.x + dx * 45, y: thumb.y + dy * 45 }] });
      await page.waitForTimeout(200);
      await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await page.waitForTimeout(250);
    }
  }

  const action = page.locator('[data-action-button]');
  const offers = (place: string) => async () => await action.textContent() === place;
  const row = async () => Number((await page.getByRole('button', { name: 'Open full-screen map', exact: true }).textContent())!.match(/Y (\d+)/)![1]);
  await expect(action).toHaveText('Install fittings');
  await page.screenshot({ path: testInfo.outputPath('forge-before.png') });
  await action.tap();
  await expectStage(page, 'returned');
  await expect(action).not.toHaveText('Install fittings');
  await page.screenshot({ path: testInfo.outputPath('forge-reopened.png') });

  await walk(0, -1, offers('Talk to Mara'));
  await expect(action).toHaveText('Talk to Mara');
  await page.screenshot({ path: testInfo.outputPath('forge-interior.png') });
  await action.tap();
  await expect(page.getByRole('dialog', { name: 'Conversation with Mara' })).toContainText('First time it’s rung since the fall');
  await page.keyboard.press('Escape');
  // The bench answers from its front, two tiles nearer the door.
  await walk(0, 1, async () => await row() >= 80);
  await walk(-1, 0, offers('Craft'));
  await expect(action).toHaveText('Craft');
  await action.tap();
  await expect(page.locator('[data-facility-surface]')).toContainText('Workbench');
});

test('Mara’s quests restore her forge, survive reloads, and bring her home', async ({ page }, testInfo) => {
  test.setTimeout(300_000);
  const errors = collectPageErrors(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openApp(page, '', 45_000);
  const state = createInitialState(415); state.onboarding = createOpeningChapter(415, true);
  state.player.level = 8; state.inventory['iron-ore'] = 3; state.inventory.fiber = 30;
  enterWorldArea(state, -3, 0); state.player.x = 79.5 * 16; state.player.y = 73.5 * 16;
  state.wildCreatures = []; state.raiders = [];
  await loadState(page, state);
  // Reaching level 8 brings Elaris down, and that news is the first thing on screen.
  expect(await readStory(page, 'Smoke over Elaris')).toContain('Smoke is rising over Elaris');
  const action = page.locator('[data-action-button]');
  await expect(action).toHaveText('Talk to Mara'); await action.click();
  const dialogue = page.getByRole('dialog', { name: 'Conversation with Mara' });
  await dialogue.getByRole('button', { name: /I’ll help you rebuild/ }).click();
  await expectStage(page, 'tools'); await page.keyboard.press('Escape');

  await travel(page, MARA_OLD_FORGE);
  await workHere(page, 'Recover tool roll');
  await expectStage(page, 'fittings');
  expect(await readStory(page, 'Recover tool roll')).toContain('worn hammer');
  const guide = await openGuide(page, 'Mara');
  await expect(guide).toContainText('tool roll is secured');

  await travel(page, MARA_REFUGE); await expect(action).toHaveText('Talk to Mara'); await action.click();
  await dialogue.getByRole('button', { name: /Forge replacement fittings/ }).click();
  await expectStage(page, 'rebuild'); await page.keyboard.press('Escape');
  await travel(page, MARA_OLD_FORGE);
  await workHere(page, 'Lay: Haul out the ash');
  await expectStage(page, 'hearth');
  expect(await readStory(page, 'Lay: Haul out the ash')).toContain('welcome Mara home');
  // The chapter laid the first stage; the rest of the town finishes the forge.
  await releaseSaveWriter(page);
  const laid = await readSavedState(page) as unknown as GameState;
  expect(laid.civic.lays.weaponsmith).toBe(1);
  laid.civic.lays.weaponsmith = 4; await loadState(page, laid);
  // The walk-up offers the last step too, but the journal can still do the work.
  await expect(action).toHaveText('Install fittings');
  await openGuide(page, 'Mara');
  await expect(guide).toContainText('costs no further materials');
  await page.screenshot({ path: testInfo.outputPath('forge-repair-journal.png') });
  await guide.getByRole('button', { name: 'Install fittings and welcome Mara home', exact: true }).click();
  await expectStage(page, 'returned');
  await expect(guide).toContainText('Mara is home');
  const completed = await readSavedState(page) as unknown as GameState;
  expect(completed.inventory.fiber).toBe(0); expect(completed.inventory['iron-ore']).toBe(0);
  // One Elarium from the fittings went into the first stage; finishing the chapter pays three.
  expect(completed.inventory.cornerstone).toBe(3);
  await page.keyboard.press('Escape');
  await page.screenshot({ path: testInfo.outputPath('forge-restored.png') });
  await releaseSaveWriter(page); await reloadApp(page, 45_000); await expectStage(page, 'returned');

  // Reload inside Mara's restored room and use her reopened service.
  await releaseSaveWriter(page);
  const home = await readSavedState(page) as unknown as GameState;
  home.player.x = 75.5 * 16; home.player.y = 77.5 * 16;
  await loadState(page, home);
  await expect(action).toHaveText('Talk to Mara'); await action.click();
  await expect(dialogue).toContainText('First time it’s rung since the fall');
  await dialogue.getByRole('button', { name: /Let me see your tools/ }).click();
  await expect(page.locator('[data-ui-panel="npc-service-overlay"]')).toBeVisible();
  expect(errors).toEqual([]);
});

test('the first-person action works Mara’s worksite without gathering a resource', async ({ page }) => {
  test.setTimeout(120_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openApp(page, '', 45_000);
  const state = createInitialState(415); state.onboarding = createOpeningChapter(415, true);
  state.player.level = 8; state.restoration = { ...state.restoration, fallenAtTick: 0, maraStage: 'tools' };
  await page.evaluate(() => localStorage.setItem('elaris.testViewMode', 'first-person'));
  state.player.x = 76.5 * 16; state.player.y = 80.5 * 16;
  state.wildCreatures = []; state.raiders = [];
  await loadState(page, state);

  await workHere(page, 'Recover tool roll');
  await expectStage(page, 'fittings');
  expect(await readStory(page, 'Recover tool roll')).toContain('scorched piece of Elarium');
  const saved = await readSavedState(page) as unknown as GameState;
  expect(saved.inventory).toEqual(state.inventory);
});


test('Tavi’s whole road-home chapter uses dialogue, journal worksites, and saved return', async ({ page }, testInfo) => {
  test.setTimeout(300_000);
  const errors = collectPageErrors(page);
  await page.emulateMedia({ reducedMotion: 'reduce' }); await openApp(page, '', 45_000);
  const chapter = RESIDENT_CHAPTERS.find(chapter => chapter.id === 'tavi')!;
  const state = createInitialState(415); state.onboarding = createOpeningChapter(state.seed, true);
  state.player.level = 8; state.restoration.fallenAtTick = 0; state.restoration.maraStage = 'returned';
  state.inventory.fiber = 30;
  // The relief receipt is won in a real fight; this keeps it short.
  state.gameBalance.hands.damageByTarget.raider = 1000;
  enterWorldArea(state, 2, -2); state.player.x = (chapter.refuge.tileX + .5) * 16; state.player.y = (chapter.refuge.tileY + .5) * 16;
  state.wildCreatures = []; state.raiders = []; await loadState(page, state);
  const action = page.locator('[data-action-button]');
  for (const [index, step] of chapter.steps.entries()) {
    if (index > 0) await travel(page, step.target);
    if (step.id === 'return') {
      // The chapter laid the first stage; the rest of the town finishes the market.
      await releaseSaveWriter(page);
      const laid = await readSavedState(page) as unknown as GameState;
      expect(laid.civic.lays.market).toBe(1);
      laid.civic.lays.market = 4; await loadState(page, laid);
    }
    if (step.conversation) {
      await expect(action).toHaveText('Talk to Tavi'); await action.click();
      const dialogue = page.getByRole('dialog', { name: 'Conversation with Tavi' });
      await dialogue.getByRole('button').filter({ hasText: step.action }).click();
      await expect.poll(async () => (await readSavedState(page) as unknown as GameState).restoration.residents.tavi.step).toBe(index + 1);
      await page.keyboard.press('Escape');
    } else {
      const stepSaved = () => expect.poll(async () => (await readSavedState(page) as unknown as GameState).restoration.residents.tavi.step).toBe(index + 1);
      if (step.id === 'return') {
        // The walk-up offers the homecoming too, but the journal can still do the work.
        await expect(action).toHaveText(step.action);
        const guide = await openGuide(page, 'Tavi');
        await guide.getByRole('button', { name: step.action, exact: true }).click();
        await stepSaved();
        await expect(guide).toContainText('Open for business');
        await page.screenshot({ path: testInfo.outputPath('tavi-home-journal.png') });
        await page.keyboard.press('Escape');
      } else if (step.trial) {
        await winFight(page);
        await stepSaved();
      } else {
        await workHere(page, step.action);
        await stepSaved();
        // A lay reports the stage first, then the authored result.
        expect(await readStory(page, step.action)).toContain(step.result.slice(0, 30));
      }
    }
  }
  const saved = await readSavedState(page) as unknown as GameState;
  expect(saved.inventory.fiber).toBe(0); expect(saved.inventory.cornerstone).toBe(3); expect(saved.restoration.maraStage).toBe('returned');
  saved.player.x = 82.5 * 16; saved.player.y = 95 * 16; await loadState(page, saved);
  await expect(action).toHaveText('Talk to Tavi'); await action.click();
  const dialogue = page.getByRole('dialog', { name: 'Conversation with Tavi' }); await expect(dialogue).toContainText('Open for business');
  await dialogue.getByRole('button', { name: 'Show me your services' }).click();
  await expect(page.locator('[data-ui-panel="npc-service-overlay"]')).toBeVisible();
  expect(errors).toEqual([]);
});

for (const chapter of RESIDENT_CHAPTERS.filter(chapter => chapter.id !== 'tavi')) {
  test(`${chapter.name} returns through the worksite and speaks from the restored building`, async ({ page }, testInfo) => {
    test.setTimeout(120_000);
    const errors = collectPageErrors(page);
    await page.emulateMedia({ reducedMotion: 'reduce' }); await openApp(page, '', 45_000);
    const state = createInitialState(415); state.onboarding = createOpeningChapter(state.seed, true);
    state.player.level = 8; state.restoration.fallenAtTick = 0;
    state.restoration.residents[chapter.id] = { step: chapter.steps.length - 1, challengeWinsAtStart: chapter.id === 'kael' ? 0 : null };
    // The town has finished the building; the homecoming is the chapter's last step.
    (state.civic.lays as Record<string, number>)[chapter.buildingId] = 4;
    state.player.x = (chapter.home.tileX + .5) * 16; state.player.y = (chapter.home.tileY + .5) * 16;
    state.wildCreatures = []; state.raiders = []; await loadState(page, state);
    const action = page.locator('[data-action-button]');
    await workHere(page, chapter.steps.at(-1)!.action);
    await expect.poll(async () => (await readSavedState(page) as unknown as GameState).restoration.residents[chapter.id].step).toBe(chapter.steps.length);
    await readResult(page, chapter.steps.at(-1)!.action, chapter.steps.at(-1)!.result);
    const guide = await openGuide(page, chapter.name);
    await expect(guide).toContainText(chapter.returnedText);
    await page.screenshot({ path: testInfo.outputPath(`${chapter.id}-home-journal.png`) });
    await page.keyboard.press('Escape');
    const saved = await readSavedState(page) as unknown as GameState;
    expect(saved.restoration.maraStage).toBe('unmet');
    // Each service's authored hotspot is used after reloading inside its restored room.
    const points = { elowen: [67.9, 71.7], garrick: [90.3, 71.2], bram: [70.6, 91.2], kael: [75.5, 101.3] };
    const point = points[chapter.id as keyof typeof points]!;
    saved.player.x = point[0]! * 16; saved.player.y = point[1]! * 16; await loadState(page, saved);
    await expect(action).toHaveText(`Talk to ${chapter.name}`); await action.click();
    const dialogue = page.getByRole('dialog', { name: `Conversation with ${chapter.name}` });
    await expect(dialogue).toContainText(chapter.returnedText);
    await dialogue.getByRole('button', { name: 'Show me your services' }).click();
    await expect(page.locator('[data-ui-panel="npc-service-overlay"]')).toBeVisible(); expect(errors).toEqual([]);
  });
}
