import * as THREE from 'three';
import type { TempleId, TempleLayout, TempleSign, TempleSignPictogram } from '../content/temples';
import { templeSignReadLevel } from '../presentation/templeSigns';

/**
 * Temple signs in the world (temple-signs-plan.md): a carved tablet on a post,
 * a pictogram on its face (shapes, never letters) and a soft glow while it is
 * unread on this visit. Read with the action button; the words are on the card.
 *
 * Unlit materials only (worldLight rule), shared across signs and rebuilds;
 * per frame it only changes glow opacity. Three.js units: 1 unit = 1 tile.
 */

/** 24-unit stroke paths, the same idiom as src/ui/templeIcons.ts. */
const PICTOGRAMS: Record<TempleSignPictogram, string> = {
  // A banded pillar and a charge arrow.
  pillar: 'M9 3h6v18H9zM9 8h6M9 16h6M1 12h5m-2-2 2 2-2 2',
};

/** Each temple's sign style: stone, carving, pictogram colour. */
const STYLES: Record<TempleId, { stone: number; trim: number; ink: string; glow: number }> = {
  earth: { stone: 0x6f6a5c, trim: 0x8f7a4a, ink: '#d9c98a', glow: 0xa4bd76 },
  fire: { stone: 0x5a4a3e, trim: 0xb08a3c, ink: '#f0b35e', glow: 0xe8a457 },
  water: { stone: 0x4f6266, trim: 0x8fa3a0, ink: '#9fe0e2', glow: 0x79c6ca },
  air: { stone: 0x77748a, trim: 0xb9b2d8, ink: '#e0d8ff', glow: 0xc1b4e6 },
};

const shared = new Map<string, THREE.Material>();
function flat(key: string, make: () => THREE.Material): THREE.Material {
  let material = shared.get(key);
  if (!material) {
    material = make();
    // Shared across rebuilds: the renderer's disposal pass must leave it alone.
    material.userData.sharedModelTextures = true;
    shared.set(key, material);
  }
  return material;
}
function faceMaterial(temple: TempleId, pictogram: TempleSignPictogram): THREE.Material {
  return flat(`face:${temple}:${pictogram}`, () => {
    const style = STYLES[temple];
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = `#${style.stone.toString(16).padStart(6, '0')}`;
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = `#${style.trim.toString(16).padStart(6, '0')}`;
    ctx.lineWidth = 6; ctx.strokeRect(5, 5, 118, 118);
    ctx.translate(20, 20); ctx.scale(88 / 24, 88 / 24);
    ctx.strokeStyle = style.ink; ctx.lineWidth = 1.9; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.stroke(new Path2D(PICTOGRAMS[pictogram]));
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.userData.sharedModelTextures = true;
    return new THREE.MeshBasicMaterial({ map: texture });
  });
}
const FACING_ANGLE = { south: 0, east: Math.PI / 2, north: Math.PI, west: -Math.PI / 2 } as const;

interface SignMesh { id: string; glows: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[] }

export class TempleSigns {
  readonly root = new THREE.Group();
  private readonly signs: SignMesh[] = [];

  constructor(temple: TempleId, layout: TempleLayout) {
    this.root.name = 'temple.signs';
    const style = STYLES[temple];
    const stone = flat(`stone:${temple}`, () => new THREE.MeshBasicMaterial({ color: style.stone }));
    const trim = flat(`trim:${temple}`, () => new THREE.MeshBasicMaterial({ color: style.trim }));
    for (const chamber of layout.chambers) for (const sign of chamber.signs ?? []) this.signs.push(this.build(sign, temple, stone, trim, style.glow));
  }

  private build(sign: TempleSign, temple: TempleId, stone: THREE.Material, trim: THREE.Material, glowColor: number): SignMesh {
    const group = new THREE.Group();
    group.name = `temple.sign.${sign.id}`;
    group.position.set(sign.x + .5, 0, sign.y + .5);
    group.rotation.y = FACING_ANGLE[sign.facing];
    const base = new THREE.Mesh(new THREE.BoxGeometry(.7, .16, .5), stone);
    base.position.y = .08;
    const post = new THREE.Mesh(new THREE.BoxGeometry(.24, 1, .24), stone);
    post.position.y = .6;
    // A lectern: the tablet leans back, so its face reads from eye level and from the overhead view.
    const tablet = new THREE.Group();
    tablet.position.set(0, 1.15, 0);
    tablet.rotation.x = -.75;
    const board = new THREE.Mesh(new THREE.BoxGeometry(1.25, 1, .14), trim);
    // The face looks along +z before rotation: south, toward a player walking up from that side.
    const face = new THREE.Mesh(new THREE.PlaneGeometry(1.08, .86), faceMaterial(temple, sign.pictogram));
    face.position.z = .075;
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.6), this.glowMaterial(glowColor));
    halo.position.z = -.09;
    tablet.add(board, face, halo);
    // Unread: a ring on the floor too, the cue that carries from far away and from above.
    const ring = new THREE.Mesh(new THREE.RingGeometry(.75, 1.05, 32), this.glowMaterial(glowColor));
    ring.rotation.x = -Math.PI / 2; ring.position.y = .03;
    group.add(base, post, tablet, ring);
    this.root.add(group);
    return { id: sign.id, glows: [halo, ring] };
  }

  private glowMaterial(color: number): THREE.MeshBasicMaterial {
    return new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .4, depthWrite: false,
      blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  }

  /** Unread signs breathe softly (steady under reduced motion); read ones go dark. */
  update(tick: number, reducedMotion: boolean): void {
    const pulse = reducedMotion ? .5 : .4 + .2 * Math.sin(tick / 40);
    for (const sign of this.signs) {
      const unread = templeSignReadLevel(sign.id) === 0;
      for (const glow of sign.glows) {
        glow.visible = unread;
        if (unread) glow.material.opacity = pulse;
      }
    }
  }
}
