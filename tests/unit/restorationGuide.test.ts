import { describe, expect, it } from 'vitest';
import { createInitialState } from '../../src/simulation/state';
import { performRestorationAction } from '../../src/simulation/restoration';
import { RestorationGuide } from '../../src/ui/restorationGuide';
import type { InventoryPanel } from '../../src/ui/inventoryPanel';

describe('resident rebuilding journal', () => {
  it('selects the nearby chapter and refuses a stale repair click after its step changes', () => {
    const state = createInitialState(415); state.player.level = 8; state.restoration.fallenAtTick = 0;
    state.restoration.residents.tavi.step = 4; state.player.x = 79.5 * 16; state.player.y = 85.5 * 16;
    state.inventory.fiber = 30; state.inventory.cornerstone = 1;
    let panel: HTMLElement | null = null;
    const guide = new RestorationGuide(state, action => performRestorationAction(state, action));
    guide.attachToMenu({ registerTab: (_id: string, _title: string, element: HTMLElement) => { panel = element; } } as unknown as InventoryPanel);
    guide.refresh();
    const root = panel as unknown as HTMLElement;
    expect(root.querySelector('[aria-pressed="true"]')?.textContent).toBe('Tavi');
    const button = Array.from(root.querySelectorAll('button')).find(button => button.textContent === 'Lay a piece of the market')!;
    button.click(); button.click();
    expect(state.restoration.residents.tavi.step).toBe(5);
    expect(state.inventory.fiber).toBe(0); expect(state.inventory.cornerstone).toBe(0);
    expect(state.civic.lays.market).toBe(1);
    expect(root.textContent).toContain('hang Tavi’s brass scale');
    guide.destroy();
  });
});
