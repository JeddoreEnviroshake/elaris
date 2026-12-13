import * as THREE from 'three';
import { dressFrame, type FramePanel } from './timberFrame';
import { worldLight } from './pointLightPool';
import { Sculpt, type Point } from './characterSculpt';
import { ELARIS_WEST_ENTRANCE } from '../content/townDefences';
import { DOORWAY_HALF_WIDTH } from '../content/interiors';
import { DOOR_HEIGHT } from '../simulation/wallStacking';

const TIMBER = 0x443529, CUT_WOOD = 0x8c6e45, STONE = 0x777b6c, COPPER = 0x8a6944, BRASS = 0xc7ab6b;
function box(s: Sculpt, at: Point, size: Point, color: number, rotation: Point = [0, 0, 0]): void {
  s.add(new THREE.BoxGeometry(...size), color, at, [1, 1, 1], rotation);
}

/** A bright threshold and an open-sided cover over the existing public bench. */
export function buildMaraForgeEntrance(parent: THREE.Group, doorX: number, frontZ: number,
  benchX: number, benchZ: number, lit: boolean): THREE.Material[] {
  const root = new THREE.Group();
  root.name = 'forge.threshold-and-workbench-canopy';
  parent.add(root);
  const stone = new Sculpt('compact'), timber = new Sculpt('compact'), copper = new Sculpt('compact');
  for (const side of [-1, 1]) {
    const x = doorX + side * (DOORWAY_HALF_WIDTH + .115);
    for (let course = 0; course < 6; course++) {
      box(stone, [x, .16 + course * .33, frontZ + .075], [.22, .32, .26], course % 2 ? 0x9b9580 : 0xaaa18a);
    }
    box(copper, [x, 1.63, frontZ + .216], [.09, .27, .04], lit ? BRASS : COPPER);
  }
  box(stone, [doorX, DOOR_HEIGHT + .115, frontZ + .095], [1.94, .23, .28], 0xa39a81);
  for (let row = 0; row < 3; row++) {
    for (const side of [-1, 1]) {
      box(stone, [doorX + side * .43, .014, frontZ + .22 + row * .57], [.83, .044, .55],
        (row + side) % 2 ? 0xa59b82 : 0x8a8772);
    }
  }
  // Wall brackets leave the entire walking side of the bench free of posts.
  for (const x of [benchX - .91, benchX + .76]) {
    box(timber, [x, 1.97, frontZ + .28], [.11, .12, .61], TIMBER, [-.55, 0, 0]);
    box(timber, [x, 2.25, frontZ + .50], [.11, .12, 1.18], TIMBER, [.14, 0, 0]);
  }
  const reach = benchZ - frontZ + .66;
  box(copper, [benchX - .08, 2.36, frontZ + reach / 2], [2.18, .09, reach], 0x7f5c45, [.14, 0, 0]);
  for (const x of [benchX - .8, benchX - .32, benchX + .16, benchX + .64]) {
    box(copper, [x, 2.42, frontZ + reach / 2], [.035, .045, reach], COPPER, [.14, 0, 0]);
  }
  return [stone.finish(root, 'forge.doorway-stone'), timber.finish(root, 'forge.canopy-brackets'),
    copper.finish(root, 'forge.copper-canopy')].map(mesh => mesh.material as THREE.Material);
}

