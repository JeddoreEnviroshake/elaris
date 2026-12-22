import * as THREE from 'three';
import { Sculpt, type Pigment, type Point } from './characterSculpt';
import { WORLD_BLACKSMITH_MAX_RANK } from '../content/economy';
import type { ToolKind } from '../config/balance';
import type { ToolInstance } from '../simulation/state';

const finishes = { matte: 0, wood: 1, stone: 2, iron: 3, brass: 4, crystal: 5, hide: 6 } as const;
export type ToolFinish = keyof typeof finishes;

// Local centre and direction of the row of three smith's marks. Direction
// length gives the spacing, so the same motif fits narrow and broad surfaces.
const marks: Record<ToolKind, readonly [number, number, number, number]> = {
  axe: [-.132, .313, .036, .005],
  pick: [-.109, .32, .029, .009],
  sickle: [-.164, .313, -.003, .028],
  sword: [0, .30, 0, .045],
  staff: [0, .178, 0, .036],
  bow: [-.026, .177, -.005, .031],
  rod: [0, .20, 0, .024],
};

export type ToolCondition = Readonly<Pick<ToolInstance,
  'durability' | 'maxDurability' | 'powerRank' | 'speedRank' | 'durabilityRank'>>;

/** Shared by the standard and Performance shaders for one cached model.
 * Always overwrite all channels when switching between copies of an item. */
export class HeldFinish {
  readonly condition = new THREE.Vector4(0, 0, 0, 0);
  readonly marks = new THREE.Vector4(0, 0, 0, 0);
  readonly crystal = new THREE.Vector2();

  constructor(kind?: ToolKind) {
    if (kind) this.marks.set(...marks[kind]);
    this.crystal.x = kind === 'staff' ? 1 : 0;
  }

  update(item: ToolCondition | undefined, phase: number): void {
    const ratio = item ? THREE.MathUtils.clamp(item.durability / Math.max(1, item.maxDurability), 0, 1) : 1;
    // The inventory bar turns amber at half durability and red at a quarter.
    const wear = ratio > .5 ? 0 : ratio > .25 ? .48 : 1;
    this.condition.set(wear, (item?.powerRank ?? 0) / WORLD_BLACKSMITH_MAX_RANK,
      (item?.speedRank ?? 0) / WORLD_BLACKSMITH_MAX_RANK, (item?.durabilityRank ?? 0) / WORLD_BLACKSMITH_MAX_RANK);
    if (this.crystal.x) this.crystal.y = .26 + .09 * Math.sin(phase);
  }
}

/** Mark the next sculpted part before merging. No material groups or texture loads. */
export class ToolSculpt extends Sculpt {
  private next: ToolFinish = 'matte';
  readonly finishState: HeldFinish;

  constructor(kind?: ToolKind) {
    super();
    this.finishState = new HeldFinish(kind);
  }

  coat(finish: ToolFinish): this {
    this.next = finish;
    return this;
  }

  override add(geometry: THREE.BufferGeometry, pigment: Pigment, position?: Point, scale?: Point, rotation?: Point): this {
    const ids = new Uint8Array(geometry.getAttribute('position').count).fill(finishes[this.next]);
    geometry.setAttribute('toolFinish', new THREE.BufferAttribute(ids, 1));
    this.next = 'matte';
    return super.add(geometry, pigment, position, scale, rotation);
  }

