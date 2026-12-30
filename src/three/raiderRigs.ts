import * as THREE from 'three';
import { dressRaider, registerRaiderDetail } from './hollowArt';
import { rigLimb, rigMaterial, rigMesh, rigSphere } from './characterRigs';
import { createRaiderModel } from './raiderModels';
import type { RaiderKindId } from '../simulation/state';

/**
 * Articulated 3D raiders for the danger minute.
 *
 * The 2D sprites read at a glance because the player has a very short minute to
 * decide what to shoot, and these rigs keep that same silhouette contract:
 * Scavengers scuttle low, Breakers carry a heavy stone fist, Stalkers lope on
 * long limbs and Spitters crouch over a glowing throat.
 *
 * Rigs face +z, matching the player rig, so a heading is `atan2(dx, dz)`.
 */

/**
 * `windup`, `open` and `stagger` are the telegraphed-attack states from
 * simulation/enemyWindup: drawing back for a hit the player can step out of,
 * slumped after a whiff, and reeling from a counter.
 */
export type RaiderMotion = 'idle' | 'walk' | 'attack' | 'windup' | 'charge' | 'open' | 'stagger';

export interface RaiderRig {
  readonly root: THREE.Group;
  readonly kindId: RaiderKindId;
  readonly joints: Readonly<Record<string, THREE.Object3D>>;
  /** `progress` is the wind-up's 0 to 1 toward impact; ignored by other motions. */
  animate(timeMs: number, motion: RaiderMotion, reducedMotion: boolean, progress?: number): void;
}

/** Eye glow at rest and at the instant of impact. */
const EYE_GLOW_REST = 0.9;
const EYE_GLOW_IMPACT = 4.5;

/**
 * The eyes are the telegraph that survives reduced motion: they brighten
 * toward impact without anything moving. Intensity is a uniform, so changing
 * it never recompiles a shader.
 */
function eyes(parent: THREE.Group, color: number, spread: number, y: number, z: number, radius: number): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: EYE_GLOW_REST, roughness: 0.4 });
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(radius, 6, 5), material);
    eye.position.set(side * spread, y, z);
    parent.add(eye);
  }
  return material;
}

