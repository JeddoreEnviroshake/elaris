import { describe, it, expect } from 'vitest';
import { Group } from 'three';
import { ELARIS_LOTS } from '../../src/content/elarisLots';
import { isTownFootprintTile } from '../../src/content/townBuildings';
import { districtBlocks } from '../../src/simulation/elarisLots';
import { createInitialState } from '../../src/simulation/state';
import { addDistrictArt } from '../../src/three/elarisDistrictArt';

describe('Elaris neighbourhoods', () => {
  it('reserves solid lots but yields to previously saved player homes', () => {
    const state = createInitialState(456);
    for (const {x,z} of ELARIS_LOTS) {
      expect(isTownFootprintTile(Math.floor(x), Math.floor(z))).toBe(true);
      expect(districtBlocks(state,x,z)).toBe(true);
      state.buildings = [{ id: 'floor', definitionId: 'wood-floor', tileX: Math.floor(x), tileY: Math.floor(z) }];
      expect(districtBlocks(state,x,z)).toBe(false);
      state.buildings = [];
    }
    for (let x=62; x<118; x++) for (let z=83; z<87; z++) expect(districtBlocks(state,x+.5,z+.5)).toBe(false);
  });

  it('keeps ruins and extinguishes light after the fall', () => {
    const state = createInitialState(456);
    const town = new Group();
    addDistrictArt(town,state);
    expect(town.children.map(mesh => mesh.name)).toEqual(['elaris.districts','elaris.lanterns']);
    state.player.level = 8;
    state.restoration.fallenAtTick = 0;
    const ruins = new Group();
    addDistrictArt(ruins,state);
    expect(ruins.children.map(mesh => mesh.name)).toEqual(['elaris.districts']);
  });
});
