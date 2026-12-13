import { describe, expect, it } from 'vitest';
import { describeArea, enterWorldArea } from '../../src/simulation/areas';
import { hasRegionalHighlands, regionalHighlandPlan, regionalHighlandPlatforms, regionalHighlandClimb } from '../../src/content/regionalHighlands';
import { wildernessBluffs, wildernessGroundBlocked, wildernessPlatforms } from '../../src/content/wildernessLandforms';
import { isRoadPosition } from '../../src/content/roads';
import { geographyWaterDistance } from '../../src/content/worldGeography';
import { createInitialState } from '../../src/simulation/state';
import { createGridMovementState, stepMovement } from '../../src/simulation/commands';
import { silverfallCapGeometry } from '../../src/three/silverfallLandscapeGeometry';
import { platformTopAt } from '../../src/content/templeElevation';
import { migrateToCurrent } from '../../src/persistence/migrations';
import { storageBoxContents } from '../../src/simulation/storageBox';

describe('regional natural highlands', () => {
  it('fits varied regional compositions on dry ground, clear of roads, across seeds', () => {
    const families = new Set<string>(), turns = new Set<number>(), mirrors = new Set<boolean>(), sizes = new Set<string>();
    for (const seed of [0, 42, 731, 1234, 0xffffffff]) for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) {
      const area = describeArea(seed, x, y); if (!hasRegionalHighlands(area)) continue;
      const plan = regionalHighlandPlan(seed, area);
      expect(plan.plots.length, `${seed} ${area.key}`).toBeGreaterThan(0);
      expect(plan).toEqual(regionalHighlandPlan(seed, { ...area })); families.add(plan.family);
      expect(wildernessBluffs(seed, area).filter(b => !b.landmark).map(b => b.formation)).toEqual(plan.plots.map(p => p.formation));
      for (const p of plan.plots) {
        turns.add(p.variant.turn); mirrors.add(p.variant.mirror); sizes.add(`${p.w.toFixed(2)}:${p.h.toFixed(2)}:${p.variant.heightScale.toFixed(3)}`);
        for (let py = p.y - 1; py <= p.y + p.h + 1; py += 2) for (let px = p.x - 1; px <= p.x + p.w + 1; px += 2) {
          expect(isRoadPosition(area.key, px, py, 1), area.key).toBe(false);
          expect(geographyWaterDistance(seed, area.x * 160 + px, area.y * 160 + py)).toBeGreaterThan(0);
        }
      }
    }
    expect(families.size).toBe(4); expect(turns.size).toBe(4); expect(mirrors.size).toBe(2); expect(sizes.size).toBeGreaterThan(25);
  });

  it('walks every transformed route to its resting summit without jumping or spells', () => {
    for (const seed of [0, 731]) for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) {
      const area = describeArea(seed, x, y); if (!hasRegionalHighlands(area)) continue;
      for (const plot of regionalHighlandPlan(seed, area).plots) {
        const state = createInitialState(seed); state.currentArea = area;
        state.buildings = []; state.resourceNodes = []; state.wildCreatures = []; state.raiders = [];
        state.gameBalance.outlands.sitesPerArea = 0; state.gameBalance.defense.roamersPerArea = 0;
        const points = regionalHighlandClimb(plot), start = points[0]!;
        state.player.x = Math.round(start.x * 16); state.player.y = Math.round(start.y * 16);
        const movement = createGridMovementState();
        for (const p of points.slice(1)) {
          let ticks = 0;
          while (Math.hypot(state.player.x / 16 - p.x, state.player.y / 16 - p.y) > .14 && ticks++ < 800) {
            const dx = p.x * 16 - state.player.x, dy = p.y * 16 - state.player.y, d = Math.hypot(dx, dy);
            stepMovement(state, { x: dx / d, y: dy / d, continuous: true, slow: true }, 1000 / 60, movement);
          }
          expect(ticks, `${seed} ${area.key} ${plot.id} -> ${p.x.toFixed(2)},${p.y.toFixed(2)} from ${state.player.x / 16},${state.player.y / 16}`).toBeLessThan(800);
        }
        expect(state.player.elevation ?? 0, `${area.key} ${plot.id}`).toBeGreaterThan(points.at(-1)!.height - 180);
      }
    }
  });

  it('keeps mirrored/rotated facets finite, upward facing and aligned to footing', () => {
    for (const area of [describeArea(731, -3, 0), ...Array.from({ length: 7 }, (_, x) => describeArea(731, x - 3, 1))]) {
      if (!hasRegionalHighlands(area)) continue;
      for (const plot of regionalHighlandPlan(731, area).plots) for (const p of regionalHighlandPlatforms(plot).filter((_, i) => i % 17 === 0)) {
        expect(p.surfacePlane!.every(Number.isFinite)).toBe(true);
        const mesh = silverfallCapGeometry(p);
        expect(mesh.getAttribute('normal').getY(0)).toBeGreaterThan(0);
        p.outline!.forEach((v, i) => expect(mesh.getAttribute('position').getY(i)).toBeCloseTo(platformTopAt(p, v.x, v.y) / 1000 + .012, 5));
        mesh.dispose();
      }
    }
    expect(hasRegionalHighlands(describeArea(731, 0, -1))).toBe(false);
    expect(hasRegionalHighlands(describeArea(731, 0, -3))).toBe(false);
    for (const x of [-3, 3]) for (const y of [-3, 3]) expect(hasRegionalHighlands(describeArea(731, x, y))).toBe(false);
  });

  it('adopts existing regional builds and salvage, preserving Ironwatch and non-highland snapshots', () => {
    const state = createInitialState(731); enterWorldArea(state, -3, 0);
    const p = regionalHighlandPlan(731, state.currentArea).plots[0]!;
    const x = Math.floor(p.x + p.w / 2), y = Math.floor(p.y + p.h / 2);
    state.buildings = [{ id: 'old-home', definitionId: 'field-cache', tileX: x, tileY: y, storage: { ...state.inventory, wood: 21 } }];
    storageBoxContents(state.buildings[0]!);
    state.groundDrops = [{ id: 'old-salvage', resource: 'stone', amount: 6, x: (x + 4) * 16, y: y * 16, expiresAtTick: null }];
    const node = state.resourceNodes[0]!; node.x = (x + .5) * 16; node.y = (y + .5) * 16; node.hp = 0; node.respawnAtTick = 45321;
    state.visitedAreas['0,-3'] = { ...structuredClone(state.visitedAreas['0,0']!), ...describeArea(731, 0, -3) };
    const ironwatch = structuredClone(state.visitedAreas['0,-3']), elaris = structuredClone(state.visitedAreas['0,0']);
    const buildings = structuredClone(state.buildings), drops = structuredClone(state.groundDrops), restoration = structuredClone(state.restoration);
    const result = migrateToCurrent({ meta: { saveVersion: 125, contentVersion: 95, worldGenVersion: 20, appVersion: 'test', savedAt: 1 }, state }).save;
    expect(result.state.buildings).toEqual(buildings); expect(result.state.groundDrops).toEqual(drops);
    expect(result.state.restoration).toEqual(restoration); expect(result.state.visitedAreas['0,-3']).toEqual(ironwatch);
    expect(result.state.visitedAreas['0,0']).toEqual(elaris);
    expect(wildernessGroundBlocked(731, result.state.currentArea, x + .5, y + .5)).toBe(false);
    expect(result.state.resourceNodes.find(n => n.id === node.id)).toMatchObject({ hp: 0, respawnAtTick: 45321 });
    expect(wildernessPlatforms(731, result.state.currentArea).length).toBeGreaterThan(100);
  });
});