/** Small, hunched, and dangerous only in numbers: the body of every wave. */
function scavengerRig(kindId: 'scavenger' | 'drifter'): RaiderRig {
  const root = new THREE.Group();
  root.name = 'scavenger-rig';
  const hide = rigMaterial(0x4a3b32);
  const dark = rigMaterial(0x2a2320);
  const wrap = rigMaterial(0x6b5748);

  const torso = new THREE.Group();
  torso.name = 'torso';
  torso.position.y = 0.62;
  // Hunched: the whole upper body pitches forward over the legs.
  torso.rotation.x = 0.34;
  const chest = rigMesh(new THREE.CapsuleGeometry(0.22, 0.3, 4, 7), hide);
  chest.position.y = 0.1;
  torso.add(chest);
  root.add(torso);

  const head = new THREE.Group();
  head.name = 'head';
  head.position.set(0, 0.52, 0.1);
  head.add(rigSphere(0.17, dark));
  const hood = rigMesh(new THREE.ConeGeometry(0.24, 0.3, 7, 1, true), wrap);
  hood.position.set(0, 0.08, -0.03);
  head.add(hood);
  const glow = eyes(head, 0xd8604a, 0.07, 0.01, 0.15, 0.032);
  torso.add(head);

  const leftArm = rigLimb(torso, 'left-arm', -0.24, 0.28, 0.42, dark, 0.065);
  const rightArm = rigLimb(torso, 'right-arm', 0.24, 0.28, 0.42, dark, 0.065);
  const leftLeg = rigLimb(root, 'left-leg', -0.11, 0.6, 0.56, dark, 0.075);
  const rightLeg = rigLimb(root, 'right-leg', 0.11, 0.6, 0.56, dark, 0.075);
  if (kindId === 'scavenger') {
    root.scale.set(0.94, 0.49, 0.88);
    for (const arm of [leftArm, rightArm]) {
      for (const spread of [-.065, 0, .065]) {
        const claw = rigMesh(new THREE.ConeGeometry(.06, .26, 4), wrap);
        claw.position.set(spread, -.46, .08);
        claw.rotation.x = -2.2;
        arm.add(claw);
      }
    }
  }

  return animated(kindId, root, { torso, head, leftArm, rightArm, leftLeg, rightLeg }, glow, (time, motion, still, progress) => {
    leftArm.rotation.z = 0;
    rightArm.rotation.z = 0;
    leftLeg.rotation.x = 0;
    rightLeg.rotation.x = 0;
    head.rotation.x = 0;
    if (motion === 'windup') {
      // Both claws haul up and back over the head while the body rears: the
      // further the draw, the closer the hit. Eased so the last third reads
      // as "now".
      const draw = progress * progress * (3 - 2 * progress) * still;
      leftArm.rotation.x = -2.7 * draw;
      rightArm.rotation.x = -2.7 * draw;
      leftArm.rotation.z = -0.35 * draw;
      rightArm.rotation.z = 0.35 * draw;
      torso.rotation.x = 0.34 - 0.5 * draw;
      leftLeg.rotation.x = -0.25 * draw;
      rightLeg.rotation.x = 0.35 * draw;
      return;
    }
    if (motion === 'open') {
      // Overcommitted: claws in the dirt, head down, wide open to a counter.
      leftArm.rotation.x = -0.35 * still;
      rightArm.rotation.x = -0.35 * still;
      torso.rotation.x = 0.34 + 0.45 * still;
      head.rotation.x = 0.35 * still;
      leftLeg.rotation.x = -0.3 * still;
      rightLeg.rotation.x = 0.2 * still;
      return;
    }
    if (motion === 'stagger') {
      // Knocked back on its heels, arms thrown wide, wobbling.
      const wobble = Math.sin(time * 0.03) * 0.12 * still;
      torso.rotation.x = 0.34 - 0.6 * still + wobble;
      leftArm.rotation.z = -0.9 * still;
      rightArm.rotation.z = 0.9 * still;
      leftArm.rotation.x = -0.4 * still;
      rightArm.rotation.x = -0.4 * still;
      head.rotation.x = -0.3 * still;
      return;
    }
    if (motion === 'attack') {
      const claw = Math.sin(time * 0.026) * still;
      leftArm.rotation.x = -1.1 + claw * 0.5;
      rightArm.rotation.x = -1.1 - claw * 0.5;
      torso.rotation.x = 0.34 + claw * 0.1;
      return;
    }
    const stride = motion === 'walk' ? Math.sin(time * (kindId === 'scavenger' ? .025 : .013)) * 0.6 : 0;
    leftArm.rotation.x = stride * still;
    rightArm.rotation.x = -stride * still;
    leftLeg.rotation.x = -stride * 0.9 * still;
    rightLeg.rotation.x = stride * 0.9 * still;
    torso.rotation.x = 0.34 + (motion === 'walk' ? Math.abs(Math.sin(time * 0.026)) * 0.05 : Math.sin(time * 0.003) * 0.03) * still;
  });
}

