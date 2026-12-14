import * as THREE from 'three';
import { fishPull } from '../simulation/fishing';
import type { FishingSession } from '../simulation/state';

const SEGMENTS = 10;
/** Resting height of the bobber on the water surface. */
const BOBBER_Y = 0.05;

/**
 * The cast line and bobber (fishing-and-cooking-plan.md, Phase 1).
 *
 * The bobber floats where the simulation put it, rocks gently while waiting,
 * dips hard on a bite and is dragged toward the angler as the fight's progress
 * climbs, twitching on each of the fish's runs. The line sags from the rod tip
 * when slack and pulls straight as tension rises. Only these objects move:
 * the camera never reacts to a bite.
 */
export class FishingLineVisual {
  readonly root = new THREE.Group();
  private readonly bobber = new THREE.Group();
  get bobberPosition(): THREE.Vector3 { return this.bobber.position; }
  private readonly line: THREE.Line;
  private readonly positions: Float32Array;
  private readonly tip = new THREE.Vector3();
  private readonly end = new THREE.Vector3();

  constructor() {
    this.root.name = 'fishing-line';
    this.root.visible = false;
    const top = new THREE.Mesh(
      new THREE.SphereGeometry(0.07, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0xd9452f, roughness: 0.5 }),
    );
    const bottom = new THREE.Mesh(
      new THREE.SphereGeometry(0.07, 10, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0xf3eedf, roughness: 0.6 }),
    );
    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.008, 0.008, 0.08, 5),
      new THREE.MeshStandardMaterial({ color: 0x2b2b2b }),
    );
    stem.position.y = 0.1;
    this.bobber.add(top, bottom, stem);
    this.bobber.name = 'fishing-bobber';
    this.positions = new Float32Array((SEGMENTS + 1) * 3);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.line = new THREE.Line(geometry, new THREE.LineBasicMaterial({ color: 0xe8e2cf, transparent: true, opacity: 0.8 }));
    this.line.frustumCulled = false;
    this.root.add(this.bobber, this.line);
  }

  /**
   * @param session the live cast, or null to hide everything
   * @param rodTip the rod tip in world space, or null when no rod is drawn
   * @param angler the player's feet in world space, used to drag the bobber in
   * @param toWorld converts simulation pixels to world x/z
   */
  update(
    session: FishingSession | null,
    rodTip: THREE.Object3D | null,
    angler: { x: number; z: number },
    toWorld: (x: number, y: number) => { x: number; z: number },
    timeSeconds: number,
    reducedMotion: boolean,
  ): void {
    if (!session) { this.root.visible = false; return; }
    this.root.visible = true;
    const cast = toWorld(session.bobberX, session.bobberY);
    let x = cast.x, z = cast.z, y = BOBBER_Y;
    if (session.stage === 'waiting') {
      if (!reducedMotion) y += Math.sin(timeSeconds * 2.2) * 0.012;
    } else if (session.stage === 'bite') {
      // A hard dip and a shiver: the bite has to read at a glance.
      y -= 0.06;
      if (!reducedMotion) { x += Math.sin(timeSeconds * 40) * 0.025; z += Math.cos(timeSeconds * 37) * 0.025; }
    } else {
      const reeled = Math.min(0.85, session.progressBps / 10_000);
      x += (angler.x - x) * reeled;
      z += (angler.z - z) * reeled;
      y -= 0.03;
      const { spiking } = fishPull(session);
      if (spiking && !reducedMotion) { x += Math.sin(timeSeconds * 30) * 0.05; z += Math.cos(timeSeconds * 27) * 0.05; }
    }
    this.bobber.position.set(x, y, z);

    if (!rodTip) { this.line.visible = false; return; }
    this.line.visible = true;
    rodTip.getWorldPosition(this.tip);
    this.end.set(x, y + 0.1, z);
    // Slack sags; tension pulls the line straight.
    const tension = session.stage === 'fight' ? session.tensionBps / 10_000 : 0.15;
    const sag = (1 - tension) * Math.min(0.9, this.tip.distanceTo(this.end) * 0.25);
    for (let i = 0; i <= SEGMENTS; i += 1) {
      const t = i / SEGMENTS;
      this.positions[i * 3] = this.tip.x + (this.end.x - this.tip.x) * t;
      this.positions[i * 3 + 1] = this.tip.y + (this.end.y - this.tip.y) * t - Math.sin(Math.PI * t) * sag;
      this.positions[i * 3 + 2] = this.tip.z + (this.end.z - this.tip.z) * t;
    }
    (this.line.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
  }
}
