import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SILVERFALL, silverfallPlatforms, silverfallLakeDistance } from '../content/silverfall';
import { silverfallCapGeometry, silverfallCliffGeometry, silverfallLakeGeometry } from './silverfallLandscapeGeometry';
import { REGIONAL_ART } from './regionalPalette';
import { styledWaterMaterial } from './quaterniusArt';
import type { GameState } from '../simulation/state';
import { finishRouteSurface } from './routeSurfaces';
import { SILVERFALL_PAVING } from './routeScenery';

/** Compact authored scenery: no downloaded assets, lights, or per-frame builds. */
export class SilverfallArt {
  readonly root = new THREE.Group();
  private readonly bars: THREE.Object3D[] = [];
  private readonly signs: THREE.Sprite[] = [];
  private readonly waterTime = { value: 0 };
  private spray: THREE.Points | null = null;
  private readonly sprayPositions = new Float32Array(24 * 3);
  private journal: THREE.Object3D | null = null;

  constructor(state: GameState) {
    this.root.name = 'adventure.silverfall';
    const rock = finishRouteSurface(new THREE.MeshStandardMaterial({ color: 0x929a92, roughness: 1, vertexColors: true }), { kind: 'rock' });
    const stone = finishRouteSurface(new THREE.MeshStandardMaterial({ color: 0xa5aaa0, roughness: .96 }), { kind: 'rock' });
    const turf = finishRouteSurface(new THREE.MeshStandardMaterial({ color: 0x6a7954, roughness: 1 }), { kind: 'ground' });
    const trail = finishRouteSurface(new THREE.MeshStandardMaterial({ color: 0xb1ad97, roughness: 1 }), { kind: 'paving' });
    const timber = new THREE.MeshStandardMaterial({ color: 0x594735, roughness: .95 });
    const brass = new THREE.MeshStandardMaterial({ color: 0xc8ad6b, roughness: .65, metalness: .25 });
    const box = (name: string, x: number, y: number, z: number, w: number, h: number, d: number, material: THREE.Material) => {
      const geometry = new THREE.BoxGeometry(w, h, d), positions = geometry.getAttribute('position'), normals = geometry.getAttribute('normal'), uv = geometry.getAttribute('uv');
      for (let i = 0; i < positions.count; i++) {
        const px = positions.getX(i) + x, py = positions.getY(i) + y, pz = positions.getZ(i) + z;
        uv.setXY(i, (Math.abs(normals.getX(i)) > .5 ? pz : px) / 3, (Math.abs(normals.getY(i)) > .5 ? pz : py) / 3);
      }
      const mesh = new THREE.Mesh(geometry, material);
      mesh.name = name; mesh.position.set(x, y, z); mesh.castShadow = mesh.receiveShadow = true; this.root.add(mesh); return mesh;
    };
    const platforms = silverfallPlatforms(state.currentArea.landClearingTiles);
    for (const p of platforms) {
      const bridge = p.id.startsWith('aqueduct'), ruin = p.id.startsWith('ruin-wall') || p.id.startsWith('ruin-column'), pier = p.id.startsWith('aqueduct-pier');
      if (p.outline) {
        const face = new THREE.Mesh(silverfallCliffGeometry(p), rock);
        face.name = `silverfall.solid.${p.id}`; face.castShadow = face.receiveShadow = true; this.root.add(face);
        const cap = new THREE.Mesh(silverfallCapGeometry(p), p.id.startsWith('talus-') ? stone : turf);
        cap.name = `silverfall.cap.${p.id}`; cap.receiveShadow = true; this.root.add(cap);
        continue;
      }
      box(`silverfall.solid.${p.id}`, p.x + p.w / 2, (p.top + p.bottom) / 2000, p.y + p.h / 2,
        p.w, (p.top - p.bottom) / 1000, p.h, p.stair || bridge || ruin ? stone : rock);
      if (!ruin && !pier) box(`silverfall.cap.${p.id}`, p.x + p.w / 2, p.top / 1000 + .008, p.y + p.h / 2,
        p.w, .025, p.h, p.stair || bridge || p.id.startsWith('ruin') ? trail : turf);
    }
    this.buildLake(state);
    const protectedAt = (x: number, z: number) => state.currentArea.landClearingTiles?.includes(`${Math.floor(x)},${Math.floor(z)}`) ?? false;
    // Worn paving follows the turns of the actual climb, above the grass caps.
    for (const [x1, z1, x2, z2, height] of SILVERFALL_PAVING) {
      const length = Math.hypot(x2! - x1!, z2! - z1!);
      for (let i = 0; i < length; i += 2.5) {
        const x = x1! + (x2! - x1!) * i / length, z = z1! + (z2! - z1!) * i / length;
        if (protectedAt(x, z)) continue;
        const slab = box('silverfall.trail-stone', x, height! + .045, z, 1.8, .035, 1.4, trail);
        slab.rotation.y = (i % 3 - 1) * .12;
      }
    }
    // A deliberately legible broken lip, matching the one-tile jump rectangle.
    for (const x of [86.94, 88.06]) {
      box('silverfall.jump-lip', x, 6.64, 52, .12, .06, 4, brass);
      for (const z of [50.35, 53.65]) box('silverfall.broken-post', x, 6.95, z, .22, .7, .22, stone);
    }
    // Ruin fragments are low enough to step over; the tall walls use authored solids.
    for (let i = 0; i < 9; i++) {
      const x = 108 + i * 2.5, z = 65.8 + Math.sin(i * 4) * .8;
      if (protectedAt(x, z)) continue;
      const rubble = box('silverfall.ruin-rubble', x, 6.73, z, .7 + i % 2 * .3, .22, .7, stone); rubble.rotation.y = i * .71;
    }
    // The journal is a visible destination, positioned on a waist-high lectern.
    if (!protectedAt(SILVERFALL.overlook.x, SILVERFALL.overlook.y)) {
      box('silverfall.lectern', 119, 7.05, 66, .6, .9, .6, stone);
      const book = box('silverfall.journal', 119, 7.56, 66, .8, .11, .55, brass);
      book.rotation.x = -.18; this.journal = book;
    }
    const arch = (x: number, z: number, height: number, label: string) => {
      if (protectedAt(x, z)) return;
      for (const dx of [-1.25, 1.25]) box('silverfall.passage-jamb', x + dx, height + 1.2, z, .6, 2.4, .7, stone);
      box('silverfall.passage-lintel', x, height + 2.55, z, 3.2, .6, .9, stone);
      const shade = box('silverfall.passage-shadow', x, height + 1.1, z + .27, 1.9, 2.2, .1,
        new THREE.MeshBasicMaterial({ color: 0x172126 }));
      shade.castShadow = false;
      this.bars.push(box('silverfall.passage-crossbar', x, height + 1.3, z - .2, 2.2, .16, .15, timber));
      this.sign(label, x, height + 3.3, z, 5.5);
    };
    arch(62, 133.5, 0, 'SILVERFALL HEIGHTS');
    arch(124, 46.5, 6.6, 'THE SURVEYOR’S PASSAGE');
    this.sign('ELARIS  ↓     TERRACE TRAIL  ↑', 65.5, 1.8, 138, 6);
    this.sign('←  FOLLOW THE OLD STEPS', 62, 3.5, 115, 5.2);
    this.sign('BROKEN AQUEDUCT  ·  JUMP THE GAP', 82.5, 8.2, 49, 7);
    this.sign('SILVERFALL OVERLOOK', 119, 9.1, 63.5, 7);
    // Trail cairns give a quiet cue at each turn.
    for (const [x, z, y] of [[39, 108, 2.2], [38, 76, 4.4], [48, 54, 6.6], [106, 55, 6.6]]) {
      if (protectedAt(x!, z!)) continue;
      for (let i = 0; i < 3; i++) {
        const cairn = new THREE.Mesh(new THREE.DodecahedronGeometry(.38 - i * .07, 0), stone);
        cairn.position.set(x!, y! + .18 + i * .3, z!); cairn.scale.y = .55; this.root.add(cairn);
      }
    }
    if (!state.currentArea.landClearingTiles?.some(key => { const [x, z] = key.split(',').map(Number); return x! >= 90 && x! <= 102 && z! >= 57 && z! <= 77; })) {
      this.buildWaterfall();
    }
    this.batchStone();
    this.update(state, 0, true, false);
  }

