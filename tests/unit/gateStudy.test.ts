import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { buildOakDeck, buildOakLeaf } from '../../src/three/gateStudy';
import { ELARIS_WEST_ENTRANCE } from '../../src/content/townDefences';
import { carveGate } from '../../src/three/gateArchitecture';
import { plantBanks } from '../../src/three/gatePlanting';
import { Sculpt } from '../../src/three/characterSculpt';

describe('west entrance study', () => {
  const { x, top, bottom } = ELARIS_WEST_ENTRANCE;
  const width = bottom - top;

  it('shares scan sources across hinges without sharing disposable texture handles', () => {
    const hinges = [new THREE.Group(), new THREE.Group()];
    const [a, b] = hinges.map((hinge, i) => {
      buildOakLeaf(hinge, width / 2, i ? 1 : -1);
      return (hinge.children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>).material;
    }) as [THREE.MeshStandardMaterial, THREE.MeshStandardMaterial];
    expect(a.map?.colorSpace).toBe(THREE.SRGBColorSpace);
    expect(a.roughnessMap?.colorSpace).toBe(THREE.NoColorSpace);
    for (const channel of ['map', 'roughnessMap', 'normalMap'] as const) {
      expect(a[channel]).toBeTruthy();
      expect(a[channel]).not.toBe(b[channel]);
      expect(a[channel]?.source).toBe(b[channel]?.source);
    }
    expect(a.userData.ownedTextures).toContain(a.roughnessMap);
  });

  it('keeps the arch above the opening and batches the roof and vegetation', () => {
    const gate = new THREE.Group(), details = new Sculpt('compact');
    const masonry = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
    masonry.name = 'gate.weathered-masonry';
    gate.add(masonry);
    carveGate(gate, details);
    plantBanks(details);
    details.finish(gate, 'trim');
    expect(gate.children).toHaveLength(3);
    const p = masonry.geometry.getAttribute('position');
    let clear = true;
    for (let i=0; i<p.count; i++) {
      if (Math.abs(p.getX(i)) < 1.85 && p.getY(i) < 2.25) clear = false;
    }
    expect(clear).toBe(true);
    for (const child of gate.children) {
      const geometry = (child as THREE.Mesh).geometry;
      geometry.computeBoundingSphere();
      expect(Number.isFinite(geometry.boundingSphere?.radius)).toBe(true);
    }
  });

  it('leaves the centre of the opening clear when the two hinges turn', () => {
    for (const side of [-1, 1]) {
      const hinge = new THREE.Group();
      hinge.position.x = -side * width / 2;
      buildOakLeaf(hinge, width / 2, side);
      expect(hinge.children).toHaveLength(1);
      const box = new THREE.Box3().setFromObject(hinge);
      expect(box.min.x).toBeCloseTo(Math.min(0, hinge.position.x), 2);
      expect(box.max.x).toBeCloseTo(Math.max(0, hinge.position.x), 2);
      expect(box.max.y).toBeLessThan(1);
      hinge.rotation.y = side * Math.PI / 2;
      box.setFromObject(hinge);
      expect(Math.min(Math.abs(box.min.x), Math.abs(box.max.x))).toBeGreaterThan(width / 2 - .2);
    }
  });

  it('keeps the deck on the supplied tiles and uses a single textured mesh', () => {
    const deck = new THREE.Group();
    const tiles = Array.from({ length: width }, (_, i) => ({ x: x - .5, z: top + i + .5 }));
    buildOakDeck(deck, tiles);
    expect(deck.children).toHaveLength(1);
    const box = new THREE.Box3().setFromObject(deck);
    expect(box.min.z).toBeCloseTo(top);
    expect(box.max.z).toBeCloseTo(bottom);
    expect(box.min.x).toBeGreaterThanOrEqual(x - 1);
    expect(box.max.x).toBeLessThanOrEqual(x);
    const mesh = deck.children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
    expect(mesh.material.map?.generateMipmaps).toBe(true);
    expect(mesh.material.userData.ownedTextures).toContain(mesh.material.normalMap);
    expect(mesh.geometry.getAttribute('uv').count).toBe(mesh.geometry.getAttribute('position').count);
    const partial = new THREE.Group();
    buildOakDeck(partial, tiles.slice(0, 1));
    expect(new THREE.Box3().setFromObject(partial).max.z).toBeCloseTo(top + 1);
  });
});
