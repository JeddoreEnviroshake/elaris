import { expect, type Page } from '@playwright/test';
import { STORY_TOAST_MAX_CHARS } from '../../src/presentation/ruinsArrival';
import { openMenuTab } from './menu';

/** Read a story card to its end, the way a player does, and return its whole text. */
export async function readStory(page: Page, speaker: string): Promise<string> {
  const card = page.getByRole('dialog', { name: `Conversation with ${speaker}`, exact: true });
  await expect(card).toBeVisible();
  let text = '';
  for (let turn = 0; turn < 8; turn++) {
    text += `${await card.locator('[aria-live]').innerText()} `;
    const node = await card.getAttribute('data-node-id');
    const last = await card.locator('[data-choice-id="story-done"]').count() > 0;
    await card.getByRole('button').click();
    if (last) { await expect(card).toBeHidden(); return text; }
    await expect(card).not.toHaveAttribute('data-node-id', node!);
  }
  throw new Error(`${speaker} never reached its last page`);
}

/** A worksite's result: short ones flash as a toast, longer ones open a story card. */
export async function readResult(page: Page, speaker: string, result: string): Promise<void> {
  if (result.length > STORY_TOAST_MAX_CHARS) expect(await readStory(page, speaker)).toContain(result.slice(0, 30));
  else await expect(page.getByText(result, { exact: true })).toHaveCSS('opacity', '1');
}

/** One tap at a worksite does the work and never opens the Rebuild Elaris page. */
export async function workHere(page: Page, label: string): Promise<void> {
  const action = page.locator('[data-action-button]');
  await expect(action).toHaveText(label); await action.click();
  await expect(page.getByRole('dialog', { name: 'Game menu', exact: true })).toBeHidden();
}

/** A page of the journal's Rebuild Elaris tab (Town, a resident, or Defences), opened from the Menu. */
export async function openGuide(page: Page, name: string) {
  await openMenuTab(page, 'Rebuild Elaris');
  const guide = page.locator('[aria-label="Rebuilding Elaris"]');
  await guide.getByRole('button', { name, exact: true }).click();
  await expect(guide.getByRole('button', { name, exact: true })).toHaveAttribute('aria-pressed', 'true');
  return guide;
}
