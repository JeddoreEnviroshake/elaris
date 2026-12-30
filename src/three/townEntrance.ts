import * as THREE from 'three';
import { riverLook } from './riverLandscape';
import { areaFrame } from './areaFrame';
import { GLOBE_CORNER_RADIUS_TILES, worldHalfSpanTiles } from '../content/snowGlobe';
import { WORLD_TILES } from '../config/platform';
import { worldLight } from './pointLightPool';
import { isRoadPosition } from '../content/roads';
import type { TownBuildingDefinition } from '../content/townBuildings';
import { coordinateHash as signedCoordinateHash } from '../simulation/biomes';
import { terrainAt } from '../simulation/landscape';
import type { AreaThemeId, GameState } from '../simulation/state';
import type { ModelAssetKey } from './assetRegistry';
import { ModelLibrary, type ModelPlacement } from './modelLibrary';
import { isInsideBufferedFootprint, type EnvironmentFootprint } from './environmentComposition';
import { addRoofUnderside } from './buildingUndersides';
import { townBuildingShell } from '../content/interiors';
import { QuaterniusArt, buildStyledSettlement, settlementModules, settlementWallHeight } from './quaterniusArt';
import { batchArchitecture } from './architectureBatch';
import { hasShopModel, loadShopModels, shopModel } from './shopModels';
import { finishRoof } from './visualDirection';
import { buildForgeCraft, buildMaraForgeEntrance, buildWoodlandGate } from './woodlandLandmarks';
import { gateStudy, dressGatewaySteps, dressForge, buildOakDeck } from './gateStudy';
import { elarisPublicWorkbenchCenterPx } from '../simulation/elarisWorkbench';
import { isMaraForgeLit } from '../simulation/elarisFall';
import { TILE_SIZE } from '../config/platform';
import { buildUnderstorySteps } from './woodlandUnderstory';
import { REGIONAL_ART } from './regionalPalette';
import { paintMeadow } from './meadowTexture';
import { finishRouteSurface } from './routeSurfaces';

// The legacy hash's last XOR returns a signed 32-bit value. Normalize locally
// without changing existing world generation or save compatibility.
function coordinateHash(seed: number, x: number, z: number): number {
  const value = signedCoordinateHash(seed, x, z);
  return value < 0 ? value + 1 : value;
}

/** The art pass is bounded; the rest of the world retains its current assets. */
export function isTownEntrance(x: number, z: number): boolean {
  return x >= 43 && x <= 84 && z >= 65 && z <= 104;
}

export interface EntrancePlant extends ModelPlacement {
  readonly key: ModelAssetKey;
}

let paintedGround: THREE.Texture | null = null;
function groundTexture(): THREE.Texture {
  if (paintedGround) return paintedGround;
  const canvas = document.createElement('canvas'); paintMeadow(canvas);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace=THREE.SRGBColorSpace;texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
  texture.anisotropy=4;paintedGround=texture;return texture;
}
export function disposePaintedGround(): void { paintedGround?.dispose();paintedGround=null; }

/** Seeded low planting, always clear of doors, roads, water and building shells. */
export function entrancePlanting(seed: number, footprints: readonly EnvironmentFootprint[]): EntrancePlant[] {
  const placements: EntrancePlant[] = [];
  for (let index = 0; index < 1000; index++) {
    const x = 45 + coordinateHash(seed ^ 0x5155, index, 1) * 38;
    const z = 67 + coordinateHash(seed ^ 0x4e41, index, 2) * 35;
    if (isInsideBufferedFootprint({ x, z }, footprints, 0.7) || isRoadPosition('0,0', x, z, 0.55)) continue;
    if (terrainAt(seed, { x: 0, y: 0, theme: 'elaris' }, Math.floor(x), Math.floor(z)) !== 'ground') continue;
    // Clumps and quiet spaces rather than a uniform carpet.
    const cluster = coordinateHash(seed ^ 0x434c, Math.floor(x / 3), Math.floor(z / 3));
    if (cluster < 0.3) continue;
    const variant = coordinateHash(seed ^ 0x504c, index, 3);
    const key: ModelAssetKey = variant < 0.65 ? 'entrance.grass'
      : variant < 0.81 ? 'entrance.fern' : variant < 0.9 ? 'entrance.flowers'
        : variant < 0.96 ? 'entrance.flowers-blue' : 'entrance.mushroom';
    placements.push({ key, x, y: -0.04, z, rotation: variant * Math.PI * 2, scale: 0.7 + cluster * 0.55 });
  }
  return placements;
}

