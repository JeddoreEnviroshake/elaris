import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { tiledWaterSteps } from '../../src/three/silverfallLandscapeGeometry';
import { dampBanks, drain } from '../../src/three/woodlandSurface';

describe('contoured tile water', () => {
  it('preserves wet and dry centres, including narrow streams, islands and area edges', () => {
    const mask = Uint8Array.from([128,0,0,0, 128,255,128,0, 128,0,128,0, 0,128,128,255]);
    const geometry = drain(tiledWaterSteps(mask,4));
    const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial());
    const ray = new THREE.Raycaster();
    mask.forEach((wet,i) => {
      ray.set(new THREE.Vector3(i%4+.5, 1, Math.floor(i/4)+.5), new THREE.Vector3(0,-1,0));
      expect(ray.intersectObject(mesh).length > 0).toBe(!!wet);
    });
    geometry.computeBoundingBox();
    expect(geometry.boundingBox!.min.x).toBe(0);
    expect(geometry.boundingBox!.max.z).toBe(4);
    const pos = geometry.getAttribute('position'), margin = geometry.getAttribute('shoreInset');
    expect(Array.from(margin.array).some((d,i) => d === 0 && pos.getX(i)%1 !== 0 && pos.getZ(i)%1 !== 0)).toBe(true);
    mesh.material.dispose();
    geometry.dispose();
  });

  it('paints a fading bank without changing road, foundation or depth data', () => {
    const mask = new Uint8Array(160*160);
    mask[80*160+80] = 128;
    const data = new Uint8Array(160*160*4).fill(10);
    const texture = new THREE.DataTexture(data,160,160);
    dampBanks(texture,mask);
    const i = (80*160+81)*4;
    expect(data[i+2]).toBeGreaterThan(10);
    expect(data[i+2]).toBeLessThan(data[i-2]!);
    expect(data[i+6]).toBe(10);
    expect([data[i],data[i+1],data[i+3]]).toEqual([10,10,10]);
    expect(mask[80*160+81]).toBe(0);
    texture.dispose();
  });
});
