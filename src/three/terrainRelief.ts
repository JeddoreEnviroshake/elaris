import * as THREE from 'three';
import { isBasin } from '../content/frostmere';
import { GROUND_CONTACT_FRAGMENT, GROUND_CONTACT_VARYING } from './realismFinish';
import { WORLD_TILES } from '../config/platform';
import { measureBounds } from './geometryBounds';
import { describeArea } from '../simulation/areas';
import { terrainAt } from '../simulation/landscape';
import { areaSites, prepareAreaSitesSteps } from '../simulation/sites';
import { townPrecinctForArea } from '../content/townBuildings';
import { TEMPLE_CORNERS } from './templeExteriors';
import { isSilverfallReserved } from '../content/silverfall';
import { geographyHash, geographyHeight, geographyInfluence, isWildernessArea } from '../content/worldGeography';
import { biomeHeight } from './biomeTerrain';
import { wildernessBluffs } from '../content/wildernessLandforms';
import { cinderQuarryPlan, quarryReserved } from '../content/cinderpostQuarry';
import { prepareRegionalHighlandPlanSteps } from '../content/regionalHighlands';
import { isRoadPosition } from '../content/roads';
import { dungeonForInstance, isDungeonApproach } from '../content/dungeons';
import { GIANT_OBJECT_REACH_TILES, areaGiantObject, standingGiantObject, type GiantObjectPlacement } from '../simulation/giantObjects';
import type { AreaDescriptor, AreaThemeId, GameState } from '../simulation/state';

const BORDER = 80;
const SIZE = WORLD_TILES + BORDER * 2 + 1;
export const HEIGHT_RANGE = 10;
const smooth = (x: number) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };
const profiles: Record<AreaThemeId, { height: number; rx: number; rz: number }> = {
  elaris: { height: .85, rx: 23, rz: 20 },
  meadow: { height: 1.45, rx: 27, rz: 23 },
  forest: { height: 1.9, rx: 17, rz: 33 },
  thicket: { height: 1.25, rx: 24, rz: 18 },
  mountain: { height: 2.8, rx: 22, rz: 31 },
  marsh: { height: .35, rx: 28, rz: 21 },
};

/** Sparse, broad landforms. Feet heights in the simulation remain relative to
 * the local ground, so walking, jumping and combat retain their existing rules. */
export class TerrainRelief {
  readonly data = new Uint8Array(SIZE * SIZE);
  readonly texture = new THREE.DataTexture(this.data, SIZE, SIZE, THREE.RedFormat);
  /**
   * Heights that `heightAt` reads. Normally the drawn `data`; while a
   * neighbour's world is being built ahead it points at that area's heights,
   * so its ground and strips bend to its own relief.
   */
  sampling: Uint8Array = this.data;
  private readonly uniform = { value: this.texture };
  private readonly patched = new WeakSet<THREE.Material>();
  /** Materials of ground meshes, whose geometry already holds the heights. */
  private readonly fixed = new WeakSet<THREE.Material>();
  private readonly meshes = new WeakSet<THREE.Object3D>();
  private readonly bounded = new WeakSet<THREE.BufferGeometry>();

  constructor() {
    this.texture.minFilter = this.texture.magFilter = THREE.LinearFilter;
    this.texture.generateMipmaps = false;
    this.texture.needsUpdate = true;
  }

  rebuild(state: GameState): void {
    const steps = this.compute(state);
    let step = steps.next();
    while (!step.done) step = steps.next();
    this.apply(step.value);
  }

  /** Show heights computed by `compute` (an area swap or a rebuild). */
  apply(heights: Uint8Array): void {
    this.data.set(heights);
    this.texture.needsUpdate = true;
  }

