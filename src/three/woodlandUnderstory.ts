import { isElarisWaystonePlaza } from '../content/townDefences';
import * as THREE from 'three';
import { isRoadPosition } from '../content/roads';
import { terrainAt } from '../simulation/landscape';
import type { GameState } from '../simulation/state';
import { isInsideBufferedFootprint, type EnvironmentFootprint } from './environmentComposition';
import { artNoise } from './visualNoise';
import { effectiveBuildingDimensions } from '../simulation/buildingGeometry';
import { REGIONAL_ART } from './regionalPalette';

const breezeTime = { value: 0 };
export function updateUnderstory(time: number, reducedMotion: boolean): void { breezeTime.value = reducedMotion ? 0 : time / 1000; }

export function understoryPlacements(state: GameState, footprints: readonly EnvironmentFootprint[]): THREE.Vector3[] {
  const occupied = [...footprints, ...state.buildings.map(building => ({ tileX: building.tileX, tileY: building.tileY,
    ...effectiveBuildingDimensions(building) }))];
  const result: THREE.Vector3[] = [];
  for (let i = 0; i < 3900; i++) {
    const x = 39 + artNoise(state.seed ^ 0x47524f56, i, 1) * 44;
    const z = 69 + artNoise(state.seed ^ 0x53414745, i, 2) * 31;
    const cluster = artNoise(state.seed, Math.floor(x / 2.5), Math.floor(z / 2.5));
    if (cluster < .38 || (x > 58 && i % 3 !== 0)) continue;
    if (isElarisWaystonePlaza(x,z) || isRoadPosition('0,0', x, z, .6) || isInsideBufferedFootprint({ x, z }, occupied, .7)) continue;
    if (terrainAt(state.seed, state.currentArea, Math.floor(x), Math.floor(z)) !== 'ground') continue;
    result.push(new THREE.Vector3(x, -.075, z));
  }
  return result;
}

/** Bent, tapered blades share one draw; wind never uploads instance matrices. */
export function buildUnderstory(parent: THREE.Group, state: GameState, footprints: readonly EnvironmentFootprint[]): void {
  const placements = understoryPlacements(state, footprints);
  buildGroundCover(parent,state,placements,'grove.wind-swept-understory');
}

export function regionalCoverPlacements(state:GameState,cellX:number,cellZ:number,footprints:readonly EnvironmentFootprint[]):THREE.Vector3[] {
  const occupied=[...footprints,...state.buildings.map(b=>({tileX:b.tileX,tileY:b.tileY,...effectiveBuildingDimensions(b)}))];
  const result:THREE.Vector3[]=[];
  for(let i=0;i<REGIONAL_ART[state.currentArea.theme].coverDensity;i++) {
    const x=cellX*12+.3+artNoise(state.currentArea.seed^0x47524153,cellX*157+i,cellZ)*11.4;
    const z=cellZ*12+.3+artNoise(state.currentArea.seed^0x53454544,cellX,cellZ*157+i)*11.4;
    if(x<0||x>=160||z<0||z>=160)continue;
    if(state.currentArea.key==='0,0'&&x>=39&&x<=84&&z>=65&&z<=104)continue;
    if(artNoise(state.currentArea.seed,Math.floor(x/2.8),Math.floor(z/2.8))<.27)continue;
    if((state.currentArea.key==='0,0' && isElarisWaystonePlaza(x,z))||isRoadPosition(state.currentArea.key,x,z,.6)||isInsideBufferedFootprint({x,z},occupied,.7))continue;
    if(terrainAt(state.seed,state.currentArea,Math.floor(x),Math.floor(z))!=='ground')continue;
    result.push(new THREE.Vector3(x,-.075,z));
  }
  return result;
}

export function buildGroundCover(parent:THREE.Group,state:GameState,placements:readonly THREE.Vector3[],name:string):void {
  if (!placements.length) return;
  const profile=REGIONAL_ART[state.currentArea.theme];
  const positions: number[] = [], colors: number[] = [];
  const bottom = new THREE.Color(profile.grass[0]), tip = new THREE.Color(profile.grass[1]), color = new THREE.Color();
  for (let blade = 0; blade < 5; blade++) {
    const angle = blade * 2.399, height = (.25 + (blade % 3) * .09)*(state.currentArea.theme==='marsh'?1.6:state.currentArea.theme==='mountain'?.65:1);
    const point = (row: number, side: number): number[] => {
      const t = row / 3, width = .045 * (1 - t) + .002;
      const bend = t * t * .16, radial = .10 * (blade % 2);
      return [Math.cos(angle) * (bend + radial) + Math.sin(angle) * width * side,
        t * height, Math.sin(angle) * (bend + radial) - Math.cos(angle) * width * side];
    };
    for (let row = 0; row < 3; row++) for (const [r, side] of [[row, -1], [row + 1, -1], [row, 1],
      [row, 1], [row + 1, -1], [row + 1, 1]]) {
      positions.push(...point(r!, side!));
      color.copy(bottom).lerp(tip, r! / 3); colors.push(color.r, color.g, color.b);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3)); geometry.computeVertexNormals();
  geometry.computeBoundingSphere();geometry.boundingSphere!.radius+=.22;
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 1,
    emissive: 0x547547, emissiveIntensity: .08 });
  material.onBeforeCompile = shader => {
    shader.uniforms.uUnderstoryTime = breezeTime;
    shader.vertexShader = `uniform float uUnderstoryTime;\n${shader.vertexShader}`.replace('#include <begin_vertex>',
      `#include <begin_vertex>
       float bladeBreeze=sin(uUnderstoryTime*1.25+instanceMatrix[3].x*.64+instanceMatrix[3].z*.47);
       transformed.x+=bladeBreeze*position.y*position.y*.24;`);
  };
  material.customProgramCacheKey = () => 'woodland-understory-v1';
  const mesh = new THREE.InstancedMesh(geometry, material, placements.length), transform = new THREE.Object3D();
  mesh.name = name; mesh.receiveShadow = true;
  placements.forEach((position, i) => {
    const variation = artNoise(state.seed, i, 73);
    transform.position.copy(position); transform.rotation.y = variation * Math.PI * 2;
    transform.scale.setScalar(.7 + variation * .8); transform.updateMatrix(); mesh.setMatrixAt(i, transform.matrix);
    mesh.setColorAt(i, new THREE.Color().setHSL(.19 + variation * .07, .25, .72 + variation * .12));
  });
  mesh.computeBoundingSphere(); parent.add(mesh);
}
