import * as THREE from 'three';
import { artNoise } from './visualNoise';
import { areaFrame } from './areaFrame';
import { ELARIS_SQUARE, roadsForArea } from '../content/roads';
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
  // The distance field saturates two tiles outside the road. Reject entire
  // rows and spans before projecting samples onto a lane or measuring a cap.
  const lanes = roads.segments.map(({ start, end, width }) => {
    const dx = end.x - start.x, dz = end.y - start.y, reach = width / 2 + 2;
    return { start, dx, dz, length: dx * dx + dz * dz, half: width / 2,
      left: Math.min(start.x, end.x) - reach, right: Math.max(start.x, end.x) + reach,
      top: Math.min(start.y, end.y) - reach, bottom: Math.max(start.y, end.y) + reach };
  });
  const active: typeof lanes = [];
  const tradeRoad = areaKey !== '0,0' && roads.segments.some(({ start, end, width }) =>
    width === 4 && start.x === 0 && end.x === WORLD_TILES && start.y === 85 && end.y === 85);
  // One row per step at the default resolution: 51-row bands ran 33–44 ms at phone speed, three rows 8–10 ms.
  const band = Math.max(1, Math.floor(320 / resolution));
  for (let row = 0; row < resolution; row++) for (let col = 0; col < resolution; col++) {
    if (col === 0 && row % band === band - 1) yield;
    const x = (col + .5) * WORLD_TILES / resolution, z = (row + .5) * WORLD_TILES / resolution;
    if (col === 0) {
      active.length = 0;
      for (const lane of lanes) if (z >= lane.top && z <= lane.bottom) active.push(lane);
    }
    let distance = -2;
    if (roads.square && Math.abs(z - roads.square.y) <= roads.square.radius + 2) {
      distance = roads.square.radius - Math.hypot(x - roads.square.x, z - roads.square.y);
    }
    for (const lane of active) {
      if (x < lane.left || x > lane.right) continue;
      const { start, dx, dz, length, half } = lane;
      const t = length ? THREE.MathUtils.clamp(((x - start.x) * dx + (z - start.y) * dz) / length, 0, 1) : 0;
      distance = Math.max(distance, half - Math.hypot(x - start.x - dx * t, z - start.y - dz * t));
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
    if (Math.abs(distance) < 1.5) {
      const fade = THREE.MathUtils.smoothstep(Math.min(x,z,WORLD_TILES-x,WORLD_TILES-z), .5, 3);
      const bend = .18*Math.sin(x*1.35+z*.74) + .12*Math.sin(z*1.87-x*.92);
      distance += fade * (bend + (artNoise(0x56455247, Math.floor(x * 2), Math.floor(z * 2)) - .5) * .24)
        * (1-THREE.MathUtils.smoothstep(Math.abs(distance), .35, 1.5));
    }
    // Faint wagon ruts fade before the western border and the stone gate.
    if (areaKey === '0,0' && x > 4 && x < 57 && Math.abs(z - 85) < 1.4) {
      const track = Math.abs(z - 85 - .1 * Math.sin(x * .53));
      const wear = Math.max(0, 1 - Math.abs(track - .75) / .53);
      const fade = Math.min(1, (x - 4) / 6, (57 - x) / 4);
      foundation = Math.max(foundation, wear * fade * (.44 + .30 * artNoise(72, col, row)));
    }
    // Two shallow wheel paths on regional through-roads. The same axle
    // spacing wanders as a pair. Leave the verges and border blends intact.
    if (tradeRoad && Math.abs(z - 85) < 1.65 && x > 3 && x < WORLD_TILES - 3) {
      const drift = .15 * Math.sin(x * .23) + .07 * Math.sin(x * .51);
      const track = Math.abs(Math.abs(z - 85 - drift) - .78);
      const wear = 1 - THREE.MathUtils.smoothstep(track, .05, .62);
      const fade = Math.min(1, (x - 3) / 6, (WORLD_TILES - 3 - x) / 6);
      foundation = Math.max(foundation, wear * fade * (.28 + .12 * Math.sin(x * .34) + .11 * artNoise(72, col, row)));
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
            // Inlaid brass and slate compass. Keep the joints of the paving visible.
            vec2 plaza=vStreetWorld-vec2(${ELARIS_SQUARE.x.toFixed(1)},${ELARIS_SQUARE.y.toFixed(1)});
            float radius=length(plaza);
            if(radius<5.8){
              vec2 q=abs(plaza);
              vec2 d=vec2(q.x+q.y,abs(q.x-q.y))*.707107;
              float ray=min(max(q.x,q.y)+min(q.x,q.y)*5.,(d.x+d.y*5.)*1.48);
              float rim=min(abs(radius-5.45),abs(radius-4.92));
              float brass=1.-smoothstep(.07,.12,min(rim,abs(radius-1.04)));
              float star=1.-smoothstep(4.35,4.48,ray);
              vec3 slate=vec3(.42,.61,.71);
              vec3 gold=vec3(1.95,1.31,.54);
              diffuseColor.rgb*=mix(mix(vec3(1.),slate,1.-smoothstep(.25,.31,abs(radius-5.19))),
                gold,max(brass,star));
            }
            diffuseColor.a *= smoothstep(.49,.68,street+wear*.035);
            diffuseColor.rgb *= mix(vec3(.38,.49,.31),vec3(1.04,1.01,.97),smoothstep(.48,.72,street));
            diffuseColor.rgb *= (.91+.09*sin(vStreetWorld.x*.8+vStreetWorld.y*.4))*(1.-.53*mask.g);`)
          .replace('#include <alphatest_fragment>', 'if(diffuseColor.a<.015)discard;\n#include <alphatest_fragment>');
      };
      material.customProgramCacheKey = () => 'woodland-street-v4'; material.needsUpdate = true;
    }
  });
}


/** Stamp only shoreline cells into the existing blue channel before upload. */
export function dampBanks(surface: THREE.DataTexture, water: Uint8Array): void {
  const {data, width} = surface.image;
  if (!data) return;
  const scale = width / WORLD_TILES;
  for (let i=0; i<water.length; i++) {
    if (!water[i]) continue;
    const x=i%WORLD_TILES, z=Math.floor(i/WORLD_TILES);
    if (x && x<WORLD_TILES-1 && water[i-1] && water[i+1] && water[i-WORLD_TILES] && water[i+WORLD_TILES]) continue;
    const cx=(x+.5)*scale, cz=(z+.5)*scale;
    const reach=(1.55 + .48*artNoise(823,x,z))*scale;
    for (let row=Math.max(0,Math.floor(cz-reach)); row<Math.min(width,cz+reach); row++) {
      for (let col=Math.max(0,Math.floor(cx-reach)); col<Math.min(width,cx+reach); col++) {
        const d2=(row+.5-cz)**2+(col+.5-cx)**2;
        const wet=1-THREE.MathUtils.smoothstep(d2,.16*scale*scale,reach*reach);
        const blue=4*(row*width+col)+2;
        data[blue]=Math.max(data[blue]!,Math.round(wet*220));
      }
    }
  }
  surface.needsUpdate = true;
}
