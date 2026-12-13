import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { TownBuildingDefinition } from '../content/townBuildings';
import { DOORWAY_HALF_WIDTH, townBuildingShell } from '../content/interiors';
import type { ArtModel } from './quaterniusArt';
import { bakeMasonry } from './bakedMasonry';
import { artNoise } from './visualNoise';

/** Broken geometry replaces intact modules; nothing is vertically compressed.
 * Keep the original wall lines and doorway clear so visuals match collision. */
export function buildSettlementRuin(parent: THREE.Group, building: TownBuildingDefinition,
  modules: readonly ArtModel[], wallHeight: number): THREE.Material[] {
  const root = new THREE.Group(); root.name = 'architecture.ruins'; parent.add(root);
  const shell = townBuildingShell(building);
  const width = shell.right - shell.left, depth = shell.bottom - shell.top;
  const seed = [...`${building.id}:${building.areaKey}`].reduce((sum, c) => sum * 31 + c.charCodeAt(0) | 0, 17);
  const noise = (i: number, channel: number) => artNoise(seed, i, channel);
  const masonry = new THREE.MeshStandardMaterial({
    color: new THREE.Color(building.interiorTheme.exteriorWall).lerp(new THREE.Color(0x696156), .65), roughness: 1,
  });
  const timber = new THREE.MeshStandardMaterial({ color: 0x302820, roughness: 1 });
  const tiles = new THREE.MeshStandardMaterial({
    color: new THREE.Color(building.interiorTheme.exteriorRoof).multiplyScalar(.65), roughness: 1,
  });
  const stone = new THREE.MeshStandardMaterial({ color: 0x827c6d, roughness: 1 });
  const parts: THREE.BufferGeometry[][] = [[], [], [], []];
  const box = (kind: number, x: number, y: number, z: number, w: number, h: number, d: number,
    yaw = 0, tilt = 0) => {
    parts[kind]!.push(new THREE.BoxGeometry(w, h, d).toNonIndexed()
      .rotateZ(tilt).rotateY(yaw).translate(x, y, z));
  };
  box(0, 0, -.07, 0, width + .12, .18, depth + .12);
  let index = 0;
  for (const piece of modules) {
    if (!['entrance.wall', 'entrance.wall-window', 'entrance.wall-door', 'detail.arch-wall'].includes(piece.key)) continue;
    const i = index++;
    const span = piece.width!;
    const yaw = piece.rotation ?? 0;
    const doorway = piece.key === 'entrance.wall-door' || piece.key === 'detail.arch-wall';
    // The tall remnants alternate with deep collapse scars, with real fracture
    // edges instead of a uniformly lowered roofline or scaled-down windows.
    const profile = (left: number, right: number, height: number) => {
      const shape = new THREE.Shape(); shape.moveTo(left, 0); shape.lineTo(right, 0);
      for (let step = 4; step >= 0; step--) {
        const x = left + (right - left) * step / 4;
        shape.lineTo(x, height * (.72 + noise(i * 7 + step, 2) * .28));
      }
      shape.closePath();
      const geometry = new THREE.ExtrudeGeometry(shape, { depth: .3, bevelEnabled: false, steps: 1 });
      geometry.translate(0, 0, -.15).rotateY(yaw).translate(piece.x, 0, piece.z);
      parts[0]!.push(geometry.index ? geometry.toNonIndexed() : geometry);
      // Exposed, staggered foundation courses give the remnant thickness and
      // recognizable masonry beneath the burned plaster.
      const count = Math.max(1, Math.ceil((right - left) / .55));
      const blockWidth = (right - left) / count;
      for (let row = 0; row < 2; row++) for (let block = 0; block < count; block++) {
        const along = left + (block + .5) * blockWidth;
        box(3, piece.x + Math.cos(yaw) * along, .15 + row * .24,
          piece.z - Math.sin(yaw) * along, blockWidth - .035, .21, .34 + noise(i + block, row) * .04, yaw);
      }
    };
    if (doorway) {
      const opening = DOORWAY_HALF_WIDTH * 2;
      profile(-span / 2, -opening / 2, wallHeight * .88);
      profile(opening / 2, span / 2, wallHeight * .65);
      continue;
    }
    const height = wallHeight * (i % 4 === 0 ? .94 : i % 4 === 1 ? .28 : .4 + noise(i, 1) * .4);
    profile(-span / 2, span / 2, height);
    if (i % 3 === 0) {
      const postHeight = Math.min(wallHeight, height + .6);
      box(1, piece.x, postHeight / 2, piece.z, .15, postHeight, .18, yaw, .07);
    }
    // Debris stays close to the wall, leaving the door and central approach
    // unobstructed. Use a stable seed so revisits never rearrange the ruin.
    for (let j = 0; j < 5; j++) {
      const n = i * 5 + j;
      const along = (noise(n, 3) - .5) * span;
      const inward = .2 + noise(n, 4) * .65;
      const x = piece.x + Math.cos(yaw) * along - Math.sin(yaw) * inward;
      const z = piece.z - Math.sin(yaw) * along - Math.cos(yaw) * inward;
      const northSouth = shell.door.side === 'north' || shell.door.side === 'south';
      const doorAlong = shell.door.along - (northSouth ? shell.tilesWide : shell.tilesHigh) / 2;
      // Reserve a full route from the door to the centre, including off-centre doors.
      if (Math.abs((northSouth ? x : z) - doorAlong) < 1.2) continue;
      box(j % 3 === 0 ? 2 : 0, x, .13 + noise(n, 5) * .13, z,
        .22 + noise(n, 6) * .35, .13 + noise(n, 7) * .2, .18 + noise(n, 8) * .3,
        noise(n, 9) * Math.PI, .2 + noise(n, 10) * .5);
    }
    if (i % 4 === 0) {
      // Fallen rafters rest against surviving wall fragments.
      box(1, piece.x * .83, .4, piece.z * .83, span * .9, .14, .18, yaw + .35, .28);
    }
  }
  const materials = [masonry, timber, tiles, stone];
  parts.forEach((geometries, kind) => {
    if (!geometries.length) return;
    const geometry = mergeGeometries(geometries, false)!;
    for (const part of geometries) part.dispose();
    bakeMasonry(geometry, materials[kind]!, undefined, true);
    const mesh = new THREE.Mesh(geometry, materials[kind]);
    mesh.name = ['ruin.broken-masonry', 'ruin.charred-beams', 'ruin.roof-debris', 'ruin.exposed-stone'][kind]!;
    mesh.castShadow = true; mesh.receiveShadow = true; root.add(mesh);
  });
  return materials;
}
