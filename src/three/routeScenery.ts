import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { townBuildingsInArea } from '../content/townBuildings';
import { isRoadPosition } from '../content/roads';
import { silverfallPlatforms, SILVERFALL } from '../content/silverfall';
import { platformContains } from '../content/templeElevation';
import { effectiveBuildingDimensions } from '../simulation/buildingGeometry';
import { terrainAt } from '../simulation/landscape';
import type { GameState } from '../simulation/state';
import { artNoise } from './visualNoise';
import { finishRouteSurface, onSilverfallRoute } from './routeSurfaces';

export const SILVERFALL_PAVING = [
  [62, 118, 62, 110, 2.2], [62, 110, 37, 110, 2.2], [37, 110, 37, 98, 2.2],
  [37, 93, 37, 76, 4.4], [37, 76, 46, 76, 4.4], [46, 76, 46, 70, 4.4],
  [46, 65, 46, 52, 6.6], [46, 52, 74, 52, 6.6], [105, 52, 119, 52, 6.6], [119, 52, 119, 66, 6.6],
] as const;

interface Patch {
  group: THREE.Group;
  x: number; z: number;
  instances: { mesh: THREE.InstancedMesh; positions: THREE.Vector3[]; matrices: THREE.Matrix4[] }[];
}

/** Nearby clumps rather than an area-wide grass draw. A patch has at most two
 * draws, no shadow-map draw and no per-frame instance uploads. */
export class RouteScenery {
  readonly root = new THREE.Group();
  private readonly patches: Patch[] = [];
  private readonly breeze = { value: 0 };
  private signature = '';

  constructor(private readonly state: GameState) { this.root.name = 'route.natural-details'; }

