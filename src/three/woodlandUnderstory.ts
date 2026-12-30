import { inCivicCourtyard } from '../content/elarisLots';
import { inWaystoneClearing } from '../content/townDefences';
import { hollowLandscape } from './hollowStage';
import * as THREE from 'three';
import { disposeSharedMaterial, shareMaterial } from './sharedMaterials';
import { isRoadPosition } from '../content/roads';
import { terrainAt } from '../simulation/landscape';
import type { GameState } from '../simulation/state';
import { isInsideBufferedFootprint, type EnvironmentFootprint } from './environmentComposition';
import { artNoise } from './visualNoise';
import { effectiveBuildingDimensions } from '../simulation/buildingGeometry';
import { REGIONAL_ART } from './regionalPalette';
import { surfaceMotion } from './surfaceMotion';
import { forestLook, meadowGrass } from './forest';

const breezeTime = { value: 0 };
export function updateUnderstory(time: number, reducedMotion: boolean): void {
  breezeTime.value = reducedMotion ? 0 : time / 1000;
}

export function understoryPlacements(state: GameState, footprints: readonly EnvironmentFootprint[]): THREE.Vector3[] {
  const steps = understoryPlacementSteps(state, footprints);
  for (;;) { const next = steps.next(); if (next.done) return next.value; }
}

/** `understoryPlacements`, yielding every few hundred candidates: 3,900 road and terrain tests ran ~30 ms at phone speed. */
export function* understoryPlacementSteps(state: GameState, footprints: readonly EnvironmentFootprint[]): Generator<void, THREE.Vector3[]> {
  const occupied = [...footprints, ...state.buildings.map(building => ({ tileX: building.tileX, tileY: building.tileY,
    ...effectiveBuildingDimensions(building) }))];
  const result: THREE.Vector3[] = [];
  for (let i = 0; i < 3900; i++) {
    if (i % 500 === 499) yield;
    // Carry the grove across the western approach, concentrating a share
    // of the existing tufts along both shoulders of the main road.
    const x = 24 + artNoise(state.seed ^ 0x47524f56, i, 1) * 59;
    const t = artNoise(state.seed ^ 0x53414745, i, 2);
    const z = x < 57 && i % 4 === 0 ? 85 + (i % 8 ? 1 : -1) * (2.72 + t * 2.3) : 69 + t * 31;
    const cluster = artNoise(state.seed, Math.floor(x / 2.5), Math.floor(z / 2.5));
    if (cluster < .40 || (x > 58 && i % 3 !== 0)) continue;
    if ((inWaystoneClearing(x,z) || inCivicCourtyard(x,z)) || isRoadPosition('0,0', x, z, .6) || isInsideBufferedFootprint({ x, z }, occupied, .7)) continue;
    if (terrainAt(state.seed, state.currentArea, Math.floor(x), Math.floor(z)) !== 'ground') continue;
    result.push(new THREE.Vector3(x, -.075, z));
  }
  return result;
}

/** Bent, tapered blades share one draw; wind never uploads instance matrices. */
export function buildUnderstory(parent: THREE.Group, state: GameState, footprints: readonly EnvironmentFootprint[]): void {
  for (const _ of buildUnderstorySteps(parent, state, footprints)) { /* run to the end */ }
}

export function* buildUnderstorySteps(parent: THREE.Group, state: GameState, footprints: readonly EnvironmentFootprint[]): Generator<void, void> {
  const placements = yield* understoryPlacementSteps(state, footprints);
  yield;
  buildGroundCover(parent,state,placements,'grove.wind-swept-understory');
}