/** Broad and slow, and the reason walls alone are a poor answer. */
function breakerRig(): RaiderRig {
  const root = new THREE.Group();
  root.name = 'breaker-rig';
  root.scale.set(1.85, 1.8, 1.55);
  const plate = rigMaterial(0x4a3336);
  const dark = rigMaterial(0x231d1e);
  const strap = rigMaterial(0x6d4b45);

  const torso = new THREE.Group();
  torso.name = 'torso';
  torso.position.y = 0.9;
  const chest = rigMesh(new THREE.CapsuleGeometry(0.3, 0.34, 4, 8), plate);
  chest.scale.set(1.2, 1, 0.88);
  chest.position.y = 0.1;
  torso.add(chest);
  for (const [x, y, size] of [[-.35, .37, .36], [.29, .48, .42], [-.11, .58, .28], [.06, .27, .35]]) {
    const slab = rigMesh(new THREE.DodecahedronGeometry(size!, 0), rigMaterial(0x636566));
    slab.position.set(x!, y!, -.19);
    slab.scale.set(1.25, .64, .8);
    torso.add(slab);
  }
  root.add(torso);

  const head = new THREE.Group();
  head.name = 'head';
  head.position.y = 0.74;
  head.add(rigSphere(0.2, dark));
  // A helmet rim around the skull, not a bowl balanced on top of it.
  const band = rigMesh(new THREE.CylinderGeometry(0.21, 0.23, 0.11, 8), strap);
  band.position.y = 0.02;
  head.add(band);
  const glow = eyes(head, 0xe8703f, 0.09, 0.0, 0.18, 0.038);
  torso.add(head);

  const leftArm = rigLimb(torso, 'left-arm', -0.44, 0.44, 0.62, plate, 0.11);
  const rightArm = rigLimb(torso, 'right-arm', 0.44, 0.44, 0.62, plate, 0.11);
  const leftLeg = rigLimb(root, 'left-leg', -0.19, 0.84, 0.82, dark, 0.13);
  const rightLeg = rigLimb(root, 'right-leg', 0.19, 0.84, 0.82, dark, 0.13);

  const fist = new THREE.Group();
  fist.position.set(.08, -.55, .01);
  const knuckles = rigMesh(new THREE.DodecahedronGeometry(.29, 0), rigMaterial(0x797571));
  knuckles.scale.set(.95, 1.45, 1);
  fist.add(knuckles);
  rightArm.add(fist);

  return animated('breaker', root, { torso, head, leftArm, rightArm, leftLeg, rightLeg, fist }, glow, (time, raw, still, progress) => {
    torso.position.y = .9;
    head.rotation.x = 0;
    if (raw === 'windup' || raw === 'charge' || raw === 'open' || raw === 'stagger') {
      const stride = raw === 'charge' ? Math.sin(time * .024) * .55 * still : 0;
      torso.rotation.x = raw === 'stagger' ? -.24 : raw === 'open' ? .52 : .26 + progress * .23;
      torso.position.y = raw === 'windup' ? .82 - progress * .1 : .84;
      leftLeg.rotation.x = -.25 - stride;
      rightLeg.rotation.x = .27 + stride;
      leftArm.rotation.x = raw === 'open' ? -.37 : -.7;
      rightArm.rotation.x = raw === 'open' ? -.22 : raw === 'stagger' ? -1.3 : -.9 + progress * .65;
      rightArm.rotation.z = -.27;
      head.rotation.x = raw === 'open' ? .26 : -.15;
      return;
    }
    const motion = untelegraphed(raw);
    if (motion === 'attack') {
      // A slow overhead swing: wind all the way up, then drive down.
      const swing = Math.sin(time * 0.009) * still;
      rightArm.rotation.x = -2.2 + swing * 1.5;
      rightArm.rotation.z = -0.18;
      leftArm.rotation.x = -0.7 + swing * 0.4;
      leftLeg.rotation.x = 0;
      rightLeg.rotation.x = 0;
      torso.rotation.x = 0.1 - swing * 0.22;
      return;
    }
    const stride = motion === 'walk' ? Math.sin(time * 0.009) * 0.44 : 0;
    // The Breaker carries its heavy fist out front.
    rightArm.rotation.x = -0.95 + stride * 0.3 * still;
    rightArm.rotation.z = -0.2;
    leftArm.rotation.x = stride * still;
    leftArm.rotation.z = 0;
    leftLeg.rotation.x = -stride * 0.8 * still;
    rightLeg.rotation.x = stride * 0.8 * still;
    torso.rotation.x = (motion === 'walk' ? Math.abs(Math.sin(time * 0.018)) * 0.05 : Math.sin(time * 0.0025) * 0.02) * still;
    torso.position.y = 0.9 + (motion === 'walk' ? Math.abs(Math.sin(time * 0.018)) * 0.04 * still : 0);
  });
}