  *build(): Generator<void, void> {
    const state = this.state, silverfall = state.currentArea.key === SILVERFALL.areaKey;
    const platforms = silverfall ? silverfallPlatforms(state.currentArea.landClearingTiles) : [];
    const clearings = new Set(state.currentArea.landClearingTiles);
    const occupied = townBuildingsInArea(state.currentArea.key).map(b => b.footprint);
    const foliage = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .98,
      emissive: 0x34422b, emissiveIntensity: .035 });
    foliage.onBeforeCompile = shader => {
      shader.uniforms.uRouteBreeze = this.breeze;
      shader.vertexShader = `uniform float uRouteBreeze;\n${shader.vertexShader}`.replace('#include <begin_vertex>', `#include <begin_vertex>
        transformed.x+=sin(uRouteBreeze*1.1+instanceMatrix[3].x*.6+instanceMatrix[3].z*.4)*position.y*position.y*.22;`);
    };
    foliage.customProgramCacheKey = () => 'route.blades.v1';
    const gravel = finishRouteSurface(new THREE.MeshStandardMaterial({ color: 0xa0a196, roughness: .9 }), { kind: 'rock', cell: state.currentArea });
    const tuft = this.grassGeometry();
    const pebble = new THREE.IcosahedronGeometry(1, 0);
    const matrix = new THREE.Object3D();
    for (let cz = 0; cz < 10; cz++) for (let cx = 1; cx < 10; cx++) {
      const centreX = cx * 16 + 8, centreZ = cz * 16 + 8;
      if (!onSilverfallRoute(state.currentArea.key, centreX, centreZ)) continue;
      const positions: THREE.Vector3[] = [], stones: THREE.Vector3[] = [];
      for (let i = 0; i < 160; i++) {
        const x = cx * 16 + artNoise(state.seed ^ 0x47524153, cx * 193 + i, cz) * 16;
        const z = cz * 16 + artNoise(state.seed ^ 0x53454544, cx, cz * 197 + i) * 16;
        if (!onSilverfallRoute(state.currentArea.key, x, z) || clearings.has(`${Math.floor(x)},${Math.floor(z)}`)) continue;
        if (occupied.some(f => x > f.tileX - 1 && x < f.tileX + f.tilesWide + 1 && z > f.tileY - 1 && z < f.tileY + f.tilesHigh + 1)) continue;
        if (terrainAt(state.seed, state.currentArea, Math.floor(x), Math.floor(z)) !== 'ground') continue;
        const support = platforms.filter(p => platformContains(p, x, z)).sort((a, b) => b.top - a.top)[0];
        if (support && (support.stair || !support.outline || support.id.startsWith('falls-'))) continue;
        const y = support ? support.top / 1000 + .013 : -.067;
        const paved = SILVERFALL_PAVING.some(([ax, az, bx, bz, h]) => {
          if (Math.abs(h - y) > .2) return false;
          const dx = bx - ax, dz = bz - az, t = THREE.MathUtils.clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
          return Math.hypot(x - ax - dx * t, z - az - dz * t) < 1.25;
        });
        if (paved || isRoadPosition(state.currentArea.key, x, z, .4)) continue;
        const cluster = artNoise(state.seed ^ 0x434c554d, Math.floor(x / 3), Math.floor(z / 3));
        if (cluster < .26) continue;
        if (i % 9 === 0) stones.push(new THREE.Vector3(x, y + .03, z));
        else positions.push(new THREE.Vector3(x, y, z));
      }
      if (!positions.length && !stones.length) continue;
      const group = new THREE.Group(); group.name = `route.patch.${cx}.${cz}`;
      const patch: Patch = { group, x: centreX, z: centreZ, instances: [] };
      for (const [points, geometry, material, name] of [
        [positions, tuft, foliage, 'grass'], [stones, pebble, gravel, 'pebbles'],
      ] as const) {
        if (!points.length) continue;
        // Each patch owns its geometry; disposal cannot invalidate another slot.
        const mesh = new THREE.InstancedMesh(geometry.clone(), material, points.length), matrices: THREE.Matrix4[] = [];
        mesh.name = `route.${name}`; mesh.receiveShadow = true;
        points.forEach((p, i) => {
          const n = artNoise(state.seed, Math.floor(p.x * 31), Math.floor(p.z * 31));
          matrix.position.copy(p); matrix.rotation.set(0, n * Math.PI * 2, 0);
          if (name === 'grass') matrix.scale.set(.7 + n * .65, .55 + n * .9, .7 + n * .65);
          else matrix.scale.set(.09 + n * .22, .04 + n * .11, .09 + n * .24);
          matrix.updateMatrix(); mesh.setMatrixAt(i, matrix.matrix); matrices.push(matrix.matrix.clone());
          mesh.setColorAt(i, new THREE.Color().setHSL(name === 'grass' ? .19 + n * .055 : .13, name === 'grass' ? .18 + n * .15 : .055, .69 + n * .2));
        });
        mesh.computeBoundingSphere();
        patch.instances.push({ mesh, positions: points, matrices }); group.add(mesh);
      }
      this.patches.push(patch); this.root.add(group);
      yield;
    }
    tuft.dispose(); pebble.dispose();
  }

  update(state: GameState, seconds: number, reduced: boolean, performanceMode: boolean): void {
    this.breeze.value = reduced ? 0 : seconds;
    const x = state.player.x / 16, z = state.player.y / 16, radius = performanceMode ? 22 : 38;
    for (const patch of this.patches) patch.group.visible = Math.hypot(patch.x - x, patch.z - z) < radius;
    const signature = state.buildings.map(b => `${b.id}:${b.tileX}:${b.tileY}:${b.rotated}`).join('|');
    if (this.signature === signature) return;
    this.signature = signature;
    const footprints = state.buildings.map(b => ({ x: b.tileX, z: b.tileY, ...effectiveBuildingDimensions(b) }));
    const hidden = new THREE.Matrix4().makeScale(0, 0, 0);
    for (const patch of this.patches) for (const { mesh, positions, matrices } of patch.instances) {
      positions.forEach((p, i) => mesh.setMatrixAt(i, footprints.some(f => p.x > f.x - .7 && p.x < f.x + f.tilesWide + .7
        && p.z > f.z - .7 && p.z < f.z + f.tilesHigh + .7) ? hidden : matrices[i]!));
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  private grassGeometry(): THREE.BufferGeometry {
    const parts: THREE.BufferGeometry[] = [];
    for (let blade = 0; blade < 6; blade++) {
      const a = blade * 2.399, height = .26 + blade % 3 * .09, width = .022 + blade % 2 * .008;
      const p: number[] = [], c: number[] = [];
      const root = new THREE.Color(0x3c4930), tip = new THREE.Color(blade === 4 ? 0x9a9360 : 0x7f9257);
      for (let row = 0; row < 2; row++) for (const [r, side] of [[row, -1], [row + 1, -1], [row, 1], [row, 1], [row + 1, -1], [row + 1, 1]]) {
        const t = r! / 2, bend = t * t * .19 + blade % 2 * .08;
        p.push(Math.cos(a) * bend + Math.sin(a) * width * (1 - t) * side!, t * height,
          Math.sin(a) * bend - Math.cos(a) * width * (1 - t) * side!);
        c.push(...root.clone().lerp(tip, t).toArray());
      }
      const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); geometry.computeVertexNormals(); parts.push(geometry);
    }
    const merged = mergeGeometries(parts)!; parts.forEach(p => p.dispose()); return merged;
  }
}
