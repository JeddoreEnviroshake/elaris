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

export const PHOTO_SKY_URL = `/assets/sky/kloofendal_48d_partly_cloudy_1k.hdr`;
/** Average brightness the generated sky gives; the photo is scaled to match. */
const GENERATED_SKY_MEAN = 0.3;

export interface PhotoSkyLighting {
  readonly target: THREE.WebGLRenderTarget;
  /** Multiplies `environmentIntensity` so the photo is no brighter overall. */
  readonly intensityScale: number;
  /** Turns the photo so its sun sits where the game's sun shines from. */
  readonly rotationY: number;
}

/**
 * Light the world from a photographed sky (CC0, Poly Haven). Loaded once,
 * prefiltered once; the per-frame cost is identical to the generated sky,
 * and the 256 px prefilter matches it so no shader recompiles on the swap.
 */
export async function photoSkyLighting(renderer: THREE.WebGLRenderer, sunDirection: THREE.Vector3,
  url = PHOTO_SKY_URL): Promise<PhotoSkyLighting> {
  const { HDRLoader } = await import('three/addons/loaders/HDRLoader.js');
  const texture = await new HDRLoader().setDataType(THREE.HalfFloatType).loadAsync(url);
  try {
    const { width, height, data } = texture.image as { width: number; height: number; data: Uint16Array };
    // Find the sun (brightest texel) and the clamped average brightness.
    let brightest = -1, sunU = 0.5, sum = 0, weight = 0;
    for (let y = 0; y < height; y += 2) {
      const latitude = (0.5 - (y + 0.5) / height) * Math.PI, area = Math.cos(latitude);
      for (let x = 0; x < width; x += 2) {
        const i = (y * width + x) * 4;
        const luminance = 0.2126 * THREE.DataUtils.fromHalfFloat(data[i]!) + 0.7152 * THREE.DataUtils.fromHalfFloat(data[i + 1]!)
          + 0.0722 * THREE.DataUtils.fromHalfFloat(data[i + 2]!);
        if (luminance > brightest) { brightest = luminance; sunU = (x + 0.5) / width; }
        sum += Math.min(luminance, 8) * area; weight += area;
      }
    }
    // three samples equirect maps at longitude atan(z, x) = (u - 0.5) * 2π.
    const photoSun = (sunU - 0.5) * Math.PI * 2;
    const gameSun = Math.atan2(sunDirection.z, sunDirection.x);
    texture.mapping = THREE.EquirectangularReflectionMapping;
    const generator = new THREE.PMREMGenerator(renderer);
    const target = generator.fromEquirectangular(texture);
    generator.dispose();
    return { target, intensityScale: GENERATED_SKY_MEAN / Math.max(sum / weight, 0.01), rotationY: photoSun - gameSun };
  } finally { texture.dispose(); }
}
