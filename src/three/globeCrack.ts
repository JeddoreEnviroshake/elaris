import * as THREE from 'three';
import type { GlobeCrackStage } from '../presentation/globeCrack';

/**
 * The crack in the Pane (snow-globe-plan.md Phase 4).
 *
 * Claude owns the input: `crackStage` (see `globeCrackStage`) and where the
 * crack sits on the glass (`GLOBE_CRACK_AXIS`). ChatGPT owns the look:
 * everything inside `GLOBE_CRACK_GLSL` may be restyled freely as long as
 * `globeCrackOver` keeps its signature and the uniform keeps its name. See
 * src/three/GLOBE-ART-HANDOFF.md.
 */

/**
 * Where the crack sits: the direction from the globe's centre to the impact
 * point on the glass. High in the south-west (−x is west, +z is south), well
 * clear of the Keeper's eye and of the window in the Far Room.
 */
export const GLOBE_CRACK_AXIS = Object.freeze(new THREE.Vector3(-.62, .66, .42).normalize());

/** The sky uniform the crack reads. */
export function globeCrackUniforms(): Record<string, THREE.IUniform> {
  return { crackStage: { value: 0 } };
}

/** Writes the stage into a material that has `globeCrackUniforms`. */
export function setGlobeCrackStage(material: THREE.ShaderMaterial, stage: GlobeCrackStage): void {
  material.uniforms.crackStage!.value = stage;
}

const axis = GLOBE_CRACK_AXIS;
const glslVec3 = (v: THREE.Vector3) => `vec3(${v.x.toFixed(5)},${v.y.toFixed(5)},${v.z.toFixed(5)})`;

/**
 * GLSL inserted into the sky dome's fragment shader after `GLOBE_SKY_GLSL`.
 * Contract:
 *
 *   vec3 globeCrackOver(vec3 n, vec3 color)
 *
 * `n` is the unit normal of the glass at the pixel (from the globe's centre),
 * `color` is what `globeView` returned. Return the colour with the crack drawn
 * over it. `crackStage` is 0 (no crack), 1 (sealed scar) or 2–4 (open, with
 * 1–3 protections still broken).
 * The opening admits Whiteout mist. No extra samplers, loops or draws.
 */
export const GLOBE_CRACK_GLSL = /* glsl */`
  uniform float crackStage;
  const vec3 CRACK_AXIS = ${glslVec3(axis)};

  // Piecewise linear bends keep the breaks sharp without a noise texture.
  float glassBend(float t) {
    return abs(fract(t)-.5)-.25;
  }

  vec3 globeCrackOver(vec3 n, vec3 color) {
    if (crackStage < .5) return color;
    float k = dot(n, CRACK_AXIS);
    if (k < .93) return color;
    float damage = (crackStage-1.)/3.;
    float reach = damage == 0. ? .127 : .091 + .245*damage;
    if (1.-k*k > reach*reach+.00004) return color;
    vec3 tx = normalize(cross(CRACK_AXIS,vec3(0.,1.,0.)));
    vec2 q = vec2(dot(n,tx),dot(n,cross(tx,CRACK_AXIS)));
    float r = length(q);
    if (r > reach) return color;

    // One angular cell per main break. The bends and forks stay put as
    // the outer ends close. Only their visible lengths change with stage.
    float wedge = atan(q.y,q.x+.000001)*1.1140846+3.5;
    float id = floor(wedge);
    float seed = fract(id*.618034+.32);
    float side = seed < .5 ? -1. : 1.;
    float along = r + seed;
    float bend = .041*glassBend(along*8.) + .014*glassBend(along*23.)
               + .004*glassBend(along*67.);
    float cut = r*(fract(wedge)-.5-(seed-.5)*.46)*.8976
              + bend*smoothstep(.0,.084,r);
    float progress = r/(reach*(.61+.39*seed));
    float taper = 1.-smoothstep(.64,1.,progress);
    float light = .38+.62*roomDayMix;

    if (damage == 0.) {
      // Elarium solder over the original hairlines, with warm inclusions.
      float join = id == 1. || id == 4. ? 1. : .17+.25*seed;
      taper *= 1.-smoothstep(.56*join,join,progress);
      float seam = (1.-smoothstep(.0007,.0037,abs(cut)))*taper;
      float bead = taper*(1.-smoothstep(.001,.005,length(vec2(cut,r-.028-.016*seed))));
      float glow = (1.-smoothstep(.0,.015,abs(cut)))*taper;
      float hub = 1.-smoothstep(.002,.012,r);
      color = mix(color,vec3(.25,.085,.012),glow*.68);
      return color + vec3(1.6,.73,.13)*(seam+glow*.2)*light
                   + vec3(2.1,1.65,.74)*(bead+hub);
    }

    // Cold air collects under the broken edges. The existing sky clock
    // freezes with reduced motion. Never move the actual glass pattern.
    float corner = abs(fract(wedge)-.5);
    float fade = 1.-smoothstep(.36,.5,corner);
    if (eventMix.x > 0.) {
      vec2 plume = vec2(q.x-.28*q.y,q.y);
      float wisp = noise(plume*vec2(47.,23.)+vec2(0.,time*.24));
      float air = 1.-smoothstep(.0,.014+.055*wisp,abs(cut));
      float cloud = 1.-smoothstep(.0,.15,length(plume*vec2(1.55,1.)+vec2(0.,.055)));
      float mist = air*.47*taper*fade+cloud*.93*(1.-smoothstep(.55*reach,reach,r));
      color = mix(color,vec3(1.9,2.18,2.42),min(1.,mist*(.35+.65*wisp)*eventMix.x*damage));
    }
    if (progress >= 1.) return color;

    // A chipped polygonal pit and incomplete stress arcs between branches.
    float split = r-(.043+.073*seed);
    float fork = cut-side*split*(.36+.22*seed);
    float branch = smoothstep(-.002,.006,split)*(1.-smoothstep(.026,.084,split))*fade;
    float pit = r*(1.-.36*corner*corner)-.019*damage;
    float arc = r*(1.-.44*corner*corner)-.069-.003*glassBend(wedge*4.);
    float stress = (1.-smoothstep(.0003,.002,abs(arc)))*step(.28,seed);
    float edge = branch > 0. && abs(fork)<abs(cut) ? fork : cut;
    float weight = edge == cut ? 1. : branch*.67;
    float width = .0016+.0028*damage*(1.-min(progress,1.));
    float facet = (1.-smoothstep(.0,width*3.4,abs(edge)))*weight*taper;
    float dark = (1.-smoothstep(.0,width,abs(edge+width*.37)))*weight*taper;
    float glint = (1.-smoothstep(.0,width*.84,abs(edge-width*.43)))*weight*taper;
    // Paired dark and silver bevels simulate a displaced reflection using
    // the Far Room colour already sampled by the sky.
    color *= 1.+facet*(seed-.5)*1.12;
    color = mix(color,vec3(.009,.023,.045),max(.94*dark,1.-smoothstep(-.006,.001,pit)));
    float chip = 1.-smoothstep(.0,.004,abs(pit));
    return color + vec3(.76,1.06,1.32)*light*
      (glint*(.85+1.7*seed)+stress*.56*taper+chip*(.25+seed));
  }
`;