/** Lean flanking hunter with a forward sprinter stance. */
function stalkerRig(kindId: 'stalker' | 'poacher'): RaiderRig {
  const root = new THREE.Group();
  root.name = 'stalker-rig';
  const cloth = rigMaterial(0x35405a);
  const dark = rigMaterial(0x1e2430);
  const trim = rigMaterial(0x4d5c80);

  const torso = new THREE.Group();
  torso.name = 'torso';
  torso.position.y = 0.8;
  // A sprinter's forward lean, held even when standing still.
  torso.rotation.x = 0.22;
  const chest = rigMesh(new THREE.CapsuleGeometry(0.19, 0.46, 4, 7), cloth);
  chest.position.y = 0.14;
  torso.add(chest);
  root.add(torso);

  const head = new THREE.Group();
  head.name = 'head';
  head.position.set(0, 0.62, 0.04);
  head.add(rigSphere(0.16, dark));
  const visor = rigMesh(new THREE.BoxGeometry(0.28, 0.08, 0.22), trim);
  visor.position.y = 0.06;
  head.add(visor);
  const glow = eyes(head, 0x9fd8ff, 0.075, 0.06, 0.14, 0.03);
  torso.add(head);

  const leftArm = rigLimb(torso, 'left-arm', -0.25, 0.4, 0.54, dark, 0.06);
  const rightArm = rigLimb(torso, 'right-arm', 0.25, 0.4, 0.54, dark, 0.06);
  const leftLeg = rigLimb(root, 'left-leg', -0.12, 0.78, 0.78, dark, 0.075);
  const rightLeg = rigLimb(root, 'right-leg', 0.12, 0.78, 0.78, dark, 0.075);
  if (kindId === 'stalker') {
    root.scale.set(.9, 1.15, 1.04);
    leftArm.scale.y = rightArm.scale.y = 1.32;
  }
  for (const arm of [leftArm, rightArm]) {
    const blade = rigMesh(new THREE.ConeGeometry(0.045, 0.34, 5), rigMaterial(0xb9c7ba, 0.5));
    blade.position.y = -0.68;
    blade.rotation.x = Math.PI;
    arm.add(blade);
  }

  return animated(kindId, root, { torso, head, leftArm, rightArm, leftLeg, rightLeg }, glow, (time, raw, still, progress) => {
    torso.position.y = .8;
    if (raw === 'windup' && kindId === 'stalker') {
      torso.rotation.x = .12 - .43 * progress;
      leftArm.rotation.x = rightArm.rotation.x = -1.6 * progress;
      leftLeg.rotation.x = rightLeg.rotation.x = 0;
      return;
    }
    const motion = untelegraphed(raw);
    if (motion === 'attack') {
      const slash = Math.sin(time * 0.032) * still;
      leftArm.rotation.x = -1.35 + slash * 0.8;
      rightArm.rotation.x = -1.35 - slash * 0.8;
      torso.rotation.x = 0.22 + slash * 0.12;
      return;
    }
    const stride = motion === 'walk' ? Math.sin(time * 0.02) * 0.82 : 0;
    leftArm.rotation.x = stride * still;
    rightArm.rotation.x = -stride * still;
    leftLeg.rotation.x = -stride * 0.95 * still;
    rightLeg.rotation.x = stride * 0.95 * still;
    const loping = kindId === 'stalker' && motion === 'walk';
    torso.rotation.x = (loping ? .68 : .22) + (motion === 'walk' ? Math.abs(Math.sin(time * .04)) * .10 : 0) * still;
    torso.position.y = (loping ? .69 : .8) + (motion === 'walk' ? Math.abs(Math.sin(time * .04)) * .05 * still : 0);
  });
}

