import * as THREE from 'three';

/**
 * Drifting mist wisps for the poison-fog danger phase.
 *
 * Cheap on purpose: one instanced draw of a handful of soft billboards that
 * tile around the player like snow, so the field never runs out and nothing is
 * spawned or freed. No volume pass, no extra lights, no per-frame allocation.
 * Wisps only drift sideways and never move the camera. A wisp shrinks to
 * nothing near the edge of its tile and right in front of the eye, so the
 * wrap is never seen and no sheet ever fills the screen (overdraw is the only
 * real cost on phones).
 */
export const POISON_MIST_WISPS = 10;
/** Side of the square the wisps tile across, centred on the player. */
const FIELD = 26;
const HALF = FIELD / 2;
/** Closer than this to the eye a wisp shrinks away instead of filling the view. */
const EYE_CLEARANCE = 2.6;
const WIND_X = 0.42;
const WIND_Z = 0.17;
const MAX_OPACITY = 0.46;

interface Wisp {
  readonly x: number;
  readonly z: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly speed: number;
  readonly phase: number;
}

/** Deterministic layout so every client and screenshot sees the same field. */
export function poisonMistLayout(count = POISON_MIST_WISPS): Wisp[] {
  const wisps: Wisp[] = [];
  for (let index = 0; index < count; index += 1) {
    // Golden-ratio scatter spreads the wisps evenly without clumping.
    const u = (index * 0.618034 + 0.13) % 1;
    const v = (index * 0.754878 + 0.41) % 1;
    wisps.push({
      x: (u - 0.5) * FIELD,
      z: (v - 0.5) * FIELD,
      y: 0.55 + ((index * 0.381966) % 1) * 1.3,
      width: 5 + ((index * 0.5698) % 1) * 3,
      height: 2 + ((index * 0.2451) % 1) * 1.2,
      speed: 0.75 + ((index * 0.8317) % 1) * 0.5,
      phase: index * 1.7,
    });
  }
  return wisps;
}

/** Wrap an offset into [-HALF, HALF) so the field follows the player forever. */
export function wrapMist(value: number): number {
  return ((((value + HALF) % FIELD) + FIELD) % FIELD) - HALF;
}

/** 1 inside the tile, easing to 0 over the last few tiles before the wrap seam. */
export function mistEdgeFade(dx: number, dz: number): number {
  const edge = HALF - Math.max(Math.abs(dx), Math.abs(dz));
  return THREE.MathUtils.smoothstep(edge, 0, 4);
}

function softBlobTexture(): THREE.Texture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size; canvas.height = size;
  const context = canvas.getContext('2d')!;
  const gradient = context.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, 'rgba(255,255,255,0.85)');
  gradient.addColorStop(0.45, 'rgba(255,255,255,0.4)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export class PoisonMist {
  readonly mesh: THREE.InstancedMesh;
  private readonly material: THREE.MeshBasicMaterial;
  private readonly wisps = poisonMistLayout();
  private readonly dummy = new THREE.Object3D();
  private readonly yaw = new THREE.Euler(0, 0, 0, 'YXZ');

  constructor(whiteout = false) {
    this.material = new THREE.MeshBasicMaterial({
      color: whiteout ? 0xf4faff : 0xd6eab0,
      map: softBlobTexture(),
      transparent: true,
      opacity: 0,
      depthWrite: false,
      // Far wisps melt into the haze colour like everything else.
      fog: true,
      toneMapped: true,
    });
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), this.material, this.wisps.length);
    this.mesh.name = 'atmosphere.poison-mist';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    this.mesh.visible = false;
  }

  /**
   * @param strength 0..1 how far the poison fog has rolled in (0 hides it)
   * @param ground world height the wisps hang above
   */
  update(
    strength: number,
    center: { x: number; z: number },
    ground: number,
    camera: THREE.Camera,
    seconds: number,
  ): void {
    const visible = strength > 0.01;
    this.mesh.visible = visible;
    if (!visible) return;
    this.material.opacity = MAX_OPACITY * strength;
    // Upright sheets that turn only about the vertical, so tilting the view
    // never tips the mist.
    this.yaw.setFromQuaternion(camera.quaternion, 'YXZ');
    const eye = camera.position;
    for (let index = 0; index < this.wisps.length; index += 1) {
      const wisp = this.wisps[index]!;
      const dx = wrapMist(wisp.x + WIND_X * wisp.speed * seconds - center.x);
      const dz = wrapMist(wisp.z + WIND_Z * wisp.speed * seconds - center.z);
      const x = center.x + dx;
      const z = center.z + dz;
      const near = Math.hypot(x - eye.x, z - eye.z);
      const scale = mistEdgeFade(dx, dz) * THREE.MathUtils.smoothstep(near, EYE_CLEARANCE * 0.5, EYE_CLEARANCE * 1.6);
      const breathe = 1 + Math.sin(seconds * 0.35 + wisp.phase) * 0.08;
      this.dummy.position.set(x, ground + wisp.y, z);
      this.dummy.rotation.set(0, this.yaw.y, 0);
      this.dummy.scale.set(wisp.width * scale * breathe, wisp.height * scale, 1);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(index, this.dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.material.map?.dispose();
    this.material.dispose();
  }
}
