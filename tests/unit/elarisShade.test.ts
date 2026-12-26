import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { CIVIC_BUILDINGS, civicBuildingTotalLays } from '../../src/content/civicBuild';
import { townBuildingsInArea } from '../../src/content/townBuildings';
import { TILE_SIZE } from '../../src/config/platform';
import { createInitialState } from '../../src/simulation/state';
import { syncElarisShade } from '../../src/three/elarisShade';
import { STREET_SETS } from '../../src/three/shopModels';
import { STREET_SHADE } from '../../src/three/streetShade';
import { MARKET_SHADE } from '../../src/three/marketShade';
import { WEAPONSMITH_SHADE } from '../../src/three/weaponsmithShade';
import { woodlandSurfaceTexture } from '../../src/three/woodlandSurface';
import { ContactShadows } from '../../src/three/sceneFinish';
import { createGroveTree } from '../../src/three/groveTree';
import { releaseArt } from '../../src/three/quaterniusArt';

describe('Elaris woodland finish', () => {
  it('follows the six Blender lots, their own district and legacy player plots', () => {
    for (const set of ['homes', 'stalls'] as const) {
      expect(STREET_SHADE[set].map(({ x, z }) => ({ x, z }))).toEqual(STREET_SETS[set].lots);
      for (const { whole, ruin } of STREET_SHADE[set]) {
        expect(whole).toMatch(/^[0-9a-f]{144}$/);
        expect(ruin).toMatch(/^[0-9a-f]{144}$/);
      }
    }
    const state = createInitialState(42);
    state.resourceNodes = [];
    const texture = woodlandSurfaceTexture('0,0'), data = texture.image.data as Uint8Array;
    const sample = (x: number, z: number) => data[(2*z*320+2*x)*4+1]!;
    const base = sample(90.5, 89);
    const paint = () => syncElarisShade(texture, state, '');
    paint();
    const stall = sample(90.5, 89), cart = sample(95.5, 89), home = sample(82, 103);
    expect(stall).toBeGreaterThan(base);
    state.restoration.fallenAtTick = 1;
    paint();
    const broken = sample(90.5, 89), fallenHome = sample(82, 103);
    expect(broken).not.toBe(stall);
    expect(fallenHome).not.toBe(home);
    const total = civicBuildingTotalLays(CIVIC_BUILDINGS.find(b => b.id === 'market')!);
    state.civic.lays.market = total - 1;
    paint();
    expect(sample(90.5, 89)).toBe(broken);
    state.civic.lays.market = total;
    paint();
    expect(sample(90.5, 89)).toBe(stall);
    expect(sample(82, 103)).toBe(fallenHome);
    state.buildings.push({ id:'old', definitionId:'wood-floor', tileX:90, tileY:89 });
    paint();
    expect(sample(90.5, 89)).toBe(base);
    expect(sample(95.5, 89)).toBe(cart);
    const version = texture.version;
    paint();
    expect(texture.version).toBe(version);
    state.buildings.pop();
    paint();
    expect(sample(90.5, 89)).toBe(stall);
    texture.dispose();
  });

  it('clears overlapping shade on harvest and restores it on regrowth without changing roads', () => {
    const state = createInitialState(42), shadows = new ContactShadows();
    const texture = woodlandSurfaceTexture('0,0'), data = texture.image.data as Uint8Array;
    const paint = () => syncElarisShade(texture, state, shadows.syncResources(state.resourceNodes));
    const road = data.filter((_, i) => i % 4 === 0);
    const tree = { ...state.resourceNodes.find(n => n.kind === 'tree')!, x: 40*TILE_SIZE, y: 75*TILE_SIZE, hp: 2 };
    const rock = { ...tree, id: 'scree', kind: 'stone' as const, x: 41*TILE_SIZE };
    state.resourceNodes = [tree, rock];
    const sample = (x: number) => data[(150 * 320 + x * 2) * 4 + 1]!;
    paint();
    const version = texture.version, full = sample(40);
    expect(full).toBeGreaterThan(160);
    tree.hp = 1;
    paint();
    expect(texture.version).toBe(version);
    tree.hp = 0;
    paint();
    expect(sample(40)).toBeLessThan(full);
    expect(sample(41)).toBeGreaterThan(140);
    rock.hp = 0;
    paint();
    expect(sample(41)).toBe(0);
    tree.hp = 2;
    paint();
    expect(sample(40)).toBe(full);
    expect(data.filter((_, i) => i % 4 === 0)).toEqual(road);
    texture.dispose();
    shadows.mesh.geometry.dispose(); (shadows.mesh.material as THREE.Material).dispose(); shadows.mesh.dispose();
  });

  it('grounds the Market tables on the entrance side and clears them throughout reconstruction', () => {
    const state = createInitialState(42);
    state.resourceNodes = [];
    const texture = woodlandSurfaceTexture('0,0'), data = texture.image.data as Uint8Array;
    const { width, height, whole, ruin } = MARKET_SHADE;
    expect(whole.length).toBe(width * height);
    expect(ruin.length).toBe(width * height);
    const sample = () => {
      syncElarisShade(texture, state, '');
      // Centre of a half-tile sample, at the front edge of the bread table.
      return data[(183 * 320 + 158) * 4 + 1]!;
    };
    const intact = sample();
    state.restoration.fallenAtTick = 1;
    const fallen = sample();
    expect(intact).toBeGreaterThan(fallen);
    expect(fallen).toBe(parseInt(ruin[3 * width + 5]!, 16) * 17);
    const total = civicBuildingTotalLays(CIVIC_BUILDINGS.find(b => b.id === 'market')!);
    state.civic.lays.market = total - 1;
    expect(sample()).toBe(fallen);
    state.civic.lays.market = total;
    expect(sample()).toBe(intact);
    texture.dispose();
  });

  it('returns the forge shadow only when its own civic rebuild completes', () => {
    const state = createInitialState(42);
    state.resourceNodes = [];
    const texture = woodlandSurfaceTexture('0,0'), data = texture.image.data as Uint8Array;
    const f = townBuildingsInArea('0,0').find(b => b.id === 'weaponsmith')!.footprint;
    const { width, height, whole, ruin } = WEAPONSMITH_SHADE;
    expect(whole.length).toBe(width * height);
    expect(ruin.length).toBe(width * height);
    // At the foot of the rack on the south wall. A north-facing mask
    // or an unbroken foundation here gives the wrong shade.
    const rack = () => data[(159 * 320 + 155) * 4 + 1]!;
    const sample = () => {
      syncElarisShade(texture, state, '');
      return data[((2*f.tileY + f.tilesHigh)*320 + 2*(f.tileX + f.tilesWide) + 1)*4 + 1]!;
    };
    const intact = sample();
    expect(rack()).toBe(parseInt(whole[3 * width + 16]!, 16) * 17);
    state.restoration.fallenAtTick = 1;
    const ruined = sample();
    expect(rack()).toBe(parseInt(ruin[3 * width + 16]!, 16) * 17);
    expect(ruined).toBeLessThan(intact);
    const total = civicBuildingTotalLays(CIVIC_BUILDINGS.find(b => b.id === 'weaponsmith')!);
    state.civic.lays.weaponsmith = total - 1;
    expect(sample()).toBe(ruined);
    state.civic.lays.weaponsmith = total;
    expect(sample()).toBe(intact);
    texture.dispose();
  });

  it('keeps the layered crown and trunk in two draws below the previous triangle count', () => {
    for (const variant of [0, .34, .78]) {
      const tree = createGroveTree(variant);
      expect(tree.children).toHaveLength(2);
      let triangles = 0;
      for (const child of tree.children) {
        const geometry = (child as THREE.Mesh).geometry;
        triangles += geometry.getAttribute('position').count / 3;
        expect(Number.isFinite(geometry.boundingSphere!.radius)).toBe(true);
      }
      expect(triangles).toBeLessThan(6200);
      releaseArt(tree);
    }
  });
});
