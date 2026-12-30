import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { CIVIC_BUILDINGS, CORE_CIVIC_BUILDINGS, civicBuildingTotalLays } from '../../src/content/civicBuild';
import { PROTECTION_CHAPTERS } from '../../src/content/elarisProtections';
import { RESIDENT_CHAPTERS } from '../../src/content/residentRestoration';
import { MARA_STAGES } from '../../src/content/restoration';
import { TOWN_BUILDINGS } from '../../src/content/townBuildings';
import { townBuildingStatusLabel } from '../../src/simulation/elarisFall';
import { npcTownInterior } from '../../src/simulation/npcPresence';
import { createInitialState, type GameState } from '../../src/simulation/state';
import { StagedProject, townLookSignature } from '../../src/three/townLook';
import { completeCivic } from './civicHelpers';

function fallen(): GameState {
  const state = createInitialState(415);
  state.player.level = 8; state.restoration.fallenAtTick = 0;
  return state;
}
/** The signs, keepers and rooms the world draws for every town building. */
const drawn = (state: GameState): string => JSON.stringify(TOWN_BUILDINGS.map((building) =>
  [townBuildingStatusLabel(state, building), npcTownInterior(state, building)]));

describe('what makes the world rebuild an area', () => {
  it('ignores every quest step that changes nothing you can see', () => {
    const state = fallen();
    for (const building of CORE_CIVIC_BUILDINGS) completeCivic(state, building.id);
    const signature = townLookSignature(state), picture = drawn(state);
    const unchanged = (): void => {
      expect(townLookSignature(state)).toBe(signature);
      expect(drawn(state)).toBe(picture);
    };
    for (const chapter of RESIDENT_CHAPTERS) for (let step = 0; step <= chapter.steps.length; step++) {
      state.restoration.residents[chapter.id].step = step; unchanged();
    }
    for (const chapter of PROTECTION_CHAPTERS) for (let step = 0; step <= chapter.steps.length; step++) {
      state.restoration.protections[chapter.id].step = step; unchanged();
    }
    for (const stage of MARA_STAGES.filter((stage) => stage !== 'returned')) { state.restoration.maraStage = stage; unchanged(); }
  });

  it('does not rebuild a second time when the save records the fall', () => {
    const state = createInitialState(415);
    const standing = townLookSignature(state);
    state.player.level = 8;
    const ruined = townLookSignature(state);
    expect(ruined).not.toBe(standing);
    state.restoration.fallenAtTick = 1234;
    expect(townLookSignature(state)).toBe(ruined);
  });

  it('notices Mara lighting her forge and a keeper dying', () => {
    const state = fallen();
    completeCivic(state, 'weaponsmith');
    state.restoration.maraStage = 'hearth';
    const cold = townLookSignature(state);
    state.restoration.maraStage = 'returned';
    const lit = townLookSignature(state);
    expect(lit).not.toBe(cold);
    state.npcConsequences.deaths['mara-smith'] = {} as never;
    expect(townLookSignature(state)).not.toBe(lit);
  });

  it.each(CIVIC_BUILDINGS.map((building) => [building.id, building] as const))('rebuilds for %s only as it starts and finishes', (id, building) => {
    const state = fallen(), seen: string[] = [];
    for (let lays = 0; lays <= civicBuildingTotalLays(building); lays++) {
      state.civic.lays[id] = lays;
      seen.push(townLookSignature(state));
    }
    const [ruin, ...rest] = seen, complete = rest.pop()!;
    expect(new Set(rest).size).toBe(1);
    // A district building has no ruin: its outline is already there before the first lay.
    expect(rest[0] === ruin).toBe(!!building.district);
    expect(complete).not.toBe(rest[0]);
  });
});

describe('a project that redraws itself', () => {
  it('swaps its parts once per stage and frees the old ones a frame later', () => {
    const state = fallen(), root = new THREE.Group(), freed: string[] = [];
    let draws = 0;
    const project = new StagedProject(root, state, (now) => now.civic.lays['globe-key'], (parent, now) => {
      draws++;
      const part = new THREE.Group(); part.name = `stage-${now.civic.lays['globe-key']}`; parent.add(part);
    });
    const frame = (): void => project.update(state, (object) => freed.push(object.name));
    const shown = (): string[] => root.children.map((child) => child.name);
    frame(); frame();
    expect([draws, shown(), freed]).toEqual([1, ['stage-0'], []]);
    state.civic.lays['globe-key'] = 1;
    frame();
    expect([draws, shown(), freed]).toEqual([2, ['stage-1'], []]);
    frame(); frame();
    expect([draws, shown(), freed]).toEqual([2, ['stage-1'], ['stage-0']]);
    // Leaving the area straight after a change must not leak the last look.
    state.civic.lays['globe-key'] = 2;
    frame();
    project.release((object) => freed.push(object.name));
    expect(freed).toEqual(['stage-0', 'stage-1']);
  });
});