function spitterRig(): RaiderRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = .49;
  root.add(body);
  const hide = rigMaterial(0x496557);
  const shell = rigMaterial(0x2b4141);
  const belly = rigMesh(new THREE.SphereGeometry(.43, 9, 6), hide);
  belly.scale.set(1.05, .8, 1.28);
  body.add(belly);
  const throatGlow = new THREE.MeshStandardMaterial({
    color: 0x277768, emissive: 0x46f5b9, emissiveIntensity: .18, roughness: .55,
  });
  const throat = rigMesh(new THREE.IcosahedronGeometry(.23, 1), throatGlow);
  throat.position.set(0, .12, .43);
  body.add(throat);
  const jaws = [-1, 1].map(side => {
    const jaw = rigMesh(new THREE.DodecahedronGeometry(.22, 0), shell);
    jaw.position.set(side * .18, .32, .42);
    jaw.name='spitter.jaw';
    jaw.scale.set(.65, 1, 1.25);
    body.add(jaw);
    return jaw;
  });
  const feet = [-1, 1].flatMap(side => [-.32, .25].map(z => {
    const leg = rigLimb(body, `leg-${side}-${z}`, side * .36, -.04, .43, shell, .11);
    leg.position.z = z;
    leg.rotation.z = side * .54;
    return leg;
  }));
  return animated('spitter', root, { body }, throatGlow, (time, motion, still, progress) => {
    const swell = progress * (.6 + .4 * progress);
    throatGlow.emissiveIntensity = .18 + 5 * swell;
    throat.scale.setScalar(1 + .48 * swell);
    jaws.forEach((jaw, index) => { jaw.position.x = (index === 0 ? -1 : 1) * (.18 + .14 * swell); });
    body.rotation.x = motion === 'open' ? .21 * still : -.34 * swell * still;
    feet.forEach((foot, index) => { foot.rotation.x = motion === 'walk' ? Math.sin(time * .017 + index * Math.PI / 2) * .48 * still : 0; });
  });
}

/** Warden stone and brass, shared so every construct reads as one maker's work. */
const CONSTRUCT_STONE = 0x6f6a62;
const CONSTRUCT_DARK = 0x3b3833;
const CONSTRUCT_BRASS = 0xb08a46;
const CONSTRUCT_CORE = 0x8fd8ff;

/** The core is the telegraph: it flares toward impact like the Hollow's eyes. */
function constructCore(radius: number): { mesh: THREE.Mesh; material: THREE.MeshStandardMaterial } {
  const material = new THREE.MeshStandardMaterial({ color: CONSTRUCT_CORE, emissive: CONSTRUCT_CORE, emissiveIntensity: EYE_GLOW_REST, roughness: .3 });
  return { mesh: rigMesh(new THREE.IcosahedronGeometry(radius, 0), material), material };
}

/** A blocky limb: a stone slab hung from a brass collar at the joint. */
function constructLimb(parent: THREE.Group, name: string, x: number, y: number, length: number, width: number): THREE.Group {
  const joint = new THREE.Group();
  joint.name = name;
  joint.position.set(x, y, 0);
  const collar = rigMesh(new THREE.CylinderGeometry(width * .62, width * .62, width * .5, 8), rigMaterial(CONSTRUCT_BRASS, .45));
  collar.rotation.z = Math.PI / 2;
  joint.add(collar);
  const slab = rigMesh(new THREE.BoxGeometry(width, length, width * .9), rigMaterial(CONSTRUCT_STONE));
  slab.position.y = -length / 2;
  joint.add(slab);
  parent.add(joint);
  return joint;
}

/**
 * Sentinel: a walking stone vault guard. Square shoulders, a brass-banded
 * chest with the core showing through, and two hammer fists. It is built,
 * not grown, so it never breathes or sways: still at rest, ponderous on the move.
 * Only a stand-in: the Blender model (raiderModels.ts) replaces it.
 */
