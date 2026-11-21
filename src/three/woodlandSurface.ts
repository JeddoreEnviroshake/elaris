import * as THREE from 'three';
import { areaFrame } from './areaFrame';
import { roadsForArea } from '../content/roads';
import { WORLD_TILES } from '../config/platform';
import { townBuildingsInArea } from '../content/townBuildings';

/** A presentation-only signed distance field. Continuous road curves replace
 * staircase tile edges; collision, construction and saved terrain stay intact. */
export function woodlandSurfaceData(areaKey: string, resolution = WORLD_TILES * 2): Uint8Array {
  return drain(woodlandSurfaceDataSteps(areaKey, resolution));
}

/** Run a build generator to completion. */
export function drain<T>(steps: Generator<void, T>): T {
  let step = steps.next();
  while (!step.done) step = steps.next();
  return step.value;
}

/** `woodlandSurfaceData`, yielding between row bands so it can be spread over frames. */
export function* woodlandSurfaceDataSteps(areaKey: string, resolution = WORLD_TILES * 2): Generator<void, Uint8Array> {
  const data = new Uint8Array(resolution * resolution * 4);
  const roads = roadsForArea(areaKey), buildings = townBuildingsInArea(areaKey);
  const band = Math.max(1, Math.floor(16384 / resolution));
  for (let row = 0; row < resolution; row++) for (let col = 0; col < resolution; col++) {
    if (col === 0 && row % band === band - 1) yield;
    const x = (col + .5) * WORLD_TILES / resolution, z = (row + .5) * WORLD_TILES / resolution;
    let distance = roads.square ? roads.square.radius - Math.hypot(x - roads.square.x, z - roads.square.y) : -100;
    for (const { start, end, width } of roads.segments) {
      const dx = end.x - start.x, dz = end.y - start.y, length = dx * dx + dz * dz;
      const t = length ? THREE.MathUtils.clamp(((x - start.x) * dx + (z - start.y) * dz) / length, 0, 1) : 0;
      distance = Math.max(distance, width / 2 - Math.hypot(x - start.x - dx * t, z - start.y - dz * t));
    }
    let foundation = 0;
    for (const { footprint: f } of buildings) {
      const dx = Math.max(f.tileX - x, 0, x - f.tileX - f.tilesWide);
      const dz = Math.max(f.tileY - z, 0, z - f.tileY - f.tilesHigh);
      foundation = Math.max(foundation, 1 - Math.min(1, Math.hypot(dx, dz) / .95));
    }
    const index = (row * resolution + col) * 4;
    data[index] = Math.round(THREE.MathUtils.clamp(.5 + distance / 4, 0, 1) * 255);
    data[index + 1] = Math.round(foundation * 255);
    data[index + 2] = areaKey === '0,0' ? 255 : 0;
    data[index + 3] = 255;
  }
  return data;
}

export function woodlandSurfaceTexture(areaKey: string, size = WORLD_TILES * 2): THREE.DataTexture {
  return drain(woodlandSurfaceTextureSteps(areaKey, size));
}

export function* woodlandSurfaceTextureSteps(areaKey: string, size = WORLD_TILES * 2): Generator<void, THREE.DataTexture> {
  const texture = new THREE.DataTexture(yield* woodlandSurfaceDataSteps(areaKey, size), size, size);
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

/** Used by both the paving and dirt; a little grass returns between edge stones. */
export function softenStreet(root: THREE.Object3D, surface: THREE.Texture, slotOrigin: THREE.Vector2 = areaFrame.origin): void {
  root.traverse(child => {
    if (!(child instanceof THREE.Mesh)) return;
    for (const material of Array.isArray(child.material) ? child.material : [child.material]) {
      if (!(material instanceof THREE.MeshStandardMaterial) || material.userData.softStreet) continue;
      material.userData.softStreet = true;
      material.transparent = true; material.forceSinglePass = true;
      material.onBeforeCompile = shader => {
        shader.uniforms.uWoodlandSurface = { value: surface };
        shader.uniforms.uSlotOrigin = { value: slotOrigin };
        shader.vertexShader = `uniform vec2 uSlotOrigin; varying vec2 vStreetWorld;\n${shader.vertexShader}`.replace('#include <begin_vertex>',
          `#include <begin_vertex>
           vec4 streetPosition=vec4(position,1.);
           #ifdef USE_INSTANCING
             streetPosition=instanceMatrix*streetPosition;
           #endif
           vStreetWorld=(modelMatrix*streetPosition).xz-uSlotOrigin;`);
        shader.fragmentShader = `varying vec2 vStreetWorld; uniform sampler2D uWoodlandSurface;\n${shader.fragmentShader}`
          .replace('#include <color_fragment>', `#include <color_fragment>
            float street=texture2D(uWoodlandSurface,vStreetWorld/160.).r;
            float wear=sin(vStreetWorld.x*17.+sin(vStreetWorld.y*13.))*sin(vStreetWorld.y*21.);
            diffuseColor.a *= smoothstep(.455,.55,street+wear*.014);
            diffuseColor.rgb *= mix(vec3(.60,.72,.50),vec3(1.06,1.03,.93),smoothstep(.48,.72,street));
            diffuseColor.rgb *= .97+.03*sin(vStreetWorld.x*.8+vStreetWorld.y*.4);`)
          .replace('#include <alphatest_fragment>', 'if(diffuseColor.a<.015)discard;\n#include <alphatest_fragment>');
      };
      material.customProgramCacheKey = () => 'woodland-street-v2'; material.needsUpdate = true;
    }
  });
}
