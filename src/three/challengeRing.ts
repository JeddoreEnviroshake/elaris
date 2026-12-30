import * as THREE from 'three';
import { TILE_SIZE } from '../config/platform';

/** Miasma green, readable on grass, stone and sand alike. */
const RING_COLOR = 0x9be37a;

/**
 * The ring an `endure` quest challenge holds the player in, drawn on the ground.
 *
 * Built once and only moved or hidden: a rim and a faint fill, both the same
 * unlit, transparent, double-sided basic material the build-range ring uses, so
 * showing it compiles no new shader and adds no light (scenery-lights rule).
 * Meshes are unit-sized and scaled to the challenge's radius. The fill has
 * several rings of vertices so terrain relief dressing (feedbackRoot is
 * dressed) bends it over bumps instead of letting them poke through.
 * Nothing animates (comfort rule).
 */
export class ChallengeRing {
  readonly root = new THREE.Group();
  private readonly rim: THREE.Mesh;
  private readonly fill: THREE.Mesh;
  private signature = '';

  constructor() {
    this.root.name = 'quest-challenge-ring';
    this.root.visible = false;
    // Unit radius; the rim is a fixed fraction thick so it reads at any size.
    this.rim = new THREE.Mesh(
      new THREE.RingGeometry(0.97, 1.03, 96, 1),
      new THREE.MeshBasicMaterial({ color: RING_COLOR, transparent: true, opacity: 0.75, side: THREE.DoubleSide, depthWrite: false }),
    );
    this.fill = new THREE.Mesh(
      new THREE.RingGeometry(0, 0.97, 64, 6),
      new THREE.MeshBasicMaterial({ color: RING_COLOR, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false }),
    );
    for (const mesh of [this.rim, this.fill]) {
      mesh.rotation.x = -Math.PI / 2;
      mesh.renderOrder = 2;
      this.root.add(mesh);
    }
    this.rim.position.y = 0.05;
    this.fill.position.y = 0.04;
  }

  /** `ring` in world pixels, or null to hide. Cheap to call every frame. */
  update(ring: { x: number; y: number; radiusPx: number } | null): void {
    const signature = ring ? `${ring.x},${ring.y},${ring.radiusPx}` : '';
    if (signature === this.signature) return;
    this.signature = signature;
    this.root.visible = ring !== null;
    if (!ring) return;
    const radius = ring.radiusPx / TILE_SIZE;
    this.root.position.set(ring.x / TILE_SIZE, 0, ring.y / TILE_SIZE);
    this.rim.scale.set(radius, radius, 1);
    this.fill.scale.set(radius, radius, 1);
  }

  dispose(): void {
    for (const mesh of [this.rim, this.fill]) {
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    }
  }
}
