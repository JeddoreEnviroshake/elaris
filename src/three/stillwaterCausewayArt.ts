import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { isReedlightDusk, isStillwaterDeckTile, STILLWATER_CAUSEWAY, stillwaterBankDistance } from '../content/stillwaterCauseway';
import { TILE_SIZE } from '../config/platform';
import type { GameState } from '../simulation/state';

type MaterialName = 'stone' | 'paving' | 'timber' | 'roof' | 'bronze' | 'glass' | 'reed' | 'rush' | 'lily';
const materials: Record<MaterialName, () => THREE.Material> = {
  stone: () => new THREE.MeshStandardMaterial({ color: 0x65786e, roughness: 1 }),
  paving: () => new THREE.MeshStandardMaterial({ color: 0xb3b7a4, roughness: .94 }),
  timber: () => new THREE.MeshStandardMaterial({ color: 0x4a382d, roughness: 1 }),
  roof: () => new THREE.MeshStandardMaterial({ color: 0x465862, roughness: .85 }),
  bronze: () => new THREE.MeshStandardMaterial({ color: 0xb98142, metalness: .4, roughness: .42 }),
  glass: () => new THREE.MeshStandardMaterial({ color: 0xffd394, emissive: 0xff9a36, emissiveIntensity: .8 }),
  reed: () => new THREE.MeshStandardMaterial({ color: 0x667546, roughness: 1 }),
  rush: () => new THREE.MeshStandardMaterial({ color: 0x6a4834, roughness: 1 }),
  lily: () => new THREE.MeshStandardMaterial({ color: 0x39754a, roughness: .7 }),
};

const REEDLIGHT_PERCHES = [{ x: 81.15, z: 80.75, retreat: 83.7 }, { x: 75.85, z: 81.6, retreat: 73.3 }] as const;

export class StillwaterCausewayArt {
  readonly root = new THREE.Group();
  private readonly reedlight = buildReedlight();
  private readonly glass: THREE.MeshStandardMaterial | undefined;
  private readonly perch: (typeof REEDLIGHT_PERCHES)[number] | undefined;

  constructor(state: GameState) {
    this.root.name = 'landmark.stillwater-causeway';
    const cleared = new Set(state.currentArea.landClearingTiles);
    const intact = (x: number, z: number) => !cleared.has(`${Math.floor(x)},${Math.floor(z)}`);
    const parts = new Map<MaterialName, THREE.BufferGeometry[]>();
    const add = (kind: MaterialName, geometry: THREE.BufferGeometry, x: number, y: number, z: number) => {
      const batch = parts.get(kind) ?? [];
      batch.push(geometry.translate(x, y, z));
      parts.set(kind, batch);
    };
    const box = (kind: MaterialName, x: number, y: number, z: number, w: number, h: number, d: number) =>
      add(kind, new THREE.BoxGeometry(w, h, d), x, y, z);

    for (let z = 77; z < 84; z++) for (let x = 77; x < 80; x++) {
      if (!isStillwaterDeckTile(state.currentArea.key, x, z) || !intact(x, z)) continue;
      box('stone', x + .5, -.02, z + .5, 1, .15, 1);
      const joint = ((z + x) % 3 - 1) * .1;
      box('paving', x + .25 + joint / 2, .058, z + .5, .47 + joint, .045, .96);
      box('paving', x + .75 + joint / 2, .059, z + .5, .47 - joint, .045, .96);
    }
    for (const z of [78.25, 80.75, 83.25]) for (const x of [77.12, 79.88]) {
      if (!intact(x, z)) continue;
      box('stone', x, .22, z, .35, .35, .38);
      box('timber', x, .82, z, .13, .9, .14);
      box('timber', x, 1.27, z, .32, .07, .33);
      box('glass', x, 1.42, z, .23, .27, .24);
      for (const dx of [-.115, .115]) for (const dz of [-.12, .12]) {
        box('bronze', x + dx, 1.42, z + dz, .022, .29, .022);
      }
      add('bronze', new THREE.ConeGeometry(.225, .21, 4).rotateY(Math.PI / 4), x, 1.65, z);
    }

    const bell = STILLWATER_CAUSEWAY.bell;
    const bellFeet = [-.94, .94].flatMap(dx => [-.6, .6].map(dz => ({ x: bell.x + dx, z: bell.y + dz })));
    if (bellFeet.every(({ x, z }) => intact(x, z))) {
      for (const { x, z } of bellFeet) {
        box('stone', x, .36, z, .59, .72, .6);
        box('timber', x, 3.48, z, .26, 5.6, .25);
        box('timber', x, 4.45, z, .32, .15, .33);
      }
      for (const dz of [-.6, .6]) {
        box('timber', bell.x, 5.8, bell.y + dz, 2.23, .22, .25);
        box('timber', bell.x, 3.75, bell.y + dz, 2.23, .25, .25);
        for (const direction of [-1, 1]) {
          add('timber', new THREE.BoxGeometry(.14, 1.12, .17).rotateZ(direction * .69), bell.x + direction * .63, 5.35, bell.y + dz);
        }
      }
      // An open frame keeps the bronze silhouette visible from the trade road.
      box('timber', bell.x, 5.69, bell.y, .25, .23, 1.4);
      const profile = [[0, .9], [.22, .9], [.31, .8], [.43, .57], [.55, .32], [.75, .18], [.79, .1], [.74, .04], [0, .04]] as const;
      add('bronze', new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 24), bell.x, 4.67, bell.y);
      add('bronze', new THREE.SphereGeometry(.155, 10, 6), bell.x, 4.6, bell.y);
      for (const direction of [-1, 1]) {
        add('roof', new THREE.BoxGeometry(3, .15, 1.32).rotateX(direction * .54), bell.x, 6.23, bell.y + direction * .54);
      }
      box('timber', bell.x, 6.57, bell.y, 3.13, .13, .18);
    }