/** Smooth color variation across the ground, without tile or polygon outlines. */
export function meadowMaterial(color: number, surface?: THREE.Texture,theme:AreaThemeId='elaris', origin = new THREE.Vector2(),
  slotOrigin: THREE.Vector2 = areaFrame.origin, cell: { x: number; y: number } = { x: 0, y: 0 },
  trimCorner = false): THREE.MeshStandardMaterial {
  const profile=REGIONAL_ART[theme];
  const pigment=(hex:number):string=>`vec3(${new THREE.Color(hex).toArray().map(n=>n.toFixed(6)).join(',')})`;
  const regional=theme!=='elaris';
  // Regional palettes replace the base colour outright below. Only Elaris
  // needs the painted canvas. The road, river and turf masks stay separate.
  const material = new THREE.MeshStandardMaterial({ color:new THREE.Color(color).lerp(new THREE.Color(0xffffff),.72), map:regional?null:groundTexture(), roughness:1 });
  material.onBeforeCompile = (shader) => {
    if (surface) shader.uniforms.uWoodlandSurface = { value: surface };
    shader.uniforms.uGroundOrigin = { value: origin };
    shader.uniforms.uSlotOrigin = { value: slotOrigin };
    // Noise and turf sample world-wide coordinates, so the pattern runs on across borders.
    shader.uniforms.uAreaCell = { value: new THREE.Vector2(cell.x, cell.y) };
    shader.vertexShader = `uniform vec2 uGroundOrigin; uniform vec2 uSlotOrigin; uniform vec2 uAreaCell; varying vec2 vMeadow; varying vec2 vMeadowGlobal;\n${shader.vertexShader}`.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nvMeadow = (modelMatrix * vec4(position, 1.0)).xz - uSlotOrigin - uGroundOrigin;\nvMeadowGlobal = vMeadow + uAreaCell * 160.;',
    );
    // Only the four outer ground grids need a skirt below the snowbank.
    // The original grid stays intact for picking and terrain height queries.
    if (trimCorner) {
      const inner = worldHalfSpanTiles() - GLOBE_CORNER_RADIUS_TILES;
      shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', `
        vec2 tip = max(abs(vMeadowGlobal - ${(WORLD_TILES/2).toFixed(1)}) - ${inner.toFixed(1)}, vec2(0.));
        transformed.y -= 12. * step(${((GLOBE_CORNER_RADIUS_TILES+.9)**2).toFixed(3)}, dot(tip,tip));
        #include <project_vertex>`);
    }
    shader.fragmentShader = `${surface ? 'uniform sampler2D uWoodlandSurface;' : ''} varying vec2 vMeadow; varying vec2 vMeadowGlobal;
      float meadowHash(vec2 p) { return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      float meadowNoise(vec2 p) {
        vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
        return mix(mix(meadowHash(i),meadowHash(i+vec2(1.,0.)),f.x),
          mix(meadowHash(i+vec2(0.,1.)),meadowHash(i+vec2(1.,1.)),f.x),f.y);
      }\n${shader.fragmentShader}`.replace('#include <color_fragment>', `#include <color_fragment>
      // Turn broad patches across the grain of the repeating turf map.
      vec2 grain = vec2(.105*vMeadowGlobal.x+.057*vMeadowGlobal.y,
                         .153*vMeadowGlobal.y-.074*vMeadowGlobal.x);
      float broad = meadowNoise(grain);
      float fine = meadowNoise(vMeadowGlobal * 3.);
      ${regional?`diffuseColor.rgb=mix(${pigment(profile.ground[0])},${pigment(profile.ground[1])},broad*.94+fine*.06);
        diffuseColor.rgb*=.85+fine*.26;`:`
        diffuseColor.rgb *= mix(vec3(.43,.68,.69), vec3(1.19,1.14,.83), broad);
        diffuseColor.rgb *= .95 + fine * .1;`}
      float fleck = smoothstep(.76,.94,fine)*(.25+.75*broad);
      diffuseColor.rgb=mix(diffuseColor.rgb,${pigment(profile.soil)},fleck*.42);
      ${theme==='mountain'?`float ledge=abs(sin(vMeadowGlobal.y*.63+meadowNoise(vMeadowGlobal*.18)*3.));
        float crack=1.-smoothstep(.015,.065,ledge);
        diffuseColor.rgb*=1.-crack*.19;
        float mineral=smoothstep(.72,.88,meadowNoise(vMeadowGlobal*.51));
        diffuseColor.rgb=mix(diffuseColor.rgb,${pigment(0x958066)},mineral*.22);`:''}
      ${theme==='meadow'?`float straw=smoothstep(.54,.88,broad+.12*fine);
        diffuseColor.rgb=mix(diffuseColor.rgb,${pigment(0xcdb568)},straw*.38);`:''}
      ${theme==='forest'||theme==='thicket'?`float litter=smoothstep(.6,.88,meadowNoise(vMeadowGlobal*1.8));
        diffuseColor.rgb=mix(diffuseColor.rgb,${pigment(theme==='forest'?0x80583c:0xb46841)},litter*.40);`:''}
      ${theme==='forest'?`float moss=smoothstep(.56,.82,broad-.07*fine);
        diffuseColor.rgb=mix(diffuseColor.rgb,${pigment(0x749645)},moss*.38);`:''}
      ${theme==='thicket'?`float bracken=smoothstep(.59,.78,broad+fine*.10);
        diffuseColor.rgb=mix(diffuseColor.rgb,${pigment(0xa36c40)},bracken*.38);`:''}
      ${theme==='marsh'?`float peat=1.-smoothstep(.19,.40,broad);
        diffuseColor.rgb=mix(diffuseColor.rgb,${pigment(0x303e35)},peat*.72);
        diffuseColor.rgb=mix(diffuseColor.rgb,${pigment(0x629883)},smoothstep(.55,.84,broad)*.45);`:''}
      ${surface ? `vec3 groundSurface=texture2D(uWoodlandSurface,vMeadow/160.).rgb;
      float verge=smoothstep(.20,.59,groundSurface.r+(.5-fine)*.18);
      vec3 earth=${regional?`${pigment(profile.soil)}*(.64+broad*.34)`:'mix(vec3(.11,.095,.06),vec3(.22,.185,.115),broad)'}*(.8+fine*.3);
      diffuseColor.rgb=mix(diffuseColor.rgb,earth,verge*.78);
      float bank=groundSurface.b;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.29,.235,.143)*(.7+fine*.65),bank);
      diffuseColor.rgb*=1.-.39*smoothstep(.68,1.,bank);
      diffuseColor.rgb*=1.-groundSurface.g*.46;
      float grove=${regional?'0.':'(1.-smoothstep(48.,57.,vMeadow.x))*smoothstep(65.,71.,vMeadow.y)*(1.-smoothstep(96.,104.,vMeadow.y))'};
      vec3 turf=mix(vec3(.50,.73,.64),vec3(1.18,1.06,.62),smoothstep(.28,.73,broad+fine*.16));
      diffuseColor.rgb*=mix(vec3(1.),turf,grove*(1.-verge)*.76);` : ''}`);
    if (!regional) shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',
      THREE.ShaderChunk.map_fragment.replaceAll('vMapUv','vMeadowGlobal * .115').replace('diffuseColor *= sampledDiffuseColor;',
        'float turfLight=dot(sampledDiffuseColor.rgb,vec3(.2126,.7152,.0722)); sampledDiffuseColor.rgb=mix(vec3(turfLight),sampledDiffuseColor.rgb,.49); sampledDiffuseColor.rgb=mix(vec3(.16,.225,.145),sampledDiffuseColor.rgb,.46); diffuseColor *= sampledDiffuseColor;'));
  };
  material.customProgramCacheKey = () => `woodland-ground-v7:${theme}:${!!surface}:${trimCorner}`;
  if (surface) material.userData.ownedTextures = [surface];
  return finishRouteSurface(material, { kind: 'ground', cell, origin, bounded: true });
}