  /**
   * Compute an area's relief into a new buffer, yielding between row bands
   * so it can be spread over frames.
   */
  *compute(state: GameState): Generator<void, Uint8Array> {
    const data = new Uint8Array(SIZE * SIZE);
    if (dungeonForInstance(state.currentArea.key) || import.meta.env.DEV && isBasin(state.currentArea.key)) return data;
    // Interiors have authored floors; temple exteriors retain their approaches.
    const areas = new Map<string, { area: AreaDescriptor; precinct: ReturnType<typeof townPrecinctForArea>;
      bluffs: ReturnType<typeof wildernessBluffs>; quarry: ReturnType<typeof cinderQuarryPlan> | null;
      sites: ReturnType<typeof areaSites>; giant: GiantObjectPlacement | null; variation: number; sin: number; cos: number; phase: number | null }>();
    const distances = new Float32Array(SIZE * SIZE).fill(1000);
    const heights = new Float32Array(SIZE * SIZE);
    const context = (ax: number, az: number) => {
      const key = `${ax},${az}`;
      const variation = ((Math.imul(ax + 7, 73856093) ^ Math.imul(az + 7, 19349663) ^ state.seed) >>> 0) / 4294967296;
      const area = key === state.currentArea.key ? state.currentArea : state.visitedAreas[key] ?? describeArea(state.seed, ax, az);
      const made = { area,
        bluffs: wildernessBluffs(state.seed, area).filter(b => !b.landmark),
        quarry: key === '-3,0' ? cinderQuarryPlan(state.seed) : null,
        phase: isWildernessArea(area) ? geographyHash(state.seed ^ 0x6b12,ax,az) : null,
        precinct: townPrecinctForArea(key), sites: areaSites(state.seed, area, state.gameBalance.outlands.sitesPerArea),
        giant: standingGiantObject(state.seed, area), variation,
        sin: Math.sin(variation * Math.PI), cos: Math.cos(variation * Math.PI) };
      areas.set(key, made);
      return made;
    };
    // The border reaches one area into each neighbour. Set each one up first,
    // over several steps: an area's first `areaSites` call lays out its field
    // sites (~40 ms at phone speed), and the first row alone crosses three areas.
    // A mountain area's highland plan goes first (~35 ms): site layout asks for it.
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const ax = state.currentArea.x + dx, az = state.currentArea.y + dz, key = `${ax},${az}`;
      const neighbour = key === state.currentArea.key ? state.currentArea : state.visitedAreas[key] ?? describeArea(state.seed, ax, az);
      yield* prepareRegionalHighlandPlanSteps(state.seed, neighbour);
      yield* prepareAreaSitesSteps(state.seed, neighbour);
      // A giant's spot is chosen around the sites (a few ms the first time).
      areaGiantObject(state.seed, ax, az);
      context(ax, az);
      yield;
    }
    for (let row = 0; row < SIZE; row++) {
      // One row per step: four rows ran 5–15 ms at phone speed, over the 4 ms build budget.
      if (row) yield;
      for (let col = 0; col < SIZE; col++) {
      const x = col - BORDER, z = row - BORDER;
      const dx = Math.floor(x / WORLD_TILES), dz = Math.floor(z / WORLD_TILES);
      const ax = state.currentArea.x + dx, az = state.currentArea.y + dz;
      const key = `${ax},${az}`;
      const here = areas.get(key) ?? context(ax, az);
      const { area, precinct, variation, sin, cos, sites, giant } = here;
      const lx = x - dx * WORLD_TILES, lz = z - dz * WORLD_TILES;
      const index = row * SIZE + col;
      const flat = Math.abs(ax) > 3 || Math.abs(az) > 3 || !!TEMPLE_CORNERS[key]
        || !!area.landClearingTiles?.includes(`${Math.floor(lx)},${Math.floor(lz)}`)
        || isRoadPosition(key, lx, lz)
        || isDungeonApproach(key, lx, lz, 2)
        || (here.quarry && quarryReserved(here.quarry, lx, lz, 3))
        || isSilverfallReserved(key, lx, lz, 5)
        || sites.some(site => Math.abs(lx - site.anchorTileX) < 5 && Math.abs(lz - site.anchorTileY) < 5)
        || (!!giant && Math.abs(lx - giant.tileX - .5) <= GIANT_OBJECT_REACH_TILES[giant.kind] + 3
          && Math.abs(lz - giant.tileY - .5) <= GIANT_OBJECT_REACH_TILES[giant.kind] + 3)
        || (precinct.tilesWide > 0 && lx >= precinct.tileX - 3 && lx <= precinct.tileX + precinct.tilesWide + 3
          && lz >= precinct.tileY - 3 && lz <= precinct.tileY + precinct.tilesHigh + 3);
      if (flat || terrainAt(state.seed, area, Math.floor(lx), Math.floor(lz)) !== 'ground') {
        distances[index] = 0; continue;
      }
      const profile = profiles[area.theme];
      // Two offset summits leave most of each area quiet. Region coordinates
      // turn the long axis and move summits without changing saved generation.
      for (let hill = 0; hill < 2; hill++) {
        const cx = hill ? 116 - variation * 12 : 32 + variation * 17;
        const cz = hill ? 118 - variation * 20 : 39 + variation * 18;
        const u = lx - cx, v = lz - cz;
        const a = (u * cos + v * sin) / profile.rx;
        const b = (-u * sin + v * cos) / profile.rz;
        const falloff = Math.max(0, 1 - a * a - b * b);
        heights[index] = Math.max(heights[index]!, profile.height * falloff * falloff);
      }
      heights[index] = heights[index]! * smooth(Math.min(lx, lz, WORLD_TILES - lx, WORLD_TILES - lz) / 10);
      const gx = ax * WORLD_TILES + lx, gz = az * WORLD_TILES + lz, influence = geographyInfluence(gx, gz);
      heights[index] = heights[index]! * (1 - influence) + geographyHeight(state.seed, gx, gz) * influence;
      if (here.phase!==null) heights[index]=biomeHeight(area.theme,heights[index]!,lx,lz,here.phase);
      // Lift the entire approach under each climb. Offset the crest toward
      // the upper trail and break the shoulders into two uneven spurs.
      for (const bluff of here.bluffs) {
        const u = lx - bluff.x - bluff.w * .5, v = lz - bluff.y - bluff.h * .43;
        const a = u / (bluff.w * .5 + 22), b = v / (bluff.h * .5 + 21);
        if (a*a + b*b >= 1) continue;
        const bend = .11 * Math.sin(v * .16 + here.phase! * 6.28);
        const ridge = Math.abs(a + bend) * .36 + Math.abs(b - a * .35) * .18;
        const shoulder = (1 - a*a - b*b) ** 2 * (1 - ridge);
        const lift = bluff.formation ? 9.8 : area.theme === 'marsh' ? 5.4 : 7.6;
        const apron = smooth(Math.min(lx, lz, WORLD_TILES - lx, WORLD_TILES - lz) / 15);
        heights[index] = Math.max(heights[index]!, lift * shoulder * apron);
      }
      }
    }
    yield;
    // Distance to water, bridges, level precincts and temple reservations.
    // Include diagonals so the twelve-tile falloff rounds reserved corners.
    for (let row = 0; row < SIZE; row++) for (let col = 0; col < SIZE; col++) {
      if (!col && row % 48 === 47) yield;
      const i = row * SIZE + col;
      if (col) distances[i] = Math.min(distances[i]!, distances[i - 1]! + 1);
      if (row) distances[i] = Math.min(distances[i]!, distances[i - SIZE]! + 1);
      if (row && col) distances[i] = Math.min(distances[i]!, distances[i-SIZE-1]! + Math.SQRT2);
      if (row && col < SIZE-1) distances[i] = Math.min(distances[i]!, distances[i-SIZE+1]! + Math.SQRT2);
    }
    for (let row = SIZE - 1; row >= 0; row--) for (let col = SIZE - 1; col >= 0; col--) {
      if (col === SIZE - 1 && row % 48 === 0) yield;
      const i = row * SIZE + col;
      if (col < SIZE - 1) distances[i] = Math.min(distances[i]!, distances[i + 1]! + 1);
      if (row < SIZE - 1) distances[i] = Math.min(distances[i]!, distances[i + SIZE]! + 1);
      if (row < SIZE-1 && col) distances[i] = Math.min(distances[i]!, distances[i+SIZE-1]! + Math.SQRT2);
      if (row < SIZE-1 && col < SIZE-1) distances[i] = Math.min(distances[i]!, distances[i+SIZE+1]! + Math.SQRT2);
      const room = Math.max(0, distances[i]! - 2);
      const h = Math.min(heights[i]! * smooth(room / 12), room * .31, HEIGHT_RANGE);
      data[i] = Math.round(255 * h / HEIGHT_RANGE);
    }
    // Limit the grade in encoded units (8/255 of ten tiles). Both sweeps
    // only lower samples, so level reservations always remain at zero.
    for (let i = 0; i < data.length; i++) {
      if (i % (SIZE * 48) === 0) yield;
      if (i >= SIZE) data[i] = Math.min(data[i]!, data[i-SIZE]! + 8);
      if (i % SIZE) data[i] = Math.min(data[i]!, data[i-1]! + 8);
    }
    for (let i = data.length - 1; i >= 0; i--) {
      if (i % (SIZE * 48) === 0) yield;
      if (i < data.length - SIZE) data[i] = Math.min(data[i]!, data[i+SIZE]! + 8);
      if (i % SIZE !== SIZE - 1) data[i] = Math.min(data[i]!, data[i+1]! + 8);
    }
    return data;
  }

  /**
   * The height of the drawn ground at (x, z). Interpolates across the same two
   * triangles per tile that the ground mesh is built from (PlaneGeometry splits
   * each cell along its (0,1)–(1,0) diagonal), never bilinearly: on a ridge a
   * bilinear height sits up to ~12 cm above the mesh and props float.
   * The shader's `reliefAt` must stay identical.
   */
  heightAt(x: number, z: number): number {
    const u = THREE.MathUtils.clamp(x + BORDER, 0, SIZE - 1), v = THREE.MathUtils.clamp(z + BORDER, 0, SIZE - 1);
    const col = Math.min(SIZE - 2, Math.floor(u)), row = Math.min(SIZE - 2, Math.floor(v));
    const i = row * SIZE + col, fx = u - col, fz = v - row;
    const data = this.sampling;
    const h00 = data[i]!, h10 = data[i + 1]!, h01 = data[i + SIZE]!, h11 = data[i + SIZE + 1]!;
    const height = fx + fz <= 1
      ? h00 + fx * (h10 - h00) + fz * (h01 - h00)
      : h11 + (1 - fx) * (h01 - h11) + (1 - fz) * (h10 - h11);
    return height * HEIGHT_RANGE / 255;
  }

  /** Undo the ground's bend along short ray segments for wall/roof aiming. */
  rayTarget<T>(ray: THREE.Ray, distance: number,
    target: (origin: THREE.Vector3, direction: THREE.Vector3, length: number) => T | null): T | null {
    const from = ray.origin.clone(); from.y -= this.heightAt(from.x, from.z);
    const to = new THREE.Vector3(), direction = new THREE.Vector3();
    for (let t = 1; t <= distance; t++) {
      ray.at(t, to); to.y -= this.heightAt(to.x, to.z);
      direction.subVectors(to, from);
      const length = direction.length(); direction.normalize();
      const hit = target(from, direction, length);
      if (hit) return hit;
      from.copy(to);
    }
    return null;
  }

  /** The floor uses actual geometry for correct normals and pointer picking. */
  groundGeometry(width: number, depth: number, centerX: number, centerZ: number): THREE.PlaneGeometry {
    const steps = this.groundGeometrySteps(width, depth, centerX, centerZ);
    let step = steps.next();
    while (!step.done) step = steps.next();
    return step.value;
  }

  /** `groundGeometry`, yielding between bands so it can be spread over frames. */
  *groundGeometrySteps(width: number, depth: number, centerX: number, centerZ: number): Generator<void, THREE.PlaneGeometry> {
    const geometry = new THREE.PlaneGeometry(width, depth, Math.ceil(width), Math.ceil(depth)).rotateX(-Math.PI / 2);
    const positions = geometry.getAttribute('position');
    yield;
    for (let i = 0; i < positions.count; i++) {
      if (i % 2048 === 2047) yield;
      positions.setY(i, this.heightAt(positions.getX(i) + centerX, positions.getZ(i) + centerZ));
    }
    yield;
    geometry.computeVertexNormals();
    return geometry;
  }

  /** Everything rendered on the ground shares one deformation, including
   * instanced grass, animated actors, placement ghosts and their shadows. */
  dress(root: THREE.Object3D): void {
    root.traverse(child => {
      if (child.userData.reliefGround) {
        // Ground geometry already holds the heights, so its material must
        // never be bent too. Sharing it with a dressed mesh doubles every hill.
        const ground = (child as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
        if (ground && !Array.isArray(ground) && this.fixed.has(ground)) return;
        for (const material of Array.isArray(ground) ? ground : [ground]) {
          if (!material || this.fixed.has(material)) continue;
          this.fixed.add(material);
          if (import.meta.env.DEV && this.patched.has(material)) console.warn('Terrain relief: a ground material is shared with a dressed mesh; hills draw twice as tall.', child);
        }
        return;
      }
      if (!(child instanceof THREE.Mesh || child instanceof THREE.Sprite || child instanceof THREE.Points || child instanceof THREE.Line)) return;
      if (Array.isArray(child.material)) {
        for (const material of child.material) this.patch(material);
      } else this.patch(child.material);
      if (!(child instanceof THREE.Mesh) || this.meshes.has(child)) return;
      this.meshes.add(child);
      if (child.castShadow) {
        child.customDepthMaterial ??= new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
        this.patch(child.customDepthMaterial);
        if (child.customDistanceMaterial) this.patch(child.customDistanceMaterial);
      }
      // GPU displacement can raise geometry beyond its original bounds.
      if (!this.bounded.has(child.geometry)) {
        this.bounded.add(child.geometry);
        measureBounds(child.geometry);
        if (child.geometry.boundingSphere) child.geometry.boundingSphere.radius += HEIGHT_RANGE;
      }
    });
  }

  /** Whether a material already carries the relief patch, or is ground that must not. */
  covers(material: THREE.Material): boolean { return this.patched.has(material) || this.fixed.has(material); }

  /** Whether `dress` has nothing left to do for an object: its own materials bend and its bounds allow for the hills. */
  fits(object: THREE.Object3D): boolean {
    const own = (object as Partial<THREE.Mesh>).material;
    if (Array.isArray(own) ? !own.every(material => this.covers(material)) : own && !this.covers(own)) return false;
    return !(object instanceof THREE.Mesh) || this.meshes.has(object) || !!object.userData.reliefGround;
  }

  private patch(material: THREE.Material): void {
    if (this.patched.has(material) || this.fixed.has(material)) return;
    this.patched.add(material);
    const previous = material.onBeforeCompile, key = material.customProgramCacheKey();
    material.onBeforeCompile = (shader, renderer) => {
      previous.call(material, shader, renderer);
      shader.uniforms.uTerrainRelief = this.uniform;
      shader.vertexShader = `uniform sampler2D uTerrainRelief;
        ${GROUND_CONTACT_VARYING}
        // Each ground triangle uses both ends of the diagonal and just
        // one opposite corner. Read those three heights without filtering.
        float reliefAt(vec2 p) {
          vec2 u=clamp(p+${BORDER}.,0.,${SIZE - 1}.), c=min(floor(u),vec2(${SIZE - 2}.)), f=u-c;
          ivec2 cell=ivec2(c);
          bool upper=f.x+f.y>1.;
          float corner=texelFetch(uTerrainRelief,cell+ivec2(upper ? 1 : 0),0).r;
          float h10=texelFetch(uTerrainRelief,cell+ivec2(1,0),0).r;
          float h01=texelFetch(uTerrainRelief,cell+ivec2(0,1),0).r;
          vec2 weights=upper ? 1.-f.yx : f;
          float h=corner+weights.x*(h10-corner)+weights.y*(h01-corner);
          return h*${HEIGHT_RANGE}.;
        }
        ${shader.vertexShader}`;
      // Lit materials darken toward the ground; the height is free here.
      // Unlit ones (water, rings, decals) also carry the AO hook but no
      // surface normal or lighting, so they are left alone.
      if (shader.vertexShader.includes('#include <project_vertex>') && shader.fragmentShader.includes('#include <aomap_fragment>')
        && shader.fragmentShader.includes('#include <lights_fragment_begin>') && shader.fragmentShader.includes('#include <normal_fragment_begin>')) {
        shader.fragmentShader = `${GROUND_CONTACT_VARYING}
${shader.fragmentShader}`
          .replace('#include <aomap_fragment>', GROUND_CONTACT_FRAGMENT);
      }
      if (shader.vertexShader.includes('#include <project_vertex>')) {
        shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
          vec4 reliefPosition=vec4(transformed,1.);
          #ifdef USE_BATCHING
            reliefPosition=batchingMatrix*reliefPosition;
          #endif
          #ifdef USE_INSTANCING
            reliefPosition=instanceMatrix*reliefPosition;
          #endif
          reliefPosition=modelMatrix*reliefPosition;
          float reliefHeight=reliefAt(reliefPosition.xz);
          vGroundContactHeight=reliefPosition.y;
          mvPosition+=viewMatrix*vec4(0.,reliefHeight,0.,0.);
          gl_Position=projectionMatrix*mvPosition;`)
          .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n#if defined(USE_ENVMAP) || defined(DISTANCE) || defined(USE_SHADOWMAP) || defined(USE_TRANSMISSION) || NUM_SPOT_LIGHT_COORDS > 0\nworldPosition.y+=reliefHeight;\n#endif');
      } else {
        // Combat quads carry their own per-instance world coordinates.
        shader.vertexShader = shader.vertexShader.replaceAll('/* combat-relief */', 'center.y+=reliefAt(center.xz);');
        // Sprites billboard in view space, so raise their anchor only.
        shader.vertexShader = shader.vertexShader.replace('gl_Position = projectionMatrix * mvPosition;',
          'mvPosition += viewMatrix * vec4(0.,reliefAt(modelMatrix[3].xz),0.,0.);\ngl_Position = projectionMatrix * mvPosition;');
      }
    };
    material.customProgramCacheKey = () => `${key}:terrain-relief-v4`;
    material.needsUpdate = true;
  }

  dispose(): void { this.texture.dispose(); }
}
