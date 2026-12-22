import { afterEach, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { disposeRiverLandscape, finishRiverGround, rippleField, waterOptics } from '../../src/three/riverLandscape';

import { finishRouteSurface } from '../../src/three/routeSurfaces';

type Shader = Parameters<THREE.Material['onBeforeCompile']>[0];
const shaderFor = (kind: 'lambert' | 'standard' | 'basic') =>
  ({ ...THREE.ShaderLib[kind], uniforms: {} } as Shader);

describe('river landscape', () => {
  afterEach(disposeRiverLandscape);

  it('repeats the same mipmapped ripples across area loads', () => {
    const a = rippleField(64), b = rippleField(64);
    expect(a.wrapS).toBe(THREE.RepeatWrapping);
    expect(a.wrapT).toBe(THREE.RepeatWrapping);
    expect(a.generateMipmaps).toBe(true);
    const pixels = a.image.data!;
    expect(pixels.every((n,i) => n === b.image.data![i])).toBe(true);
    for (let i = 0; i < 4; i++) {
      expect(new Set(pixels.filter((_,j) => j % 4 === i)).size).toBeGreaterThan(50);
    }
    a.dispose();
    b.dispose();
  });

  it('shares waves across water types and gravel between the bed and the shore', () => {
    const lake = shaderFor('basic'), canal = shaderFor('basic'), shore = shaderFor('standard');
    waterOptics(lake, false);
    waterOptics(canal, true);
    finishRiverGround(shore, false, true);
    expect(lake.uniforms.uWaves!.value).toBe(canal.uniforms.uWaves!.value);
    expect(lake.uniforms.uBed).toBeUndefined();
    expect(canal.uniforms.uBed!.value).toBe(shore.uniforms.uEarth!.value);
    expect(shore.uniforms.uTurfN).toBeDefined();
    let disposed = false;
    lake.uniforms.uWaves!.value.addEventListener('dispose', () => { disposed = true; });
    disposeRiverLandscape();
    expect(disposed).toBe(true);
  });

  it('shares scans across regional roads and ground without loading the route atlas', () => {
    const surface = new THREE.Texture();
    const compile = (x: number, kind: 'ground' | 'gravel', mode: 'standard' | 'lambert') => {
      const material = new THREE.MeshStandardMaterial();
      material.onBeforeCompile = shader => { shader.uniforms.uWoodlandSurface = { value: surface }; };
      finishRouteSurface(material, { kind, bounded: true, cell: { x, y: -2 } });
      const shader = shaderFor(mode);
      material.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
      material.dispose();
      return shader;
    };
    const marsh = compile(-2, 'ground', 'standard');
    const road = compile(2, 'gravel', 'lambert');
    expect(marsh.uniforms.uTurfN).toBeDefined();
    expect(road.uniforms.uEarth!.value).toBe(marsh.uniforms.uEarth!.value);
    expect(road.uniforms.uEarthN).toBeUndefined();
    expect(marsh.uniforms.uRouteColour).toBeUndefined();
    expect(road.uniforms.uRouteColour).toBeUndefined();
    surface.dispose();
  });

  it('leaves normal maps out of the performance shader', () => {
    const ground = shaderFor('lambert');
    finishRiverGround(ground, false, false);
    expect(ground.uniforms.uEarthN).toBeUndefined();
    expect(ground.fragmentShader).not.toContain('texture2D(uEarthN');
    expect(ground.fragmentShader).toContain('texture2D(uEarth,');
  });
});
