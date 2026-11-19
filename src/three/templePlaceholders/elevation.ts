import * as THREE from 'three';
import type { TempleLayout } from '../../content/temples';
import type { TemplePlatform } from '../../content/templeElevation';
import type { GameState } from '../../simulation/state';

/** The same authored solids used by verticalMovement; no separate art-only heights. */
export function createTempleElevation(layout: TempleLayout): THREE.Group {
  const root = new THREE.Group(); root.name = 'temple.elevation';
  for (const p of layout.platforms ?? []) {
    const group = new THREE.Group(); group.name = `temple.elevation.${p.id}`; group.userData.platform = p;
    const material = new THREE.MeshStandardMaterial({ color: p.stair ? 0xa3a38a : 0x969d80, roughness: .92 });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(p.w, (p.top - p.bottom) / 1000, p.h), material);
    mesh.position.set(p.x + p.w / 2, (p.top + p.bottom) / 2000, p.y + p.h / 2);
    mesh.castShadow = mesh.receiveShadow = true; group.add(mesh);
    const tread = new THREE.Mesh(new THREE.BoxGeometry(Math.max(.05, p.w - .04), .025, Math.max(.05, p.h - .04)), material);
    tread.position.set(p.x + p.w / 2, p.top / 1000 + .006, p.y + p.h / 2); tread.receiveShadow = true; group.add(tread);
    if (!p.stair) {
      const trim = new THREE.Mesh(new THREE.BoxGeometry(p.w, .08, .07), material);
      trim.position.set(p.x + p.w / 2, p.top / 1000 - .08, p.y + .03); group.add(trim);
    }
    root.add(group);
  }
  for (const rect of layout.jumpGaps ?? []) {
    for (const x of [rect.x - .07, rect.x + rect.w + .07]) {
      const lip = new THREE.Mesh(new THREE.BoxGeometry(.13, .035, rect.h), new THREE.MeshStandardMaterial({ color: 0xe4bc6a, roughness: .8, emissive: 0x5c3912, emissiveIntensity: .25 }));
      lip.position.set(x, 2.22, rect.y + rect.h / 2); root.add(lip);
    }
  }
  if (layout.platforms?.length) {
    const canvas = document.createElement('canvas'); canvas.width = 768; canvas.height = 128;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#233a2d'; ctx.fillRect(0, 0, 768, 128);
    ctx.strokeStyle = '#d6b86e'; ctx.lineWidth = 5; ctx.strokeRect(3, 3, 762, 122);
    ctx.fillStyle = '#f5e4b6'; ctx.font = 'bold 38px Georgia'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('Broken Gallery · Jump the gap', 384, 64);
    const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
    const sign = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture }));
    sign.name = 'temple.elevation.sign'; sign.position.set(65, 3.3, 91.5); sign.scale.set(4, 2 / 3, 1); root.add(sign);
  }
  return root;
}

export function updateTempleElevation(parent: THREE.Object3D, state: GameState, firstPerson: boolean): void {
  const root = parent.getObjectByName('temple.elevation');
  if (!root) return;
  const x = state.player.x / 16, z = state.player.y / 16, feet = (state.player.elevation ?? 0) / 1000;
  for (const group of root.children) {
    const p = group.userData.platform as TemplePlatform | undefined;
    if (!p) { if (group instanceof THREE.Sprite) group.visible = !firstPerson || Math.hypot(x - group.position.x, z - group.position.z) > 3; continue; }
    const underneath = !firstPerson && !p.stair && feet < p.bottom / 1000
      && x > p.x - .5 && x < p.x + p.w + .5 && z > p.y - .5 && z < p.y + p.h + .5;
    for (const child of group.children) if (child instanceof THREE.Mesh) {
      const material = child.material as THREE.MeshStandardMaterial;
      material.transparent = underneath; material.opacity = underneath ? .2 : 1; material.depthWrite = !underneath;
    }
  }
}
