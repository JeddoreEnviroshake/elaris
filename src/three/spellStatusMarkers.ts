import * as THREE from 'three';
import type { SpellStatusKind } from '../simulation/spellStatus';
import { VisibleGroup } from './visibleGroup';

/**
 * What a spell status looks like on an enemy (spell-modifiers-plan.md, Phase 2):
 * a tinted ring at its feet in the first status's colour, and a row of up to
 * three status icons over its head. Shown in first person too: this is combat
 * information, not a world label.
 *
 * Cheap by construction (no-lag-features): a fixed pool built once, one
 * shared ring geometry, one material per status, no lights, nothing created
 * or compiled mid-fight. Bodies past the pool simply show nothing.
 */

/** Shoves are over in a tenth of a second; the movement is the cue. */
export type ShownStatus = Exclude<SpellStatusKind, 'shove'>;

export const STATUS_COLORS: Readonly<Record<ShownStatus, number>> = {
  burn: 0xff8a3d,
  stun: 0xffe066,
  root: 0x8bc34a,
  chill: 0x9fd8ff,
  soak: 0x3d8bff,
  shock: 0xb8edff,
  mark: 0xff4d6d,
  weaken: 0xb28dff,
  stagger: 0xc9a36b,
  blind: 0xd9dde3,
};

/** Bodies that can show statuses at once. */
export const STATUS_MARKER_POOL = 24;
/** Icons over one body; a fourth status still tints the ring order but has no icon. */
const ICONS_PER_BODY = 3;
const ICON_SIZE = 0.26;

export interface StatusBody {
  readonly x: number;
  readonly z: number;
  /** Top of the body in world units, for the icon row. */
  readonly top: number;
  readonly statuses: readonly SpellStatusKind[];
}

interface Marker {
  readonly ring: THREE.Mesh;
  readonly icons: THREE.Sprite[];
}

export class SpellStatusMarkers {
  readonly root = new VisibleGroup();
  private active = 0;
  private readonly markers: Marker[] = [];
  private readonly ringMaterials = new Map<ShownStatus, THREE.MeshBasicMaterial>();
  private readonly iconMaterials = new Map<ShownStatus, THREE.SpriteMaterial>();

  constructor() {
    this.root.name = 'spell-status-markers';
    this.root.visible = false;
    const ringGeometry = new THREE.RingGeometry(0.34, 0.46, 24);
    ringGeometry.rotateX(-Math.PI / 2);
    for (const status of Object.keys(STATUS_COLORS) as ShownStatus[]) {
      this.ringMaterials.set(status, new THREE.MeshBasicMaterial({
        color: STATUS_COLORS[status], transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide,
      }));
      this.iconMaterials.set(status, new THREE.SpriteMaterial({ map: statusIconTexture(status), transparent: true, depthTest: false }));
    }
    const first = this.ringMaterials.get('burn')!, firstIcon = this.iconMaterials.get('burn')!;
    for (let index = 0; index < STATUS_MARKER_POOL; index++) {
      const ring = new THREE.Mesh(ringGeometry, first);
      ring.name = 'spell-status.ring';
      ring.renderOrder = 2;
      ring.visible = false;
      const icons = Array.from({ length: ICONS_PER_BODY }, () => {
        const icon = new THREE.Sprite(firstIcon);
        icon.name = 'spell-status.icon';
        icon.scale.set(ICON_SIZE, ICON_SIZE, 1);
        icon.renderOrder = 14;
        icon.visible = false;
        return icon;
      });
      this.root.add(ring, ...icons);
      this.markers.push({ ring, icons });
    }
  }

  /** Place markers for this frame's bodies; anything unused hides. */
  update(bodies: readonly StatusBody[], timeMs: number, reducedMotion: boolean): void {
    if (!bodies.length && !this.active) return;
    let used = 0;
    const pulse = reducedMotion ? 0.55 : 0.45 + 0.2 * Math.sin(timeMs / 180);
    for (const body of bodies) {
      const shown = body.statuses.filter((status): status is ShownStatus => status !== 'shove');
      if (!shown.length || used >= this.markers.length) continue;
      const marker = this.markers[used++]!;
      const ringMaterial = this.ringMaterials.get(shown[0]!)!;
      ringMaterial.opacity = pulse;
      marker.ring.material = ringMaterial;
      marker.ring.position.set(body.x, 0.04, body.z);
      marker.ring.visible = true;
      const count = Math.min(ICONS_PER_BODY, shown.length);
      marker.icons.forEach((icon, index) => {
        icon.visible = index < count;
        if (!icon.visible) return;
        icon.material = this.iconMaterials.get(shown[index]!)!;
        icon.position.set(body.x, body.top + 0.22, body.z);
        // Side by side in screen space, centred over the body.
        icon.center.set(0.5 - (index - (count - 1) / 2) * 1.1, 0.5);
      });
    }
    for (let index = used; index < this.active; index++) {
      const marker = this.markers[index]!;
      marker.ring.visible = false;
      for (const icon of marker.icons) icon.visible = false;
    }
    this.active = used;
    this.root.visible = used > 0;
  }

