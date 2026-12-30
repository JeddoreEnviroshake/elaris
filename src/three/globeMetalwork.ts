import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { shareMaterial } from './sharedMaterials';

export const turn = Math.PI * 2;
export const brass = 0xc79350, bronze = 0x805033, steel = 0x909fa2;
const metal = shareMaterial(new THREE.MeshStandardMaterial({
  vertexColors: true, metalness: 0.46, roughness: 0.49,
}));

// Bake transforms and surface variation once, leaving one instancable mesh.
export class Workshop {
  private parts: THREE.BufferGeometry[] = [];

  add(shape: THREE.BufferGeometry, tint: number, x = 0, y = 0, z = 0) {
    const g = shape.index ? shape.toNonIndexed() : shape;
    g.deleteAttribute('uv');
    g.deleteAttribute('color');
    g.clearGroups();
    g.translate(x, y, z);
    const p = g.getAttribute('position');
    const colors = new Float32Array(p.count * 3);
    const base = new THREE.Color(tint);
    for (let i = 0; i < p.count; i++) {
      const a = p.getX(i), b = p.getY(i), c = p.getZ(i);
      const wear = 0.88 + 0.12 * Math.sin(5*a + 3*b) * Math.cos(7*c - b);
      base.toArray(colors, i*3);
      for (let j = 0; j < 3; j++) colors[i*3+j] = colors[i*3+j]! * wear;
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.parts.push(g);
    return g;
  }

  box(w: number, h: number, d: number, color: number, x = 0, y = 0, z = 0) {
    return this.add(new THREE.BoxGeometry(w,h,d), color,x,y,z);
  }

  lathe(profile: [number,number][], color: number, segments = 32, start = 0, arc = turn) {
    return this.add(new THREE.LatheGeometry(profile.map(([r,y]) => new THREE.Vector2(r,y)), segments,start,arc), color);
  }

  finish(material = metal) {
    const root = new THREE.Group();
    root.add(new THREE.Mesh(mergeGeometries(this.parts), material));
    return root;
  }
}