    for (let i = 0; i < 39; i++) {
      const x = 69.9 + i * .47;
      if (x >= 76.7 && x <= 80.1) continue;
      for (const edge of [-1, 1]) {
        const z = 80.9 + edge * (1.63 + .52 * Math.sin(i * 1.9 + edge));
        if (Math.abs(stillwaterBankDistance(x, z)) > 1.05 || !intact(x, z)) continue;
        const height = .48 + .31 * (1 + Math.sin(i * 4.3)) / 2;
        for (const angle of [-.36, .12, .47]) {
          add('reed', new THREE.ConeGeometry(.036, height * .82, 4).rotateZ(angle), x + angle * .18, height * .35, z);
        }
        add('reed', new THREE.CylinderGeometry(.015, .02, height * .8, 4), x, height * .4, z);
        add('rush', new THREE.CylinderGeometry(.047, .041, .22, 5), x, height * .89, z);
      }
    }
    for (const { x, z, retreat } of REEDLIGHT_PERCHES) {
      for (const [px, pz, size] of [[x, z, .74], [x - .42, z + .87, .33], [retreat, z, .6]] as const) {
        if (!intact(px, pz)) continue;
        const leaf = new THREE.CylinderGeometry(size, size * .92, .055, 14, 1, false, .28, Math.PI * 1.83);
        add('lily', leaf.scale(1, 1, .82), px, .12, pz);
      }
    }
    for (const [kind, geometries] of parts) {
      const geometry = mergeGeometries(geometries);
      geometries.forEach(part => part.dispose());
      if (!geometry) throw new Error(`Unable to merge Stillwater ${kind}`);
      const material = materials[kind]();
      const mesh = new THREE.Mesh(geometry, material);
      mesh.name = `stillwater.${kind}`;
      mesh.receiveShadow = true;
      mesh.castShadow = kind === 'stone' || kind === 'timber' || kind === 'roof';
      this.root.add(mesh);
      if (kind === 'glass' && material instanceof THREE.MeshStandardMaterial) this.glass = material;
    }
    this.perch = REEDLIGHT_PERCHES.find(({ x, z, retreat }) => intact(x, z) && intact(retreat, z));
    this.root.add(this.reedlight);
  }

  update(state: GameState, phase: 'safe' | 'danger', safeProgress: number, time: number, reducedMotion: boolean): void {
    if (this.glass) this.glass.emissiveIntensity = phase === 'danger' ? 1.7 : .35 + safeProgress * 1.2;
    const perch = this.perch;
    this.reedlight.visible = !!perch && isReedlightDusk(phase, safeProgress);
    if (!perch || !this.reedlight.visible) return;

    const distance = Math.hypot(state.player.x / TILE_SIZE - perch.x, state.player.y / TILE_SIZE - perch.z);
    // It edges into the open at sundown and slips back among the reeds if approached.
    const retreat = THREE.MathUtils.clamp((1.65 - distance) / .95, 0, 1);
    const hop = reducedMotion ? 0 : Math.max(0, Math.sin(time * 4)) ** 5;
    this.reedlight.position.set(THREE.MathUtils.lerp(perch.x, perch.retreat, retreat), .15 + hop * .09, perch.z);
    this.reedlight.rotation.y = Math.sign(perch.x - perch.retreat) * (retreat > .25 ? -1 : 1) * Math.PI / 2;
    this.reedlight.visible = retreat < .92;
  }
}

/** Reedlight, a small marsh frog with a luminous throat and leaf-shaped feet. */
function buildReedlight(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'stillwater.reedlight';
  root.visible = false;
  const skin = new THREE.MeshStandardMaterial({ color: 0x4a885d, roughness: .58 });
  const pale = new THREE.MeshStandardMaterial({ color: 0xd6ef91, emissive: 0x89bc3a, emissiveIntensity: .64 });
  const pupil = new THREE.MeshStandardMaterial({ color: 0x16241e, roughness: .28 });
  const geometry = new THREE.SphereGeometry(1, 12, 7);
  const shape = (material: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.scale.set(w, h, d);
    root.add(mesh);
    return mesh;
  };
  shape(skin, 0, .28, -.11, .39, .29, .43);
  shape(skin, 0, .38, .22, .34, .23, .29);
  shape(pale, 0, .23, .35, .21, .13, .13);
  for (const side of [-1, 1]) {
    shape(skin, side * .32, .14, -.22, .21, .14, .27).rotation.y = side * .45;
    shape(pale, side * .23, .04, .3, .12, .045, .17).rotation.y = side * .52;
    shape(pale, side * .231, .55, .23, .113, .12, .105);
    shape(pupil, side * .242, .56, .312, .063, .059, .045);
  }
  return root;
}