export function regionalCoverPlacements(state:GameState,cellX:number,cellZ:number,footprints:readonly EnvironmentFootprint[]):THREE.Vector3[] {
  const occupied=[...footprints,...state.buildings.map(b=>({tileX:b.tileX,tileY:b.tileY,...effectiveBuildingDimensions(b)}))];
  const result:THREE.Vector3[]=[];
  for(let i=0;i<REGIONAL_ART[state.currentArea.theme].coverDensity;i++) {
    const x=cellX*12+.3+artNoise(state.currentArea.seed^0x47524153,cellX*157+i,cellZ)*11.4;
    const z=cellZ*12+.3+artNoise(state.currentArea.seed^0x53454544,cellX,cellZ*157+i)*11.4;
    if(x<0||x>=160||z<0||z>=160)continue;
    if(state.currentArea.key==='0,0'&&x>=24&&x<=84&&z>=69&&z<=100)continue;
    if(artNoise(state.currentArea.seed,Math.floor(x/2.8),Math.floor(z/2.8))<.27)continue;
    if((state.currentArea.key==='0,0' && (inWaystoneClearing(x,z) || inCivicCourtyard(x,z)))||isRoadPosition(state.currentArea.key,x,z,.6)||isInsideBufferedFootprint({x,z},occupied,.7))continue;
    if(terrainAt(state.seed,state.currentArea,Math.floor(x),Math.floor(z))!=='ground')continue;
    result.push(new THREE.Vector3(x,-.075,z));
  }
  return result;
}

function bladeGeometry(state:GameState, grove:boolean) {
  const profile=REGIONAL_ART[state.currentArea.theme];
  const positions: number[] = [], colors: number[] = [];
  const bottom = new THREE.Color(profile.grass[0]), tip = new THREE.Color(profile.grass[1]), color = new THREE.Color();
  const rows = grove ? 2 : 3;
  for (let blade = 0; blade < 5; blade++) {
    const angle = blade * 2.399, height = (.25 + (blade % 3) * .09)*(state.currentArea.theme==='marsh'?1.6:state.currentArea.theme==='mountain'?.65:1);
    const point = (row: number, side: number): number[] => {
      const t = row / rows, width = (grove && blade % 2 ? .066 : .045) * (1 - t) + .002;
      const bend = t * t * (grove ? .24 : .16), radial = (grove ? .16 : .10) * (blade % 2);
      return [Math.cos(angle) * (bend + radial) + Math.sin(angle) * width * side,
        t * height, Math.sin(angle) * (bend + radial) - Math.cos(angle) * width * side];
    };
    for (let row = 0; row < rows; row++) for (const [r, side] of [[row, -1], [row + 1, -1], [row, 1],
      [row, 1], [row + 1, -1], [row + 1, 1]]) {
      positions.push(...point(r!, side!));
      color.copy(bottom).lerp(tip, r! / rows); colors.push(color.r, color.g, color.b);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3)); geometry.computeVertexNormals();
  if (grove) {
    // Sky-facing normals keep the thin blades from flashing between black
    // and yellow as a tuft rotates relative to the camera.
    const normal = geometry.getAttribute('normal');
    for (let i = 0; i < normal.count; i++) normal.setXYZ(i, normal.getX(i) * .35, .94, normal.getZ(i) * .35);
    geometry.normalizeNormals();
  }
  return geometry;
}

