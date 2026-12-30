import * as THREE from 'three';

// CC0 Poly Haven. See gateMaterials/README.md. Keep one source per map so
// Three shares GPU storage, but let each world slot dispose its own handles.
const sources = new Map<string, THREE.Texture>();
const scans = import.meta.glob<string>('./gateMaterials/*.jpg', {
  eager: true, query: '?url', import: 'default',
});

export function acquire(name: string, size: number): THREE.Texture {
  let source = sources.get(name);
  if (!source) {
    const template = new THREE.Texture();
    template.wrapS = template.wrapT = THREE.RepeatWrapping;
    template.anisotropy = 4;
    if (name.endsWith('_diff')) template.colorSpace = THREE.SRGBColorSpace;
    const pending = new Set<THREE.Texture>();
    template.userData.pending = pending;
    const url = scans['./gateMaterials/' + name + '_1k.jpg'];
    if (!url) throw new Error('Missing west gate material ' + name);
    new THREE.ImageLoader().load(url, async image => {
      // Decode stone and roughness at a smaller GPU size. ImageBitmap ignores
      // WebGL's flipY flag so orient it here, like Three's regular JPEG path.
      let bitmap: ImageBitmap | HTMLImageElement = image;
      if (typeof createImageBitmap === 'function') {
        bitmap = await createImageBitmap(image, {
          resizeWidth: size, resizeHeight: size, resizeQuality: 'high',
          imageOrientation: 'flipY', colorSpaceConversion: 'none',
        }).catch(() => image);
      }
      template.image = bitmap;
      for (const handle of pending) handle.needsUpdate = true;
      pending.clear();
    }, undefined, () => {
      sources.delete(name);
      console.error('Gate material failed to load', name);
    });
    sources.set(name, template);
    source = template;
  }
  const handle = source.clone();
  if (!source.image) {
    const pending = source.userData.pending as Set<THREE.Texture>;
    pending.add(handle);
    handle.addEventListener('dispose', () => pending.delete(handle));
  }
  return handle;
}

export function weather(mesh: THREE.Mesh, kind: 'oak' | 'granite') {
  const material = mesh.material as THREE.MeshStandardMaterial;
  const wood = kind === 'oak';
  const prefix = wood ? 'weathered_brown_planks' : 'rock_face_03';
  material.map = acquire(prefix + '_diff', wood ? 1024 : 512);
  material.normalMap = acquire(prefix + '_nor_gl', 512);
  material.roughnessMap = acquire(prefix + '_rough', 512);
  material.userData.ownedTextures = [material.normalMap, material.roughnessMap];
  material.roughness = 1;
  material.normalScale.setScalar(wood ? .88 : .64);
  // Sculpt pigments were painted for untextured surfaces. Preserve their
  // relative wear and occlusion while allowing the scan to supply the albedo.
  material.color.setScalar(!wood ? 3.1 : mesh.name === 'gate.carved-timber' ? 9 : 4.4);
  const p = mesh.geometry.getAttribute('position'), n = mesh.geometry.getAttribute('normal');
  const uv = new THREE.BufferAttribute(new Float32Array(p.count * 2), 2);
  const deck = mesh.name === 'study.oak-crossing';
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const horizontal = Math.abs(n.getY(i)) > .65;
    const a = Math.abs(n.getX(i)) > .65 ? z : x;
    const b = horizontal ? z : y;
    // The scan has thirteen horizontal planks. Each 20 cm course maps
    // to one board. Keep the grain running along the structural member.
    if (deck) uv.setXY(i, (horizontal ? z : a) / 2.6, (horizontal ? x : y) / 2.6);
    // The posts and crossbeam share one non-indexed sculpt. Choose the
    // direction once per face to avoid stretching the grain across a post.
    else if (wood && (mesh.name !== 'gate.carved-timber' ||
        Math.min(p.getY(i-i%3),p.getY(i-i%3+1),p.getY(i-i%3+2)) < 3.32)) uv.setXY(i, b / 2.6, a / 2.6);
    else uv.setXY(i, a / 2.1, b / 2.1);
  }
  mesh.geometry.setAttribute('uv', uv);
}
