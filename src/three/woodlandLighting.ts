import * as THREE from 'three';

/** Broad sky/earth bounce and a soft sun reflection, generated once offline-
 * capable at boot. No reflection probes, additional lights or per-frame pass. */
export function woodlandLighting(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
  const scene = new THREE.Scene(), geometry = new THREE.SphereGeometry(50, 32, 16);
  const positions = geometry.getAttribute('position'), colors = new Float32Array(positions.count * 3);
  const sky = new THREE.Color(0x8eb4c6), horizon = new THREE.Color(0xf1ddaf), ground = new THREE.Color(0x344b3d), color = new THREE.Color();
  for (let i = 0; i < positions.count; i++) {
    const height = positions.getY(i) / 50;
    color.copy(height > 0 ? horizon : ground).lerp(height > 0 ? sky : horizon, height > 0 ? Math.sqrt(height) : Math.pow(1 + height, 5));
    colors.set([color.r, color.g, color.b], i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide });
  scene.add(new THREE.Mesh(geometry, material));
  const glowGeometry = new THREE.SphereGeometry(4, 12, 8);
  const glowMaterial = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffe7bb).multiplyScalar(4) });
  const glow = new THREE.Mesh(glowGeometry, glowMaterial); glow.position.set(-22, 32, -18); scene.add(glow);
  const generator = new THREE.PMREMGenerator(renderer);
  const target = generator.fromScene(scene, .12, .1, 100);
  generator.dispose(); geometry.dispose(); material.dispose(); glowGeometry.dispose(); glowMaterial.dispose();
  return target;
}