function coverTemplate(state: GameState, grove: boolean, meadow: boolean) {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 1,
    emissive: 0x547547, emissiveIntensity: .08 });
  const geometry = meadow ? meadowGrass(material) : bladeGeometry(state,grove);
  const theme = state.currentArea.theme;
  if (meadow && theme !== 'elaris' && theme !== 'meadow') {
    const tall = theme === 'marsh', alpine = theme === 'mountain';
    geometry.scale(tall ? .74 : 1, tall ? 1.6 : alpine ? .65 : 1, tall ? .74 : 1);
    const [root, tip] = REGIONAL_ART[theme].grass;
    material.color.setHex(tip).lerp(new THREE.Color(root), .36).multiplyScalar(1.62);
    material.emissive.setHex(tip);
    material.emissiveIntensity = .19;
  }
  // The cutout already sampled the same map at the same UV. Use it for
  // transmitted light too, including in the Lambert performance proxy.
  if (meadow) material.emissiveMap = null;
  geometry.computeBoundingSphere();
  geometry.boundingSphere!.radius += .22;
  material.onBeforeCompile = shader => {
    shader.uniforms.uUnderstoryTime = breezeTime;
    shader.uniforms.uBrush = surfaceMotion.grass;
    shader.uniforms.uGrassTrail = surfaceMotion.trail;
    if (meadow) {
      // Sheltered bases, warmer tips. Interpolate on the existing strips.
      shader.vertexShader = shader.vertexShader.replace('#include <color_vertex>', `#include <color_vertex>
        #ifdef USE_INSTANCING_COLOR
          vColor.rgb *= mix(vec3(.51, .61, .48), vec3(1.30, 1.15, .94), uv.y);
        #endif`);
      shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', `
        #ifdef USE_MAP
          totalEmissiveRadiance *= sampledDiffuseColor.rgb;
        #endif`);
    }
    // Both faces represent the same sunlit tuft. Three normally reverses
    // back faces, which would turn the painted sky normals toward the soil.
    if (grove || meadow) shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>',
      THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''));
    // Keep the projection hook intact for TerrainRelief, then bend the tips
    // in world space. The roots follow the exact same surface as the ground.
    const project = `#include <project_vertex>
       float gust=sin(uUnderstoryTime*1.12-dot(instanceMatrix[3].xz,vec2(.64,.38)));
       vec2 away=(modelMatrix*instanceMatrix[3]).xz-uBrush.xy;
       float along=clamp(dot(away,uGrassTrail.xy)*uGrassTrail.z,0.,1.);
       away-=uGrassTrail.xy*along;
       float press=max(0.,1.-dot(away,away)*mix(1.65,.62,uBrush.w))*uBrush.z*(1.-.58*along);
       vec2 bend=(vec2(.35,.20)*gust+away*press*1.8)*position.y*position.y;
       mvPosition+=viewMatrix*vec4(bend.x,-press*position.y*.36,bend.y,0.);
       gl_Position=projectionMatrix*mvPosition;`;
    shader.vertexShader = `uniform float uUnderstoryTime; uniform vec4 uBrush; uniform vec3 uGrassTrail;\n${shader.vertexShader}`.replace('#include <project_vertex>', project);
  };
  material.customProgramCacheKey = () => `understory-v5:${grove}:${meadow}`;
  // Relief can expand geometry bounds later. Keep the original wind envelope
  // so streamed cells built afterwards get the same bounds as the first one.
  return { material: grove ? material : shareMaterial(material), geometry, bounds: geometry.boundingSphere!.clone() };
}

const coverTemplates = new Map<string, ReturnType<typeof coverTemplate>>();

export function disposeGroundCover(): void {
  for (const { geometry, material } of coverTemplates.values()) {
    geometry.dispose();
    disposeSharedMaterial(material);
  }
  coverTemplates.clear();
}

export function buildGroundCover(parent:THREE.Group,state:GameState,placements:readonly THREE.Vector3[],name:string):void {
  if (!placements.length) return;
  const grove = name === 'grove.wind-swept-understory';
  const meadow = forestLook && (hollowLandscape || state.currentArea.key !== '1,0');
  // The entrance owns and replaces its single grove independently.
  const key = `${state.currentArea.theme}:${meadow}`;
  let template = grove ? undefined : coverTemplates.get(key);
  if (!template) {
    template = coverTemplate(state, grove, meadow);
    if (!grove) coverTemplates.set(key, template);
  }
  const { geometry, material, bounds } = template;
  const mesh = new THREE.InstancedMesh(geometry, material, placements.length), transform = new THREE.Object3D();
  mesh.name = name; mesh.receiveShadow = true;
  mesh.userData.sharedModelGeometry = !grove;
  mesh.userData.sharedModelTextures = meadow;
  const tint = new THREE.Color();
  const cell = new THREE.Sphere(), tuft = new THREE.Sphere();
  placements.forEach((position, i) => {
    // Tie each plant to its world position, independent of streaming order.
    const x = position.x + state.currentArea.x * 160, z = position.z + state.currentArea.y * 160;
    const variation = artNoise(state.seed, Math.floor(x * 16), Math.floor(z * 16));
    const growth = .5 + .3 * Math.sin(x*.54 + z*.32) + .2 * Math.sin(z*1.31 - x*.73);
    transform.position.copy(position); transform.rotation.y = variation * Math.PI * 2;
    const width = (grove ? .82 : .70) + variation * (grove ? .43 : .8);
    const height = (grove ? .36 : .56) + .56 * growth + .38 * variation;
    transform.scale.set(width, height, width * (.75 + growth * .5));
    transform.updateMatrix(); mesh.setMatrixAt(i, transform.matrix);
    cell.union(tuft.copy(bounds).applyMatrix4(transform.matrix));
    mesh.setColorAt(i, tint.setHSL(.105 + growth * .14 + variation * .035, .34, .79 + variation * .08 - growth * .14));
  });
  mesh.boundingSphere = cell;
  parent.add(mesh);
}
