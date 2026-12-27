import * as THREE from 'three';
import { TerrainRelief } from '../../src/three/terrainRelief';

/** Draw one pixel per sample. Starting each point at minus its CPU height
 * leaves the GPU discrepancy in view-space Y after the real relief hook. */
export function probeTerrainHeights() {
  const relief = new TerrainRelief();
  const heights = new Uint8Array(relief.data.length);
  // Deliberately sharp neighbouring heights expose wrong diagonal weights.
  for (let i = 0; i < heights.length; i++) heights[i] = (i * 137 ^ (i >>> 4)) & 255;
  relief.apply(heights);
  const side = 64, positions = [];
  const edges = [-81, -80, -79.75, -.25, 0, 159.75, 160, 239.75, 240, 241];
  for (let i = 0; i < side * side; i++) {
    const edge = i < edges.length ** 2;
    const x = edge ? edges[i % edges.length]! : (i * 73 % 5120) / 16 - 80;
    const z = edge ? edges[Math.floor(i / edges.length)]! : (i * 197 % 5120) / 16 - 80;
    positions.push(x, -relief.heightAt(x, z), z);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  const material = new THREE.ShaderMaterial({
    vertexShader: `varying float error;
      void main() {
        vec3 transformed = position;
        #include <project_vertex>
        error = abs(mvPosition.y);
        vec2 pixel = vec2(gl_VertexID % ${side}, gl_VertexID / ${side});
        gl_Position = vec4((pixel + .5) * (2. / ${side}.) - 1., 0., 1.);
        gl_PointSize = 1.;
      }`,
    fragmentShader: `varying float error;
      void main() { gl_FragColor = vec4(error * (1000000. / 255.), 1., 0., 1.); }`,
  });
  const scene = new THREE.Scene(), points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  scene.add(points);
  relief.dress(points);
  const renderer = new THREE.WebGLRenderer();
  const target = new THREE.WebGLRenderTarget(side, side);
  try {
    renderer.setRenderTarget(target);
    renderer.render(scene, new THREE.Camera());
    const pixels = new Uint8Array(side * side * 4);
    renderer.readRenderTargetPixels(target, 0, 0, side, side, pixels);
    let drawn = 0, maxMillionths = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i + 1] === 255) drawn++;
      maxMillionths = Math.max(maxMillionths, pixels[i]!);
    }
    return { drawn, total: side * side, maxMillionths };
  } finally {
    target.dispose(); geometry.dispose(); material.dispose(); relief.dispose(); renderer.dispose();
  }
}
