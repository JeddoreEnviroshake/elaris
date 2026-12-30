import * as THREE from 'three';
import { WORLD_TILES } from '../config/platform';
import { canTravelToWorldArea } from '../content/world';
import { isBeyondGlobeRim } from '../content/snowGlobe';
import { isRoadPosition } from '../content/roads';
import { describeArea } from '../simulation/areas';
import { terrainAtWithBuildings, type TerrainKind } from '../simulation/landscape';
import { giantObjectSolidAt } from '../simulation/giantObjects';
import type { AreaThemeId, GameState } from '../simulation/state';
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

/** Ground colours blend over this many tiles on each side of a border. */
export const BORDER_SKIRT_TILES = 8;

/**
 * An area's own ground, drawn transparent past its border: half opaque at
 * the border, gone BORDER_SKIRT_TILES out. Every area skirts every border
 * the same way, so the blend depends only on where the border is, not on
 * which area is current, and crossing changes nothing.
 */
function skirtMaterial(theme: AreaThemeId, surface: THREE.Texture, origin: THREE.Vector2, cell: { x: number; y: number }): THREE.MeshStandardMaterial {
  const material = meadowMaterial(REGIONAL_SCENE_PALETTE[theme].ground, surface, theme, origin, undefined, cell);
  material.transparent = true;
  material.depthWrite = false;
  const compile = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    compile.call(material, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace('#include <alphatest_fragment>', `
      vec2 outsideArea=max(max(-vMeadow,vMeadow-vec2(${WORLD_TILES.toFixed(1)})),vec2(0.));
      // Vary blend width with world-space turf while keeping half weight at the seam.
      float reach=${BORDER_SKIRT_TILES.toFixed(1)}*mix(.48,1.,smoothstep(.16,.84,broad*.8+fine*.2));
      diffuseColor.a*=1.-smoothstep(-reach,reach,length(outsideArea));
      if(diffuseColor.a<=.001)discard;
      #include <alphatest_fragment>`);
  };
  material.customProgramCacheKey = () => `border-skirt-v2:${theme}:${key}`;
  return material;
}

/** The BORDER_SKIRT_TILES band along the current area's border toward (dx, dy), just outside or just inside it. */
function* skirtBand(dx: number, dy: number, side: 'outside' | 'inside', relief?: TerrainRelief):
  Generator<void, { geometry: THREE.BufferGeometry; x: number; z: number }> {
  const S = BORDER_SKIRT_TILES, W = WORLD_TILES, out = side === 'outside';
  const range = (d: number): [number, number] => d > 0 ? (out ? [W, W + S] : [W - S, W]) : d < 0 ? (out ? [-S, 0] : [0, S]) : [0, W];
  const [minX, maxX] = range(dx), [minZ, maxZ] = range(dy);
  const x = (minX + maxX) / 2, z = (minZ + maxZ) / 2;
  const geometry = relief
    ? yield* relief.groundGeometrySteps(maxX - minX, maxZ - minZ, x, z)
    : new THREE.PlaneGeometry(maxX - minX, maxZ - minZ).rotateX(-Math.PI / 2);
  return { geometry, x, z };
}

function skirtMesh(geometry: THREE.BufferGeometry, material: THREE.Material, x: number, z: number): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'continuation.skirt';
  mesh.position.set(x, -.079, z);
  mesh.receiveShadow = true;
  mesh.userData.sharedModelTextures = true;
  mesh.userData.reliefGround = true;
  mesh.renderOrder = -1;
  return mesh;
}

/** Scenery only: never generates entities, visits regions, or changes collision. */
export function buildAreaContinuation(state: GameState, currentSurface: THREE.Texture, relief?: TerrainRelief): THREE.Group {
  return drain(buildAreaContinuationSteps(state, currentSurface, relief));
}

