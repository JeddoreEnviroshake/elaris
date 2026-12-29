import { describe, expect, it } from 'vitest';
import { cinderQuarryPlan, quarryPlatforms, quarryClimb, quarryPoint, quarryReserved } from '../../src/content/cinderpostQuarry';
import { regionalHighlandPlan } from '../../src/content/regionalHighlands';
import { geographyWaterDistance } from '../../src/content/worldGeography';
import { isRoadPosition } from '../../src/content/roads';
import { createInitialState } from '../../src/simulation/state';
import { describeArea, enterWorldArea } from '../../src/simulation/areas';
import { createGridMovementState, stepMovement } from '../../src/simulation/commands';
import { buildVerticalIndex, stairStepBlockedAt } from '../../src/simulation/verticalMovement';
import { platformContains, platformTopAt } from '../../src/content/templeElevation';
import { wildernessGroundBlocked, wildernessPlatforms } from '../../src/content/wildernessLandforms';
import { migrateToCurrent } from '../../src/persistence/migrations';
import { storageBoxContents } from '../../src/simulation/storageBox';
import { buildCinderQuarryArt } from '../../src/three/cinderpostQuarryArt';
import { clipLandformPlatforms } from '../../src/content/silverfall';

describe('Old Cinder Quarry landmark', () => {
  it('finds a dry plot and a dry approach while preserving the existing highlands and road', () => {
    const faces = new Set<string>();
    for (const seed of [731, 42, 1234, 0xffffffff, ...Array.from({ length: 32 }, (_, i) => i)]) {
      const mountains = structuredClone(regionalHighlandPlan(seed, { x: -3, y: 0, theme: 'mountain' }));
      const q = cinderQuarryPlan(seed); expect(q, `seed ${seed}`).not.toBeNull();
      expect(cinderQuarryPlan(seed)).toEqual(q); faces.add(q!.face);
      expect(regionalHighlandPlan(seed, { x: -3, y: 0, theme: 'mountain' })).toEqual(mountains);
      for (let y = q!.y; y <= q!.y + q!.h; y += 2) for (let x = q!.x; x <= q!.x + q!.w; x += 2) {
        expect(isRoadPosition('-3,0', x, y, 1)).toBe(false);
        expect(geographyWaterDistance(seed, -480 + x, y)).toBeGreaterThan(0);
        expect(mountains.plots.some(p => x >= p.x && x <= p.x + p.w && y >= p.y && y <= p.y + p.h)).toBe(false);
      }
      for (let y = Math.min(q!.entry.y, 85); y <= Math.max(q!.entry.y, 85); y++) {
        expect(geographyWaterDistance(seed, -480 + q!.entry.x, y)).toBeGreaterThan(0);
        expect(quarryReserved(q!, q!.entry.x, y)).toBe(true);
      }
    }
    expect(faces.size).toBe(2);
  }, 30_000); // Seconds locally; the shared CI runner exceeded the 5 s default.

  it('walks from the road to the lookout without jumping and keeps the cut face solid', () => {
    for (const seed of [731, 0, 42]) {
      const state = createInitialState(seed); enterWorldArea(state, -3, 0);
      state.resourceNodes = []; state.wildCreatures = []; state.raiders = []; state.buildings = [];
      const q = cinderQuarryPlan(seed)!, points = quarryClimb(q), movement = createGridMovementState();
      state.player.x = Math.round(points[0]!.x * 16); state.player.y = Math.round(points[0]!.y * 16);
      for (const p of points.slice(1)) {
        let ticks = 0;
        while (Math.hypot(state.player.x / 16 - p.x, state.player.y / 16 - p.y) > .14 && ticks++ < 1400) {
          const dx = p.x * 16 - state.player.x, dy = p.y * 16 - state.player.y, d = Math.hypot(dx, dy);
          stepMovement(state, { x: dx / d, y: dy / d, continuous: true, slow: true }, 1000 / 60, movement);
        }
        expect(ticks, `${seed} ${p.x},${p.y}`).toBeLessThan(1400);
      }
      expect(state.player.elevation).toBe(4400);
      const index = buildVerticalIndex([], wildernessPlatforms(seed, state.currentArea));
      const from = quarryPoint(q, 10, 10), to = quarryPoint(q, 10, 8.9);
      expect(stairStepBlockedAt(index, from.x * 16, from.y * 16, to.x * 16, to.y * 16, 0, 320)).toBe(true);
    }
  });

  it('preserves old construction and salvage and clips the stone and timber consistently', () => {
    const state = createInitialState(731); enterWorldArea(state, -3, 0);
    const q = cinderQuarryPlan(731)!, at = quarryPoint(q, 18, 6);
    const x = Math.floor(at.x), y = Math.floor(at.y);
    state.buildings = [{ id: 'quarry-old-box', definitionId: 'field-cache', tileX: x, tileY: y, storage: { ...state.inventory, wood: 31 } }];
    storageBoxContents(state.buildings[0]!);
    state.groundDrops = [{ id: 'quarry-salvage', resource: 'fiber', amount: 9, x: (x + 5) * 16, y: y * 16, expiresAtTick: null }];
    const before = structuredClone({ buildings: state.buildings, drops: state.groundDrops, restoration: state.restoration, coins: state.coins });
    const result = migrateToCurrent({ meta: { saveVersion: 126, contentVersion: 96, worldGenVersion: 21, appVersion: 'test', savedAt: 1 }, state }).save.state;
    expect(result.buildings).toEqual(before.buildings); expect(result.groundDrops).toEqual(before.drops);
    expect(result.restoration).toEqual(before.restoration); expect(result.coins).toBe(before.coins);
    expect(wildernessGroundBlocked(731, result.currentArea, x + .5, y + .5)).toBe(false);
    expect(wildernessGroundBlocked(731, result.currentArea, x + 5, y)).toBe(false);
    const clipped = clipLandformPlatforms(quarryPlatforms(q), result.currentArea.landClearingTiles);
    expect(clipped.some(p => platformContains(p, x + .5, y + .5))).toBe(false);
  });

  it('builds finite batched geometry, with ramp caps matching their actual footing', () => {
    const state = createInitialState(731); state.currentArea = describeArea(731, -3, 0);
    const platforms = quarryPlatforms(cinderQuarryPlan(731)!);
    for (const p of platforms) for (const v of p.outline!) expect(Number.isFinite(platformTopAt(p, v.x, v.y))).toBe(true);
    const steps = buildCinderQuarryArt(state, platforms); let next = steps.next(); while (!next.done) next = steps.next();
    const root = next.value; let meshes = 0;
    root.traverse(object => {
      const mesh = object as import('three').Mesh; if (!mesh.isMesh) return;
      meshes++; expect([...mesh.geometry.getAttribute('position').array].every(Number.isFinite)).toBe(true);
    });
    expect(meshes).toBeLessThanOrEqual(4);
    expect(root.getObjectByName('landmark.cinder-quarry.rock')).toBeDefined();
    expect(root.getObjectByName('landmark.cinder-quarry.approach')).toBeDefined();
  });
});
