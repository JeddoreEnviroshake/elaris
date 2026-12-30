import * as THREE from 'three';

/** The tracked-quest gold, the same as the compass pip. */
const BEAM_COLOR = new THREE.Color(0xffd23f);
/** Tall enough to read over trees and roofs from across a region. */
const BEAM_HEIGHT = 16;
/** Inside this many tiles the beam hides, so it never stands in your face. */
export const QUEST_BEAM_HIDE_TILES = 2.5;

/**
 * Vertex RGBA for an open cylinder: full colour, alpha fading from `base` at
 * the ground to nothing at the top. Fading in geometry keeps it one material
 * with no texture.
 */
function fadingColumn(radius: number, base: number): THREE.BufferGeometry {
  const geometry = new THREE.CylinderGeometry(radius, radius, BEAM_HEIGHT, 12, 6, true);
  geometry.translate(0, BEAM_HEIGHT / 2, 0);
  const position = geometry.getAttribute('position');
  const colors = new Float32Array(position.count * 4);
  for (let index = 0; index < position.count; index++) {
    const t = position.getY(index) / BEAM_HEIGHT;
    colors.set([BEAM_COLOR.r, BEAM_COLOR.g, BEAM_COLOR.b, base * (1 - t) * (1 - t)], index * 4);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 4));
  return geometry;
}

/**
 * A light column over the tracked quest's target (quest-clarity-plan.md Phase 3).
 *
 * Built once and only moved or hidden. Unlit, transparent, no depth write and
 * no real light (scenery-lights rule), so showing it compiles nothing new.
 * A bright thin core inside a soft wide glow, both fading upward. It sits in
 * feedbackRoot, whose relief dressing lifts it onto the ground. Nothing
 * animates (comfort rule); it snaps when the target moves.
 *
 * Hidden means parked far below the world, not `visible = false`: the scene's
 * precompile only walks visible objects, so a parked beam still has its shader
 * built at load and its first appearance never stalls a frame. Frustum culling
 * keeps the parked beam from drawing.
 */
export class QuestBeam {
  readonly root = new THREE.Group();
  private readonly material = new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
  });
  private readonly meshes: THREE.Mesh[];
  private signature = '';

  constructor() {
    this.root.name = 'quest-beam';
    this.root.position.set(0, QuestBeam.PARKED_Y, 0);
    this.meshes = [new THREE.Mesh(fadingColumn(0.08, 0.9), this.material), new THREE.Mesh(fadingColumn(0.32, 0.3), this.material)];
    for (const mesh of this.meshes) {
      mesh.renderOrder = 3;
      this.root.add(mesh);
    }
  }

  /**
   * `tile` is the target tile in the current region, or null to hide;
   * `player` is in world units (tiles). Cheap to call every frame.
   */
  update(tile: { x: number; y: number } | null, player: { x: number; z: number }): void {
    const near = tile !== null && Math.hypot(tile.x + 0.5 - player.x, tile.y + 0.5 - player.z) < QUEST_BEAM_HIDE_TILES;
    const signature = tile && !near ? `${tile.x},${tile.y}` : '';
    if (signature === this.signature) return;
    this.signature = signature;
    if (tile && !near) this.root.position.set(tile.x + 0.5, 0, tile.y + 0.5);
    else this.root.position.set(0, QuestBeam.PARKED_Y, 0);
  }

  /** Whether the beam stands in the world right now (for tests and debugging). */
  get shown(): boolean { return this.signature !== ''; }

  private static readonly PARKED_Y = -10_000;

  dispose(): void {
    for (const mesh of this.meshes) mesh.geometry.dispose();
    this.material.dispose();
  }
}
