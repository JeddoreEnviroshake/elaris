import * as THREE from 'three';
import type { ResourceNodeKind } from '../simulation/state';
import { ease } from './animationMotion';

const LIMIT = 64;
const styles = {
  tree: { height: 1.18, radius: .22, colors: [0xf1bd74, 0x9e5d32, 0xffdf99] },
  stone: { height: .59, radius: .32, colors: [0xb3b8be, 0x707684, 0xe2d8c6] },
  metal: { height: .61, radius: .32, colors: [0xd28145, 0x6b6870, 0xffcd77] },
  plant: { height: .35, radius: .12, colors: [0xa5cd53, 0x548843, 0xd5db75] },
  'berry-bush': { height: .63, radius: .25, colors: [0x79aa4a, 0xb0d461, 0xd44362] },
} as const;

interface Burst {
  kind: ResourceNodeKind;
  x: number;
  z: number;
  angle: number;
  age: number;
  count: number;
}

/** One opaque batch, independent of the additive spell effects. TerrainRelief
 * grounds the instances in the same way as the resource meshes. */
export class HarvestDebris {
  readonly mesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1),
    new THREE.MeshLambertMaterial(), LIMIT);
  private readonly bursts: Burst[] = [];
  private readonly transform = new THREE.Object3D();
  private readonly color = new THREE.Color();

  constructor() {
    this.mesh.name = 'harvest-debris';
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.setColorAt(0, this.color);
    this.mesh.instanceColor!.setUsage(THREE.DynamicDrawUsage);
    this.clear();
  }

  emit(kind: ResourceNodeKind, x: number, z: number, playerX: number, playerZ: number,
    depleted: boolean, compact: boolean): void {
    if (this.bursts.length >= 12) this.bursts.shift();
    // Start on the near face, slightly above the node, at the gathering pose's contact.
    this.bursts.push({ kind, x, z, angle: Math.atan2(playerZ - z, playerX - x),
      age: -.28 * .47, count: compact ? (depleted ? 7 : 4) : (depleted ? 12 : 7) });
  }

  update(dt: number, reduced: boolean): void {
    if (reduced) { this.clear(); return; }
    let count = 0;
    for (let b = this.bursts.length - 1; b >= 0; b--) {
      const burst = this.bursts[b]!;
      const t = burst.age += dt;
      if (t < 0) continue;
      if (t >= .82) { this.bursts.splice(b, 1); continue; }
      const { kind, angle } = burst;
      const style = styles[kind];
      const foliage = kind === 'plant' || kind === 'berry-bush';
      const mineral = kind === 'stone' || kind === 'metal';
      const originX = burst.x + Math.cos(angle) * style.radius;
      const originZ = burst.z + Math.sin(angle) * style.radius;
      for (let i = 0; i < burst.count && count < LIMIT; i++) {
        const seed = (i * 7 % 13) / 13;
        const leaf = foliage && !(kind === 'berry-bush' && i % 3 === 2);
        const grit = mineral && i % 3 === 2;
        const life = (leaf ? .80 : grit ? .37 : .59) * (.77 + .23 * seed);
        if (t >= life) continue;
        const direction = angle + (seed - .5) * 3.9;
        const travel = (.72 + (i % 4) * .29) * t;
        const flutter = leaf ? Math.sin(t * 15 + i) * t * .21 : 0;
        const y = style.height + t * (1.05 + seed * 1.35) - (leaf ? 3.6 : 6.3) * t * t;
        if (y <= 0) continue;
        this.transform.position.set(originX + Math.cos(direction) * travel + flutter, y,
          originZ + Math.sin(direction) * travel - flutter);
        this.transform.rotation.set(i + t * 8, direction + t * 6, i * 2 + t * (leaf ? 5 : 12));
        const size = (grit ? .025 : .046) * (.75 + .5 * seed) * (1 - ease((t / life - .48) / .52));
        if (kind === 'tree') this.transform.scale.set(size * .65, size * 2.15, size * .26);
        else if (leaf) this.transform.scale.set(size, size * 1.75, size * .16);
        else this.transform.scale.set(size, size * (mineral ? 1.3 : 1), size * .84);
        this.transform.updateMatrix();
        this.mesh.setMatrixAt(count, this.transform.matrix);
        this.mesh.setColorAt(count++, this.color.setHex(style.colors[i % 3]!));
      }
    }
    this.mesh.visible = count > 0;
    this.mesh.count = count;
    if (count) {
      this.mesh.instanceMatrix.needsUpdate = true;
      this.mesh.instanceColor!.needsUpdate = true;
    }
  }

  clear(): void {
    this.bursts.length = this.mesh.count = 0;
    this.mesh.visible = false;
  }

  dispose(): void {
    this.clear();
    this.mesh.removeFromParent();
    this.mesh.dispose();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
