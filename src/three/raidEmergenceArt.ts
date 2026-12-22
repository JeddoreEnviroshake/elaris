import { SiegeArt } from './siegeArt';
import * as THREE from 'three';
import { TILE_SIZE } from '../config/platform';
import { RAID_EMERGENCE_WARNING_TICKS, raidEmergenceWarnings } from '../simulation/raids';
import type { GameState } from '../simulation/state';

/** Cracked soil and rising dust, visible in overhead and first person. */
export class RaidEmergenceArt {
  readonly root = new THREE.Group();
  private readonly siege = new SiegeArt(this.root);
  private readonly markers = new Map<string, THREE.Group>();

  clear(): void {
    this.siege.clear();
    for (const marker of this.markers.values()) this.remove(marker);
    this.markers.clear();
  }

  private remove(marker: THREE.Group): void {
    this.root.remove(marker);
    marker.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      object.geometry.dispose();
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of materials) material.dispose();
    });
  }

  sync(state: GameState, reducedMotion: boolean): void {
    this.siege.sync(state);
    const warnings = raidEmergenceWarnings(state);
    for (const [id, marker] of this.markers) {
      if (warnings.some((entry) => entry.id === id)) continue;
      this.remove(marker); this.markers.delete(id);
    }
    for (const entry of warnings) {
      let marker = this.markers.get(entry.id);
      if (!marker) {
        marker = new THREE.Group();
        marker.name = `ground-warning-${entry.id}`;
        marker.position.set(entry.x / TILE_SIZE, 0.04, entry.y / TILE_SIZE);
        const soil = new THREE.Mesh(new THREE.CircleGeometry(0.85, 12),
          new THREE.MeshBasicMaterial({ color: entry.id === state.homesteadDefense?.active?.bossId ? 0xdc3a20 : 0x281b18, transparent: true, opacity: 0.85, depthWrite: false }));
        soil.rotation.x = -Math.PI / 2;
        marker.add(soil);
        for (let i = 0; i < 7; i++) {
          const crack = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.035, 0.7),
            new THREE.MeshBasicMaterial({ color: 0xe18b4e, transparent: true, opacity: 0.85 }));
          const angle = i * Math.PI * 2 / 7;
          crack.position.set(Math.sin(angle) * 0.4, 0.025, Math.cos(angle) * 0.4);
          crack.rotation.y = angle;
          marker.add(crack);
        }
        for (let i = 0; i < 6; i++) {
          const dust = new THREE.Mesh(new THREE.IcosahedronGeometry(0.18, 0),
            new THREE.MeshBasicMaterial({ color: 0xa58a65, transparent: true, opacity: 0.45, depthWrite: false }));
          marker.add(dust);
        }
        this.root.add(marker); this.markers.set(entry.id, marker);
      }
      const progress = 1 - (entry.emergesAtTick - state.tick) / RAID_EMERGENCE_WARNING_TICKS;
      marker.scale.setScalar(reducedMotion ? 1 : 0.8 + progress * 0.2);
      for (let i = 8; i < marker.children.length; i++) {
        const dust = marker.children[i] as THREE.Mesh<THREE.IcosahedronGeometry, THREE.MeshBasicMaterial>;
        const angle = i * 2.4;
        const rise = reducedMotion ? 0.35 : (progress * 1.5 + i * 0.15) % 1;
        dust.position.set(Math.sin(angle) * 0.65, 0.1 + rise * 1.1, Math.cos(angle) * 0.65);
        dust.material.opacity = 0.5 * (1 - rise * 0.6);
      }
    }
  }
}
