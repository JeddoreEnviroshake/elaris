import { describe, expect, it } from 'vitest';
import { describeArea, enterWorldArea } from '../../src/simulation/areas';
import { createInitialState } from '../../src/simulation/state';
import { createGridMovementState, stepMovement } from '../../src/simulation/commands';
import { terrainAt, terrainAtWithBuildings, terrainCapabilities } from '../../src/simulation/landscape';
import { wildernessBluffs, wildernessGroundBlocked, wildernessPlatforms } from '../../src/content/wildernessLandforms';
import { geographyHeight, isWildernessArea } from '../../src/content/worldGeography';
import { roadsForArea } from '../../src/content/roads';
import { migrateToCurrent } from '../../src/persistence/migrations';
import { storageBoxContents } from '../../src/simulation/storageBox';
import { TerrainRelief } from '../../src/three/terrainRelief';

describe('worldwide wilderness geography', () => {
  it('provides rolling country, varied water and climbable bluffs across seeds and regions', () => {
    for (const seed of [42, 731, 1234, 0xffffffff]) {
      let cliffRegions = 0, cliffs = 0, wet = 0, samples = 0, highlands = 0;
      for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) {
        const area = describeArea(seed, x, y); if (!isWildernessArea(area)) continue;
        const bluffs = wildernessBluffs(seed, area); if (bluffs.length) cliffRegions++;
        cliffs += bluffs.length; highlands += bluffs.filter(b => b.tiers * b.rise >= 6000).length;
        expect(wildernessPlatforms(seed, area)).toEqual(wildernessPlatforms(seed, { ...area }));
        for (let z = 4; z < 160; z += 8) for (let px = 4; px < 160; px += 8) {
          samples++; if (terrainCapabilities(terrainAt(seed, area, px, z)).boatable) wet++;
          expect(Number.isFinite(geographyHeight(seed, x * 160 + px, y * 160 + z))).toBe(true);
        }
      }
      expect(cliffRegions, `cliff regions, seed ${seed}`).toBeGreaterThan(20);
      expect(cliffs).toBeGreaterThan(24); expect(highlands).toBeGreaterThan(0);
      expect(wet / samples).toBeGreaterThan(.025); expect(wet / samples).toBeLessThan(.4);
    }
  }, 30_000); // Seconds locally; the shared CI runner exceeded the 5 s default.

  it('matches terrain through every horizontal and vertical seam and leaves the walking trails clear', () => {
    for (const seed of [42, 731, 1234]) for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) {
      const area = describeArea(seed, x, y);
      for (let t = 0; t < 160; t += 5) {
        if (x < 3) expect(terrainAt(seed, area, 160, t), `east ${area.key} ${t}`).toBe(terrainAt(seed, describeArea(seed, x + 1, y), 0, t));
        if (y < 3) expect(terrainAt(seed, area, t, 160), `south ${area.key} ${t}`).toBe(terrainAt(seed, describeArea(seed, x, y + 1), t, 0));
      }
      if (!isWildernessArea(area)) continue;
      for (const road of roadsForArea(area.key).segments) {
        const length = Math.hypot(road.end.x - road.start.x, road.end.y - road.start.y);
        for (let step = 1; step < length; step++) {
          const px = road.start.x + (road.end.x - road.start.x) * step / length, z = road.start.y + (road.end.y - road.start.y) * step / length;
          expect(terrainCapabilities(terrainAt(seed, area, Math.floor(px), Math.floor(z))).walkable, `road ${area.key} ${px},${z}`).toBe(true);
          expect(wildernessGroundBlocked(seed, area, px, z)).toBe(false);
        }
      }
    }
  });

  it('lets a player climb the unchanged non-highland bluffs without spells or jumping', () => {
    const seed = 731, themes = new Set<string>();
    for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) {
      const area = describeArea(seed, x, y), bluff = wildernessBluffs(seed, area)[0];
      if (!bluff || bluff.formation || themes.has(area.theme)) continue;
      const state = createInitialState(seed); enterWorldArea(state, x, y);
      state.resourceNodes = []; state.wildCreatures = []; state.raiders = [];
      state.gameBalance.outlands.sitesPerArea = 0; state.gameBalance.defense.roamersPerArea = 0;
      state.player.x = (bluff.x + 15) * 16; state.player.y = (bluff.y + bluff.h + bluff.rise / 550 + 1) * 16;
      const movement = createGridMovementState(); let steps = 0;
      const topY = bluff.y + (bluff.tiers === 3 ? 11 : 8);
      while (state.player.y > topY * 16 && steps++ < 1500) stepMovement(state, { x: 0, y: -1, continuous: true, slow: false }, 1000 / 60, movement);
      expect(state.player.y, `${area.theme} ${area.key}`).toBeLessThanOrEqual(topY * 16);
      for (let i = 0; i < 10; i++) stepMovement(state, { x: 0, y: 0, continuous: true, slow: false }, 1000 / 60, movement);
      expect(state.player.elevation).toBe(bluff.rise * bluff.tiers); themes.add(area.theme);
    }
    expect([...themes].sort()).toEqual(['forest', 'marsh', 'meadow', 'thicket']);
  });

  it('carries hills continuously across wilderness borders without moving saved property or restocking objects', () => {
    const state = createInitialState(731); enterWorldArea(state, 1, 1);
    const relief = new TerrainRelief(); relief.rebuild(state);
    const edge = Array.from({ length: 30 }, (_, i) => relief.heightAt(160 + i, 120));
    const neighbor = createInitialState(731); neighbor.currentArea = describeArea(731, 2, 1); relief.rebuild(neighbor);
    edge.forEach((height, i) => expect(relief.heightAt(i, 120)).toBe(height)); relief.dispose();

    enterWorldArea(state, 0, 1);
    let spot: { x: number; y: number } | null = null;
    for (let z = 4; z < 156 && !spot; z++) for (let px = 4; px < 156; px++) {
      if (terrainAt(731, state.currentArea, px, z) === 'deep-water') { spot = { x: px, y: z }; break; }
    }
    expect(spot).not.toBeNull();
    state.buildings = [{ id: 'legacy-home', definitionId: 'field-cache', tileX: spot!.x, tileY: spot!.y, storage: { ...state.inventory, wood: 17 } }];
    storageBoxContents(state.buildings[0]!); state.silverfall = { surveyed: true, shortcutOpen: true }; state.coins = 207;
    const node = state.resourceNodes[0]!; node.x = (spot!.x + .5) * 16; node.y = (spot!.y + .5) * 16; node.hp = 0; node.respawnAtTick = 12345;
    const ids = state.resourceNodes.map(n => n.id), buildings = structuredClone(state.buildings), restoration = structuredClone(state.restoration);
    const save = migrateToCurrent({ meta: { saveVersion: 112, contentVersion: 84, worldGenVersion: 15, appVersion: 'test', savedAt: 1 }, state }).save;
    expect(save.state.buildings).toEqual(buildings); expect(save.state.restoration).toEqual(restoration);
    expect(save.state.silverfall).toEqual({ surveyed: true, shortcutOpen: true }); expect(save.state.coins).toBe(207);
    expect(save.state.resourceNodes.map(n => n.id)).toEqual(ids);
    expect(save.state.resourceNodes.find(n => n.id === node.id)).toMatchObject({ hp: 0, respawnAtTick: 12345 });
    expect(terrainAtWithBuildings(731, save.state.currentArea, save.state.buildings, spot!.x, spot!.y)).toBe('ground');
  });
});
