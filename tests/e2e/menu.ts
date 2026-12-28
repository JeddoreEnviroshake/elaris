import { reloadApp } from './app';
import { expect, type Locator, type Page } from '@playwright/test';
import { releaseSaveWriter } from './save';

/**
 * Admin lives in the Menu header. It opens on Give; most specs want Character
 * (this character's values) or Balance (published values), which shows one
 * sidebar category at a time — pass `category` to pick it.
 */
export async function openAdmin(
  page: Page,
  tab: 'Give' | 'Character' | 'Balance' = 'Character',
  category?: 'Stats & levels' | 'Spells & magic' | 'Tools & combat' | 'The Hollow' | 'Gear' | 'Creatures' | 'Danger & raids' | 'World' | 'Blueprint finds' | 'Camera',
): Promise<void> {
  const admin = page.getByRole('button', { name: 'Admin', exact: true });
  if (!(await admin.isVisible())) await page.getByRole('button', { name: 'Menu', exact: true }).click();
  await admin.click();
  const dialog = page.getByRole('dialog', { name: 'Admin stat editor' });
  await dialog.getByRole('tab', { name: tab, exact: true }).click();
  if (category) await adminCategory(page, category);
}

/** Pick a Balance sidebar category. */
export async function adminCategory(page: Page, category: string): Promise<void> {
  await page.getByRole('navigation', { name: 'Balance categories' }).getByRole('button', { name: category, exact: true }).click();
}

/**
 * Shared navigation for the gameplay menu. Structures live on the Build tab,
 * and blueprints are no longer bought anywhere — they are earned. Specs that
 * need a recipe available seed it through `grantBlueprints` rather than
 * clicking an Unlock button that no longer exists.
 */

/**
 * The sidebar holds six groups; pages inside a group are sub-tabs that only
 * show while their group is open. Maps a page's tab name to its group.
 */
const MENU_GROUP_OF: Record<string, string> = {
  Items: 'Bag', Equipment: 'Bag', Stats: 'Bag',
  Craft: 'Make', Build: 'Make', Blueprints: 'Make',
  Quests: 'Journal', 'Rebuild Elaris': 'Journal', Codex: 'Journal', Shelter: 'Journal', 'Supply Run': 'Journal', Garden: 'Journal', Goals: 'Journal',
  Spells: 'Magic', Runes: 'Magic',
  Creatures: 'Companions', Paddock: 'Companions',
};

/**
 * Open the Menu if needed, open the page's group, then the page itself.
 * Works for group names (Bag, Make, Magic, Journal, Companions, Settings)
 * and page names (Craft, Quests, Stats...). Returns the selected tab.
 */
export async function openMenuTab(page: Page, tab: string): Promise<Locator> {
  const menu = page.getByRole('dialog', { name: 'Game menu', exact: true });
  if (!(await menu.isVisible())) await page.getByRole('button', { name: 'Menu', exact: true }).click();
  const tabButton = menu.getByRole('tab', { name: tab, exact: true });
  const group = MENU_GROUP_OF[tab];
  if (group && !(await tabButton.isVisible())) await menu.getByRole('tab', { name: group, exact: true }).click();
  await tabButton.click();
  return tabButton;
}

/**
 * Open a homestead tab's walkthrough and return its fold. It sits below the
 * tab's quests, unfolded while its lesson runs; `lesson: 'over'` expects it
 * folded away and opens it the way a player would.
 */
export async function openTabGuide(
  page: Page, tab: 'Shelter' | 'Supply Run' | 'Garden', lesson: 'running' | 'over' = 'running',
): Promise<Locator> {
  // Build Mode hides the Menu button; its Choose Parts button opens the Menu.
  const chooseParts = page.getByRole('button', { name: 'Choose Parts', exact: true });
  if (await chooseParts.isVisible()) await chooseParts.click();
  await openMenuTab(page, tab);
  const guide = page.getByRole('tabpanel', { name: tab, exact: true }).locator('[data-tab-guide]');
  if (lesson === 'over') {
    await expect(guide).not.toHaveAttribute('open');
    await guide.locator('> summary').click();
  }
  await expect(guide).toHaveAttribute('open');
  return guide;
}

/** The structure palette in the Build tab. */
export function buildPalette(page: Page): Locator {
  return page.getByRole('tabpanel', { name: 'Build', exact: true });
}

/** Open Build and return its structure palette. */
export async function openBuildPalette(page: Page): Promise<Locator> {
  const chooseParts = page.getByRole('button', { name: 'Choose Parts', exact: true });
  if (await chooseParts.isVisible()) await chooseParts.click();
  else await openMenuTab(page, 'Build');
  return buildPalette(page);
}

/** A blueprint's square tile, matched on the name that starts its aria-label. */
export function blueprintTile(page: Page, displayName: string): Locator {
  return page.getByRole('button', { name: new RegExp(`^${displayName.replace(/[()]/g, '\\$&')},`) });
}

/**
 * Teach the character one or more blueprints by patching the saved snapshot.
 *
 * There is no purchase UI to drive any more, and the in-game routes (level
 * gates, quests, field finds) are all far too slow to sit in front of a spec.
 * The live save controller can flush pre-patch state over the edit on its way
 * out, so the patch is re-applied until a reloaded game actually comes up
 * knowing them.
 */
export async function grantBlueprints(page: Page, ...ids: string[]): Promise<void> {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    await releaseSaveWriter(page);
    const known = await page.evaluate(async (wanted) => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open(document.documentElement.dataset.worldDatabase ?? 'elaris:default', 1);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      return new Promise<string[]>((resolve, reject) => {
        const transaction = db.transaction('snapshots', 'readwrite');
        const store = transaction.objectStore('snapshots');
        const request = store.get('current');
        let next: string[] = [];
        request.onsuccess = () => {
          const save = request.result as { state: { unlockedItemIds: string[] } };
          next = [...new Set([...save.state.unlockedItemIds, ...wanted])].sort();
          save.state.unlockedItemIds = next;
          store.put(save, 'current');
        };
        request.onerror = () => reject(request.error);
        transaction.oncomplete = () => { db.close(); resolve(next); };
        transaction.onerror = () => reject(transaction.error);
      });
    }, ids);
    await reloadApp(page);
    if (ids.every((id) => known.includes(id))) {
      const settled = await page.evaluate(async () => {
        const db = await new Promise<IDBDatabase>((resolve, reject) => {
          const request = indexedDB.open(document.documentElement.dataset.worldDatabase ?? 'elaris:default', 1);
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
        });
        return new Promise<string[]>((resolve, reject) => {
          const transaction = db.transaction('snapshots', 'readonly');
          const request = transaction.objectStore('snapshots').get('current');
          request.onsuccess = () => {
            resolve((request.result as { state: { unlockedItemIds: string[] } }).state.unlockedItemIds);
          };
          request.onerror = () => reject(request.error);
          transaction.oncomplete = () => db.close();
        });
      });
      if (ids.every((id) => settled.includes(id))) return;
    }
  }
  throw new Error(`blueprints never survived a reload: ${ids.join(', ')}`);
}
