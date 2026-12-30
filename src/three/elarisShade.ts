import type * as THREE from 'three';
import { TILE_SIZE, WORLD_TILES } from '../config/platform';
import { ELARIS_LOTS } from '../content/elarisLots';
import { TOWN_PERIMETER_SEGMENTS } from '../content/townDefences';
import { townBuildingsInArea } from '../content/townBuildings';
import { hasElarisFallen, isElarisProtectionRebuilt, isTownBuildingStanding } from '../simulation/elarisFall';
import { lotAvailable } from '../simulation/elarisLots';
import { ELARIS_PUBLIC_WORKBENCH_SIZE, ELARIS_PUBLIC_WORKBENCH_TILE } from '../simulation/elarisWorkbench';
import type { GameState } from '../simulation/state';
import { MARKET_SHADE } from './marketShade';
import { STREET_SETS, type StreetSetId } from './shopModels';
import { STREET_SHADE } from './streetShade';
import { artNoise } from './visualNoise';
import { WEAPONSMITH_SHADE } from './weaponsmithShade';

const lastPaint = new WeakMap<THREE.DataTexture, string>();
const buildings = townBuildingsInArea('0,0');
const unpack = (code: string) => Uint8Array.from(code, v => parseInt(v, 16) * 17);
const fronts = [MARKET_SHADE, WEAPONSMITH_SHADE].map(({ id, width, height, offset, whole, ruin }) => {
  const index = buildings.findIndex(b => b.id === id);
  const f = buildings[index]!.footprint;
  return {
    index, width, height, whole: unpack(whole), ruin: unpack(ruin),
    x: f.tileX + f.tilesWide / 2, z: f.tileY + f.tilesHigh / 2 + offset,
  };
});
const plots = (Object.keys(STREET_SETS) as StreetSetId[]).flatMap(set => {
  const index = buildings.findIndex(b => b.id === STREET_SETS[set].district);
  return STREET_SHADE[set].map(({ x, z, whole, ruin }) => ({
    lot: ELARIS_LOTS.find(l => l.x === x && l.z === z)!, index,
    whole: unpack(whole), ruin: unpack(ruin),
  }));
});

/** Repaint only during entity sync. Green already shades meadow, gravel and paving.
 * Keep the unmodified foundation mask in spare alpha so overlapping shadows
 * can be removed independently without rebuilding roads or allocating a map. */
export function syncElarisShade(texture: THREE.DataTexture, state: GameState, resources: string): void {
  if (state.currentArea.key !== '0,0') return;
  const standing = buildings.map(b => isTownBuildingStanding(state, b));
  const breached = hasElarisFallen(state) && !isElarisProtectionRebuilt(state, 'walls');
  let occupied = 0;
  if (state.buildings.length) {
    for (let i = 0; i < plots.length; i++) if (!lotAvailable(state, plots[i]!.lot)) occupied |= 1 << i;
  }
  const key = resources + ':' + standing.join(',') + ':' + breached + ':' + occupied;
  const previous = lastPaint.get(texture);
  if (previous === key) return;
  const { width } = texture.image;
  if (!(texture.image.data instanceof Uint8Array)) return;
  const data = texture.image.data;
  for (let i = 1; i < data.length; i += 4) {
    if (previous === undefined) data[i+2] = data[i]!;
    else data[i] = data[i+2]!;
  }
  const scale = width / WORLD_TILES;
  // Each Blender sample covers half a tile. At a shopfront fade out the
  // generic foundation first, or the solid rectangle hides the gaps between
  // the legs. The outermost samples meet the original mask at full strength.
  function contact(cx: number, cz: number, w: number, h: number, mask: Uint8Array, front = false): void {
    const x = cx - w/4, z = cz - h/4;
    for (let j = Math.ceil(z * scale - .5); j + .5 < (cz + h/4) * scale; j++) {
      const row = Math.floor(((j + .5) / scale - z) * 2);
      for (let i = Math.ceil(x * scale - .5); i + .5 < (cx + w/4) * scale; i++) {
        const k = (j * width + i) * 4 + 1;
        const col = Math.floor(((i + .5) / scale - x) * 2);
        const keep = front ? 1 - .35 * Math.min(2, row, col, h-1-row, w-1-col) : 1;
        data[k] = Math.max(Math.round(data[k]! * keep), mask[row * w + col]!);
      }
    }
  }
  // Rounded rectangles for buildings and rails, ellipses for trees and rocks.
  function stamp(x: number, z: number, rx: number, rz: number, strength: number,
    halfWidth = 0, halfDepth = 0, mottled = false): void {
    const endX = Math.min(width, Math.ceil((x + rx + halfWidth) * scale));
    const endZ = Math.min(width, Math.ceil((z + rz + halfDepth) * scale));
    const startX = Math.max(0, Math.floor((x - rx - halfWidth) * scale));
    for (let j = Math.max(0, Math.floor((z - rz - halfDepth) * scale)); j < endZ; j++) {
      const dz = Math.max(0, Math.abs((j + .5) / scale - z) - halfDepth) / rz;
      for (let i = startX; i < endX; i++) {
        const dx = Math.max(0, Math.abs((i + .5) / scale - x) - halfWidth) / rx;
        const light = 1 - dx * dx - dz * dz;
        if (light <= 0) continue;
        const shade = strength * light * (mottled ? .55 + .45 * artNoise(3247, i, j) : 1);
        const k = (j * width + i) * 4 + 1;
        data[k] = Math.max(data[k]!, Math.round(shade * 255));
      }
    }
  }
  buildings.forEach(({ footprint: f }, index) => {
    if (!standing[index]) return;
    stamp(f.tileX + f.tilesWide / 2 + .82, f.tileY + f.tilesHigh / 2 + .62,
      1.35, 1.25, .83, f.tilesWide / 2, f.tilesHigh / 2);
  });
  for (const f of fronts) contact(f.x, f.z, f.width, f.height, standing[f.index] ? f.whole : f.ruin, true);
  // The public bench and its short contact shadow survive the fall.
  stamp(ELARIS_PUBLIC_WORKBENCH_TILE.tileX + ELARIS_PUBLIC_WORKBENCH_SIZE.tilesWide / 2,
    ELARIS_PUBLIC_WORKBENCH_TILE.tileY + ELARIS_PUBLIC_WORKBENCH_SIZE.tilesHigh / 2,
    .43, .38, .92, .39, .18);
  plots.forEach(({ lot, index, whole, ruin }, p) => {
    if (!(occupied & (1 << p))) contact(lot.x, lot.z, 12, 12, standing[index] ? whole : ruin);
  });
  TOWN_PERIMETER_SEGMENTS.forEach(({ start, end, kind }, i) => {
    if (kind !== 'fence' || (breached && i % 3 === 0)) return;
    stamp((start.x + end.x) / 2 + .23, (start.y + end.y) / 2 + .17, .59, .58, .62,
      Math.abs(end.x - start.x) / 2, Math.abs(end.y - start.y) / 2);
  });
  for (const node of state.resourceNodes) {
    if (node.hp <= 0) continue;
    const x = node.x / TILE_SIZE, z = node.y / TILE_SIZE;
    if (node.kind === 'tree') {
      stamp(x + 1.1, z + .84, 2.75, 2.3, .95, 0, 0, true);
      stamp(x, z, 1.2, 1.05, .98);
    } else if (node.kind === 'stone' || node.kind === 'metal') {
      stamp(x + .22, z + .16, 1.12, .88, .9);
    }
  }
  texture.needsUpdate = true;
  lastPaint.set(texture, key);
}
