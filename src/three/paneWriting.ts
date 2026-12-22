import * as THREE from 'three';
import type { PaneWriting } from '../presentation/paneWriting';

/**
 * Writing on the Pane (snow-globe-plan.md Phase 6): a word in the frost on
 * the outside of the glass, seen mirrored from inside.
 *
 * Claude owns the input: `paneWritingNow` (which word, how strongly) and where
 * it sits on the glass (`PANE_WRITING_AXIS`). ChatGPT owns the look: the
 * canvas lettering in `drawPaneWord` and everything inside
 * `PANE_WRITING_GLSL`, as long as `paneWritingOver` keeps its signature and
 * the uniforms keep their names. See src/three/GLOBE-ART-HANDOFF.md.
 *
 * Cost: one small canvas texture, redrawn only when the word changes; one
 * sampler read for pixels inside the word's patch of glass, none elsewhere.
 */

/**
 * Where the word sits: the direction from the globe's centre to the middle of
 * the word. Low in the north-east (−z is north, +x east), clear of the Far
 * Room's window in the north, the Keeper's eye at the top of the glass and the
 * crack in the south-west.
 */
export const PANE_WRITING_AXIS = Object.freeze(new THREE.Vector3(.62, .42, -.66).normalize());

const WIDTH = 512, HEIGHT = 128;

export class PaneWritingTexture {
  readonly texture: THREE.CanvasTexture;
  private readonly canvas: HTMLCanvasElement;
  private word = '';

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = WIDTH; this.canvas.height = HEIGHT;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.NoColorSpace;
    this.texture.generateMipmaps = false;
    this.texture.minFilter = THREE.LinearFilter;
  }

  /** Redraws only when the word changes. */
  show(word: string): void {
    if (word === this.word) return;
    this.word = word;
    drawPaneWord(this.canvas, word);
    this.texture.needsUpdate = true;
  }

  dispose(): void { this.texture.dispose(); }
}

/** The lettering: white on black in the red channel, as wiped through frost by a fingertip. */
export function drawPaneWord(canvas: HTMLCanvasElement, word: string): void {
  const g = canvas.getContext('2d');
  if (!g) return;
  g.fillStyle = '#000'; g.fillRect(0, 0, canvas.width, canvas.height);
  if (!word) return;
  g.fillStyle = '#fff';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `bold ${Math.round(canvas.height * .7)}px Georgia, serif`;
  const scale = Math.min(1, canvas.width * .92 / g.measureText(word).width);
  g.save();
  g.translate(canvas.width / 2, canvas.height / 2);
  g.scale(scale, 1);
  g.fillText(word, 0, 0);
  g.restore();
}

export function paneWritingUniforms(texture: THREE.Texture | null): Record<string, THREE.IUniform> {
  return { paneWord: { value: texture }, paneWriting: { value: 0 } };
}

export function setPaneWriting(material: THREE.ShaderMaterial, source: PaneWritingTexture, writing: PaneWriting | null): void {
  if (writing) source.show(writing.word);
  material.uniforms.paneWriting!.value = writing?.strength ?? 0;
}

const glslVec3 = (v: THREE.Vector3) => `vec3(${v.x.toFixed(5)},${v.y.toFixed(5)},${v.z.toFixed(5)})`;

/**
 * GLSL inserted into the sky dome's fragment shader after the crack.
 * Contract:
 *
 *   vec3 paneWritingOver(vec3 n, vec3 color)
 *
 * `n` is the unit normal of the glass at the pixel (from the globe's centre),
 * `color` what the sky has drawn so far. Return the colour with the word drawn
 * over it. `paneWriting` is 0 (nothing) to 1 (fully written); `paneWord`
 * holds the word, unmirrored, in its red channel. Seen from inside, the word
 * reads backwards. No loops, no extra draws.
 */
export const PANE_WRITING_GLSL = /* glsl */`
  uniform sampler2D paneWord;
  uniform float paneWriting;
  const vec3 PANE_WRITING_AXIS = ${glslVec3(PANE_WRITING_AXIS)};

  vec3 paneWritingOver(vec3 n, vec3 color) {
    if (paneWriting <= 0.) return color;
    float k = dot(n, PANE_WRITING_AXIS);
    if (k < .8) return color;
    vec3 east = normalize(cross(vec3(0.,1.,0.), PANE_WRITING_AXIS));
    vec3 up = cross(PANE_WRITING_AXIS, east);
    // Half-width .42 and half-height .14 of the tangent plane: about 45° by 16°.
    vec2 q = vec2(dot(n, east), dot(n, up)) / k;
    vec2 uv = vec2(.5 + q.x / .84, .5 - q.y / .28);
    if (uv.x < 0. || uv.x > 1. || uv.y < 0. || uv.y > 1.) return color;
    // Written on the outside: from in here it reads backwards.
    float ink = texture2D(paneWord, vec2(1. - uv.x, uv.y)).r;
    // A soft frost patch behind the letters, the letters wiped clear through it.
    vec2 edge = min(uv, 1. - uv);
    float veil = smoothstep(.0, .22, edge.x) * smoothstep(.0, .3, edge.y);
    vec3 frost = vec3(.86, .92, .96);
    color = mix(color, frost, veil * .32 * paneWriting);
    return mix(color, color * .55 + vec3(.04, .06, .08), ink * paneWriting * .85);
  }
`;
