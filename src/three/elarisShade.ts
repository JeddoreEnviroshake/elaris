import type * as THREE from 'three';
import { TILE_SIZE, WORLD_TILES } from '../config/platform';
import { TOWN_PERIMETER_SEGMENTS } from '../content/townDefences';
import { townBuildingsInArea } from '../content/townBuildings';
import { hasElarisFallen, isElarisProtectionRebuilt, isTownBuildingStanding } from '../simulation/elarisFall';
import type { GameState } from '../simulation/state';
import { artNoise } from './visualNoise';

const lastPaint = new WeakMap<THREE.DataTexture, string>();

/** Repaint only during entity sync. Green already shades meadow, gravel and paving.
 * Keep the unmodified foundation mask in spare alpha so overlapping shadows
 * can be removed independently without rebuilding roads or allocating a map. */
export function syncElarisShade(texture: THREE.DataTexture, state: GameState, resources: string): void {
  if (state.currentArea.key !== '0,0') return;
  const buildings = townBuildingsInArea('0,0');
  const standing = buildings.map(b => isTownBuildingStanding(state, b));
  const breached = hasElarisFallen(state) && !isElarisProtectionRebuilt(state, 'walls');
  const key = resources + ':' + standing.join(',') + ':' + breached;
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
