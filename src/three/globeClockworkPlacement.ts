import * as THREE from 'three';
import { dungeonFloorAt, type DungeonDefinition } from '../content/dungeons';
import { createGear, createMusicBoxComb, createMusicBoxCylinder } from './globeClockworkArt';

/**
 * The globe's hollow base shows through underground (snow-globe-plan.md
 * Phase 5): brass gears set into the cave and vault walls, and one music-box
 * comb and drum hanging on a straight stretch of wall. Placement only; the
 * models are ChatGPT's (`globeClockworkArt.ts`). Decoration, no collision:
 * everything sits in or against the wall line.
 *
 * Budget: one instanced draw for every gear, two draws for the music box.
 */

/** At most this many gears in one interior (each is ~1.75k triangles). */
export const MAX_WALL_GEARS = 24;
/** Every Nth wall cell that faces a floor gets a gear. */
const GEAR_EVERY = 13;

type Cell = { readonly x: number; readonly z: number };

/** The floor side of a wall cell, as a unit step, or null if it faces none. */
function floorSide(dungeon: DungeonDefinition, cell: Cell): { dx: number; dz: number } | null {
  const tileX = Math.floor(cell.x), tileY = Math.floor(cell.z);
  for (const [dx, dz] of [[0, 1], [1, 0], [0, -1], [-1, 0]] as const) {
    if (dungeonFloorAt(dungeon, tileX + dx, tileY + dz)) return { dx, dz };
  }
  return null;
}

/**
 * A matrix that maps model space onto a wall face: model X runs along the
 * wall, model Y points out of the wall into the room, model Z points up.
 */
function wallBasis(target: THREE.Matrix4, dx: number, dz: number, x: number, y: number, z: number): THREE.Matrix4 {
  return target.set(
    -dz, dx, 0, x,
    0, 0, 1, y,
    dx, dz, 0, z,
    0, 0, 0, 1,
  );
}

export function dressClockwork(root: THREE.Group, dungeon: DungeonDefinition, perimeter: readonly Cell[]): void {
  const faced = perimeter.flatMap(cell => {
    const side = floorSide(dungeon, cell);
    return side ? [{ cell, side }] : [];
  });
  if (!faced.length) return;

  const gearModel = createGear(1, 18);
  const gearMesh = gearModel.children[0] as THREE.Mesh;
  const picks = faced.filter((_, index) => index % GEAR_EVERY === 5).slice(0, MAX_WALL_GEARS);
  if (picks.length) {
    const gears = new THREE.InstancedMesh(gearMesh.geometry, gearMesh.material, picks.length);
    gears.name = 'clockwork.gears';
    const basis = new THREE.Matrix4(), spin = new THREE.Matrix4(), scale = new THREE.Matrix4();
    picks.forEach(({ cell, side }, index) => {
      const radius = index % 3 === 0 ? 1.15 : .8;
      const height = 1.25 + (index % 4) * .1;
      // Set on the wall face (walls are ~0.95 wide, caves rougher), turned to a different tooth each time.
      const faceX = cell.x + side.dx * .5, faceZ = cell.z + side.dz * .5;
      // The gear's axle is its model Y; tip it to point out of the wall.
      wallBasis(basis, side.dx, side.dz, faceX, height, faceZ);
      spin.makeRotationY(index * 1.37);
      scale.makeScale(radius, radius, radius);
      gears.setMatrixAt(index, basis.multiply(spin).multiply(scale));
    });
    gears.instanceMatrix.needsUpdate = true;
    gears.matrixAutoUpdate = false;
    gears.computeBoundingSphere();
    root.add(gears);
  }

  // The music box hangs on the first straight run of three wall cells facing the same way.
  const has = new Set(faced.map(({ cell, side }) => `${cell.x},${cell.z},${side.dx},${side.dz}`));
  const start = Math.floor(faced.length / 3);
  for (let i = 0; i < faced.length; i++) {
    const { cell, side } = faced[(start + i) % faced.length]!;
    const tx = -side.dz, tz = side.dx;
    if (!has.has(`${cell.x + tx},${cell.z + tz},${side.dx},${side.dz}`)
      || !has.has(`${cell.x - tx},${cell.z - tz},${side.dx},${side.dz}`)) continue;
    const length = 2.4;
    const box = new THREE.Group();
    box.name = 'clockwork.music-box';
    const comb = createMusicBoxComb(length);
    const drum = createMusicBoxCylinder(length);
    // In wall space the comb's tips (model +Z) point up and the drum sits just above them.
    drum.position.set(0, 0, length / 6 + length / 5);
    box.add(comb, drum);
    // Model (along, height, tips) lines up with wall space (along, out, up): the
    // comb's back lies on the wall and its teeth point up, the drum above them.
    wallBasis(box.matrix, side.dx, side.dz, cell.x + side.dx * .45, .55, cell.z + side.dz * .45);
    box.matrixAutoUpdate = false;
    box.updateMatrixWorld(true);
    for (const part of [comb, drum]) {
      part.updateMatrix();
      part.matrixAutoUpdate = false;
    }
    root.add(box);
    break;
  }
}
