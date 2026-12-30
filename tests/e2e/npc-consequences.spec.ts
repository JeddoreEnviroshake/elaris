import { expect, test, type Page } from '@playwright/test';
import { openApp, reloadApp, waitForDebugHandles } from './app';
import { readSavedState, releaseSaveWriter } from './save';
import { readStory } from './story';
import { createInitialState, type GameState } from '../../src/simulation/state';
import { createOpeningChapter } from '../../src/content/onboarding';
import { openMenuTab } from './menu';
import { hotspotTile } from './places';

async function position(page: Page, x: number, y: number) {
  await page.evaluate(({ x, y }) => {
    const scene = (globalThis as any).__game.scene.getScene('world');
    scene.state.player.x = Math.round(x * 16); scene.state.player.y = Math.round(y * 16);
    scene.gridMovement.lastSafe = null; scene.gridMovement.moving = false;
  }, { x, y });
}

/** Press the action the way this device does: a captured mouse has no cursor for the button. */
async function act(page: Page) {
  if (await page.evaluate(() => document.pointerLockElement !== null)) await page.keyboard.press('e');
  else await page.locator('[data-action-button]').click();
}

test('a real NPC fight persists, angers survivors, and lets the Elaris ghost finish the whole rebuilding chapter', async ({ page }, info) => {
  test.setTimeout(240000);
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error' && /shader error|VALIDATE_STATUS/i.test(message.text())) errors.push(message.text()); });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  page.setDefaultTimeout(20000);
  await openApp(page, '', 45000); await waitForDebugHandles(page);
  const fixture = createInitialState(731); fixture.onboarding = createOpeningChapter(fixture.seed, true);
  fixture.raiders = []; fixture.wildCreatures = []; fixture.gameBalance.defense.roamersPerArea = 0;
  fixture.gameBalance.hands.damageByTarget.creature = 100;
  fixture.inventory.fiber = 30; fixture.inventory['iron-ore'] = 3;
  fixture.player.x = Math.round(75.6 * 16); fixture.player.y = Math.round(77.3 * 16);
  await page.evaluate(fixture => {
    const scene = (globalThis as any).__game.scene.getScene('world'); Object.assign(scene.state, fixture);
    scene.gridMovement.lastSafe = null; scene.onCriticalChanged();
  }, fixture);
  const banner = page.getByTestId('quest-complete-banner'); if (await banner.isVisible()) await banner.click();
  const action = page.locator('[data-action-button]');
  await expect(action).toHaveText('Talk to Mara'); await action.click();
  const dialogue = page.getByRole('dialog', { name: 'Conversation with Mara', exact: true });
  await expect(dialogue.getByRole('button', { name: /Goodbye/i }).first()).toBeVisible();
  await expect(dialogue.getByRole('button', { name: /attack|kill|fight/i })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(dialogue).toBeHidden();
  await position(page, 75.6, 78.4);
  await page.evaluate(async () => {
    const path = '/src/three/firstPersonView.ts'; const view = (await import(/* @vite-ignore */ path)).firstPersonView;
    view.setRequested('first-person'); await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  });
  const mara = await page.evaluate(async () => {
    const path = '/src/simulation/npcPresence.ts';
    const { livingNpcsInRoom } = await import(/* @vite-ignore */ path);
    const debug = globalThis as any;
    const state = debug.__game.scene.getScene('world').state;
    const npc = livingNpcsInRoom(state).find((npc: { id: string }) => npc.id === 'mara-smith');
    const viewPath = '/src/three/firstPersonView.ts';
    const { firstPersonView } = await import(/* @vite-ignore */ viewPath);
    firstPersonView.look.yawDegrees = Math.atan2(state.player.x - npc.x, state.player.y - npc.y) * 180 / Math.PI;
    firstPersonView.look.pitchDegrees = -25;
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    return debug.__renderer3d.projectToClient(npc.x, npc.y, .8);
  });
  expect(mara).not.toBeNull();
  if (info.project.use.hasTouch) await page.touchscreen.tap(mara.x, mara.y);
  else await page.mouse.click(mara.x, mara.y);
  await expect.poll(() => page.evaluate(() => (globalThis as any).__game.scene.getScene('world').tapLock)).toEqual({ kind: 'npc', id: 'mara-smith' });
  for (let i = 0; i < 3; i++) {
    await expect(action).toHaveText('Attack Mara');
    await page.waitForFunction(() => { const s = (globalThis as any).__game.scene.getScene('world').state; return s.tick >= s.actionCooldownUntilTick; });
    await act(page);
    if (i === 0) await page.waitForFunction((maxHp) => {
      const state = (globalThis as any).__game.scene.getScene('world').state;
      return state.npcConsequences.lives['mara-smith']?.hostile && state.player.hp < maxHp;
    }, fixture.player.hp);
  }
  await expect.poll(async () => (await readSavedState(page) as unknown as GameState)?.npcConsequences?.deaths['mara-smith']?.weapon).toBe('hands');
  await page.waitForFunction(() => !(globalThis as any).__renderer3d.areaPreparing);
  expect(await page.evaluate(() => !!(globalThis as any).__renderer3d.worldRoot.getObjectByName('interior-ghost:mara-smith'))).toBe(false);

  const bram = hotspotTile('0,0', 'tavern', 'bram-service');
  await position(page, bram.x, bram.y); await expect(action).toHaveText('Talk to Bram'); await act(page);
  await expect(page.getByRole('dialog', { name: 'Conversation with Bram', exact: true })).toContainText('Mara had a place at this table');
  await page.screenshot({ path: info.outputPath('survivor-remembers.png') }); await page.keyboard.press('Escape');
  await releaseSaveWriter(page); await reloadApp(page, 45000); await waitForDebugHandles(page);
  expect((await readSavedState(page) as unknown as GameState).npcConsequences.deaths['mara-smith']).toBeDefined();

  // The existing fall is the trigger; the death remains the one produced by real controls above.
  await page.evaluate(() => {
    const scene = (globalThis as any).__game.scene.getScene('world');
    scene.state.player.level = 8; scene.state.restoration.fallenAtTick = scene.state.tick;
    scene.state.completedQuestIds.push('level-5'); scene.state.claimedQuestRewardIds.push('level-5');
    scene.state.player.x = Math.round(75.6 * 16); scene.state.player.y = Math.round(77.3 * 16);
    scene.gridMovement.lastSafe = null; scene.onCriticalChanged();
  });
  await expect(action).toHaveText('Mara’s ghost');
  await page.waitForFunction(() => !!(globalThis as any).__renderer3d.worldRoot.getObjectByName('interior-ghost:mara-smith'), undefined, { timeout: 45000 });
  await expect.poll(() => page.evaluate(() => (globalThis as any).__renderer3d.getSnapshot().townRooms.some((room: any) => room.ghostNpcIds.includes('mara-smith') && !room.npcIds.includes('mara-smith')))).toBe(true);
  await position(page, 75.2, 78.8);
  await page.evaluate(async () => {
    const path = '/src/three/firstPersonView.ts'; const view = (await import(/* @vite-ignore */ path)).firstPersonView;
    view.look.yawDegrees = 0; view.look.pitchDegrees = -8;
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  });
  await page.screenshot({ path: info.outputPath('mara-haunts-forge.png') });
  await position(page, 75.6, 77.3); await expect(action).toHaveText('Mara’s ghost');
  await action.click(); await expect(dialogue).toHaveAttribute('data-node-id', 'mara-unmet');
  await expect(dialogue).toContainText('unfinished business remains');
  await expect(dialogue.getByRole('button')).toHaveCount(2);
  await dialogue.getByRole('button', { name: /I’ll help you rebuild the forge/ }).click();
  await expect.poll(async () => (await readSavedState(page) as unknown as GameState).restoration.maraStage).toBe('tools');
  await page.keyboard.press('Escape');
  await position(page, 76.5, 80.5); await expect(action).toHaveText('Recover tool roll'); await action.click();
  await expect.poll(async () => (await readSavedState(page) as unknown as GameState).restoration.maraStage).toBe('fittings');
  expect(await readStory(page, 'Recover tool roll')).toContain('her ghost in the old forge');
  await position(page, 75.6, 77.3); await expect(action).toHaveText('Mara’s ghost'); await action.click();
  await dialogue.getByRole('button', { name: /Forge replacement fittings/ }).click();
  await expect.poll(async () => (await readSavedState(page) as unknown as GameState).restoration.maraStage).toBe('rebuild');
  await page.keyboard.press('Escape');
  await position(page, 76.5, 80.5); await expect(action).toHaveText('Lay: Haul out the ash'); await action.click();
  await expect.poll(async () => (await readSavedState(page) as unknown as GameState).restoration.maraStage).toBe('hearth');
  await readStory(page, 'Lay: Haul out the ash');
  // The chapter laid the first stage; the rest of the town finishes the forge.
  await page.evaluate(() => { const scene = (globalThis as any).__game.scene.getScene('world'); scene.state.civic.lays.weaponsmith = 4; scene.onCriticalChanged(); });
  await expect(action).toHaveText('Install fittings'); await action.click();
  await expect.poll(async () => (await readSavedState(page) as unknown as GameState).restoration.maraStage).toBe('returned');
  expect(await readStory(page, 'Install fittings')).toContain('She remains a ghost');
  await position(page, 75.6, 77.3);
  await expect(action).toHaveText('Mara’s ghost'); await action.click();
  await expect(dialogue.getByRole('button')).toHaveCount(1); await expect(dialogue).toContainText('smithing stays closed');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Menu', exact: true }).click();
  await openMenuTab(page, 'Rebuild Elaris');
  const guide = page.locator('[aria-label="Rebuilding Elaris"]');
  await guide.getByRole('button', { name: 'Mara', exact: true }).click();
  await expect(guide).toContainText('her story is complete');
  await expect(guide).toContainText('smithing stays closed');
  await page.screenshot({ path: info.outputPath('ghost-chapter-complete.png') });
  await releaseSaveWriter(page); await reloadApp(page, 45000); await waitForDebugHandles(page);
  await expect(action).toHaveText('Mara’s ghost');
  expect((await readSavedState(page) as unknown as GameState).npcConsequences.seenGhosts).toContain('mara-smith');
  const saved = await readSavedState(page) as unknown as GameState;
  expect(saved.restoration.maraStage).toBe('returned');
  expect(saved.inventory.fiber).toBe(0); expect(saved.inventory['iron-ore']).toBe(0); expect(saved.inventory.cornerstone).toBe(3);
  expect(errors).toEqual([]);
});
