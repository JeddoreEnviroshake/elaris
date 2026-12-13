import { describe, expect, it } from 'vitest';
import { HIGHLAND_FORMATIONS, HIGHLAND_TRIAL_AREA, highlandKind } from '../../src/content/highlandFormations';
import { wildernessBluffs, wildernessPlatforms, wildernessGroundBlocked } from '../../src/content/wildernessLandforms';
import { describeArea, enterWorldArea } from '../../src/simulation/areas';
import { createInitialState } from '../../src/simulation/state';
import { createGridMovementState, stepMovement } from '../../src/simulation/commands';
import { isRoadPosition } from '../../src/content/roads';
import { geographyWaterDistance } from '../../src/content/worldGeography';
import { migrateToCurrent } from '../../src/persistence/migrations';
import { silverfallCapGeometry, silverfallCliffGeometry } from '../../src/three/silverfallLandscapeGeometry';
import { storageBoxContents } from '../../src/simulation/storageBox';
import { platformContains, platformTopAt } from '../../src/content/templeElevation';
import { SPLITBACK_CLIMB } from '../../src/content/splitbackRidge';
import { PALE_TABLE_CLIMB } from '../../src/content/paleTable';
import { EMBER_TEETH_CLIMB } from '../../src/content/emberTeeth';
import { buildVerticalIndex, floorAt, stairStepBlockedAt } from '../../src/simulation/verticalMovement';
import { clipLandformPlatforms } from '../../src/content/silverfall';