  private buildLake(state: GameState): void {
    const geometry = silverfallLakeGeometry(state.currentArea.landClearingTiles);
    const palette = REGIONAL_ART.mountain.water;
    const waterMaterial = styledWaterMaterial(0xffffff, .96, undefined, palette);
    const waterCompile = waterMaterial.onBeforeCompile;
    const shallow = new THREE.Color(0x6c9188).toArray().join(','), deep = new THREE.Color(palette.deep).toArray().join(',');
    waterMaterial.onBeforeCompile = (shader, renderer) => {
      waterCompile.call(waterMaterial, shader, renderer);
      shader.vertexShader = `attribute float bankDistance; varying float vSilverfallBank;\n${shader.vertexShader}`
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSilverfallBank=bankDistance;');
      shader.fragmentShader = `varying float vSilverfallBank;\n${shader.fragmentShader}`
        .replace('#include <color_fragment>', `#include <color_fragment>
          float bankDepth=max(0.,-vSilverfallBank);
          diffuseColor.rgb=mix(vec3(${shallow}),vec3(${deep}),smoothstep(.6,7.,bankDepth));
          float lace=(1.-smoothstep(.08,.55,bankDepth))*(.08+.04*sin(vWaterWorld.x*2.1+vWaterWorld.y*1.8-uStyledWaterTime*.45));
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.68,.76,.66),lace);
          diffuseColor.a*=smoothstep(0.,.12,bankDepth)*mix(.56,1.,smoothstep(.15,3.,bankDepth));`);
    };
    waterMaterial.customProgramCacheKey = () => 'silverfall.continuous-water.v1';
    const water = new THREE.Mesh(geometry.water, waterMaterial);
    water.name = 'silverfall.lake-surface'; water.position.y = -.022; water.receiveShadow = true; this.root.add(water);
    const bedMaterial = finishRouteSurface(new THREE.MeshStandardMaterial({ color: 0x7d8176, roughness: .85 }), { kind: 'gravel' });
    const bed = new THREE.Mesh(geometry.water.clone(), bedMaterial);
    bed.name = 'silverfall.shallow-lakebed'; bed.position.y = -.073; bed.receiveShadow = true; this.root.add(bed);
    const bankMaterial = new THREE.MeshStandardMaterial({ color: 0xb4aa8c, roughness: 1, transparent: true, depthWrite: false });
    bankMaterial.onBeforeCompile = shader => {
      shader.vertexShader = `attribute float bankDistance; varying float vSilverfallBank; varying vec2 vBankUv;\n${shader.vertexShader}`
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSilverfallBank=bankDistance; vBankUv=uv;');
      shader.fragmentShader = `varying float vSilverfallBank; varying vec2 vBankUv;\n${shader.fragmentShader}`
        .replace('#include <color_fragment>', `#include <color_fragment>
          float grit=fract(sin(dot(floor(vBankUv*160.),vec2(12.9898,78.233)))*43758.5453);
          diffuseColor.rgb*=mix(.68,1.,smoothstep(0.,1.5,vSilverfallBank))*(.92+grit*.16);
          diffuseColor.a*=1.-smoothstep(1.,3.,vSilverfallBank);`);
    };
    bankMaterial.customProgramCacheKey = () => 'silverfall.sandy-bank.v2';
    finishRouteSurface(bankMaterial, { kind: 'bank' });
    const bankCompile = bankMaterial.onBeforeCompile;
    bankMaterial.onBeforeCompile = (shader, renderer) => {
      bankCompile.call(bankMaterial, shader, renderer);
      shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', `
        diffuseColor.rgb*=mix(1.,.58,1.-smoothstep(.12,1.5,vSilverfallBank));
        #include <emissivemap_fragment>`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          roughnessFactor=mix(roughnessFactor,.48,1.-smoothstep(.12,1.5,vSilverfallBank));`);
    };
    const bank = new THREE.Mesh(geometry.bank, bankMaterial);
    bank.name = 'silverfall.sandy-shore'; bank.position.y = -.055; bank.receiveShadow = true; this.root.add(bank);
    // Reeds stay on dry ground beyond the water line, leaving boat landings clear.
    const reeds: Array<{ x: number; z: number; height: number }> = [];
    for (let i = 0; i < 180; i++) {
      const a = i * 2.399963229728653, radius = 32 + i % 9 * .5;
      const x = 112 + Math.cos(a) * radius, z = 103 + Math.sin(a) * radius;
      const distance = silverfallLakeDistance(x, z);
      if (distance < .2 || distance > 1.6 || z < 77 || state.currentArea.landClearingTiles?.includes(`${Math.floor(x)},${Math.floor(z)}`)) continue;
      reeds.push({ x, z, height: .5 + (i % 5) * .12 });
    }
    const material = new THREE.MeshStandardMaterial({ color: 0x78865a, roughness: 1, side: THREE.DoubleSide });
    const positions: number[] = [];
    // Slender stems and two arching strap leaves, rather than solid cones.
    for (let leaf = 0; leaf < 3; leaf++) {
      const a = leaf * 2.4, reach = leaf ? .26 : .025, top = leaf ? .74 : 1;
      for (let row = 0; row < 3; row++) for (const [r, side] of [[row,-1],[row+1,-1],[row,1],[row,1],[row+1,-1],[row+1,1]]) {
        const t = r! / 3, w = (leaf ? .028 : .012) * (1 - t * .9), bend = t * t * reach;
        positions.push(Math.cos(a)*bend+Math.sin(a)*w*side!, t*top, Math.sin(a)*bend-Math.cos(a)*w*side!);
      }
    }
    const reedGeometry = new THREE.BufferGeometry(); reedGeometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3)); reedGeometry.computeVertexNormals();
    const stems = new THREE.InstancedMesh(reedGeometry, material, reeds.length * 3), matrix = new THREE.Matrix4();
    reeds.forEach((r, i) => { for (let j = 0; j < 3; j++) {
      matrix.compose(new THREE.Vector3(r.x + Math.sin(j * 2.1) * .18, -.02, r.z + Math.cos(j * 2.1) * .18),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(.12 * j, i, .08 * j)), new THREE.Vector3(1, r.height, 1));
      stems.setMatrixAt(i * 3 + j, matrix);
    } });
    stems.name = 'silverfall.shore-reeds'; this.root.add(stems);
  }

  private batchStone(): void {
    const batches = new Map<string, { material: THREE.Material; parts: THREE.BufferGeometry[]; cast: boolean }>();
    for (const child of [...this.root.children]) {
      if (!(child instanceof THREE.Mesh) || child instanceof THREE.InstancedMesh || !(child.material instanceof THREE.MeshStandardMaterial)
        || !/^silverfall\.(solid\.|cap\.|trail-stone|ruin-rubble|passage-jamb|passage-lintel|broken-post|lectern)/.test(child.name)) continue;
      child.updateMatrix();
      const geometry = child.geometry.index ? child.geometry.toNonIndexed() : child.geometry.clone();
      geometry.applyMatrix4(child.matrix);
      // Match attributes before merging cap, box and faceted cliff geometry.
      if (!geometry.hasAttribute('uv')) geometry.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(geometry.getAttribute('position').count * 2), 2));
      if (!geometry.hasAttribute('color')) geometry.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(geometry.getAttribute('position').count * 3).fill(1), 3));
      geometry.computeBoundingBox(); const centre = geometry.boundingBox!.getCenter(new THREE.Vector3());
      const key = `${child.material.uuid}:${child.castShadow}:${Math.floor(centre.x / 24)}:${Math.floor(centre.z / 24)}`;
      const batch = batches.get(key) ?? { material: child.material, parts: [], cast: child.castShadow };
      batch.parts.push(geometry); batches.set(key, batch);
      child.geometry.dispose(); child.removeFromParent();
    }
    for (const { material, parts, cast } of batches.values()) {
      const geometry = mergeGeometries(parts)!; parts.forEach(p => p.dispose());
      const mesh = new THREE.Mesh(geometry, material); mesh.name = 'silverfall.batched-stone';
      mesh.castShadow = cast; mesh.receiveShadow = true; this.root.add(mesh);
    }
  }

  private sign(text: string, x: number, y: number, z: number, width: number): void {
    const canvas = document.createElement('canvas'); canvas.width = 1024; canvas.height = 128;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#243831'; ctx.fillRect(0, 0, 1024, 128); ctx.strokeStyle = '#b9aa7c'; ctx.lineWidth = 5; ctx.strokeRect(4, 4, 1016, 120);
    ctx.fillStyle = '#f1e3bd'; ctx.font = 'bold 32px Georgia'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, 512, 64, 980);
    const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: true }));
    sprite.name = 'silverfall.trail-sign'; sprite.position.set(x, y, z); sprite.scale.set(width, width / 8, 1);
    this.signs.push(sprite); this.root.add(sprite);
  }

  private buildWaterfall(): void {
    const material = new THREE.ShaderMaterial({
      uniforms: { uTime: this.waterTime }, transparent: true, side: THREE.DoubleSide, depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec2 vUv; uniform float uTime;
        void main(){
          float streak=sin(vUv.x*83.+sin(vUv.y*18.+uTime*4.)*.8)*.5+.5;
          float flow=sin(vUv.y*62.+uTime*12.+vUv.x*13.)*.5+.5;
          vec3 color=mix(vec3(.25,.60,.64),vec3(.87,.97,.91),streak*.45+flow*.3);
          gl_FragColor=vec4(color,.76+streak*.18);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 6.65), material);
    sheet.name = 'silverfall.waterfall'; sheet.position.set(95.5, 3.33, 68.08); this.root.add(sheet);
    const stream = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 10), material); stream.rotation.x = -Math.PI / 2;
    stream.position.set(95.5, 6.64, 63); stream.name = 'silverfall.upper-stream'; this.root.add(stream);
    const foamMaterial = new THREE.MeshBasicMaterial({ color: 0xd4efdd, transparent: true, opacity: .55, depthWrite: false });
    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.1 + i * .55, .08, 4, 24), foamMaterial);
      ring.name = 'silverfall.plunge-foam'; ring.rotation.x = -Math.PI / 2; ring.scale.set(1.5, .65, 1);
      ring.position.set(95.5, .08 + i * .01, 69.7); this.root.add(ring);
    }
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 32;
    const ctx = canvas.getContext('2d')!, gradient = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
    gradient.addColorStop(0, 'rgba(223,249,234,.7)'); gradient.addColorStop(1, 'rgba(223,249,234,0)'); ctx.fillStyle = gradient; ctx.fillRect(0, 0, 32, 32);
    const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.BufferAttribute(this.sprayPositions, 3));
    this.spray = new THREE.Points(geometry, new THREE.PointsMaterial({ map: new THREE.CanvasTexture(canvas), color: 0xcceee1, size: .9,
      transparent: true, opacity: .5, depthWrite: false }));
    this.spray.name = 'silverfall.falls-mist'; this.spray.frustumCulled = false; this.root.add(this.spray);
  }

  update(state: GameState, seconds: number, reduced: boolean, firstPerson: boolean): void {
    this.waterTime.value = reduced ? 0 : seconds;
    for (const bar of this.bars) bar.visible = !state.silverfall?.shortcutOpen;
    if (this.journal) (this.journal as THREE.Mesh).visible = true;
    for (const sign of this.signs) sign.visible = !firstPerson;
    if (this.spray) {
      for (let i = 0; i < 24; i++) {
        const t = reduced ? i / 24 : (seconds * .25 + i / 24) % 1;
        this.sprayPositions.set([95.5 + Math.sin(i * 7.13) * (1 + t * 2), .2 + t * 1.7, 69 + Math.cos(i * 9.1) * (1 + t * 2)], i * 3);
      }
      this.spray.geometry.getAttribute('position').needsUpdate = true;
    }
  }
}
