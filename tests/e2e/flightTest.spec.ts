import { expect, test } from '@playwright/test';
import { openApp, waitForDebugHandles } from './app';

type Debug = { __game: { scene: { getScene(key: string): { state: { player: { elevation?: number } }; gridMovement: { flight?: { flying: boolean } } } } }; __renderer3d: { mountSpecies: string | null } };

test('the flight test lends a Quillfinch, flies by thumb and lands', async ({ page }) => {
  await openApp(page, 'render=3d&flight=1');
  await waitForDebugHandles(page);
  const read = () => page.evaluate(() => {
    const g = globalThis as unknown as Debug, scene = g.__game.scene.getScene('world');
    return { height: scene.state.player.elevation ?? 0, flying: scene.gridMovement.flight?.flying ?? false, mount: g.__renderer3d.mountSpecies };
  });
  const hold = async (name: string) => {
    const box = (await page.getByRole('button', { name }).boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
  };
  await hold('Fly up');
  await expect.poll(async () => (await read()).height, { timeout: 15_000 }).toBeGreaterThan(3000);
  await page.mouse.up();
  const { height } = await read();
  await page.waitForTimeout(400);
  expect(Math.abs((await read()).height - height)).toBeLessThan(300);
  expect(await read()).toMatchObject({ flying: true, mount: 'quillfinch' });
  await hold('Fly down and land');
  await expect.poll(async () => (await read()).flying, { timeout: 15_000 }).toBe(false);
  await page.mouse.up();
  await expect.poll(read).toEqual({ height: 0, flying: false, mount: null });
});

test('a tired bird warns, glides down by itself, rests and refuses actions meanwhile', async ({ page }) => {
  await openApp(page, 'render=3d&flight=1');
  await waitForDebugHandles(page);
  const setStamina = (stamina: number) => page.evaluate((value) => {
    (globalThis as any).__game.scene.getScene('world').gridMovement.flight.stamina = value;
  }, stamina);
  const flight = () => page.evaluate(() => {
    const { flying, exhausted } = (globalThis as any).__game.scene.getScene('world').gridMovement.flight;
    return { flying, exhausted };
  });
  const bar = page.locator('[data-flight-stamina]');
  await expect(bar).toBeHidden();
  await page.keyboard.down('Space'); await page.waitForTimeout(2_000); await page.keyboard.up('Space');
  await expect(bar).toBeVisible();
  await expect(bar).toHaveAttribute('data-flight-mood', 'normal');
  await page.keyboard.press('KeyE');
  await expect(page.getByText('Land first')).toBeVisible();
  await setStamina(425);
  await expect(page.getByText('Your Quillfinch is tiring. Land to rest it.')).toBeVisible();
  await expect(bar).toHaveAttribute('data-flight-mood', 'low');
  await setStamina(2);
  await expect(page.getByText('Your Quillfinch is spent and gliding down')).toBeVisible();
  await expect.poll(flight, { timeout: 15_000 }).toEqual({ flying: false, exhausted: true });
  // Too tired to lift off, and it says how far along it is.
  await page.keyboard.down('Space');
  await expect(page.getByText(/Your Quillfinch needs rest: \d+\/25% stamina/)).toBeVisible();
  await page.keyboard.up('Space');
  await setStamina(2_150);
  await expect(bar).toBeHidden();
  expect(await flight()).toEqual({ flying: false, exhausted: false });
});

test('lends a Mistmoth, and a new pick waits for it to land', async ({ page }) => {
  await openApp(page, 'render=3d&flight=mistmoth');
  await waitForDebugHandles(page);
  const read = () => page.evaluate(() => {
    const g = globalThis as any, { species, flying } = g.__game.scene.getScene('world').gridMovement.flight;
    return { species, flying, mount: g.__renderer3d.mountSpecies };
  });
  await page.keyboard.down('Space'); await page.waitForTimeout(1_500); await page.keyboard.up('Space');
  expect(await read()).toEqual({ species: 'mistmoth', flying: true, mount: 'mistmoth' });
  await expect(page.locator('[data-flight-stamina]')).toHaveAttribute('aria-label', /^Mistmoth stamina \d+ percent$/);
  // The Admin button's order: off, Quillfinch, Mistmoth, off.
  const picks = await page.evaluate(async () => {
    const { cycleFlightTest } = await import('/src/ui/flightTest.ts' as string);
    return [cycleFlightTest(), cycleFlightTest()];
  });
  expect(picks).toEqual([null, 'quillfinch']);
  await page.waitForTimeout(300);
  expect(await read()).toEqual({ species: 'mistmoth', flying: true, mount: 'mistmoth' });
  await page.keyboard.down('KeyQ');
  await expect.poll(read, { timeout: 15_000 }).toEqual({ species: 'quillfinch', flying: false, mount: null });
  await page.keyboard.up('KeyQ');
});

test('no flight controls without the switch', async ({ page }) => {
  await openApp(page, 'render=3d');
  await expect(page.locator('[data-flight-controls]')).toHaveCount(0);
});
