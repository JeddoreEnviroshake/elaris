import * as THREE from 'three';

/**
 * Glitter snow inside the globe (snow-globe-plan.md Phase 3): Elarium drifting
 * down all the time, thickening into a sideways whirl during the Shake.
 *
 * One draw: a fixed cloud of points whose positions the vertex shader works
 * out from a few uniforms, so nothing is spawned, freed or rewritten per
 * frame. The field is a box around the eye that every flake wraps through, and
 * flakes fade near its walls, so the wrap is never seen. Hidden flakes cost
 * nothing: the draw range stops at the last flake the density shows.
 *
 * Claude owns the motion and the inputs; ChatGPT owns the flake's look
 * (`GLOBE_SNOW_FLAKE_GLSL`). See src/three/GLOBE-ART-HANDOFF.md.
 */

/** Flakes in the cloud, by graphics preference. */
export const GLOBE_SNOW_FLAKES = { quality: 640, performance: 260 } as const;
/** Side of the square the flakes tile across, centred on the eye (tiles). */
export const GLOBE_SNOW_FIELD = 24;
/** Height of the column the flakes fall through (tiles). */
export const GLOBE_SNOW_HEIGHT = 14;
/** How far the column reaches below the eye (tiles). */
const BELOW_EYE = 4;
/** Share of the flakes shown in calm weather; the Shake shows them all. */
export const GLOBE_SNOW_CALM_DENSITY = .3;
/**
 * Per-flake speeds are whole eighths, so the shared drift and fall offsets can
 * wrap every 8 field-lengths without any flake jumping.
 */
const SPEED_STEPS = 8;
const DRIFT_WRAP = GLOBE_SNOW_FIELD * SPEED_STEPS;
const FALL_WRAP = GLOBE_SNOW_HEIGHT * SPEED_STEPS;
/** Largest flake on screen, in device pixels: a flake right by the eye never becomes a blot. */
const MAX_POINT_PX = 14;

/**
 * Deterministic layout: R3 low-discrepancy scatter, so any prefix of the list
 * (what a lower density draws) is still evenly spread.
 */
export function globeSnowLayout(count: number): { seeds: Float32Array; motion: Float32Array } {
  const seeds = new Float32Array(count * 3);
  const motion = new Float32Array(count * 3);
  for (let index = 0; index < count; index += 1) {
    seeds[index * 3] = (.5 + index * .8191725) % 1;
    seeds[index * 3 + 1] = (.5 + index * .6710436) % 1;
    seeds[index * 3 + 2] = (.5 + index * .5497005) % 1;
    const speedStep = 5 + (index * 3) % 7; // 5..11 eighths: 0.625..1.375
    motion[index * 3] = speedStep / SPEED_STEPS;
    motion[index * 3 + 1] = (index * 2.399963) % (Math.PI * 2);
    motion[index * 3 + 2] = index / count;
  }
  return { seeds, motion };
}

/** How the snow moves for a Shake strength (0 calm, 1 full). Tiles per second. */
export function globeSnowMotion(shake: number, seconds: number): { windX: number; windZ: number; fall: number; density: number } {
  const s = Math.min(1, Math.max(0, shake));
  // Gusts swing slowly between directions; per-flake speeds break the field
  // up so it never reads as one sheet sliding past the eye.
  const gust = 2.1 * s;
  return {
    windX: .22 + gust * Math.sin(seconds * .11 + .7),
    windZ: .09 + gust * Math.cos(seconds * .083),
    fall: .48 + .22 * s,
    density: GLOBE_SNOW_CALM_DENSITY + (1 - GLOBE_SNOW_CALM_DENSITY) * s,
  };
}

/**
 * GLSL for one flake, included in the fragment shader. Contract:
 *
 *   vec4 globeFlake(vec2 c, float sparkle)
 *
 * `c` runs -1..1 across the point sprite; `sparkle` is a per-flake phase that
 * advances with time (frozen under reduced motion). Return linear colour in
 * rgb and coverage in a. The result is added to the frame (additive), scaled
 * by the scene light, so it needs no sorting. Keep it to plain maths: no
 * texture reads, no loops.
 */
export const GLOBE_SNOW_FLAKE_GLSL = /* glsl */`
  vec4 globeFlake(vec2 c, float sparkle) {
    // A broad centre survives at two pixels. Only the larger crystals
    // resolve into tilted facets with a fine cross of reflected light.
    float tilt = sin(sparkle);
    float glint = smoothstep(.68, 1., tilt);
    vec2 p = abs(c + .34 * tilt * vec2(c.y, -c.x));
    float facet = max(p.x * 1.16, .58 * p.x + .92 * p.y);
    float body = 1. - smoothstep(.24, .76, facet);
    float rays = 1. - smoothstep(.025, .21, min(p.x, p.y));
    float halo = 1. - smoothstep(.16, 1., dot(c, c));
    float coverage = max(body, halo * (.12 + .78 * glint * rays));
    vec3 ice = mix(vec3(.52, .78, 1.), vec3(1., .89, .68), .5 + .5 * tilt);
    return vec4(ice * (.76 + .28 * tilt + 1.65 * glint), coverage);
  }
`;

export class GlobeSnow {
  readonly mesh: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private drift = new THREE.Vector2();
  private fall = 0;
  private flakeCount: number = GLOBE_SNOW_FLAKES.quality;