/** A single merged surface per material, with all piers outside the saved gate. */
export function buildWoodlandGate(parent: THREE.Group): void {
  const gate = new THREE.Group(); gate.name = 'entrance.warden-gate';
  gate.position.set(ELARIS_WEST_ENTRANCE.x + .2, 0, (ELARIS_WEST_ENTRANCE.top + ELARIS_WEST_ENTRANCE.bottom) / 2);
  gate.rotation.y = -Math.PI / 2; parent.add(gate);
  const masonry = new Sculpt(), wood = new Sculpt(), roof = new Sculpt(), glow = new Sculpt();
  for (const side of [-1, 1]) {
    const x = side * 2.3;
    for (let row = 0; row < 4; row++) for (let half = 0; half < 2; half++) {
      box(masonry, [x + (half - .5) * .37, .12 + row * .24, 0], [.35, .23, .78 - row * .055],
        [0x6f776c, 0x8b907b, 0x7d826d][(row + half) % 3]!);
    }
    box(masonry, [x, 1.02, 0], [.86, .15, .85], 0x9b9d86);
    box(wood, [x, 2.28, 0], [.32, 2.5, .38], TIMBER);
    for (const y of [1.22, 2.86, 3.3]) box(wood, [x, y, 0], [.39, .12, .45], CUT_WOOD);
    const brace = side * 1.55;
    wood.tube([[x, 2.35, .02], [x - side * .2, 2.95, .02], [brace, 3.38, .02]], [.10, .12, .10], TIMBER, 8, 6);
    // Lanterns hang below the brackets; warm glass shares a single emissive mesh.
    wood.tube([[x, 2.95, .06], [x, 3.0, .52], [x, 2.77, .62]], [.035, .033, .025], BRASS, 6, 6);
    box(wood, [x, 2.43, .62], [.33, .07, .33], TIMBER);
    roof.add(new THREE.ConeGeometry(.27, .22, 4), COPPER, [x, 2.88, .62], [1, 1, 1], [0, Math.PI / 4, 0]);
    for (const dx of [-.13, .13]) for (const dz of [-.13, .13]) box(wood, [x + dx, 2.64, .62 + dz], [.025, .4, .025], BRASS);
    box(glow, [x, 2.64, .62], [.23, .33, .23], 0xffd68b);
    const light = worldLight(0xffc984, .8, 3, 2);
    light.position.set(x, 2.65, .75); gate.add(light);
  }
  box(wood, [0, 3.48, 0], [5.5, .28, .46], TIMBER);
  box(wood, [0, 3.60, .26], [5.7, .08, .07], CUT_WOOD);
  const shape = new THREE.Shape();
  shape.moveTo(-2.95, 3.62); shape.lineTo(0, 4.45); shape.lineTo(2.95, 3.62);
  shape.lineTo(2.95, 3.83); shape.lineTo(0, 4.68); shape.lineTo(-2.95, 3.83); shape.closePath();
  roof.add(new THREE.ExtrudeGeometry(shape, { depth: .9, bevelEnabled: true, bevelSize: .035, bevelThickness: .025, bevelSegments: 1, steps: 1 }),
    COPPER, [0, 0, -.45]);
  for (const side of [-1, 1]) for (let i = 0; i < 8; i++) {
    const x = side * (.22 + i * .35), y = 4.63 - Math.abs(x) * .284;
    box(roof, [x, y, 0], [.028, .026, 1.0], 0xa28e5f, [0, 0, -side * .277]);
  }
  roof.ellipsoid([0, 4.57, 0], [.13, .16, .50], BRASS);
  wood.leaf([-.22, 3.77, .5], [.14, 4.25, .5], .18, 0x9eb176, .02);
  wood.tube([[-.18, 3.81, .53], [.08, 4.15, .54]], [.012, .006], BRASS, 5, 5);
  masonry.finish(gate, 'gate.weathered-masonry');
  wood.finish(gate, 'gate.carved-timber'); roof.finish(gate, 'gate.patinated-canopy', .57);
  glow.finish(gate, 'gate.lantern-glass', .4, 0xffb450).castShadow = false;
  const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 128;
  const context = canvas.getContext('2d')!;
  context.fillStyle = '#243e35'; context.fillRect(0, 0, 512, 128);
  context.strokeStyle = '#bea46b'; context.lineWidth = 3; context.strokeRect(9, 9, 494, 110);
  context.fillStyle = '#eee1b4'; context.textAlign = 'center'; context.textBaseline = 'middle';
  context.font = 'bold 67px Georgia'; context.fillText('E L A R I S', 256, 68);
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  const sign = new THREE.Mesh(new THREE.BoxGeometry(2.7, .64, .08), new THREE.MeshStandardMaterial({ map, roughness: .85 }));
  sign.name = 'gate.elaris-plaque'; sign.position.set(0, 3.23, .29); gate.add(sign);
}

