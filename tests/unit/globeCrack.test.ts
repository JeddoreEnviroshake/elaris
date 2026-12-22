import { describe, expect, it } from 'vitest';
import { protectionCivicBuilding } from '../../src/content/civicBuild';
import { PROTECTION_IDS } from '../../src/content/elarisProtections';
import { NELL_PAGES, RUINS_ARRIVAL_STEPS } from '../../src/content/ruinsArrival';
import { globeCrackStage } from '../../src/presentation/globeCrack';
import { enterWorldArea } from '../../src/simulation/areas';
import { createInitialState } from '../../src/simulation/state';
import { GLOBE_CRACK_AXIS, GLOBE_CRACK_GLSL } from '../../src/three/globeCrack';
import { completeCivic } from './civicHelpers';

function fallen() {
  const state = createInitialState(415);
  state.player.level = 8;
  return state;
}

describe('the crack in the Pane', () => {
  it('is absent while Elaris stands', () => {
    expect(globeCrackStage(createInitialState(415))).toBe(0);
  });

  it('opens widest when Elaris falls and closes one stage per restored protection', () => {
    const state = fallen();
    expect(globeCrackStage(state)).toBe(4);
    completeCivic(state, protectionCivicBuilding('walls').id);
    expect(globeCrackStage(state)).toBe(3);
    completeCivic(state, protectionCivicBuilding('purifier').id);
    expect(globeCrackStage(state)).toBe(2);
    completeCivic(state, protectionCivicBuilding('shield').id);
    expect(globeCrackStage(state)).toBe(1);
  });

  it('counts protections in any order, and a recorded fall keeps the crack below level 8', () => {
    const state = createInitialState(415);
    state.restoration.fallenAtTick = 1;
    expect(globeCrackStage(state)).toBe(4);
    completeCivic(state, protectionCivicBuilding('shield').id);
    expect(globeCrackStage(state)).toBe(3);
    expect(PROTECTION_IDS).toHaveLength(3);
  });

  it('looks the same from every area, not just inside the walls', () => {
    const state = fallen();
    completeCivic(state, protectionCivicBuilding('walls').id);
    const atHome = globeCrackStage(state);
    expect(enterWorldArea(state, 2, -1)).toBe(true);
    expect(globeCrackStage(state)).toBe(atHome);
  });

  it('sits high on the glass, away from the Keeper\'s eye', () => {
    expect(GLOBE_CRACK_AXIS.y).toBeGreaterThan(.5);
    const eye = { x: .18, y: .93, z: -.32 };
    const length = Math.hypot(eye.x, eye.y, eye.z);
    const cos = (GLOBE_CRACK_AXIS.x * eye.x + GLOBE_CRACK_AXIS.y * eye.y + GLOBE_CRACK_AXIS.z * eye.z) / length;
    expect(Math.acos(cos)).toBeGreaterThan(Math.PI / 3);
    expect(GLOBE_CRACK_GLSL).toContain('vec3 globeCrackOver(vec3 n, vec3 color)');
    expect(GLOBE_CRACK_GLSL).toContain('uniform float crackStage');
  });

  it('is named in Nell\'s account and at the Ward socket', () => {
    expect(NELL_PAGES.some(page => page.includes('crack in the Pane'))).toBe(true);
    expect(RUINS_ARRIVAL_STEPS.find(step => step.id === 'ward')!.result).toContain('crack in the Pane');
  });
});
