import * as THREE from 'three';
import { WORLD_TILES } from '../config/platform';
import { canTravelToWorldArea } from '../content/world';
import { isRoadTile } from '../content/roads';
import { describeArea } from '../simulation/areas';
import { terrainAtWithBuildings, type TerrainKind } from '../simulation/landscape';
import type { GameState } from '../simulation/state';
import { REGIONAL_ART, REGIONAL_SCENE_PALETTE } from './regionalPalette';
import { meadowMaterial, entranceRoadMaterial } from './townEntrance';
import { drain, woodlandSurfaceTextureSteps } from './woodlandSurface';
import type { TerrainRelief } from './terrainRelief';

// Beyond the farthest normal fog distance, including diagonal approaches.
export const AREA_CONTINUATION_DEPTH = 80;

export function continuationRegions(state: GameState) {
  const regions = [];
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    if (!dx && !dy) continue;
    const x = state.currentArea.x + dx, y = state.currentArea.y + dy;
    if (!canTravelToWorldArea(state.currentArea.x, state.currentArea.y, x, y)) continue;
    const descriptor = describeArea(state.seed, x, y);
    const area = state.visitedAreas[descriptor.key] ?? descriptor;
    const minX = dx < 0 ? WORLD_TILES - AREA_CONTINUATION_DEPTH : 0;
    const minY = dy < 0 ? WORLD_TILES - AREA_CONTINUATION_DEPTH : 0;
    const maxX = dx > 0 ? AREA_CONTINUATION_DEPTH : WORLD_TILES;
    const maxY = dy > 0 ? AREA_CONTINUATION_DEPTH : WORLD_TILES;
    regions.push({ area, dx, dy, minX, minY, maxX, maxY });
  }
  return regions;
}

/** Scenery only: never generates entities, visits regions, or changes collision. */
export function buildAreaContinuation(state: GameState, currentSurface: THREE.Texture, relief?: TerrainRelief): THREE.Group {
  return drain(buildAreaContinuationSteps(state, currentSurface, relief));
}

/** `buildAreaContinuation`, yielding between pieces so it can be spread over frames. */
export function* buildAreaContinuationSteps(state: GameState, currentSurface: THREE.Texture,
  relief?: TerrainRelief): Generator<void, THREE.Group> {
  const root = new THREE.Group();
  root.name = 'landscape.area-continuation';
  for (const { area, dx, dy, minX, minY, maxX, maxY } of continuationRegions(state)) {
    const origin = new THREE.Vector2(dx * WORLD_TILES, dy * WORLD_TILES);
    const group = new THREE.Group();
    group.name = `continuation.${area.key}`;
    const surface = yield* woodlandSurfaceTextureSteps(area.key, WORLD_TILES);
    const groundGeometry = relief
      ? yield* relief.groundGeometrySteps(maxX - minX, maxY - minY, origin.x + (minX + maxX) / 2, origin.y + (minY + maxY) / 2)
      : new THREE.PlaneGeometry(maxX - minX, maxY - minY).rotateX(-Math.PI / 2);
    const ground = new THREE.Mesh(
      groundGeometry,
      meadowMaterial(REGIONAL_SCENE_PALETTE[area.theme].ground, surface, area.theme, origin),
    );
    ground.position.set(origin.x + (minX + maxX) / 2, -.08, origin.y + (minY + maxY) / 2);
    ground.receiveShadow = true;
    ground.userData.sharedModelTextures = true;
    ground.userData.reliefGround = true;
    group.add(ground);

    // Carry the current grass across the seam, then reveal the next biome over
    // sixteen tiles. The shared coordinates and surface match the loaded floor
    // exactly at the border, including when approaching a corner off the road.
    const vergeMaterial = meadowMaterial(REGIONAL_SCENE_PALETTE[state.currentArea.theme].ground,
      currentSurface, state.currentArea.theme);
    delete vergeMaterial.userData.ownedTextures; // The active ground owns it.
    vergeMaterial.transparent = true;
    vergeMaterial.depthWrite = false;
    const compileVerge = vergeMaterial.onBeforeCompile;
    vergeMaterial.onBeforeCompile = (shader, renderer) => {
      compileVerge.call(vergeMaterial, shader, renderer);
      shader.fragmentShader = shader.fragmentShader.replace('#include <alphatest_fragment>', `
        vec2 outsideArea=max(max(-vMeadow,vMeadow-vec2(${WORLD_TILES.toFixed(1)})),vec2(0.));
        diffuseColor.a*=1.-smoothstep(0.,16.,length(outsideArea));
        if(diffuseColor.a<=.001)discard;
        #include <alphatest_fragment>`);
    };
    vergeMaterial.customProgramCacheKey = () => `continuation-verge:${state.currentArea.theme}`;
    const verge = new THREE.Mesh(ground.geometry.clone(), vergeMaterial);
    verge.position.copy(ground.position); verge.position.y += .001;
    verge.receiveShadow = true;
    verge.userData.sharedModelTextures = true;
    verge.userData.reliefGround = true;
    verge.renderOrder = -1;
    group.add(verge);

    const tiles: Record<Exclude<TerrainKind, 'ground'> | 'road', { x: number; y: number }[]> = {
      'shallow-water': [], 'deep-water': [], bridge: [], 'rock-wall': [], road: [],
    };
    const buildings = state.visitedAreas[area.key]?.buildings ?? [];
    yield;
    for (let y = minY; y < maxY; y++) for (let x = minX; x < maxX; x++) {
      if (x === minX && (y - minY) % 40 === 39) yield;
      const kind = terrainAtWithBuildings(state.seed, area, buildings, x, y);
      if (kind !== 'ground') tiles[kind].push({ x, y });
      else if (isRoadTile(area.key, x, y)) tiles.road.push({ x, y });
    }
    const water = REGIONAL_ART[area.theme].water;
    const add = (kind: keyof typeof tiles, height: number, elevation: number, material: THREE.Material) => {
      const entries = tiles[kind];
      if (!entries.length) { material.dispose(); return; }
      const geometry = height ? new THREE.BoxGeometry(1.02, height, 1.02)
        : new THREE.PlaneGeometry(1.005, 1.005).rotateX(-Math.PI / 2);
      const mesh = new THREE.InstancedMesh(geometry, material, entries.length);
      mesh.name = `continuation.${kind}`;
      mesh.receiveShadow = true;
      const matrix = new THREE.Matrix4();
      entries.forEach(({ x, y }, index) => {
        matrix.makeTranslation(origin.x + x + .5, elevation, origin.y + y + .5);
        mesh.setMatrixAt(index, matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
      group.add(mesh);
    };
    add('shallow-water', .05, -.025, new THREE.MeshBasicMaterial({ color: water.shallow }));
    add('deep-water', .045, -.035, new THREE.MeshBasicMaterial({ color: water.deep }));
    add('bridge', .16, .035, new THREE.MeshStandardMaterial({ color: 0x8c623d, roughness: .9 }));
    add('rock-wall', .95, .39, new THREE.MeshStandardMaterial({ color: area.theme === 'mountain' ? 0x737e78 : 0x59635e, roughness: 1 }));
    if (tiles.road.length) add('road', 0, -.025, entranceRoadMaterial(undefined, surface, origin));
    root.add(group);
    yield;
  }
  return root;
}