describe('Ironwatch mountain trial', () => {
  it('uses the height underfoot within a facet, blocking steep ascents and allowing descent', () => {
    const facet = { id: 'slope', x: 0, y: 0, w: 10, h: 10, bottom: 0, top: 10000,
      outline: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 0, y: 10 }], surfacePlane: [1000, 0, 0] as const };
    const index = buildVerticalIndex([], [facet]);
    expect(floorAt(index, 5 * 16, 16, 6000).top).toBe(5000);
    expect(stairStepBlockedAt(index, 5 * 16, 16, 5.5 * 16, 16, 5000, 320)).toBe(true);
    expect(stairStepBlockedAt(index, 5 * 16, 16, 5.2 * 16, 16, 5000, 320)).toBe(false);
    expect(stairStepBlockedAt(index, 5 * 16, 16, 4.5 * 16, 16, 5000, 320)).toBe(false);
    const clipped = buildVerticalIndex([], clipLandformPlatforms([facet], ['4,1']));
    expect(floorAt(clipped, 4.5 * 16, 1.5 * 16, 10000).top).toBe(0);
    expect(floorAt(clipped, 5.5 * 16, 1.5 * 16, 10000).top).toBe(5500);
  });
  it('places three distinct dry silhouettes without occupying the through roads across representative seeds', () => {
    for (const seed of [42, 731, 1234, 0xffffffff]) {
      const area = describeArea(seed, 0, -3), bluffs = wildernessBluffs(seed, area);
      expect(bluffs.map(b => b.formation), `seed ${seed}`).toEqual(HIGHLAND_FORMATIONS.map(p => p.kind));
      expect(wildernessPlatforms(seed, { ...area })).toEqual(wildernessPlatforms(seed, area));
      for (const b of bluffs) for (let y = b.y; y <= b.y + b.h + 4; y += 2) for (let x = b.x; x <= b.x + b.w; x += 2) {
        expect(isRoadPosition(area.key, x, y, 1)).toBe(false);
        expect(geographyWaterDistance(seed, x, -480 + y)).toBeGreaterThan(0);
      }
    }
  });

  it('climbs all three summit routes with ordinary walking, without magic', () => {
    for (const seed of [731, 0, 42]) {
      const area = describeArea(seed, 0, -3);
      for (const b of wildernessBluffs(seed, area)) {
        const profile = HIGHLAND_FORMATIONS.find(p => p.kind === b.formation)!;
        const state = createInitialState(seed); enterWorldArea(state, 0, -3);
        state.resourceNodes = []; state.wildCreatures = []; state.raiders = [];
        state.gameBalance.outlands.sitesPerArea = 0; state.gameBalance.defense.roamersPerArea = 0;
        state.player.x = (b.x + b.w / 2) * 16; state.player.y = (b.y + b.h + 5) * 16;
        const movement = createGridMovementState();
        const points = b.formation === 'slate-ridge' ? SPLITBACK_CLIMB : b.formation === 'limestone-mesa' ? PALE_TABLE_CLIMB : EMBER_TEETH_CLIMB;
        const scale = b.w / profile.w;
        state.player.x = (b.x + points[0].x * scale) * 16;
        state.player.y = (b.y + points[0].y * scale + 1) * 16;
        for (const point of points) {
          const target = { x: (b.x + point.x * scale) * 16, y: (b.y + point.y * scale) * 16 };
          let ticks = 0;
          while (Math.hypot(state.player.x - target.x, state.player.y - target.y) > 2 && ticks++ < 1600) {
            const dx = target.x - state.player.x, dy = target.y - state.player.y, length = Math.hypot(dx, dy);
            stepMovement(state, { x: dx / length, y: dy / length, continuous: true, slow: true }, 1000 / 60, movement);
          }
          expect(ticks, `${b.formation} trail ${point.x},${point.y} at ${state.player.x / 16},${state.player.y / 16}`).toBeLessThan(1600);
        }
        expect(state.player.elevation).toBeGreaterThanOrEqual(points.at(-1)!.height - 100);

      }
    }
  });

  it('keeps mesh caps on the collision contour and produces finite cliff geometry', () => {
    const platforms = wildernessPlatforms(731, describeArea(731, 0, -3));
    for (const p of platforms.filter(p => p.outline)) {
      expect(highlandKind(p.id)).toBeDefined();
      const cap = silverfallCapGeometry(p), cliff = silverfallCliffGeometry(p);
      expect(cap.getAttribute('position').count).toBe(p.outline!.length);
      if (p.surfacePlane) for (let i = 0; i < p.outline!.length; i++) {
        const v = p.outline![i]!;
        expect(cap.getAttribute('position').getY(i)).toBeCloseTo(platformTopAt(p, v.x, v.y) / 1000 + .012, 5);
      }
      expect([...cliff.getAttribute('position').array].every(Number.isFinite)).toBe(true);
      expect(cap.index!.count).toBeGreaterThan(0); cap.dispose(); cliff.dispose();
      if (p.bottom > 0) for (const v of p.outline!) {
        const x = v.x * .98 + (p.x + p.w / 2) * .02, y = v.y * .98 + (p.y + p.h / 2) * .02;
        expect(platforms.some(base => base.top === p.bottom && platformContains(base, x, y)), p.id).toBe(true);
      }
    }
  });

  it('finds three plots in a wider seed sample', () => {
    for (let seed = 0; seed < 100; seed++) expect(wildernessBluffs(seed, describeArea(seed, 0, -3)), `seed ${seed}`).toHaveLength(3);
  }, 30_000); // ~1.8 s locally; the shared CI runner exceeded the 5 s default.

  it('retains the mesa table and much taller crag silhouette with equivalent indexed footing', () => {
    const platforms = wildernessPlatforms(731, describeArea(731, 0, -3));
    const mesa = platforms.filter(p => highlandKind(p.id) === 'limestone-mesa');
    const crags = platforms.filter(p => highlandKind(p.id) === 'rust-crags');
    const flat = (p: typeof mesa[number]) => p.surfacePlane && Math.hypot(p.surfacePlane[0], p.surfacePlane[1]) < 100;
    expect(mesa.filter(p => flat(p) && p.top === 4400).length).toBeGreaterThan(100);
    expect(crags.filter(p => flat(p) && p.top === 8800).length).toBeLessThan(30);
    expect(Math.max(...crags.map(p => p.top))).toBe(11000);
    const indexed = buildVerticalIndex([], platforms), linear = { ...indexed }; delete linear.authoredCells;
    expect(indexed.authoredCells).toBeDefined();
    for (const b of wildernessBluffs(731, describeArea(731, 0, -3))) {
      for (let y = b.y; y < b.y + b.h; y += 4) for (let x = b.x; x < b.x + b.w; x += 4) {
        expect(floorAt(indexed, (x + .01) * 16, (y - .01) * 16, Infinity)).toEqual(floorAt(linear, (x + .01) * 16, (y - .01) * 16, Infinity));
      }
    }
  });

  it('migrates existing Ironwatch property and salvage, retaining progress and depleted node identities', () => {
    const state = createInitialState(731); enterWorldArea(state, 0, -3);
    const b = wildernessBluffs(731, state.currentArea)[0]!;
    state.buildings = [{ id: 'existing-box', definitionId: 'field-cache', tileX: b.x + 12, tileY: b.y + 10,
      storage: { ...state.inventory, wood: 17 } }];
    const node = state.resourceNodes[0]!; node.x = (b.x + 13) * 16; node.y = (b.y + 11) * 16; node.hp = 0; node.respawnAtTick = 23456;
    state.groundDrops = [{ id: 'existing-salvage', resource: 'fiber', amount: 3,
      x: (b.x + 25) * 16, y: (b.y + 12) * 16, expiresAtTick: null }];
    const drops = structuredClone(state.groundDrops);
    storageBoxContents(state.buildings[0]!);
    const buildings = structuredClone(state.buildings), restoration = structuredClone(state.restoration);
    const otherArea = describeArea(731, 1, 1); state.visitedAreas[otherArea.key] = { ...structuredClone(state.visitedAreas['0,0']!), ...otherArea };
    const untouched = structuredClone(state.visitedAreas[otherArea.key]);
    const result = migrateToCurrent({ meta: { saveVersion: 122, contentVersion: 92, worldGenVersion: 17, appVersion: 'test', savedAt: 1 }, state }).save;
    expect(result.state.currentArea.key).toBe(HIGHLAND_TRIAL_AREA);
    expect(result.state.buildings).toEqual(buildings); expect(result.state.restoration).toEqual(restoration);
    expect(result.state.groundDrops).toEqual(drops);
    expect(result.state.visitedAreas[otherArea.key]).toEqual(untouched);
    expect(wildernessGroundBlocked(731, result.state.currentArea, b.x + 12.5, b.y + 10.5)).toBe(false);
    expect(wildernessGroundBlocked(731, result.state.currentArea, b.x + 25, b.y + 12)).toBe(false);
    expect(result.state.resourceNodes.find(n => n.id === node.id)).toMatchObject({ hp: 0, respawnAtTick: 23456 });
    expect(migrateToCurrent(JSON.parse(JSON.stringify(result))).save.state).toEqual(result.state);
  });

  it('adopts natural mesa and crags from schema 124 without burying either old plot or changing possessions', () => {
    for (const kind of ['limestone-mesa', 'rust-crags']) {
      const state = createInitialState(731); enterWorldArea(state, 0, -3);
      const b = wildernessBluffs(731, state.currentArea).find(p => p.formation === kind)!;
      const x = Math.floor(b.x + b.w / 2), y = Math.floor(b.y + b.h / 2);
      state.buildings = [{ id: 'saved-box', definitionId: 'field-cache', tileX: x, tileY: y,
        storage: { ...state.inventory, wood: 23 } }];
      storageBoxContents(state.buildings[0]!);
      state.groundDrops = [{ id: 'saved-salvage', resource: 'stone', amount: 7, x: (x + 4) * 16, y: y * 16, expiresAtTick: null }];
      const before = structuredClone({ buildings: state.buildings, drops: state.groundDrops, inventory: state.inventory,
        owned: state.ownedCreatures, restoration: state.restoration });
      const result = migrateToCurrent({ meta: { saveVersion: 124, contentVersion: 94, worldGenVersion: 19, appVersion: 'test', savedAt: 1 }, state }).save.state;
      expect(result.buildings).toEqual(before.buildings); expect(result.groundDrops).toEqual(before.drops);
      expect(result.inventory).toEqual(before.inventory); expect(result.ownedCreatures).toEqual(before.owned);
      expect(result.restoration).toEqual(before.restoration);
      expect(wildernessGroundBlocked(731, result.currentArea, x + .5, y + .5)).toBe(false);
      expect(wildernessGroundBlocked(731, result.currentArea, x + 4, y)).toBe(false);
    }
  });
});