/** Small repeating dirt/aggregate map; all road tiles share one material. */
export function entranceRoadMaterial(mask?: Uint8Array, surface?: THREE.Texture, origin = new THREE.Vector2(),
  slotOrigin: THREE.Vector2 = areaFrame.origin, cell = { x: 0, y: 0 }): THREE.MeshStandardMaterial {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 128;
  const context = canvas.getContext('2d')!;
  context.fillStyle = '#9a805b'; context.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 700; i++) {
    const h = coordinateHash(0x524f4144, i, 2);
    const x = coordinateHash(0x524f4144, i, 3) * 128;
    const y = coordinateHash(0x524f4144, i, 4) * 128;
    context.fillStyle = h > .7 ? '#b59b76' : h > .4 ? '#8b7555' : '#a28a65';
    context.beginPath(); context.ellipse(x, y, 0.5 + h * 1.7, 0.4 + h, h * 3, 0, Math.PI * 2); context.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  const material = new THREE.MeshStandardMaterial({ map: texture, roughness: 1, color: 0xbab6a0 });
  const roadMask=mask ? new THREE.DataTexture(mask,160,160,THREE.RedFormat) : null;
  material.transparent = !!surface || !!roadMask;
  if(roadMask){roadMask.minFilter=roadMask.magFilter=THREE.LinearFilter;roadMask.needsUpdate=true;
    material.transparent=true;material.userData.ownedTextures=[roadMask];}
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uRoadOrigin = { value: origin };
    shader.uniforms.uSlotOrigin = { value: slotOrigin };
    shader.vertexShader = `uniform vec2 uRoadOrigin; uniform vec2 uSlotOrigin; varying vec2 vRoadWorld;\n${shader.vertexShader}`.replace('#include <begin_vertex>',
      `#include <begin_vertex>
       vec4 roadPosition = vec4(position,1.);
       #ifdef USE_INSTANCING
         roadPosition = instanceMatrix * roadPosition;
       #endif
       vRoadWorld = (modelMatrix * roadPosition).xz - uSlotOrigin - uRoadOrigin;`);
    shader.fragmentShader = `varying vec2 vRoadWorld;\n${shader.fragmentShader}`.replace('#include <map_fragment>',
      THREE.ShaderChunk.map_fragment.replaceAll('vMapUv', 'vRoadWorld * .7'));
    if (surface) {
      shader.uniforms.uWoodlandSurface = { value: surface };
      material.transparent = true;
      shader.fragmentShader = `uniform sampler2D uWoodlandSurface;\n${shader.fragmentShader}`.replace('#include <alphatest_fragment>',
        `vec3 roadSurface=texture2D(uWoodlandSurface,vRoadWorld/160.).rgb;
         // The mesh extends beyond the verge so the mask controls the entire outline.
         diffuseColor.a *= smoothstep(.44,.68,roadSurface.r+clamp((diffuseColor.r-.15)*.36,-.035,.045));
         if(diffuseColor.a<.01) discard;
         diffuseColor.rgb *= 1.-.53*roadSurface.g;
         #include <alphatest_fragment>`);
    } else if(roadMask){shader.uniforms.uRoadMask={value:roadMask};
      shader.fragmentShader=`uniform sampler2D uRoadMask;\n${shader.fragmentShader}`.replace('#include <alphatest_fragment>',
        'diffuseColor.a *= smoothstep(.24,.82,texture2D(uRoadMask,vRoadWorld/160.).r);\n#include <alphatest_fragment>');}
  };
  material.customProgramCacheKey = () => `painted-road-v3-${!!roadMask}:${!!surface}`;
  return finishRouteSurface(material, { kind: 'gravel', cell, origin, bounded: true });
}

