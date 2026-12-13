import * as THREE from 'three';

/**
 * Near-free realism: every change here costs a few shader instructions or
 * saves GPU work. Nothing adds a render pass, a light or a shadow sample.
 */

/** AgX keeps bright skies and sun-lit stone from clipping to flat white. */
export const REALISM_TONE_MAPPING = THREE.AgXToneMapping;
/** AgX renders darker than ACES at the same exposure; keep the cue values. */
export const AGX_EXPOSURE_SCALE = 1.25;
/**
 * Real daylight is mostly direct sun: a weaker sky fill and a stronger sun
 * deepen shade and give forms weight without adding any lights.
 */
export const DAYLIGHT_AMBIENT_SCALE = 0.72;
export const DAYLIGHT_SUN_SCALE = 1.18;

let aerialFogInstalled = false;

/**
 * Aerial perspective in place of linear fog: haze builds gently, then
 * thickens with distance, and pools in low ground. Patched into the shared
 * fog chunks once, before any material compiles, so every lit material and
 * every custom shader that opts into fog gets it. It still reads `Fog.near`
 * and `Fog.far`, so the day/night and danger cues drive it unchanged.
 */
export function installAerialFog(): void {
  if (aerialFogInstalled) return;
  aerialFogInstalled = true;
  const chunk = THREE.ShaderChunk as unknown as Record<string, string>;
  chunk.fog_pars_vertex = `#ifdef USE_FOG
  varying float vFogDepth;
  varying float vFogHeight;
#endif`;
  // World height from the view-space position: undo the view rotation and
  // translation (the view matrix is rigid, so its transpose inverts it).
  chunk.fog_vertex = `#ifdef USE_FOG
  vFogDepth = - mvPosition.z;
  vFogHeight = ( ( mvPosition.xyz - viewMatrix[ 3 ].xyz ) * mat3( viewMatrix ) ).y;
#endif`;
  chunk.fog_pars_fragment = `#ifdef USE_FOG
  uniform vec3 fogColor;
  varying float vFogDepth;
  varying float vFogHeight;
  #ifdef FOG_EXP2
    uniform float fogDensity;
  #else
    uniform float fogNear;
    uniform float fogFar;
  #endif
#endif`;
  chunk.fog_fragment = `#ifdef USE_FOG
  #ifdef FOG_EXP2
    float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
  #else
    float fogSpan = max( fogFar - fogNear, 0.001 );
    // Starts at the near distance like linear fog, but eases in, so the
    // overhead view stays clear and the middle distance gains a gradient.
    float fogDistance = max( vFogDepth - fogNear, 0.0 ) / fogSpan;
    float fogFactor = 1.0 - exp( - fogDistance * fogDistance * 2.3 );
    float groundMist = exp( - max( vFogHeight, 0.0 ) * 0.58 ) * smoothstep( 0.14, 0.82, fogDistance ) * 0.38;
    fogFactor = fogFactor + ( 1.0 - fogFactor ) * groundMist;
  #endif
  gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, saturate( fogFactor ) );
#endif`;
}

/**
 * Redraws the sun's shadow map at most `hz` times a second. The map and its
 * matrix are always replaced together, so a skipped frame shows the previous
 * shadows exactly where they were, never misplaced. At or below `hz` frames a
 * second every frame still redraws: a struggling phone loses nothing.
 */
export class ShadowCadence {
  private last = -Infinity;
  constructor(private readonly renderer: THREE.WebGLRenderer, private readonly hz = 30) {
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
  }

  /** Call once per frame, before rendering. */
  tick(nowMs: number): void {
    // A frame is about to draw; small timing jitter must not skip a redraw at
    // exactly the cap rate, so allow a quarter-frame of slack.
    if (nowMs - this.last < 1000 / this.hz * 0.75) return;
    this.last = nowMs;
    this.renderer.shadowMap.needsUpdate = true;
  }

  /** Anything that teleports the view or swaps the world redraws at once. */
  invalidate(): void { this.last = -Infinity; this.renderer.shadowMap.needsUpdate = true; }
}

const lightView = new THREE.Matrix4();
const lightViewInverse = new THREE.Matrix4();
const centre = new THREE.Vector3();

/**
 * Place the sun so its shadow frustum moves in whole shadow-map texels. A
 * frustum that slides by fractions of a texel re-rasterises every edge each
 * frame, which reads as crawling, shimmering shadows while walking.
 */
export function snapSunToTexels(sun: THREE.DirectionalLight, focus: THREE.Vector3, offset: THREE.Vector3): void {
  const camera = sun.shadow.camera;
  const texel = (camera.right - camera.left) / sun.shadow.mapSize.x;
  lightView.lookAt(offset, new THREE.Vector3(), THREE.Object3D.DEFAULT_UP);
  lightViewInverse.copy(lightView).invert();
  centre.copy(focus).applyMatrix4(lightViewInverse);
  centre.x = Math.round(centre.x / texel) * texel;
  centre.y = Math.round(centre.y / texel) * texel;
  centre.applyMatrix4(lightView);
  sun.target.position.copy(centre);
  sun.position.copy(centre).add(offset);
  sun.target.updateMatrixWorld();
}

/**
 * Ground-contact shading: the sky reaches less of a wall, trunk or leg the
 * closer it is to the ground, so walls darken toward their footing. Only
 * surfaces that face sideways darken; floors, roads and the ground keep their
 * light. It rides the terrain-relief patch, which already knows each vertex's
 * height above local ground, so it costs one varying and a few instructions.
 */
export const GROUND_CONTACT_VARYING = 'varying float vGroundContactHeight;';
export const GROUND_CONTACT_FRAGMENT = `#include <aomap_fragment>
  {
    float contactUp = abs( dot( normal, normalize( viewMatrix[ 1 ].xyz ) ) );
    float contactShade = mix( 0.42, 1.0, smoothstep( 0.0, 1.1, max( vGroundContactHeight, 0.0 ) ) );
    contactShade = mix( contactShade, 1.0, smoothstep( 0.55, 0.9, contactUp ) );
    reflectedLight.indirectDiffuse *= contactShade;
    reflectedLight.directDiffuse *= mix( 1.0, contactShade, 0.4 );
  }`;
