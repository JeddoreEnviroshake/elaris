import { expect, test, type Page } from '@playwright/test';

async function walkTo(page: Page, key: string, axis: 'X' | 'Z', target: number, direction: 'above' | 'below'): Promise<void> {
  await page.keyboard.down(key);
  try {
    await page.waitForFunction(({ axis, target, direction }) => {
      const root = document.querySelector<HTMLElement>('.movement-lab')!;
      const value = Number(root.dataset[`lab${axis}`]);
      return direction === 'above' ? value >= target : value <= target;
    }, { axis, target, direction }, { timeout: 8000, polling: 'raf' });
  } finally { await page.keyboard.up(key); }
}

test('courtyard is reachable without a save and all four elevation routes work with real controls', async ({ page }, info) => {
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
  await page.goto('/?localBalance=1');
  await page.getByRole('button', { name: 'Try the movement courtyard' }).click();
  const lab = page.getByRole('region', { name: 'Movement courtyard' });
  await expect(lab).toBeVisible();
  await expect(lab).toHaveAttribute('data-lab-height', '0.000');
  await page.screenshot({ path: `tmp/movement-lab-start-${info.project.name}.png` });
  await page.getByRole('button', { name: 'View: overhead (V)' }).click();
  const climbHeights = page.evaluate(async () => {
    const root = document.querySelector<HTMLElement>('.movement-lab')!;
    const heights: number[] = [];
    while (Number(root.dataset.labZ) > 10) {
      heights.push(Number(root.dataset.labViewHeight));
      await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    }
    return heights;
  });
  await walkTo(page, 'w', 'Z', 10, 'below');
  const heights = await climbHeights;
  expect(heights.length).toBeGreaterThan(10);
  expect(Math.max(...heights.slice(1).map((y, i) => y - heights[i]!))).toBeLessThan(.24);
  await expect(lab).toHaveAttribute('data-lab-surface', 'terrace');
  await walkTo(page, 'd', 'X', 12.1, 'above');
  await page.keyboard.press('Space');
  await walkTo(page, 'd', 'X', 15.3, 'above');
  await expect(lab).toHaveAttribute('data-lab-surface', 'bridge-end');
  await expect(lab).toHaveAttribute('data-lab-completed', /jump/);
  await walkTo(page, 'd', 'X', 19, 'above');
  await page.getByRole('button', { name: 'Levitate · L', exact: true }).click();
  await expect.poll(async () => Number(await lab.getAttribute('data-lab-height'))).toBeGreaterThan(4.65);
  await walkTo(page, 'd', 'X', 22.3, 'above');
  await page.keyboard.press('l');
  await expect(lab).toHaveAttribute('data-lab-surface', 'levitation-ledge');
  await expect(lab).toHaveAttribute('data-lab-height', '4.500');
  await page.screenshot({ path: `tmp/movement-lab-ledge-${info.project.name}.png` });
  await page.getByRole('button', { name: 'Reset (R)', exact: true }).click();
  await walkTo(page, 'd', 'X', 11.5, 'above');
  await walkTo(page, 'w', 'Z', 9.6, 'below');
  await expect(lab).toHaveAttribute('data-lab-height', '0.000');
  await expect(lab).toHaveAttribute('data-lab-completed', /underpass/);
  await expect(page.locator('[data-lab-status]')).toContainText('4/4 explored');
  await page.getByRole('button', { name: 'View: first person (V)' }).click();
  await page.screenshot({ path: `tmp/movement-lab-underpass-${info.project.name}.png` });
  await page.getByRole('button', { name: 'World menu', exact: true }).click();
  await expect(page.getByRole('main', { name: 'World menu' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('touch pad, jump button, levitation and camera work on the phone layout', async ({ page, isMobile }, info) => {
  test.skip(!isMobile, 'Touch interaction uses the mobile project');
  await page.goto('/?movementLab=1');
  const lab = page.getByRole('region', { name: 'Movement courtyard' }); await expect(lab).toBeVisible();
  await page.getByRole('button', { name: 'Jump · Space', exact: true }).tap();
  await expect.poll(async () => Number(await lab.getAttribute('data-lab-height'))).toBeGreaterThan(.15);
  await expect(lab).toHaveAttribute('data-lab-grounded', 'true');
  const arrow = await page.locator('[data-dpad-arrow="up"]').boundingBox();
  await page.touchscreen.tap(arrow!.x + arrow!.width / 2, arrow!.y + arrow!.height / 2);
  await expect.poll(async () => Number(await lab.getAttribute('data-lab-z'))).toBeLessThan(19.6);
  await page.getByRole('button', { name: 'Levitate · L', exact: true }).tap();
  await expect.poll(async () => Number(await lab.getAttribute('data-lab-height'))).toBeGreaterThan(1.6);
  await page.getByRole('button', { name: 'View: overhead (V)' }).tap();
  await expect(page.locator('.lab-crosshair')).toBeVisible();
  await page.screenshot({ path: `tmp/movement-lab-phone-controls-${info.project.name}.png` });
  await page.getByRole('button', { name: 'Levitate · L', exact: true }).tap();
  await expect(lab).toHaveAttribute('data-lab-grounded', 'true');
});