/** `buildAreaContinuation`, yielding between pieces so it can be spread over frames. */
export function* buildAreaContinuationSteps(state: GameState, currentSurface: THREE.Texture,
  relief?: TerrainRelief, globe = false): Generator<void, THREE.Group> {
  const root = new THREE.Group();
  root.name = 'landscape.area-continuation';
  // The current area's own skirts stay when a real neighbour replaces a stand-in strip.
  const skirts = new THREE.Group();
  skirts.name = 'landscape.border-skirts';
  root.add(skirts);
  for (const { area, dx, dy, minX, minY, maxX, maxY } of continuationRegions(state)) {
    const origin = new THREE.Vector2(dx * WORLD_TILES, dy * WORLD_TILES);
    const group = new THREE.Group();
    group.name = `continuation.${area.key}`;
    // Which side this stand-in fills; hidden while the real neighbour is drawn there.
    group.userData.continuation = { dx, dy };
    const surface = yield* woodlandSurfaceTextureSteps(area.key, WORLD_TILES);
    const groundGeometry = relief
      ? yield* relief.groundGeometrySteps(maxX - minX, maxY - minY, origin.x + (minX + maxX) / 2, origin.y + (minY + maxY) / 2)
      : new THREE.PlaneGeometry(maxX - minX, maxY - minY).rotateX(-Math.PI / 2);
    const ground = new THREE.Mesh(
      groundGeometry,
      meadowMaterial(REGIONAL_SCENE_PALETTE[area.theme].ground, surface, area.theme, origin, undefined, area),
    );
    ground.position.set(origin.x + (minX + maxX) / 2, -.08, origin.y + (minY + maxY) / 2);
    ground.receiveShadow = true;
    ground.userData.sharedModelTextures = true;
    ground.userData.reliefGround = true;
    group.add(ground);

    // Two skirts per border, each only BORDER_SKIRT_TILES deep. The current
    // area's own reaches over this neighbour and stays with a real neighbour.
    // The neighbour's reaches over the current area's edge, standing in for
    // the one its real world draws, and hides with the rest of this strip.
    const ownSkirt = skirtMaterial(state.currentArea.theme, currentSurface, new THREE.Vector2(), state.currentArea);
    delete ownSkirt.userData.ownedTextures; // The active ground owns it.
    const ownBand = yield* skirtBand(dx, dy, 'outside', relief);
    skirts.add(skirtMesh(ownBand.geometry, ownSkirt, ownBand.x, ownBand.z));
    const theirSkirt = skirtMaterial(area.theme, surface, origin, area);
    delete theirSkirt.userData.ownedTextures; // The strip ground owns it.
    const theirBand = yield* skirtBand(dx, dy, 'inside', relief);
    group.add(skirtMesh(theirBand.geometry, theirSkirt, theirBand.x, theirBand.z));

    const tiles: Record<Exclude<TerrainKind, 'ground'> | 'road', { x: number; y: number }[]> = {
      'shallow-water': [], 'deep-water': [], bridge: [], 'rock-wall': [], road: [],
    };
    const buildings = state.visitedAreas[area.key]?.buildings ?? [];
    yield;
    for (let y = minY; y < maxY; y++) for (let x = minX; x < maxX; x++) {
      if (x === minX && (y - minY) % 8 === 7) yield;
      const kind = terrainAtWithBuildings(state.seed, area, buildings, x, y);
      if (globe && kind === 'rock-wall' && isBeyondGlobeRim(area.x, area.y, x, y)) continue;
      // A giant fallen object is solid but is not rock; previews leave its ground bare.
      if (kind === 'rock-wall' && giantObjectSolidAt(state.seed, area, x, y)) continue;
      if (kind !== 'ground') tiles[kind].push({ x, y });
      else if (isRoadPosition(area.key, x+.5, y+.5, .95)) tiles.road.push({ x, y });
    }
    const water = REGIONAL_ART[area.theme].water;
    const add = (kind: keyof typeof tiles, height: number, elevation: number, material: THREE.Material) => {
      const entries = tiles[kind];
      if (!entries.length) { material.dispose(); return; }
      const geometry = height ? new THREE.BoxGeometry(1.02, height, 1.02)
        : new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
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
    if (tiles.road.length) add('road', 0, -.025, entranceRoadMaterial(undefined, surface, origin, undefined, area));
    root.add(group);
    yield;
  }
  return root;
}