  dispose(): void {
    this.markers[0]?.ring.geometry.dispose();
    for (const material of this.ringMaterials.values()) material.dispose();
    for (const material of this.iconMaterials.values()) { material.map?.dispose(); material.dispose(); }
  }
}

/** A round badge in the status colour with a simple white glyph. */
function statusIconTexture(status: ShownStatus): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 64; canvas.height = 64;
  const g = canvas.getContext('2d');
  if (!g) return null;
  const hex = `#${STATUS_COLORS[status].toString(16).padStart(6, '0')}`;
  g.fillStyle = 'rgba(10, 14, 20, .82)';
  g.beginPath(); g.arc(32, 32, 29, 0, Math.PI * 2); g.fill();
  g.strokeStyle = hex; g.lineWidth = 5; g.stroke();
  g.fillStyle = hex; g.strokeStyle = hex; g.lineWidth = 5; g.lineCap = 'round'; g.lineJoin = 'round';
  g.beginPath();
  switch (status) {
    case 'burn': // flame
      g.moveTo(32, 12); g.quadraticCurveTo(48, 30, 42, 44); g.quadraticCurveTo(32, 54, 22, 44); g.quadraticCurveTo(16, 30, 32, 12); g.fill(); break;
    case 'stun': // four-point star
      g.moveTo(32, 12); g.lineTo(37, 27); g.lineTo(52, 32); g.lineTo(37, 37); g.lineTo(32, 52); g.lineTo(27, 37); g.lineTo(12, 32); g.lineTo(27, 27); g.closePath(); g.fill(); break;
    case 'root': // a sprout held by roots under a ground line
      g.moveTo(14, 34); g.lineTo(50, 34);
      g.moveTo(32, 34); g.lineTo(32, 16); g.moveTo(32, 22); g.quadraticCurveTo(42, 14, 46, 20);
      g.moveTo(32, 34); g.quadraticCurveTo(24, 40, 20, 50); g.moveTo(32, 34); g.quadraticCurveTo(40, 40, 44, 50); g.stroke(); break;
    case 'chill': // snowflake
      for (let arm = 0; arm < 3; arm++) {
        const angle = arm * Math.PI / 3;
        g.moveTo(32 + Math.cos(angle) * 18, 32 + Math.sin(angle) * 18); g.lineTo(32 - Math.cos(angle) * 18, 32 - Math.sin(angle) * 18);
      }
      g.stroke(); break;
    case 'soak': // droplet
      g.moveTo(32, 12); g.quadraticCurveTo(48, 34, 44, 42); g.arc(32, 42, 12, 0, Math.PI); g.quadraticCurveTo(16, 34, 32, 12); g.fill(); break;
    case 'shock': // zigzag bolt
      g.moveTo(36, 12); g.lineTo(22, 34); g.lineTo(32, 34); g.lineTo(26, 52); g.lineTo(42, 28); g.lineTo(32, 28); g.closePath(); g.fill(); break;
    case 'mark': // crosshair
      g.arc(32, 32, 12, 0, Math.PI * 2); g.moveTo(32, 12); g.lineTo(32, 22); g.moveTo(32, 42); g.lineTo(32, 52);
      g.moveTo(12, 32); g.lineTo(22, 32); g.moveTo(42, 32); g.lineTo(52, 32); g.stroke(); break;
    case 'weaken': // down arrow
      g.moveTo(32, 14); g.lineTo(32, 48); g.moveTo(20, 36); g.lineTo(32, 50); g.lineTo(44, 36); g.stroke(); break;
    case 'stagger': // a crack through the badge
      g.moveTo(26, 12); g.lineTo(36, 26); g.lineTo(26, 36); g.lineTo(38, 52); g.stroke(); break;
    case 'blind': // a closed eye under a puff of steam
      g.moveTo(16, 38); g.quadraticCurveTo(32, 50, 48, 38); g.moveTo(22, 44); g.lineTo(19, 50); g.moveTo(32, 47); g.lineTo(32, 53);
      g.moveTo(42, 44); g.lineTo(45, 50); g.moveTo(20, 24); g.quadraticCurveTo(26, 12, 34, 20); g.quadraticCurveTo(42, 14, 46, 26); g.stroke(); break;
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