function sentinelRig(): RaiderRig {
  const root = new THREE.Group();
  root.name = 'sentinel-rig';
  root.scale.setScalar(1.5);
  const stone = rigMaterial(CONSTRUCT_STONE);
  const dark = rigMaterial(CONSTRUCT_DARK);
  const brass = rigMaterial(CONSTRUCT_BRASS, .45);

  const torso = new THREE.Group();
  torso.name = 'torso';
  torso.position.y = .86;
  const chest = rigMesh(new THREE.BoxGeometry(.78, .62, .5), stone);
  chest.position.y = .22;
  torso.add(chest);
  const waist = rigMesh(new THREE.BoxGeometry(.5, .2, .38), dark);
  waist.position.y = -.14;
  torso.add(waist);
  for (const y of [.02, .44]) {
    const band = rigMesh(new THREE.BoxGeometry(.82, .06, .54), brass);
    band.position.y = y;
    torso.add(band);
  }
  // Masonry: offset blocks in a second stone so the chest reads as laid stone, not one slab.
  const block = rigMaterial(0x7d776c);
  for (const [x, y, w, h] of [[-.27, .34, .22, .16], [.26, .12, .24, .14], [-.3, .12, .18, .12], [.29, .34, .18, .12]]) {
    const piece = rigMesh(new THREE.BoxGeometry(w!, h!, .06), block);
    piece.position.set(x!, y!, .25);
    torso.add(piece);
  }
  const rivet = new THREE.SphereGeometry(.028, 6, 4);
  for (const y of [.02, .44]) for (const x of [-.36, -.18, .18, .36]) {
    const head = rigMesh(rivet, brass);
    head.position.set(x, y, .275);
    torso.add(head);
  }
  const core = constructCore(.13);
  core.mesh.position.set(0, .24, .25);
  torso.add(core.mesh);
  const frame = rigMesh(windingBezel(.16, .035, 12), brass);
  frame.position.set(0, .24, .26);
  torso.add(frame);
  for (const side of [-1, 1]) {
    const pauldron = rigMesh(new THREE.BoxGeometry(.3, .16, .44), stone);
    pauldron.position.set(side * .5, .54, 0);
    pauldron.rotation.z = side * -.18;
    torso.add(pauldron);
  }
  root.add(torso);

  const head = new THREE.Group();
  head.name = 'head';
  head.position.y = .62;
  head.add(rigMesh(new THREE.BoxGeometry(.28, .24, .28), dark));
  const slot = rigMesh(new THREE.BoxGeometry(.2, .04, .02), core.material);
  slot.position.set(0, .02, .145);
  head.add(slot);
  torso.add(head);

  const leftArm = constructLimb(torso, 'left-arm', -.52, .42, .62, .2);
  const rightArm = constructLimb(torso, 'right-arm', .52, .42, .62, .2);
  for (const arm of [leftArm, rightArm]) {
    const hammer = rigMesh(new THREE.BoxGeometry(.3, .26, .3), stone);
    hammer.position.y = -.74;
    arm.add(hammer);
    const cap = rigMesh(new THREE.BoxGeometry(.32, .05, .32), brass);
    cap.position.y = -.62;
    arm.add(cap);
  }
  const leftLeg = constructLimb(root, 'left-leg', -.2, .72, .72, .24);
  const rightLeg = constructLimb(root, 'right-leg', .2, .72, .72, .24);

  return animated('sentinel', root, { torso, head, leftArm, rightArm, leftLeg, rightLeg }, core.material, (time, motion, still, progress) => {
    torso.position.y = .86;
    torso.rotation.x = 0;
    leftArm.rotation.z = rightArm.rotation.z = 0;
    leftLeg.rotation.x = rightLeg.rotation.x = 0;
    head.rotation.x = 0;
    if (motion === 'windup') {
      // Both hammers rise together overhead: the higher, the closer the slam.
      const draw = progress * progress * (3 - 2 * progress);
      leftArm.rotation.x = rightArm.rotation.x = -2.9 * draw;
      leftArm.rotation.z = -.2 * draw;
      rightArm.rotation.z = .2 * draw;
      torso.rotation.x = -.18 * draw;
      torso.position.y = .86 - .06 * draw;
      return;
    }
    if (motion === 'open') {
      // Hammers buried in the ground, bent double: the counter window.
      leftArm.rotation.x = rightArm.rotation.x = -.5;
      torso.rotation.x = .48;
      torso.position.y = .78;
      head.rotation.x = .3;
      return;
    }
    if (motion === 'stagger') {
      torso.rotation.x = -.3;
      leftArm.rotation.z = -.6;
      rightArm.rotation.z = .6;
      leftArm.rotation.x = rightArm.rotation.x = -.3;
      return;
    }
    if (motion === 'attack') {
      const slam = Math.sin(time * .008) * still;
      leftArm.rotation.x = rightArm.rotation.x = -1.6 + slam * 1.3;
      torso.rotation.x = .1 - slam * .15;
      return;
    }
    // A heavy, flat-footed march; no idle sway, because nothing in it breathes.
    const stride = motion === 'walk' ? Math.sin(time * .007) * .36 * still : 0;
    leftLeg.rotation.x = -stride;
    rightLeg.rotation.x = stride;
    leftArm.rotation.x = stride * .4;
    rightArm.rotation.x = -stride * .4;
    torso.position.y = .86 + (motion === 'walk' ? Math.abs(Math.sin(time * .007)) * .03 * still : 0);
  }, false);
}

