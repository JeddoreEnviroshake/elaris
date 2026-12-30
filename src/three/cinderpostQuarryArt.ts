import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { cinderQuarryPlan, quarryPoint, CINDER_QUARRY_PREFIX } from '../content/cinderpostQuarry';
import type { TemplePlatform } from '../content/templeElevation';
import type { GameState } from '../simulation/state';
import { CraftGeometry } from './craftGeometry';
import { silverfallCapGeometry, silverfallCliffGeometry } from './silverfallLandscapeGeometry';

/** Original static landmark: three merged surfaces (stone, painted craft and
 * fittings) plus the softly edged approach. No additional lights or textures. */
export function* buildCinderQuarryArt(state: GameState, platforms: readonly TemplePlatform[]): Generator<void, THREE.Group> {
  const root = new THREE.Group(); root.name = 'landmark.cinder-quarry';
  if (state.currentArea.key !== '-3,0') return root;
  const plan = cinderQuarryPlan(state.seed); if (!plan) return root;
  const clearings = new Set(state.currentArea.landClearingTiles ?? []);
  const available = (x: number, y: number, radius = .4) => {
    for (let py = Math.floor(y - radius); py <= Math.floor(y + radius); py++)
      for (let px = Math.floor(x - radius); px <= Math.floor(x + radius); px++) if (clearings.has(`${px},${py}`)) return false;
    return true;
  };
  const craft = new CraftGeometry(), rockParts: THREE.BufferGeometry[] = [];
  const stone = (geometry: THREE.BufferGeometry, cap = false) => {
    const source = geometry.index ? geometry.toNonIndexed() : geometry;
    if (source !== geometry) geometry.dispose();
    if (!source.getAttribute('color')) source.setAttribute('color', new THREE.Float32BufferAttribute(
      Array.from({ length: source.getAttribute('position').count }, () => cap ? [.92, .93, .85] : [1, 1, 1]).flat(), 3));
    rockParts.push(source);
  };
  let built = 0;
  for (const p of platforms.filter(p => p.id.startsWith(CINDER_QUARRY_PREFIX))) {
    if (p.id.includes('-timber-')) {
      const height = (p.top - p.bottom) / 1000;
      craft.box([p.x + p.w / 2, (p.top + p.bottom) / 2000, p.y + p.h / 2], [p.w, height, p.h],
        p.id.includes('post-1') ? 0x8b7658 : 0x66563f);
      if (p.id.includes('-post-')) for (const y of [p.bottom / 1000 + .45, p.top / 1000 - .35])
        craft.box([p.x + p.w / 2, y, p.y + p.h / 2], [p.w + .045, .08, p.h + .045], 0x555d58, [0, 0, 0], true);
    } else {
      stone(silverfallCapGeometry(p), true);
      if (!p.id.includes('-boulder-') || p.id.includes(':')) stone(silverfallCliffGeometry(p));
    }
    if (++built % 8 === 0) yield;
  }
  if (rockParts.length) {
    const geometry = mergeGeometries(rockParts); rockParts.forEach(g => g.dispose());
    if (!geometry) throw new Error('Unable to merge quarry stone');
    const material = new THREE.MeshStandardMaterial({ color: 0x85897e, vertexColors: true, roughness: 1 });
    const mesh = new THREE.Mesh(geometry, material); mesh.name = 'landmark.cinder-quarry.rock';
    mesh.castShadow = mesh.receiveShadow = true; root.add(mesh);
  }
  const q = (x: number, y: number) => quarryPoint(plan, x, y);
  const box = (x: number, y: number, height: number, w: number, h: number, d: number, color: number, angle = 0, metal = false) => {
    const at = q(x, y); if (!available(at.x, at.y, Math.max(w, d) * plan.scale / 2)) return;
    craft.box([at.x, height, at.y], [w * plan.scale, h, d * plan.scale], color, [0, angle, 0], metal);
  };
  // Missing boards, exposed pegs and a torn remnant keep the lookout visibly
  // abandoned rather than resembling a new service building or loot container.
  for (let i = 0; i < 6; i++) box(19, 4.8 + i * .48, 4.44, 4, .07, .4, i % 2 ? 0x9b8965 : 0x77664c);
  for (let i = 0; i < 4; i++) box(17.7, 5.1 + i * .6, 8.0 - i * .06, 1.7, .10, .5, 0x665b47, -.08);
  box(21.2, 7.9, 6.3, .06, .7, .7, 0x9b6a44);
  // The old hoist reaches over the working face; the chain hangs clear of the
  // walking route, beside its cut-stone load.
  const hook = q(19, 12.6);
  if (available(hook.x, hook.y, .7)) {
    craft.ring([hook.x, 6.95, hook.y], .42 * plan.scale, .06, 0x5d655e, [0, Math.PI / 2, 0]);
    craft.tube([[hook.x, 6.9, hook.y], [hook.x + .05, 3.7, hook.y], [hook.x, 1.65, hook.y]], .027, 0x736346);
    craft.ring([hook.x, 1.5, hook.y], .17, .035, 0x555d56, [0, 0, 0]);
  }
  // Chisel scars are shallow against the worked face, merged with the craft.
  for (let x = 7; x < 23; x += .9) for (const height of [.65, 1.65, 2.7, 3.65])
    box(x, 9.015, height, .055, .32 + .06 * Math.sin(x), .025, 0x62695f);
  for (let i = 0; i < 54; i++) {
    const x = 7.5 + ((i * 17) % 153) / 10, y = i < 30 ? 9.6 + ((i * 13) % 30) / 10 : 21 + ((i * 11) % 60) / 10;
    const at = q(x, y); if (!available(at.x, at.y, .5)) continue;
    const radius = (.14 + i % 4 * .055) * plan.scale;
    craft.add(new THREE.DodecahedronGeometry(radius, 0), i % 3 ? 0x8f9386 : 0x6e756c,
      [at.x, .08, at.y], [1.3, .45, .8], [0, i * .7, .1]);
  }
  for (let i = 0; i < 4; i++) box(21 + i * .3, 20 + i * .6, .10, 2.1, .12, .26, 0x736346, .2 + i * .1);
  craft.finish(root, 'landmark.cinder-quarry');

  // A continuous worn approach and two old cart ruts enter the open quarry.
  const positions: number[] = [], sides: number[] = [];
  const strip = (a: { x: number; y: number }, b: { x: number; y: number }, width: number) => {
    const length = Math.hypot(b.x - a.x, b.y - a.y), steps = Math.max(1, Math.ceil(length / 1.5));
    const nx = (b.y - a.y) / (length || 1), ny = -(b.x - a.x) / (length || 1);
    for (let i = 0; i < steps; i++) {
      const s = i / steps, t = (i + 1) / steps;
      const p = { x: a.x + (b.x - a.x) * s, y: a.y + (b.y - a.y) * s }, r = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
      if (!available((p.x + r.x) / 2, (p.y + r.y) / 2, width / 2)) continue;
      for (const [at, side] of [[p, -1], [r, -1], [r, 1], [p, -1], [r, 1], [p, 1]] as const) {
        positions.push(at.x + nx * width / 2 * side, .018, at.y + ny * width / 2 * side); sides.push(side);
      }
    }
  };
  strip(plan.road, plan.entry, 2.7 * plan.scale);
  strip(plan.entry, q(12, 23), 2.4 * plan.scale); strip(q(12, 23), q(16, 12), 2.4 * plan.scale);
  for (const x of [15.5, 16.5]) strip(q(x, 11), q(x, 22), .12 * plan.scale);
  if (positions.length) {
    const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('quarrySide', new THREE.Float32BufferAttribute(sides, 1)); geometry.computeVertexNormals();
    const material = new THREE.MeshStandardMaterial({ color: 0xafa080, roughness: 1, side: THREE.DoubleSide, transparent: true, opacity: .74, depthWrite: false });
    material.onBeforeCompile = shader => {
      shader.vertexShader = `attribute float quarrySide; varying float vQuarrySide;\n${shader.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\nvQuarrySide=quarrySide;');
      shader.fragmentShader = `varying float vQuarrySide;\n${shader.fragmentShader}`.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a*=1.-smoothstep(.55,1.,abs(vQuarrySide));');
    };
    material.customProgramCacheKey = () => 'quarry-worn-path-v1';
    const path = new THREE.Mesh(geometry, material); path.name = 'landmark.cinder-quarry.approach'; path.receiveShadow = true; root.add(path);
  }
  return root;
}
