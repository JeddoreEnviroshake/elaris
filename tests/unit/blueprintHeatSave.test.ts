import { describe, expect, it } from 'vitest';
import { CONTENT_VERSION, SAVE_SCHEMA_VERSION, WORLD_GEN_VERSION } from '../../src/config/versions';
import { migrateToCurrent } from '../../src/persistence/migrations';
import { blueprintWaveBonus } from '../../src/simulation/blueprintHeat';
import { storageBoxContents } from '../../src/simulation/storageBox';
import { createInitialState, type BuildingState, type GameState } from '../../src/simulation/state';

const portable = (state: GameState) => ({
  meta: { saveVersion: SAVE_SCHEMA_VERSION, contentVersion: CONTENT_VERSION, worldGenVersion: WORLD_GEN_VERSION, appVersion: 'test', savedAt: 1 },
  state: JSON.parse(JSON.stringify(state)),
});
const bed = (): BuildingState => ({ id: 'bed-1', definitionId: 'bed', tileX: 40, tileY: 40, rotated: false } as BuildingState);

describe('raid blueprint heat and saving', () => {
  it('reads containers without giving other buildings storage lists, so the world still saves', () => {
    const state = createInitialState(612);
    state.buildings.push(bed());
    blueprintWaveBonus(state);
    expect(state.buildings.at(-1)).toEqual(bed());
    expect(() => migrateToCurrent(portable(state))).not.toThrow();
  });

  it('still accepts a save whose buildings carry the old empty leftovers, but not real items', () => {
    const state = createInitialState(612);
    const leftover = bed();
    storageBoxContents(leftover); // exactly what the old raid check did to every building
    state.buildings.push(leftover);
    expect(() => migrateToCurrent(portable(state))).not.toThrow();
    (state.buildings.at(-1)!.storedEquipment as unknown[]).push({ instanceId: 'x', definitionId: 'leather-cap' });
    expect(() => migrateToCurrent(portable(state))).toThrow(/stored equipment/);
  });
});
