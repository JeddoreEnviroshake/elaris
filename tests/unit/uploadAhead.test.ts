import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { GeometryUploader, geometryBytes, keepPrograms, textureBytes } from '../../src/three/uploadAhead';

describe('sending a neighbour to the graphics card ahead', () => {
  it('holds each shader program once, and holds them afresh after a lost context', () => {
    const program = { usedTimes: 1 }, later = { usedTimes: 1 };
    const info = { programs: [program] as object[] }, renderer = { info } as unknown as THREE.WebGLRenderer;
    keepPrograms(renderer); keepPrograms(renderer);
    expect(program.usedTimes).toBe(2);
    info.programs.push(later); keepPrograms(renderer);
    expect([program.usedTimes, later.usedTimes]).toEqual([2, 2]);
    const restored = { usedTimes: 1 };
    info.programs = [restored]; keepPrograms(renderer);
    expect(restored.usedTimes).toBe(2);
  });

  it('counts what a texture and a shape send', () => {
    expect(textureBytes(new THREE.DataTexture(new Uint8Array(4 * 8 * 2), 8, 2))).toBe(64);
    expect(textureBytes(new THREE.Texture())).toBe(0);
    const plane = new THREE.PlaneGeometry();
    expect(geometryBytes(plane)).toBe(4 * (3 + 3 + 2) * 4 + 6 * 2);
  });

  it('sends each visible shape once, off screen, and leaves the scene alone', () => {
    const uploader = new GeometryUploader(), root = new THREE.Group(), box = new THREE.BoxGeometry();
    const mesh = new THREE.Mesh(box), hidden = new THREE.Mesh(new THREE.BoxGeometry());
    const crowd = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 5);
    hidden.visible = false; root.add(mesh, hidden, crowd);
    const screen = {} as THREE.WebGLRenderTarget, drawn: { size: number; meshes: THREE.Mesh[]; matrix: unknown }[] = [];
    // Three frees the buffers a disposed mesh holds at that moment, and its drawing record.
    const freed: unknown[] = [];
    let target: THREE.WebGLRenderTarget | null = screen;
    const renderer = {
      getRenderTarget: () => target, setRenderTarget: (next: THREE.WebGLRenderTarget | null) => { target = next; },
      render: (scene: THREE.Scene) => {
        const copy = scene.children[1] as THREE.InstancedMesh;
        copy.addEventListener('dispose', () => freed.push(copy.instanceMatrix));
        drawn.push({ size: target!.width, meshes: [...scene.children] as THREE.Mesh[], matrix: copy.instanceMatrix });
      },
    } as unknown as THREE.WebGLRenderer;
    expect(uploader.pending(root)).toEqual([mesh, crowd]);
    uploader.upload(renderer, uploader.pending(root));
    expect(target).toBe(screen);
    expect(drawn[0]!.size).toBe(1);
    expect(drawn[0]!.meshes[0]!.geometry).toBe(box);
    const copy = drawn[0]!.meshes[1] as THREE.InstancedMesh;
    expect(copy.count).toBe(0);
    expect(drawn[0]!.matrix).toBe(crowd.instanceMatrix);
    // The stand-in is released, without taking the real mesh's buffers along.
    expect(freed).toHaveLength(1);
    expect(freed[0]).not.toBe(crowd.instanceMatrix);
    expect(mesh.parent).toBe(root);
    // The box is there now; an instanced mesh always has buffers of its own.
    expect(uploader.pending(root)).toEqual([crowd]);
  });
});
