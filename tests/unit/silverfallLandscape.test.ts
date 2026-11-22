import { describe, expect, it } from 'vitest';
import { platformContains } from '../../src/content/templeElevation';
import { SILVERFALL_PLATFORMS, silverfallLakeDistance, silverfallPlatforms } from '../../src/content/silverfall';
import { buildVerticalIndex, floorAt, stairStepBlockedAt } from '../../src/simulation/verticalMovement';
import { silverfallCapGeometry, silverfallLakeGeometry } from '../../src/three/silverfallLandscapeGeometry';
import { createInitialState } from '../../src/simulation/state';
import { enterWorldArea } from '../../src/simulation/areas';
import { terrainAt } from '../../src/simulation/landscape';
import { migrateToCurrent } from '../../src/persistence/migrations';
import { storageBoxContents } from '../../src/simulation/storageBox';

describe('natural Silverfall landforms', () => {
  it('removes the invisible square corners while keeping every stair and bridge join standable', () => {
    const index = buildVerticalIndex([], SILVERFALL_PLATFORMS), lower = SILVERFALL_PLATFORMS[0]!;
    expect(platformContains(lower, 30.25, 94.25)).toBe(false);
    expect(floorAt(index, 30.25 * 16, 94.25 * 16, 10000).top).toBeLessThan(1100);
    const feet = floorAt(index, 29.5 * 16, 94.25 * 16, 1100).top;
    expect(stairStepBlockedAt(index, 29.5 * 16, 94.25 * 16, 30.25 * 16, 94.25 * 16, feet, 320)).toBe(false);
    for (const [x, y, top] of [[62, 119, 2200], [37, 94, 4400], [46, 66, 6600], [74, 52, 6600], [104, 52, 6600]]) {
      for (const delta of [-.01, .01]) expect(floorAt(index, x! * 16 + delta, y! * 16 + delta, 10000).top).toBe(top);
    }
  });

  it('triangulates the natural caps facing up and makes one flat, bank-clipped water surface', () => {
    for (const p of SILVERFALL_PLATFORMS.filter(p => p.outline)) {
      const cap = silverfallCapGeometry(p), normals = cap.getAttribute('normal');
      expect(cap.getIndex()!.count).toBeGreaterThan(18);
      for (let i = 0; i < normals.count; i++) expect(normals.getY(i)).toBeCloseTo(1);
      cap.dispose();
    }
    const geometry = silverfallLakeGeometry();
    const water = geometry.water.getAttribute('position'), distance = geometry.water.getAttribute('bankDistance');
    expect(water.count).toBeGreaterThan(1000);
    for (let i = 0; i < water.count; i++) { expect(water.getY(i)).toBe(0); expect(distance.getX(i)).toBeLessThanOrEqual(0); }
    const bank = geometry.bank.getAttribute('bankDistance');
    for (let i = 0; i < bank.count; i++) { expect(bank.getX(i)).toBeGreaterThanOrEqual(0); expect(bank.getX(i)).toBeLessThanOrEqual(3); }
    geometry.water.dispose(); geometry.bank.dispose();
  });

  it('has sheltered coves and headlands rather than a regular ellipse', () => {
    const radii: number[] = [];
    for (let i = 0; i < 48; i++) {
      const angle = i / 48 * Math.PI * 2;
      let lo = 15, hi = 50;
      for (let step = 0; step < 20; step++) {
        const r = (lo + hi) / 2;
        if (silverfallLakeDistance(112 + Math.cos(angle) * r, 103 + Math.sin(angle) * r) < 0) lo = r; else hi = r;
      }
      radii.push((lo + hi) / 2);
    }
    expect(Math.max(...radii) - Math.min(...radii)).toBeGreaterThan(5);
    expect(silverfallLakeDistance(95.5, 69.5)).toBeLessThan(0);
  });

  it('clips a legacy plot without erasing unrelated scree slopes on the other side of the bluff', () => {
    const original = buildVerticalIndex([], silverfallPlatforms()), clipped = buildVerticalIndex([], silverfallPlatforms(['40,108']));
    expect(floorAt(clipped, 40.5 * 16, 108.5 * 16, 10000).top).toBe(0);
    for (let y = 100; y <= 114; y++) for (let x = 71; x < 77; x += .5) {
      expect(floorAt(clipped, x * 16, y * 16, 10000).top).toBe(floorAt(original, x * 16, y * 16, 10000).top);
    }
  });

  it('keeps homes on the reshaped banks dry without resetting the journal, shortcut, storage or harvested trees', () => {
    const state = createInitialState(731); enterWorldArea(state, 0, -1);
    state.silverfall = { surveyed: true, shortcutOpen: true }; state.coins = 321;
    const candidates: Array<{ x: number; y: number }> = [];
    for (let y = 80; y < 142; y++) for (let x = 75; x < 148; x++) {
      if (Math.hypot((x + .5 - 112) / 34, (y + .5 - 103) / 33) > 1.01 && silverfallLakeDistance(x + .5, y + .5) < -.15) candidates.push({ x, y });
    }
    expect(candidates.length).toBeGreaterThan(0); const spot = candidates[0]!;
    state.buildings = [{ id: 'shore-home', definitionId: 'field-cache', tileX: spot.x, tileY: spot.y, storage: { ...state.inventory, wood: 9 } }];
    storageBoxContents(state.buildings[0]!);
    const tree = state.resourceNodes.find(n => n.id.startsWith('silverfall-tree'))!; tree.hp = 0; tree.respawnAtTick = 12345;
    const before = structuredClone(state.buildings);
    const save = migrateToCurrent({ meta: { saveVersion: 111, worldGenVersion: 14, contentVersion: 83, appVersion: 'test', savedAt: 1 }, state }).save;
    expect(save.state.buildings).toEqual(before); expect(save.state.silverfall).toEqual({ surveyed: true, shortcutOpen: true });
    expect(save.state.coins).toBe(321); expect(save.state.resourceNodes.find(n => n.id === tree.id)?.hp).toBe(0);
    expect(terrainAt(731, save.state.currentArea, spot.x, spot.y)).toBe('ground');
  });
});
