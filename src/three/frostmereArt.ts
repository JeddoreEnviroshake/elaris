import * as THREE from 'three';
import { basinPlatforms, bell, lake, lakeTerrain, peaks, span } from '../content/frostmere';
import type { TemplePlatform } from '../content/templeElevation';

type Piece = [x: number, y: number, z: number, width: number, height: number, depth: number, colour: number];

/** One opaque draw per primitive family. No unique textures, animation or shadow passes. */
export function* buildFrostmere(root: THREE.Group, empty: boolean) {
  const boxes: Piece[] = [[80, -.55, 80, 160, 1, 160, 0x819362]];
  const cones: Piece[] = [];
  const material = new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true });
  function batch(geometry: THREE.BufferGeometry, pieces: Piece[]) {
    const mesh = new THREE.InstancedMesh(geometry, material, pieces.length);
    const matrix = new THREE.Matrix4(), tint = new THREE.Color();
    pieces.forEach(([x, y, z, w, h, d, colour], i) => {
      mesh.setMatrixAt(i, matrix.makeScale(w, h, d).setPosition(x, y, z));
      mesh.setColorAt(i, tint.setHex(colour));
    });
    mesh.receiveShadow = true;
    root.add(mesh);
    return mesh;
  }
  if (empty) { batch(new THREE.BoxGeometry(), boxes); return; }

  // Run-length strips follow exactly the same water tiles that movement samples.
  for (let z = lake.y - lake.ry; z < lake.y + lake.ry; z++) {
    let x = lake.x - lake.rx;
    while (x < lake.x + lake.rx) {
      const start = x, kind = lakeTerrain(x++, z);
      while (x < lake.x + lake.rx && lakeTerrain(x, z) === kind) x++;
      if (kind !== 'ground') boxes.push([(start + x) / 2, -.055, z + .5, x - start, .1, 1,
        kind === 'deep-water' ? 0x20697a : 0x52a69e]);
    }
  }
  yield;
  function stone(p: TemplePlatform): Piece {
    return [p.x + p.w / 2, (p.top + p.bottom) / 2000, p.y + p.h / 2, p.w, (p.top - p.bottom) / 1000, p.h,
      p.id.startsWith('trail') || p.id === 'lookout' ? 0x726e63 : p.top > 2400 ? 0x756f66 : 0xbaab8c];
  }
  boxes.push(...basinPlatforms.map(stone));
  boxes.push([81, -.04, 127, 5, .04, 27, 0xc6ad80], [81, -.032, 118, 30, .04, 6, 0xdcc493]);
  // Bronze bell suspended from the lintel and ochre markers on both lips.
  boxes.push([bell.x, 8.95, bell.y, 1.3, 1.7, 1.3, 0xb47c36], [81, 8, 82, 2, .3, 2, 0xeeb149],
    [81, 7.6, 82, .45, .5, .45, 0x734625]);
  for (const x of [78.35, 83.65]) {
    for (const [z, top] of [[100.5, 1], [93.5, 2.4]] as const) {
      boxes.push([x, top + .6, z, .45, 1.2, .45, 0x625443], [x, top + 1.3, z, .55, .2, .55, 0xffbb50]);
    }
    boxes.push([x, 6, 83.1, .85, 4.5, .08, 0xb64324]);
  }
  for (let i = 0; i < 54; i++) {
    const x = 81 + (i % 2 ? 1 : -1) * (5 + (i * 17 % 31)), z = 120 + i * 7 % 37;
    const h = 6 + i % 6;
    boxes.push([x, 1.5, z, .45, 3, .45, 0x503d30]);
    cones.push([x, h * .48, z, 4, h * .7, 4, 0x224c40], [x, h * .76, z, 3.1, h * .6, 3.1, 0x336250]);
  }
  yield;
  for (const [x, z, width, h] of peaks) {
    cones.push([x, h / 2, z, width, h, width, 0x57616b], [x, h * .85, z, width * .31, h * .31, width * .31, 0xe1edef]);
  }
  boxes.push([65, 9, 45, 13, 18, 12, 0x647179], [65, 9, 51.1, 4, 18, .35, 0xa5e2e4],
    [112, 11, 42, 9, 22, 9, 0x79796e], [112, 24, 42, 6, 4, 6, 0xdfcaa1]);
  cones.push([112, 28, 42, 9, 5, 9, 0x336960], [81, 12, 82, 8, 3, 5, 0x454954]);
  batch(new THREE.BoxGeometry(), boxes);
  yield;
  batch(new THREE.ConeGeometry(.5, 1, 8), cones);
  const bridge = batch(new THREE.BoxGeometry(), span.map(stone));
  bridge.visible = false;
  return bridge;
}