/**
 * Watcher: a hovering brass eye on a slow-turning ring, two blade arms folded
 * beneath. The lens is the core and the telegraph. Fragile and quick; when it
 * sees the player, its whole vault wakes.
 */
function watcherRig(): RaiderRig {
  const root = new THREE.Group();
  root.name = 'watcher-rig';
  root.scale.setScalar(1.35);
  const brass = rigMaterial(CONSTRUCT_BRASS, .42);
  const dark = rigMaterial(CONSTRUCT_DARK);
  const stone = rigMaterial(CONSTRUCT_STONE);

  const body = new THREE.Group();
  body.name = 'body';
  body.position.y = .95;
  root.add(body);
  const shell = rigMesh(new THREE.SphereGeometry(.24, 10, 8), stone);
  shell.scale.set(1, .9, .9);
  body.add(shell);
  const lens = constructCore(.13);
  lens.mesh.geometry.dispose();
  lens.mesh.geometry = new THREE.SphereGeometry(.13, 10, 8);
  lens.mesh.position.z = .17;
  body.add(lens.mesh);
  const rim = rigMesh(windingBezel(.15, .03, 10), brass);
  rim.position.z = .2;
  body.add(rim);
  const ring = new THREE.Group();
  ring.name = 'ring';
  ring.add(rigMesh(windingBezel(.36, .025, 16), brass));
  ring.rotation.x = Math.PI / 2;
  body.add(ring);
  const fin = rigMesh(new THREE.ConeGeometry(.06, .3, 4), dark);
  fin.position.y = .3;
  body.add(fin);

  const leftArm = new THREE.Group();
  const rightArm = new THREE.Group();
  for (const [arm, side] of [[leftArm, -1], [rightArm, 1]] as const) {
    arm.name = side < 0 ? 'left-arm' : 'right-arm';
    arm.position.set(side * .16, -.14, .04);
    const rod = rigMesh(new THREE.CylinderGeometry(.022, .022, .4, 5), brass);
    rod.position.y = -.2;
    arm.add(rod);
    const blade = rigMesh(new THREE.ConeGeometry(.04, .3, 4), rigMaterial(0xc8d0cc, .4));
    blade.position.y = -.52;
    blade.rotation.x = Math.PI;
    arm.add(blade);
    body.add(arm);
  }

  return animated('watcher', root, { body, ring, leftArm, rightArm }, lens.material, (time, motion, still, progress) => {
    // Hovering is its stance, not a breath: the bob stays small and slow.
    body.position.y = .95 + Math.sin(time * .003) * .04 * still;
    ring.rotation.z = time * .0015 * still;
    body.rotation.x = 0;
    leftArm.rotation.x = rightArm.rotation.x = .25;
    if (motion === 'windup') {
      // Draws back and up, blades swinging forward to spear down.
      body.rotation.x = -.4 * progress;
      body.position.y += .18 * progress;
      leftArm.rotation.x = rightArm.rotation.x = .25 - 1.9 * progress;
      return;
    }
    if (motion === 'open') {
      body.position.y = .6;
      body.rotation.x = .5;
      leftArm.rotation.x = rightArm.rotation.x = .9;
      return;
    }
    if (motion === 'stagger') {
      body.rotation.x = -.6;
      body.rotation.z = Math.sin(time * .03) * .2 * still;
      return;
    }
    body.rotation.z = 0;
    if (motion === 'attack') {
      const jab = Math.sin(time * .03) * still;
      leftArm.rotation.x = -1 + jab * .7;
      rightArm.rotation.x = -1 - jab * .7;
      return;
    }
    if (motion === 'walk') body.rotation.x = .22 * still;
  }, false);
}