  override finish(parent: THREE.Group, name: string): THREE.Mesh {
    const mesh = super.finish(parent, name);
    const material = mesh.material as THREE.MeshStandardMaterial;
    const state = this.finishState;
    material.customProgramCacheKey = () => 'elaris-held-surfaces-v3';
    material.onBeforeCompile = shader => {
      shader.uniforms.uCondition = { value: state.condition };
      shader.uniforms.uMarks = { value: state.marks };
      shader.uniforms.uCrystal = { value: state.crystal };
      shader.vertexShader = 'attribute float toolFinish; varying vec4 vTool;\n' + shader.vertexShader
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vTool = vec4(position, toolFinish);`);
      // PerformanceScene forwards this hook to Lambert, which has no PBR chunks.
      shader.fragmentShader = `varying vec4 vTool;
        uniform vec4 uCondition;
        uniform vec4 uMarks;
        uniform vec2 uCrystal;
        float toolHash(vec2 p) {
          vec3 a=fract(p.xyx*vec3(.1031,.103,.0973));
          a+=dot(a,a.yzx+31.32);
          return fract((a.x+a.y)*a.z);
        }
        float toolNoise(vec2 p) {
          vec2 i=floor(p), f=fract(p);
          f=f*f*(3.-2.*f);
          return mix(mix(toolHash(i),toolHash(i+vec2(1.,0.)),f.x),
            mix(toolHash(i+vec2(0.,1.)),toolHash(i+1.),f.x),f.y);
        }
      ` + shader.fragmentShader
        .replace('#include <color_fragment>', paintedSurface)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          if (polished) roughnessFactor = (isBrass ? 0.39 : 0.32) + wear * 0.31 + patina*.23 - score*.14;
          if (gem) roughnessFactor = 0.23;`)
        .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
          if (polished) metalnessFactor = isBrass ? 0.39 : 0.31;`)
        .replace('#include <opaque_fragment>', reflectedLight);
    };
    return mesh;
  }
}

// Local coordinates keep grain and mineral flecks fixed to the object during a swing.
// Fade fine bands as they approach a pixel so they don't shimmer on narrow screens.
const paintedSurface = `#include <color_fragment>
  float finishId = floor(vTool.w + 0.5);
  bool isBrass = finishId == ${finishes.brass}.0;
  bool polished = isBrass || finishId == ${finishes.iron}.0;
  bool gem = finishId == ${finishes.crystal}.0;
  vec3 q = vTool.xyz;
  vec2 plane=q.xy+q.z*vec2(.67,-.39);
  float patina=toolNoise(plane*64.)-.5;
  float fine=1.-smoothstep(.55,2.,length(fwidth(plane*490.)));
  float grit=(toolNoise(plane*490.)-.5)*fine;
  float score=0.;
  if (polished) {
    vec2 grind=vec2(plane.x+.32*plane.y,plane.y-.32*plane.x);
    score=smoothstep(.64,.9,toolNoise(grind*vec2(73.,810.)))*fine;
    float pits=smoothstep(.24,.51,grit+.24*patina);
    diffuseColor.rgb*=1.+.46*patina+.37*grit+.55*score-.43*pits;
  } else if (finishId == ${finishes.hide}.0) {
    diffuseColor.rgb*=1.+patina*.42+grit*.52;
  } else if (finishId == ${finishes.wood}.0) {
    float across = q.x + q.z * 0.56;
    float grain = 1.9*patina + across * 530.0 + 1.7 * sin(24.0 * q.y + across * 53.0)
      + 0.65 * sin(69.0 * q.y + 97.0 * across);
    float detail = 1.0 - smoothstep(1.3, 3.2, fwidth(grain));
    float rings = smoothstep(0.45, 0.99, sin(grain));
    diffuseColor.rgb *= 1.04 + .34*patina+.23*grit + 0.16 * sin(grain * 0.37) - detail * rings * 0.39;
  } else if (finishId == ${finishes.stone}.0) {
    vec3 cell = q * 155.0;
    float detail = 1.0 - smoothstep(0.4, 1.5, length(fwidth(cell)));
    vec3 seed = fract(floor(cell) * vec3(0.113, 0.137, 0.157));
    seed += dot(seed, seed.yzx + 19.19);
    float fleck = fract((seed.x + seed.y) * seed.z);
    diffuseColor.rgb *= 1.0 + .59*patina+.48*grit + detail * (fleck - 0.5) * 0.27;
  }
  float wear = uCondition.x;
  if (wear > 0.0 && !gem) {
    // Stagger short diagonal cuts across the surface. A pale lip borders
    // each dark groove. Damage deepens existing cuts and exposes more of them.
    vec2 uv = vec2(q.x + q.z * 0.6, q.y);
    vec2 cell = mat2(0.83, -0.56, 0.56, 0.83) * uv * vec2(12.0, 27.0);
    vec2 local = fract(cell) - 0.5;
    vec3 hash = fract(floor(cell).xyx * vec3(0.1031, 0.1030, 0.0973));
    hash += dot(hash, hash.yzx + 33.33);
    vec2 noisePair = fract((hash.xx + hash.yz) * hash.zy);
    float seed = noisePair.x;
    float width = clamp(fwidth(cell.y), 0.012, 0.38);
    float cut = local.y + local.x * (1.9 * noisePair.y - 0.95) + 0.14 * (seed - 0.5);
    float extent = 0.21 + 0.22 * noisePair.y;
    float mask = (1.0 - smoothstep(extent * 0.48, extent, abs(local.x))) * step(seed, wear * 0.79);
    float groove = 1.0 - smoothstep(0.02, 0.055 + width, abs(cut));
    float lip = 1.0 - smoothstep(0.0, 0.045 + width, abs(cut - 0.095));
    diffuseColor.rgb *= 1.0 - 0.24 * wear - mask * groove * 0.60;
    diffuseColor.rgb += vec3(0.35, 0.30, 0.22) * lip * mask * wear;
    if (wear > 0.75) {
      float pit = abs(local.x + 0.24) + 0.45 * abs(local.y - 0.14);
      diffuseColor.rgb *= 1.0 - 0.72 * step(seed, 0.32) * (1.0 - smoothstep(0.06, 0.17, pit));
    }
  }
`;

// Approximate a broad reflected sky and a soft band of sunlight with the
// foreground's existing lights. Both disappear with their source at night.
const reflectedLight = `
  if (polished || gem) {
    vec3 ray = reflect(-normalize(vViewPosition), normal);
    vec3 tint = isBrass ? vec3(1.0, 0.68, 0.31) : vec3(0.80, 0.92, 1.0);
    #if NUM_HEMI_LIGHTS > 0
      float sky = smoothstep(-0.28, 0.36, dot(ray, hemisphereLights[0].direction));
      vec3 reflected = mix(hemisphereLights[0].groundColor, hemisphereLights[0].skyColor, sky);
      outgoingLight += tint * reflected * (0.026 + 0.13 * diffuseColor.rgb) * (1.0 - wear * 0.55);
    #endif
    #if NUM_DIR_LIGHTS > 0
      float sheen = smoothstep(0.76, 1.0, dot(ray, directionalLights[0].direction));
      outgoingLight += tint * directionalLights[0].color * sheen * 0.11 * (1.0 - wear * 0.7);
    #endif
    if (gem) outgoingLight += diffuseColor.rgb * (0.24 + uCrystal.x * uCrystal.y);
  }
  if (any(greaterThan(uCondition.yzw, vec3(0.0)))) {
    vec2 axis = uMarks.zw;
    vec2 delta = q.xy - uMarks.xy;
    vec2 coord = vec2(dot(delta, axis), dot(delta, vec2(-axis.y, axis.x))) / max(dot(axis, axis), 0.00001);
    float slot = clamp(floor(coord.x + 0.5), -1.0, 1.0);
    float rank = slot < 0.0 ? uCondition.y : (slot > 0.0 ? uCondition.w : uCondition.z);
    vec3 ink = slot < 0.0 ? vec3(1.0, 0.27, 0.075) :
      (slot > 0.0 ? vec3(1.0, 0.72, 0.18) : vec3(0.09, 0.86, 1.0));
    float d = abs(coord.x - slot) + abs(coord.y) * 1.18;
    float aa = clamp(length(fwidth(coord)) * 0.40, 0.015, 0.19);
    float edge = 1.0 - smoothstep(0.40 - aa, 0.40 + aa, d);
    float inset = 1.0 - smoothstep(0.29 - aa, 0.29 + aa, d);
    if (rank > 0.0) {
      outgoingLight *= 1.0 - 0.86 * edge;
      outgoingLight += ink * inset * (0.32 + rank * 0.88);
    }
  }
  #include <opaque_fragment>
`;
