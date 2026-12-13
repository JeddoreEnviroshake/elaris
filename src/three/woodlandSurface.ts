import * as THREE from 'three';
import { artNoise } from './visualNoise';
import { areaFrame } from './areaFrame';
import { roadsForArea } from '../content/roads';
import { WORLD_TILES } from '../config/platform';
import { townBuildingsInArea } from '../content/townBuildings';
import { ELARIS_WATER_TEMPLE as lake } from '../content/elarisWaters';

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
      // Skip the distance calculation outside the soft contact band.
      if (x < f.tileX - 2 || x > f.tileX + f.tilesWide + 2 ||
          z < f.tileY - 2 || z > f.tileY + f.tilesHigh + 2) continue;
      const dx = Math.max(f.tileX - x, 0, x - f.tileX - f.tilesWide);
      const dz = Math.max(f.tileY - z, 0, z - f.tileY - f.tilesHigh);
      const falloff = Math.max(0, 1 - Math.sqrt(dx * dx + dz * dz) / 2);
      foundation = Math.max(foundation, falloff * falloff);
    }
    // Perturb only the verge. Keep road centres and area borders stable.
    if (Math.abs(distance) < .9 && x > 1 && z > 1 && x < WORLD_TILES - 1 && z < WORLD_TILES - 1) {
      distance += (artNoise(0x56455247, Math.floor(x * 2), Math.floor(z * 2)) - .5) * .54;
    }
    // Faint wagon ruts fade before the western border and the stone gate.
    if (areaKey === '0,0' && x > 4 && x < 57 && Math.abs(z - 85) < 1.4) {
      const track = Math.abs(z - 85 - .1 * Math.sin(x * .53));
      const wear = Math.max(0, 1 - Math.abs(track - .75) / .53);
      const fade = Math.min(1, (x - 4) / 6, (57 - x) / 4);
      foundation = Math.max(foundation, wear * fade * (.44 + .30 * artNoise(72, col, row)));
    }
    const index = (row * resolution + col) * 4;
    data[index] = Math.round(THREE.MathUtils.clamp(.5 + distance / 4, 0, 1) * 255);
    data[index + 1] = Math.round(foundation * 255);
    // Blue holds the damp margin, independent of road wear and dynamic shade.
    const dx = x - lake.tileX - .5, dz = z - lake.tileY - .5;
    if (areaKey === '0,0' && Math.abs(dx) < lake.lakeRadiusX + 4 && Math.abs(dz) < lake.lakeRadiusY + 4) {
      const bank = (Math.hypot(dx / lake.lakeRadiusX, dz / lake.lakeRadiusY) - 1) * lake.lakeRadiusY;
      const island = (1 - Math.hypot(dx / lake.islandRadiusX, dz / lake.islandRadiusY)) * lake.islandRadiusY;
      const edge = Math.max(bank,island) + .55 * artNoise(593,col,row);
      data[index + 2] = Math.round(255 * (1 - THREE.MathUtils.smoothstep(edge, .15, 2.85)));
    }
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
            vec2 mask=texture2D(uWoodlandSurface,vStreetWorld/160.).rg;
            float street=mask.r;
            float wear=sin(vStreetWorld.x*17.+sin(vStreetWorld.y*13.))*sin(vStreetWorld.y*21.);
            diffuseColor.a *= smoothstep(.43,.57,street+wear*.045);
            diffuseColor.rgb *= mix(vec3(.38,.49,.31),vec3(1.04,1.01,.97),smoothstep(.48,.72,street));
            diffuseColor.rgb *= (.91+.09*sin(vStreetWorld.x*.8+vStreetWorld.y*.4))*(1.-.53*mask.g);`)
          .replace('#include <alphatest_fragment>', 'if(diffuseColor.a<.015)discard;\n#include <alphatest_fragment>');
      };
      material.customProgramCacheKey = () => 'woodland-street-v2'; material.needsUpdate = true;
    }
  });
}
