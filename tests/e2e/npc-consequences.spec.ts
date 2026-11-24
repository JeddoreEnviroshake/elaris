import { expect, test, type Page } from '@playwright/test';
import { openApp, reloadApp, waitForDebugHandles } from './app';
import { readSavedState, releaseSaveWriter } from './save';
import { createInitialState, type GameState } from '../../src/simulation/state';
import { createOpeningChapter } from '../../src/content/onboarding';

async function position(page: Page, x: number, y: number) {
  await page.evaluate(({ x, y }) => {
    const scene = (globalThis as any).__game.scene.getScene('world');
    scene.state.player.x = Math.round(x * 16); scene.state.player.y = Math.round(y * 16);
    scene.gridMovement.lastSafe = null; scene.gridMovement.moving = false;
  }, { x, y });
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
  fixture.gameBalance.hands.damageByTarget.creature = 25;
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
  await dialogue.getByRole('button', { name: /Attack Mara.*death is permanent/ }).click();
  await expect(dialogue).toBeHidden();
  await page.evaluate(async () => {
    const path = '/src/three/firstPersonView.ts'; const view = (await import(/* @vite-ignore */ path)).firstPersonView;
    view.setRequested('first-person'); await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    view.look.yawDegrees = 0; view.look.pitchDegrees = -5;
  });
  for (let i = 0; i < 3; i++) {
    await expect(action).toHaveText('Attack Mara');
    await page.waitForFunction(() => { const s = (globalThis as any).__game.scene.getScene('world').state; return s.tick >= s.actionCooldownUntilTick; });
    await action.click();
  }
  await expect.poll(async () => (await readSavedState(page) as unknown as GameState)?.npcConsequences?.deaths['mara-smith']?.weapon).toBe('hands');
  await page.waitForFunction(() => !(globalThis as any).__renderer3d.areaPreparing);
  expect(await page.evaluate(() => !!(globalThis as any).__renderer3d.worldRoot.getObjectByName('interior-ghost:mara-smith'))).toBe(false);

  await position(page, 92.6, 89.2); await expect(action).toHaveText('Talk to Bram'); await action.click();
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
  await position(page, 76.5, 80.5); await expect(action).toHaveText('Rebuild Elaris'); await action.click();
  const guide = page.locator('[aria-label="Rebuilding Elaris"]');
  await guide.getByRole('button', { name: 'Recover Mara’s tool roll', exact: true }).click();
  await expect.poll(async () => (await readSavedState(page) as unknown as GameState).restoration.maraStage).toBe('fittings');
  await page.keyboard.press('Escape');
  await position(page, 75.6, 77.3); await expect(action).toHaveText('Mara’s ghost'); await action.click();
  await dialogue.getByRole('button', { name: /Forge replacement fittings/ }).click();
  await expect.poll(async () => (await readSavedState(page) as unknown as GameState).restoration.maraStage).toBe('rebuild');
  await page.keyboard.press('Escape');
  await position(page, 76.5, 80.5); await expect(action).toHaveText('Rebuild Elaris'); await action.click();
  await guide.getByRole('button', { name: 'Lay a piece of the forge', exact: true }).click();
  await expect.poll(async () => (await readSavedState(page) as unknown as GameState).restoration.maraStage).toBe('hearth');
  // The chapter laid the first stage; the rest of the town finishes the forge.
  await page.evaluate(() => { const scene = (globalThis as any).__game.scene.getScene('world'); scene.state.civic.lays.weaponsmith = 4; scene.onCriticalChanged(); });
  await page.keyboard.press('Escape'); await action.click();
  await guide.getByRole('button', { name: 'Install fittings and finish Mara’s story', exact: true }).click();
  await expect.poll(async () => (await readSavedState(page) as unknown as GameState).restoration.maraStage).toBe('returned');
  await expect(guide).toContainText('her story is complete');
  await expect(guide).toContainText('smithing stays closed');
  await page.screenshot({ path: info.outputPath('ghost-chapter-complete.png') });
  await page.keyboard.press('Escape'); await position(page, 75.6, 77.3);
  await expect(action).toHaveText('Mara’s ghost'); await action.click();
  await expect(dialogue.getByRole('button')).toHaveCount(1); await expect(dialogue).toContainText('smithing stays closed');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Menu', exact: true }).click();
  await page.getByRole('tab', { name: 'Rebuild Elaris', exact: true }).click();
  await expect(guide).not.toContainText('Chapter failed');
  await releaseSaveWriter(page); await reloadApp(page, 45000); await waitForDebugHandles(page);
  await expect(action).toHaveText('Mara’s ghost');
  expect((await readSavedState(page) as unknown as GameState).npcConsequences.seenGhosts).toContain('mara-smith');
  const saved = await readSavedState(page) as unknown as GameState;
  expect(saved.restoration.maraStage).toBe('returned');
  expect(saved.inventory.fiber).toBe(0); expect(saved.inventory['iron-ore']).toBe(0); expect(saved.inventory.cornerstone).toBe(3);
  expect(errors).toEqual([]);
});
