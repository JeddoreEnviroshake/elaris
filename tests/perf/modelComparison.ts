import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

type Options = { relative: string; part: string; actors: boolean; rounds: number };

export async function originalModel(): Promise<THREE.Group> {
  return (await new GLTFLoader().loadAsync('/__original.glb')).scene;
}

/** Compare isolated assets on an identical camera, target, material and light rig.
 * Render several times per GPU query, alternating ABBA so other game systems,
 * animation phase and changes in GPU frequency have less influence. */
export async function compareModels({ relative, part, actors, rounds }: Options) {
  const renderer = new THREE.WebGLRenderer({ alpha: false, antialias: true });
  renderer.setSize(640, 400);
  const loader = new GLTFLoader();
  const bytes = await Promise.all(['/__original.glb', relative].map(async url => {
    const response = await fetch(url);
    if (!response.ok) throw new Error('Unable to load ' + url);
    return response.arrayBuffer();
  }));
  const parse = async (data: ArrayBuffer) => {
    const at = performance.now();
    const model = await loader.parseAsync(data, '');
    return { ...model, decode: performance.now() - at };
  };
  // Warm the image decoders and loader. Keep file transfer, CPU decode and
  // shader compilation distinct. Never compare a cold shader to a warm one.
  const decode: [number[], number[]] = [[], []];
  for (const i of [0, 1, 1, 0, 0, 1, 1, 0] as const) {
    const decoded = await parse(bytes[i]!);
    decode[i].push(decoded.decode);
    decoded.scene.traverse(o => {
      if (!(o instanceof THREE.Mesh)) return;
      o.geometry.dispose();
      const mat = o.material as THREE.MeshStandardMaterial;
      for (const t of [mat.map, mat.normalMap, mat.emissiveMap]) t?.dispose();
      mat.dispose();
    });
  }
  const models = [await parse(bytes[0]!), await parse(bytes[1]!)] as const;
  const texture = new THREE.TextureLoader();
  const surface = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .88 });
  if (!actors) {
    const [map, normal] = await Promise.all(['colour', 'normal'].map(type =>
      texture.loadAsync('/assets/3d/elaris-town/sheet-' + type + '.webp')));
    map!.colorSpace = THREE.SRGBColorSpace;
    for (const t of [map!, normal!]) { t.flipY = false; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; }
    surface.map = map!;
    surface.normalMap = normal!;
  }
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x29393c);
  const light = new THREE.DirectionalLight(0xffeed5, 2.6);
  light.position.set(3, 5, 2);
  scene.add(light, new THREE.HemisphereLight(0xdde8ff, 0xc8b9a4, 1.84));
  const camera = new THREE.PerspectiveCamera(37, 1.6, .015, 160);
  const meshes = models.map(model => {
    const mesh = model.scene.getObjectByName(part) as THREE.Mesh | undefined;
    if (!mesh?.isMesh) throw new Error('Missing part ' + part);
    model.scene.traverse(o => { if (o instanceof THREE.Mesh) o.visible = o === mesh; });
    if (!actors) mesh.material = surface;
    scene.add(model.scene);
    model.scene.updateMatrixWorld(true);
    return mesh;
  });
  const bbox = new THREE.Box3().setFromObject(meshes[0]!, true);
  const size = bbox.getSize(new THREE.Vector3()), focus = bbox.getCenter(new THREE.Vector3());
  const distance = Math.max(size.y * 1.84, size.x * 1.17, size.z * 1.26);
  const canvas = document.createElement('canvas');
  canvas.width = 1280; canvas.height = 1200;
  const sheet = canvas.getContext('2d', { willReadFrequently: true })!;
  const render = (i: 0 | 1) => {
    models[0].scene.visible = i === 0;
    models[1].scene.visible = i === 1;
    renderer.render(scene, camera);
  };
  const calls: number[] = [], triangles: number[] = [];
  const mixers = models.map(m => new THREE.AnimationMixer(m.scene));
  const gl = renderer.getContext() as WebGL2RenderingContext;
  const angles = actors ? [[.64, .14, .91], [-.75, .22, .68], [.25, .32, -1]] :
    part.startsWith('stalls') ? [[.02, .12, -1], [-.68, .33, -.74], [.68, .40, .75]] :
    [[.03, .14, 1], [-.68, .34, .74], [.71, .41, -.89]];
  for (const [row, angle] of angles.entries()) {
    camera.position.copy(new THREE.Vector3(...angle).multiplyScalar(distance).add(focus));
    camera.lookAt(focus);
    for (const i of [0, 1] as const) {
      const m = models[i], mixer = mixers[i]!;
      if (actors && m.animations.length) {
        const clip = m.animations.find(a => row === 1 ? /attack|strike|windup/i.test(a.name) :
          row === 2 ? /walk|run|hop/i.test(a.name) : /idle/i.test(a.name)) ?? m.animations[row] ?? m.animations[0]!;
        mixer.stopAllAction();
        mixer.clipAction(clip).play();
        mixer.setTime(clip.duration * .57);
        m.scene.updateMatrixWorld(true);
      }
      render(i);
      if (!row) {
        calls.push(renderer.info.render.calls);
        triangles.push(renderer.info.render.triangles);
      }
      sheet.drawImage(renderer.domElement, 640 * i, 400 * row);
    }
  }
  const left = sheet.getImageData(0, 0, 640, 1200).data, right = sheet.getImageData(640, 0, 640, 1200).data;
  let sum = 0, over = 0, visible = 0;
  for (let i = 0; i < left.length; i += 4) {
    if ([0, 1, 2].every(k => left[i + k] === left[k] && right[i + k] === left[k])) continue;
    const d = Math.abs(left[i]! - right[i]!) + Math.abs(left[i+1]! - right[i+1]!) + Math.abs(left[i+2]! - right[i+2]!);
    sum += d;
    if (d > 24) over++;
    visible++;
  }
  if (visible < 1000) throw new Error('Empty comparison');
  camera.position.copy(new THREE.Vector3(...angles[0]!).multiplyScalar(distance).add(focus));
  camera.lookAt(focus);
  const target = new THREE.WebGLRenderTarget(480, 300);
  renderer.setRenderTarget(target);
  const batch = 24, timer = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const pixel = new Uint8Array(4);
  const sample = (i: 0 | 1) => {
    const q = timer && gl.createQuery();
    if (q) gl.beginQuery(timer.TIME_ELAPSED_EXT, q);
    const start = performance.now();
    for (let j = 0; j < batch; j++) render(i);
    const cpu = (performance.now() - start) / batch;
    if (q) gl.endQuery(timer.TIME_ELAPSED_EXT);
    renderer.readRenderTargetPixels(target, 0, 0, 1, 1, pixel);
    return { i, cpu, q, wall: (performance.now() - start) / batch };
  };
  const samples = [{ gpu: [] as number[], cpu: [] as number[], wall: [] as number[] },
    { gpu: [] as number[], cpu: [] as number[], wall: [] as number[] }] as const;
  for (let round = -2; round < rounds; round++) {
    const pair = (round % 2 ? [1, 0] as const : [0, 1] as const).map(sample);
    await new Promise(requestAnimationFrame);
    const valid = timer && !gl.getParameter(timer.GPU_DISJOINT_EXT)
      && pair.every(({ q }) => q && gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE));
    for (const { i, q, cpu, wall } of pair) {
      if (round >= 0) {
        samples[i].cpu.push(cpu);
        samples[i].wall.push(wall);
        if (q && valid) samples[i].gpu.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6 / batch);
      }
      if (q) gl.deleteQuery(q);
    }
  }
  const stats = (values: number[]) => [.5,.95].map(q => values.length ?
    +[...values].sort((a,b) => a-b)[Math.ceil(values.length * q)-1]!.toFixed(4) : null);
  const summary = { calls, triangles, visible, meanRGB: +(sum / (visible * 3)).toFixed(4), changedPercent: +(over * 100 / visible).toFixed(4),
    decodeMs: decode.map(v => stats(v.slice(1))[0]),
    cpu: samples.map(s => stats(s.cpu)), gpu: samples.map(s => stats(s.gpu)), wall: samples.map(s => stats(s.wall)) };
  target.dispose(); renderer.dispose();
  return { image: canvas.toDataURL('image/png'), summary, batch, samples };
}