/** Where assets-src/blender/weaponsmith.py leaves room for the fire: `out` is from the front wall, toward the street. */
const FORGE_HEARTH = { x: -2.03, y: .60, out: .27, stackTop: 7.7 } as const;

/** A low bed of embers under irregular clinker. The splits stay hotter than
 * the exposed crowns. The existing bellows control the whole mesh at once. */
export function streetCoals(): THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> {
  const points: number[] = [], colours: number[] = [], faces: number[] = [];
  const vertex = (x: number, y: number, z: number, heat: number, ash = 0): number => {
    points.push(x, y, z);
    colours.push(.028 + heat * 1.48 + ash * .16, .012 + heat * heat * .54 + ash * .14,
      .009 + heat ** 5 * .088 + ash * .126);
    return points.length / 3 - 1;
  };
  // Stagger the ridges of a shallow mound so seams still glow between chunks.
  const bed = vertex(0, .148, 0, 1.2);
  const steps = 15;
  for (let i = 0; i < steps; i++) {
    const a = i * Math.PI * 2 / steps;
    const x = Math.cos(a), z = -Math.sin(a);
    const outer = vertex(.406 * x, .004, .188 * z, .025);
    const inner = vertex(.291 * x, .083 + .008 * Math.sin(7 * i), .127 * z, .74 + (i % 3) * .145);
    const next = 1 + 2 * ((i + 1) % steps);
    faces.push(outer, next, next + 1, outer, next + 1, inner, bed, inner, next + 1);
  }
  for (let i = 0; i < 33; i++) {
    const a = i * 2.4, r = Math.sqrt((i + .4) / 33);
    const x = .366 * r * Math.cos(a), z = .15 * r * Math.sin(a);
    const y = .139 - .076 * r + .009 * Math.sin(13 * i);
    const heat = 1.25 - .68 * r * r + .14 * Math.cos(5 * i);
    const span = .058 + (i * 3 % 7) * .004;
    const rise = .065 + .021 * Math.sin(7 * i);
    const crust = (i % 3 === 1 ? .022 : .155) * heat;
    const sides = i % 3 === 0 ? 6 : 5;
    const tip = vertex(x + .018 * Math.sin(a), y + rise, z + .012 * Math.cos(a), crust, (i % 5) * .064);
    for (let j = 0; j < sides; j++) {
      const turn = a + j * Math.PI * 2 / sides, k = i * 17 + j * 13;
      const width = span * (1 + .17 * Math.sin(k * 5));
      const dx = width * Math.cos(turn), dz = -.68 * width * Math.sin(turn);
      // On the rim the base sits on the grate, with no floating hot lip.
      const edge = THREE.MathUtils.smoothstep(Math.hypot((x+dx)/.40, (z+dz)/.18), .66, 1);
      vertex(x + dx, (y - .017) * (1 - edge), z + dz, heat * (1 - .96 * edge));
      vertex(x + dx * .76, y + rise * (.67 + .18 * Math.cos(k)), z + dz * .73,
        k % 5 === 0 ? heat * .99 : crust + .045, k % 4 === 1 ? .26 : .02);
      const low = tip + 1 + 2 * j, next = tip + 1 + 2 * ((j + 1) % sides);
      faces.push(low, next, next + 1, low, next + 1, low + 1, tip, low + 1, next + 1);
    }
  }
  // Basic lighting needs just position and colour. Neighbours share their
  // edges, including the colour gradient from the molten base to the crust.
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  geometry.setIndex(faces);
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true }));
  mesh.name = 'forge.street-coals';
  return mesh;
}