  constructor() {
    const count = GLOBE_SNOW_FLAKES.quality;
    const { seeds, motion } = globeSnowLayout(count);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(seeds, 3));
    geometry.setAttribute('motion', new THREE.BufferAttribute(motion, 3));
    const material = new THREE.ShaderMaterial({
      uniforms: {
        eye: { value: new THREE.Vector3() },
        drift: { value: new THREE.Vector2() },
        fall: { value: 0 },
        time: { value: 0 },
        density: { value: GLOBE_SNOW_CALM_DENSITY },
        shake: { value: 0 },
        light: { value: 1 },
        pointScale: { value: 500 },
      },
      defines: {
        FIELD: GLOBE_SNOW_FIELD.toFixed(1),
        HEIGHT: GLOBE_SNOW_HEIGHT.toFixed(1),
        BELOW_EYE: BELOW_EYE.toFixed(1),
        MAX_POINT_PX: MAX_POINT_PX.toFixed(1),
      },
      vertexShader: /* glsl */`
        attribute vec3 motion; // speed, phase, rank
        uniform vec3 eye; uniform vec2 drift; uniform float fall; uniform float time;
        uniform float density; uniform float shake; uniform float pointScale;
        varying float vAlpha; varying float vSparkle;
        void main() {
          float speed = motion.x, phase = motion.y, rank = motion.z;
          float sway = .3 * (1. + 2. * shake);
          float x = position.x * FIELD + drift.x * speed + sin(time * .6 + phase) * sway;
          float z = position.z * FIELD + drift.y * speed + cos(time * .5 + phase * 1.3) * sway;
          float y = position.y * HEIGHT - fall * speed;
          float halfField = FIELD * .5;
          float dx = mod(x - eye.x + halfField, FIELD) - halfField;
          float dz = mod(z - eye.z + halfField, FIELD) - halfField;
          float bottom = eye.y - BELOW_EYE;
          float dy = mod(y - bottom, HEIGHT);
          vec3 p = vec3(eye.x + dx, bottom + dy, eye.z + dz);
          float edge = smoothstep(0., 3., halfField - max(abs(dx), abs(dz)));
          float ends = smoothstep(0., 1.5, dy) * smoothstep(0., 2.5, HEIGHT - dy);
          float clear = smoothstep(.5, 1.2, length(p - eye));
          vAlpha = edge * ends * clear * smoothstep(rank, rank + .06, density);
          vSparkle = time * 2.7 + phase * 19.;
          vec4 view = modelViewMatrix * vec4(p, 1.);
          gl_Position = projectionMatrix * view;
          float size = .065 * (.7 + .6 * fract(phase * 7.31));
          gl_PointSize = vAlpha > 0. ? min(size * pointScale / max(-view.z, .1), MAX_POINT_PX) : 0.;
        }`,
      fragmentShader: /* glsl */`
        uniform float light;
        varying float vAlpha; varying float vSparkle;
        ${GLOBE_SNOW_FLAKE_GLSL}
        void main() {
          vec4 flake = globeFlake(gl_PointCoord * 2. - 1., vSparkle);
          float a = flake.a * vAlpha;
          if (a < .01) discard;
          gl_FragColor = vec4(flake.rgb * light, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.mesh = new THREE.Points(geometry, material);
    this.mesh.name = 'atmosphere.globe-snow';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
    this.mesh.visible = false;
  }

  /** Fewer flakes on performance graphics. */
  setPerformanceMode(performance: boolean): void {
    this.flakeCount = performance ? GLOBE_SNOW_FLAKES.performance : GLOBE_SNOW_FLAKES.quality;
  }

  /**
   * @param visible false hides it (globe off, indoors, temple or cave)
   * @param shake 0..1 how hard the globe is being shaken
   * @param light 0..1 how lit the flakes are (the Far Room's light)
   * @param deltaSeconds frame time; pass 0 to hold still (reduced motion)
   * @param seconds animation clock; hold it still for reduced motion
   * @param viewportHeightPx drawing-buffer height, for flake size
   */
  update(
    visible: boolean,
    camera: THREE.PerspectiveCamera,
    shake: number,
    light: number,
    deltaSeconds: number,
    seconds: number,
    viewportHeightPx: number,
  ): void {
    this.mesh.visible = visible;
    if (!visible) return;
    const motion = globeSnowMotion(shake, seconds);
    const dt = Math.min(Math.max(deltaSeconds, 0), .1);
    this.drift.x = (this.drift.x + motion.windX * dt) % DRIFT_WRAP;
    this.drift.y = (this.drift.y + motion.windZ * dt) % DRIFT_WRAP;
    this.fall = (this.fall + motion.fall * dt) % FALL_WRAP;
    const uniforms = this.mesh.material.uniforms;
    (uniforms.eye!.value as THREE.Vector3).copy(camera.position);
    (uniforms.drift!.value as THREE.Vector2).copy(this.drift);
    uniforms.fall!.value = this.fall;
    uniforms.time!.value = seconds;
    uniforms.density!.value = motion.density;
    uniforms.shake!.value = Math.min(1, Math.max(0, shake));
    uniforms.light!.value = light;
    uniforms.pointScale!.value = viewportHeightPx / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
    this.mesh.geometry.setDrawRange(0, Math.ceil(this.flakeCount * Math.min(1, motion.density + .06)));
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