/** Forge silhouette and craft details stay on the original building shell. */
export function buildForgeCraft(parent: THREE.Group, depth: number, ruined: boolean, frame?: { panels: readonly FramePanel[]; width: number }): THREE.Material[] {
  const root = new THREE.Group(); root.name = 'forge.authored-craft'; parent.add(root);
  const stone = new Sculpt(), wood = new Sculpt(), metal = new Sculpt();
  if (!ruined) {
    if (frame) dressFrame(wood, frame.panels, frame.width, depth);
    // Taller ashlar chimney, inset flue and a projecting crown.
    for (let row = 0; row < 10; row++) {
      const y = 2.5 + row * .32;
      box(stone, [1.9, y, -.75], [.76, .31, .76], row >= 8 ? 0x4f4640 : row % 3 === 0 ? 0x9f8670 : 0x716358);
      for (const side of [-1, 1]) box(stone, [1.9 + side * .195, y, -.354], [.37, .285, .055],
        (row + side) % 2 ? 0x8b8770 : 0x767c6b);
    }
    box(stone, [1.9, 5.69, -.75], [1.04, .18, 1.04], 0xaaa38a);
    box(wood, [1.9, 5.79, -.75], [.64, .025, .64], 0x1d2724);
    for (const x of [1.49, 2.31]) for (const z of [-1.16, -.34]) box(stone, [x, 5.89, z], [.14, .27, .14], STONE);
    box(stone, [1.9, 6.06, -.75], [1.10, .16, 1.10], 0x94937e);
    // A copper hood identifies the working fire from both camera heights.
    metal.loft([[1.17, .65, .32], [1.29, .65, .32], [1.92, .23, .22], [2.39, .20, .20]],
      p => p.x < 0 ? 0x7b5b3c : 0xa37949, [-2.03, 0, depth / 2 + .10], 'y', 4);
    box(metal, [-2.03, 1.19, depth / 2 + .42], [1.36, .1, .09], BRASS);
  }
  // Firebrick surround, with a quiet soot band and fuel tucked against the wall.
  for (const side of [-1, 1]) for (let row = 0; row < 4; row++) box(stone,
    [-2.03 + side * .52, .17 + row * .23, depth / 2 + .12], [.2, .22, .35], row % 2 ? 0x8a8067 : 0x6b6c59);
  box(stone, [-2.03, .08, depth / 2 + .25], [1.28, .14, .7], 0x5c6259);
  for (let row = 0; row < 3; row++) for (let log = 0; log < 3 - row; log++) {
    const x = 2.1 + (log - (2 - row) / 2) * .25, y = .12 + row * .22;
    wood.add(new THREE.CylinderGeometry(.12, .14, .65, 7), TIMBER, [x, y, depth / 2 + .13], [1, 1, 1], [Math.PI / 2, 0, log]);
    wood.add(new THREE.CircleGeometry(.105, 7), CUT_WOOD, [x, y, depth / 2 + .46]);
  }
  // Riveted plates and iron tools hang on the facade, clear of its doorway.
  for (const x of [-2.37, -1.69]) {
    box(metal, [x, 1.38, depth / 2 + .34], [.04, .04, .025], BRASS);
  }
  stone.finish(root, 'forge.ashlar-and-firebrick'); wood.finish(root, 'forge.fuel-and-flue');
  if (!ruined) metal.finish(root, 'forge.copper-and-iron', .55);
  const materials: THREE.Material[] = [];
  root.traverse(child => { if (child instanceof THREE.Mesh) materials.push(child.material as THREE.Material); });
  return materials;
}