export class TownEntrance {
  readonly root = new THREE.Group();
  private readonly smoke: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  private readonly smokePositions = new Float32Array(18 * 3);
  private readonly smokeColours = new Float32Array(18 * 4);
  private readonly ripples: THREE.InstancedMesh;
  private readonly rippleBases: ModelPlacement[] = [];
  private readonly transform = new THREE.Object3D();
  private disposed = false;
  private smokeOrigin = new THREE.Vector3(76.8, 5.8, 76);
  private coals: THREE.MeshBasicMaterial | null = null;
  private readonly forgeGlow = worldLight(0xffa456, 3.2, 5.5, 2);
  private footprints: readonly EnvironmentFootprint[] = [];
  private understorySignature = '';

  constructor(private readonly models: ModelLibrary, private readonly state: GameState) {
    this.root.name = 'town-entrance';
    const smokeGeometry = new THREE.BufferGeometry();
    smokeGeometry.setAttribute('position', new THREE.BufferAttribute(this.smokePositions, 3));
    smokeGeometry.setAttribute('color', new THREE.BufferAttribute(this.smokeColours, 4));
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 32;
    const context = canvas.getContext('2d')!;
    const gradient = context.createRadialGradient(16, 16, 0, 16, 16, 16);
    gradient.addColorStop(0, 'rgba(255,255,255,.8)'); gradient.addColorStop(1, 'rgba(255,255,255,0)');
    context.fillStyle = gradient; context.fillRect(0, 0, 32, 32);
    this.smoke = new THREE.Points(smokeGeometry, new THREE.PointsMaterial({
      map: new THREE.CanvasTexture(canvas), vertexColors: true, size: 1.4,
      transparent: true, depthWrite: false,
    }));
    this.smoke.name = 'entrance.forge-smoke';
    this.smoke.frustumCulled = false;
    this.root.add(this.smoke);
    this.ripples = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.58, 0.025),
      new THREE.MeshBasicMaterial({ color: 0xa9e0ce, transparent: true, opacity: .28, depthWrite: false }), 64);
    this.ripples.name = 'entrance.water-ripples';
    this.root.add(this.ripples);
  }

  build(footprints: readonly EnvironmentFootprint[]): void {
    for (const _ of this.buildSteps(footprints)) { /* run to the end */ }
  }

  /** `build`, yielding between its pieces: the gate alone is ~115 ms of sculpting at phone speed. */
  *buildSteps(footprints: readonly EnvironmentFootprint[]): Generator<void, void> {
    this.footprints = footprints;
    const planting = entrancePlanting(this.state.seed, footprints);
    const byKey = new Map<ModelAssetKey, ModelPlacement[]>();
    for (const plant of planting) {
      const group = byKey.get(plant.key) ?? []; group.push(plant); byKey.set(plant.key, group);
    }
    for (const [key, placements] of byKey) void this.batch(key, placements);
    yield;
    yield* this.syncUnderstorySteps();
    yield;
    yield* this.buildRiverbankSteps();
    yield;
    buildWoodlandGate(this.root);
    if (gateStudy()) yield* dressGatewaySteps(this.root);
  }

  syncUnderstory(): void {
    for (const _ of this.syncUnderstorySteps()) { /* run to the end */ }
  }

  private *syncUnderstorySteps(): Generator<void, void> {
    const signature = `cover:${this.state.buildings.map(b => `${b.id}:${b.tileX}:${b.tileY}:${b.rotated}`).join('|')}`;
    if (signature === this.understorySignature) return;
    this.understorySignature = signature;
    const old = this.root.getObjectByName('grove.wind-swept-understory') as THREE.InstancedMesh | undefined;
    if (old) { old.removeFromParent(); old.geometry.dispose(); (old.material as THREE.Material).dispose(); old.dispose(); }
    yield* buildUnderstorySteps(this.root, this.state, this.footprints);
  }

  private async batch(key: ModelAssetKey, placements: readonly ModelPlacement[], height?: number): Promise<void> {
    if (!placements.length) return;
    try {
      // Entrance scenery is never recoloured or faded, so its batches share materials.
      const batch = await this.models.instantiateBatch(key, placements, height, undefined, undefined, true);
      if (this.disposed) { this.disposeMaterials(batch); return; }
      this.root.add(batch);
    } catch (error) { console.warn(`[3d] Unable to load entrance scenery ${key}`, error); }
  }

  private async model(parent: THREE.Group, key: ModelAssetKey, x: number, y: number, z: number,
    height?: number, rotation = 0, fit?: { width: number; depth?: number }): Promise<THREE.Group> {
    const model = await this.models.instantiate(key, height === undefined ? {} : { targetHeight: height });
    if (this.disposed) { this.disposeMaterials(model); return model; }
    if (fit) {
      const size = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());
      model.scale.x *= fit.width / size.x;
      if (fit.depth !== undefined) model.scale.z *= fit.depth / size.z;
    }
    model.position.set(x, y, z); model.rotation.y = rotation;
    parent.add(model);
    return model;
  }

  private *buildRiverbankSteps(): Generator<void, void> {
    const pebbles: ModelPlacement[] = [];
    const reeds: ModelPlacement[] = [];
    const deck: ModelPlacement[] = [];
    const rails: ModelPlacement[] = [];
    const approachStones: ModelPlacement[] = [];
    const isWater = (x: number, z: number) => ['shallow-water', 'deep-water'].includes(terrainAt(this.state.seed, this.state.currentArea, x, z));
    const isBridge = (x: number, z: number) => terrainAt(this.state.seed, this.state.currentArea, x, z) === 'bridge';
    for (let z = 72; z <= 100; z++) for (let x = 51; x <= 65; x++) {
      if (x === 51 && z % 5 === 4) yield;
      const kind = terrainAt(this.state.seed, this.state.currentArea, x, z);
      const h = coordinateHash(this.state.seed ^ 0x42414e4b, x, z);
      if (kind === 'ground' && z === 84 && x >= 53 && x <= 56 && isRoadPosition('0,0',x+.5,z+.5)) {
        approachStones.push({x:x+.5,y:.002,z:z+.5,rotation:h,scale:.7});
      }
      if (kind === 'bridge') {
        deck.push({ x: x + .5, y: .117, z: z + .5 });
        // Rails run the full length of both long edges, never across the
        // approach, so each side of the crossing reads as one straight line.
        for (const dz of [-1, 1]) if (!isBridge(x, z + dz)) rails.push({ x: x + .5, y: .1, z: z + .5 + dz * .49 });
      }
      if (isWater(x, z)) {
        if (!riverLook && h > .72 && this.rippleBases.length < 64) this.rippleBases.push({ x: x + .5, y: .007, z: z + .5, rotation: h });
      }
      if (kind !== 'ground' || isRoadPosition('0,0', x + .5, z + .5, .6)) continue;
      if (![[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dz]) => isWater(x + dx!, z + dz!))) continue;
      pebbles.push({ x: x + .25 + h * .5, y: -.025, z: z + .4, rotation: h * 6, scale: .6 + h });
      if (h > .25) reeds.push({ x: x + .5, y: -.04, z: z + .5, rotation: h * 6, scale: .9 + h * .4 });
    }
    void this.batch('entrance.pebble', pebbles);
    void this.batch('entrance.fern', reeds);
    // Source floor is 2m wide and .02m high: normalize to an exact 1m tile.
    yield;
    if (gateStudy()) buildOakDeck(this.root, deck);
    else void this.batch('entrance.deck', deck, .0101);
    void this.batch('entrance.railing', rails, .4);
    void this.batch('entrance.path-stone',approachStones,.06);
    this.ripples.count = this.rippleBases.length;
  }

  /**
   * Quaternius modular forge on the shared walk-in shell: the walls stand on
   * the same lines the simulation collides with, and the doorway is the one
   * the player walks through. The leaf itself is hung by the renderer so it
   * can swing.
   */
  async buildForge(group: THREE.Group, building: TownBuildingDefinition, ruined: boolean, mended = false): Promise<THREE.Material[]> {
    if (hasShopModel(building)) {
      this.smoke.visible = false;
      await loadShopModels(building.areaKey);
      const shop = shopModel('weaponsmith', ruined ? 'ruined' : mended ? 'rebuilt' : 'whole');
      if (shop) return this.lightForge(group, building, shop, !ruined && isMaraForgeLit(this.state));
    }
    if (ruined) {
      this.forgeGlow.userData.lit = false;
      this.smoke.visible = false;
      const remains = await buildStyledSettlement(new QuaterniusArt(this.models, group), group, building, true);
      if (gateStudy()) dressForge(group);
      return remains;
    }
    const shell = townBuildingShell(building);
    const width = shell.right - shell.left, depth = shell.bottom - shell.top, wallHeight = settlementWallHeight(building);
    const jobs: Promise<THREE.Group>[] = [];
    const modules = new Map<string, {key:ModelAssetKey;height:number|undefined;fit:{width:number;depth?:number}|undefined;placements:ModelPlacement[]}>();
    const add = (key: ModelAssetKey,x:number,y:number,z:number,height?:number,rotation=0,fit?:{width:number;depth?:number}) => {
      const id = `${key}:${height}:${fit?.width}:${fit?.depth}`;
      const batch = modules.get(id) ?? {key,height,fit,placements:[]};
      batch.placements.push({x,y,z,rotation}); modules.set(id,batch);
    };
    const panels = settlementModules(building);
    for (const piece of panels) {
      if (piece.key === 'entrance.roof' || piece.key === 'town.lantern') continue;
      add(piece.key, piece.x, piece.y, piece.z, piece.height, piece.rotation ?? 0,
        piece.width === undefined ? undefined : {width: piece.width});
    }
    add('entrance.roof',0,wallHeight-.05,0,2.1,0,{width:width+.65,depth:depth+.7});
    const lining = addRoofUnderside(group, width + .63, depth + .68, wallHeight - .06);
    add('entrance.vine',-width/2-.08,.3,.55,1.7,-Math.PI/2);
    add('entrance.wagon',-1.45,0,-depth/2-.7,.95,Math.PI/2);
    const doorAlong = shell.door.along - shell.tilesWide / 2;
    const lit = isMaraForgeLit(this.state);
    if (lit) add('town.lantern',doorAlong+1.18,1.83,depth/2+.24,.6);
    // The foundation's top is flush with the room floor.
    const foundation = new THREE.Mesh(new THREE.BoxGeometry(width+.14,.18,depth+.14),
      new THREE.MeshStandardMaterial({color:0x68675a,roughness:1}));
    foundation.position.y=-.07; foundation.receiveShadow=true; group.add(foundation);
    // A shallow forge opening with emissive coals adds depth without a shadow light.
    const recess = new THREE.Mesh(new THREE.BoxGeometry(.85,.78,.12), new THREE.MeshStandardMaterial({color:0x231d18,roughness:1}));
    recess.position.set(-2.03,.7,depth/2+.13); group.add(recess);
    const coals = new THREE.Mesh(new THREE.PlaneGeometry(.61,.39),new THREE.MeshStandardMaterial({
      color:lit ? 0xd97838 : 0x312b27,emissive:0xff6b20,emissiveIntensity:lit ? 2.5 : 0,roughness:1}));
    coals.name = 'forge.street-coals';
    coals.position.set(-2.03,.48,depth/2+.2); group.add(coals);
    this.forgeGlow.position.set(-2.03,1,depth/2+.65); this.forgeGlow.userData.lit=lit; group.add(this.forgeGlow);
    this.smoke.visible=lit;
    this.smokeOrigin.set(group.position.x+1.9,6.18,group.position.z-.75);
    const bench = elarisPublicWorkbenchCenterPx();
    const craftMaterials = [...buildForgeCraft(group, depth, false, { panels, width }), ...buildMaraForgeEntrance(group, doorAlong, depth / 2,
      bench.x / TILE_SIZE - group.position.x, bench.y / TILE_SIZE - group.position.z, lit)];
    if (gateStudy()) dressForge(group);
    const architecture = new THREE.Group(); architecture.name = 'architecture.shell'; group.add(architecture);
    for (const {key,height,fit,placements} of modules.values()) {
      if (placements.length === 1) {
        const p = placements[0]!;
        jobs.push(this.model(architecture,key,p.x,p.y,p.z,height,p.rotation,fit).then(model => {
          if (key === 'entrance.roof') finishRoof(model, 0x98624e);
          return model;
        }));
      } else {
        jobs.push(this.models.instantiateBatch(key,placements,height,fit).then(batch=>{
          if (this.disposed) { this.disposeMaterials(batch); return batch; }
          batch.traverse(child=>{if(child instanceof THREE.Mesh)child.castShadow=true;});
          architecture.add(batch); return batch;
        }));
      }
    }
    const models = await Promise.allSettled(jobs);
    const materials = new Set<THREE.Material>(craftMaterials);
    lining.traverse(child => { if (child instanceof THREE.Mesh && child.material instanceof THREE.Material) materials.add(child.material); });
    for (const result of models) {
      if(result.status==='rejected') { console.warn('[3d] Unable to load forge module', result.reason); continue; }
    }
    for (const material of batchArchitecture(architecture, wallHeight)) materials.add(material);
    materials.add(foundation.material); materials.add(recess.material); materials.add(coals.material);
    group.userData.entranceForgeReady = true;
    group.userData.doorTile = building.door;
    return [...materials];
  }

  /**
   * The Blender forge with its street fire: coals, their glow and the smoke.
   * A rebuilt forge stands dark, lamps and all, until Mara is home to light it.
   */
  private lightForge(group: THREE.Group, building: TownBuildingDefinition,
    shop: NonNullable<ReturnType<typeof shopModel>>, lit: boolean): THREE.Material[] {
    const materials: THREE.Material[] = [shop.material];
    shop.material.userData.lampsLit.value = lit ? 1 : 0;
    group.add(shop.root);
    const shell = townBuildingShell(building), front = (shell.bottom - shell.top) / 2;
    this.forgeGlow.userData.lit = lit; this.smoke.visible = lit;
    if (lit) {
      const coals = streetCoals();
      coals.position.set(FORGE_HEARTH.x, FORGE_HEARTH.y, front + FORGE_HEARTH.out);
      group.add(coals); materials.push(coals.material); this.coals = coals.material;
      this.forgeGlow.position.set(FORGE_HEARTH.x, 1.05, front + .85); group.add(this.forgeGlow);
      this.smokeOrigin.set(group.position.x + FORGE_HEARTH.x, FORGE_HEARTH.stackTop, group.position.z + front + .16);
    }
    group.userData.entranceForgeReady = group.userData.quaterniusReady = true;
    group.userData.doorTile = building.door;
    return materials;
  }

  update(time: number, reducedMotion: boolean): void {
    const seconds = reducedMotion ? 0 : time / 1000;
    for(let i=0;i<18;i++) {
      const age = ((seconds*.15+i/18)%1);
      this.smokePositions.set([this.smokeOrigin.x + age*1.4 + Math.sin(i*2.3+seconds*.3)*age*.2,
        this.smokeOrigin.y+age*3.1, this.smokeOrigin.z+age*.45],i*3);
      // Dark and thick from the stack, thinning and paling as it drifts.
      const tone=.018+age*age*.16;
      this.smokeColours.set([tone*1.04,tone,tone*.97,Math.min(1,age*9)*(1-age)*.95],i*4);
    }
    for (const name of ['position','color']) (this.smoke.geometry.getAttribute(name) as THREE.BufferAttribute).needsUpdate=true;
    this.forgeGlow.intensity=3.1+(reducedMotion?0:Math.sin(seconds*7)*.18);
    // The coals breathe with their glow, as if someone were at the bellows.
    this.coals?.color.setScalar(.92+(reducedMotion?0:Math.sin(seconds*1.7)*.10+Math.sin(seconds*7)*.04));
    this.rippleBases.forEach((p,i)=>{
      this.transform.position.set(p.x+Math.sin(seconds*.3+i)*.12,p.y,p.z+Math.cos(seconds*.2+i)*.08);
      this.transform.rotation.set(-Math.PI/2,0,.1);
      this.transform.scale.set(0.6+Math.sin(seconds*.7+i)*.25,1,1);
      this.transform.updateMatrix(); this.ripples.setMatrixAt(i,this.transform.matrix);
    });
    this.ripples.instanceMatrix.needsUpdate=true;
  }

  /** Called before the renderer disposes the root's geometry and materials. */
  retire(): void { this.disposed = true; this.smoke.material.map?.dispose(); }

  private disposeMaterials(root: THREE.Object3D): void {
    const materials = new Set<THREE.Material>();
    root.traverse(child=>{if(child instanceof THREE.Mesh) for(const m of Array.isArray(child.material)?child.material:[child.material])materials.add(m);});
    for(const material of materials)material.dispose();
  }
}
