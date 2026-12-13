import { afterEach, describe, expect, it } from 'vitest';
import { createInitialState } from '../../src/simulation/state';
import { hasStartedTaming, reconcileCodexDiscoveries } from '../../src/simulation/codex';
import { migrateToCurrent, SaveValidationError } from '../../src/persistence/migrations';
import { APP_VERSION, SAVE_SCHEMA_VERSION, CONTENT_VERSION, WORLD_GEN_VERSION } from '../../src/config/versions';
import { CodexPanel } from '../../src/ui/codexPanel';
import type { InventoryPanel } from '../../src/ui/inventoryPanel';

function portable(state: ReturnType<typeof createInitialState>, version = SAVE_SCHEMA_VERSION) {
  return { meta: { saveVersion: version, appVersion: APP_VERSION, contentVersion: CONTENT_VERSION, worldGenVersion: WORLD_GEN_VERSION, savedAt: 0 }, state };
}
afterEach(() => document.body.replaceChildren());
describe('permanent discovery Codex', () => {
  it('records nearby discoveries and owned items without revealing distant creatures', () => {
    const state = createInitialState(123);
    const template = state.wildCreatures[0]!;
    state.resourceNodes = [{ ...state.resourceNodes[0]!, kind: 'plant', x: state.player.x, y: state.player.y }];
    state.wildCreatures = [{ ...template, speciesId: 'tuftle', x: state.player.x, y: state.player.y },
      { ...template, id: 'distant', speciesId: 'craghopper', x: state.player.x+1000, y: state.player.y }];
    state.inventory['scrap-iron'] = 2;
    expect(reconcileCodexDiscoveries(state)).toBe(true);
    expect(state.codex.resources).toEqual(expect.arrayContaining(['fiber', 'scrap-iron']));
    expect(state.codex.creatures).toEqual(['tuftle']);
    state.inventory['scrap-iron'] = 0; state.wildCreatures = []; state.resourceNodes = [];
    reconcileCodexDiscoveries(state);
    const loaded = migrateToCurrent(portable(state)).save.state;
    expect(loaded.codex.resources).toContain('scrap-iron');
    expect(loaded.codex.creatures).toContain('tuftle');
  });
  it('migrates historical possessions and tames, preserving the rest of the save', () => {
    const state = createInitialState(456);
    state.inventory['scrap-iron'] = 3; state.resourcesCollected.wood = 10; state.firstTamedSpeciesIds = ['craghopper'];
    const raw = portable(state,95); delete (raw.state as Partial<typeof state>).codex;
    const loaded = migrateToCurrent(raw).save.state;
    expect(loaded.codex.resources).toEqual(expect.arrayContaining(['scrap-iron','wood']));
    expect(loaded.codex.creatures).toContain('craghopper');
    expect(loaded.inventory).toEqual(state.inventory);
    expect(loaded.tick).toBe(state.tick);
  });
  it('rejects invalid and duplicate saved discovery IDs', () => {
    for (const resources of [['invented-ore'], ['wood','wood']]) {
      const raw = portable(createInitialState(123));
      (raw.state.codex.resources as string[]) = resources;
      expect(() => migrateToCurrent(raw)).toThrow(SaveValidationError);
    }
  });
  it('starts the tame display after food or a snare, rather than selection or damage', () => {
    const wild = createInitialState(123).wildCreatures[0]!;
    expect(hasStartedTaming(wild)).toBe(false);
    wild.hp = 1; expect(hasStartedTaming(wild)).toBe(false);
    wild.captureBonusBps = 100; expect(hasStartedTaming(wild)).toBe(true);
    wild.captureBonusBps = 0; wild.snareMisses = 1; expect(hasStartedTaming(wild)).toBe(true);
  });
  it('lists only discoveries, supports searching, and explains creature foods', () => {
    const state = createInitialState(123);
    state.codex = { resources: ['scrap-iron'], creatures: ['craghopper'] };
    const panel = new CodexPanel(state);
    panel.attachToMenu({registerTab: (_id: string, _title: string, content: HTMLElement) => document.body.append(content)} as unknown as InventoryPanel);
    panel.refresh();
    expect(document.querySelector('[data-codex-entry="scrap-iron"]')!.textContent).toContain('tempering');
    expect(document.querySelector('[data-codex-entry="wood"]')).toBeNull();
    document.querySelector<HTMLButtonElement>('[data-codex-filter="creatures"]')!.click();
    expect(document.querySelector('[data-codex-entry="craghopper"]')!.textContent).toContain('Favourite food: Iron Ore');
    expect(document.querySelector('[data-codex-entry="tuftle"]')).toBeNull();
    const search=document.querySelector<HTMLInputElement>('[aria-label="Search Codex"]')!;
    search.value='unknown flower'; search.dispatchEvent(new Event('input'));
    expect(document.body.textContent).toContain('No discoveries match');
    panel.destroy();
  });
});