/**
 * Rigs without telegraph poses yet (Phase 2 of combat-feel-plan.md) fall back
 * to their closest existing motion, so a tuned wind-up on any kind still reads.
 */
function untelegraphed(motion: RaiderMotion): RaiderMotion {
  if (motion === 'windup') return 'attack';
  if (motion === 'open' || motion === 'stagger') return 'idle';
  return motion;
}

function animated(
  kindId: RaiderKindId,
  root: THREE.Group,
  joints: Record<string, THREE.Group>,
  glow: THREE.MeshStandardMaterial,
  pose: (timeMs: number, motion: RaiderMotion, still: number, progress: number) => void,
  /** Constructs are hard-surface already; the Hollow's sculpted dress is for flesh. */
  dress = true,
): RaiderRig {
  const detail=dress ? dressRaider(kindId,root,joints,glow) : undefined;
  return {
    root,
    kindId,
    joints,
    animate(timeMs, motion, reducedMotion, progress = 0) {
      const draw = motion === 'windup' ? Math.min(1, Math.max(0, progress)) : 0;
      glow.emissiveIntensity = EYE_GLOW_REST + (EYE_GLOW_IMPACT - EYE_GLOW_REST) * draw * draw;
      if(detail && joints.head)joints.head.rotation.x=0;
      pose(timeMs, motion, reducedMotion ? 0 : 1, draw);
      detail?.(timeMs,motion,reducedMotion?0:1,draw);
    },
  };
}

// Cut teeth inside the existing brass envelope without another mesh or joint.
function windingBezel(radius: number, tube: number, teeth: number) {
  const rim = new THREE.TorusGeometry(radius, tube, 6, teeth*4);
  const p = rim.getAttribute('position');
  for (let i=0;i<p.count;i++) {
    const step = (i % (teeth*4+1)) % 4;
    if (step===1 || step===2) continue;
    const x = p.getX(i), y = p.getY(i), r = Math.hypot(x,y);
    const cut = Math.max(0,r-radius+tube)*0.42;
    p.setXY(i,x*(1-cut/r),y*(1-cut/r));
  }
  rim.computeVertexNormals();
  return rim;
}

export function createRaiderRig(kindId: RaiderKindId): RaiderRig {
  // `?raiderModels=0` shows the code-built rigs in development, for comparison.
  const model = import.meta.env.DEV && typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('raiderModels') === '0'
    ? null : createRaiderModel(kindId);
  if (model) {
    registerRaiderDetail(model.root, [model.near], [model.far]);
    return model;
  }
  switch (kindId) {
    case 'scavenger': return scavengerRig(kindId);
    case 'breaker': return breakerRig();
    case 'stalker': return stalkerRig(kindId);
    case 'spitter': return spitterRig();
    // Roamers reuse the closest raider build until they get their own rigs.
    case 'drifter': return scavengerRig(kindId);
    case 'poacher': return stalkerRig(kindId);
    case 'sentinel': return sentinelRig();
    case 'watcher': return watcherRig();
  }
}
