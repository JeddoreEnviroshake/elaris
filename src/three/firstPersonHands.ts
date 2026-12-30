import * as THREE from 'three';
import { equipmentDefinition } from '../content/equipment';
import { wornEquipment } from '../simulation/equipment';
import { gameToolDefinition } from '../config/balance';
import type { FishingSession, GameState, ResourceNodeKind } from '../simulation/state';
import { ease, envelope } from './animationMotion';
import { createFirstPersonArm, createFirstPersonTool, type FirstPersonArm, type FirstPersonTool, type FirstPersonToolModel,
  type FirstPersonToolTier } from './firstPersonModels';
import type { ThreePresentationState } from './presentationState';
import { releaseArt } from './quaterniusArt';
import type { ToolCondition } from './firstPersonFinishes';

// Turn the hand around the handle, keeping each weapon on its original
// trajectory. The sword already presents more of the thumb at rest.
const gripTurn: Record<Exclude<FirstPersonTool, 'hands'>, number> = {
  axe: .85, pick: .78, sickle: .83, sword: .68, staff: .7, rod: .7, bow: .85,
};

// Rest each handle just inside the lower edge. The long pick and bow
// start higher in their active poses, so they have farther to settle.
const restDrop: Record<Exclude<FirstPersonTool, 'hands'>, number> = {
  axe: .133, pick: .25, sickle: .125, sword: .115, staff: .12, rod: .13, bow: .17,
};

// Wrist anchors at the grip centre. Wide screens move the main hand out
// towards the right third, leaving the interaction target clear.
const wristPoses: Record<FirstPersonTool, readonly [number, number, number, number, number, number]> = {
  hands: [.30, -.27, -.68, .08, -.16, -.12],
  axe: [.295, -.22, -.71, -.16, -.30, -.15],
  pick: [.30, -.146, -.79, -.22, -.12, -.09],
  sickle: [.29, -.23, -.70, -.17, -.26, -.04],
  sword: [.31, -.235, -.71, -.38, .14, .17],
  staff: [.298, -.235, -.72, -.23, .08, .06],
  rod: [.30, -.22, -.70, -.44, .03, .055],
  bow: [.28, -.29, -.70, .05, -.20, -.10],
};

export interface HandTravel {
  readonly deltaSeconds: number;
  readonly yaw: number;
  readonly speed: number;
  readonly phase: number;
  readonly sprinting: boolean;
  readonly airborne: boolean;
}

export interface FirstPersonHandsFrame {
  readonly condition?: ToolCondition;
  readonly glovesId?: string;
  readonly chestId?: string;
  readonly tool: FirstPersonTool;
  readonly tier: FirstPersonToolTier;
  readonly motion: 'idle' | 'gather' | 'melee' | 'ranged' | 'magic';
  readonly swingId?: number | undefined;
  readonly progress: number;
  readonly resourceKind: ResourceNodeKind | null;
  readonly arrowsAvailable: boolean;
  readonly reducedMotion: boolean;
  readonly castColor?: number;
  readonly fishing?: Readonly<Pick<FishingSession, 'stage' | 'tensionBps' | 'reeling'>>;
}

/** Use the tool actually equipped, including swords used to harvest and empty hands. */
export function firstPersonHandsFrame(state: GameState, presentation: ThreePresentationState | null): FirstPersonHandsFrame {
  const action = presentation?.playerAction;
  const gathering = presentation?.gathering ?? false;
  const equipped = state.tools.find(tool => tool.instanceId === state.equippedToolId);
  const definition = equipped && (equipped.durability > 0 || gathering || action)
    ? gameToolDefinition(state, equipped.definitionId) : null;
  const tool = definition?.kind ?? 'hands';
  return {
    ...(wornEquipment(state, 'gloves') ? { glovesId: wornEquipment(state, 'gloves')!.definitionId } : {}),
    ...(wornEquipment(state, 'chest') ? { chestId: wornEquipment(state, 'chest')!.definitionId } : {}),
    tool, tier: definition?.tier ?? 'wooden',
    ...(tool !== 'hands' && equipped ? { condition: equipped } : {}),
    ...(action?.castColor !== undefined ? { castColor: action.castColor } : {}),
    ...(tool === 'rod' && state.fishing.session ? { fishing: state.fishing.session } : {}),
    swingId: action?.id ?? presentation?.gatherId,
    motion: action?.kind ?? (gathering ? 'gather' : 'idle'),
    progress: action?.progress ?? (gathering ? presentation?.gatherProgress ?? 0 : 0),
    resourceKind: presentation?.gatherKind ?? null,
    arrowsAvailable: state.inventory.arrow > 0,
    reducedMotion: presentation?.prefersReducedMotion ?? false,
  };
}

/**
 * A separate close-range scene. Only the wrists and tools animate: neither this
 * camera nor the world camera receives action, movement or idle offsets.
 */
export class FirstPersonHands {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(55, 1, .02, 4);
  readonly root = new THREE.Group();
  readonly left = createFirstPersonArm(-1);
  readonly right = createFirstPersonArm(1);
  private readonly ambient = new THREE.HemisphereLight(0xdde8d9, 0x5c6650, 2);
  private readonly key = new THREE.DirectionalLight(0xffefd4, 2.5);
  private readonly models = new Map<string, FirstPersonToolModel>();
  private selected: FirstPersonToolModel | null = null;
  private readonly rune = new THREE.Mesh(new THREE.TorusGeometry(.065, .004, 5, 28),
    new THREE.MeshBasicMaterial({ color: 0x9fe5d8, transparent: true, opacity: .7, depthWrite: false }));
  private clothingSignature = '|';
  private readonly inverseLook = new THREE.Quaternion();
  private readonly roomDirection = new THREE.Vector3();
  private restY = 0;
  private breath = 0;
  private walk = 0;
  private sprint = 0;
  private turn = 0;
  private lastYaw: number | undefined;
  private lastPhase: number | undefined;
  /** Hand gait, in cycles: half the body's step rhythm so the hands drift instead of pumping. */
  private gait = 0;
  private lift = 0;
  private wasAirborne = false;
  private lower = 0;
  private shown: FirstPersonHandsFrame | null = null;
  private fishingStage: FishingSession['stage'] | undefined;
  private fishingSeconds = 0;
  private fishingRaise = 0;
  private linePull = 0;
  private reel = 0;
  private lastSwing: FirstPersonHandsFrame | null = null;
  private punchLeft = false;
  private nextLeft = false;
  private readonly forearmPose = new THREE.Quaternion();
  private readonly forearmAngles = new THREE.Euler();

  constructor() {
    this.root.name = 'first-person.hands';
    this.root.add(this.left.root, this.right.root);
    this.rune.name = 'first-person.casting-rune';
    this.rune.position.set(0, .12, -.065);
    this.left.root.add(this.rune);
    this.key.position.set(-2, 3, 1);
    this.scene.add(this.root, this.ambient, this.key);
    this.root.visible = false;
  }

  resize(width: number, height: number): void {
    const aspect = width / Math.max(1, height);
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    // Retain both wrists on portrait phones without changing the world's FOV.
    const fit = .8 * Math.min(1, aspect);
    this.root.scale.set(fit, fit, 1);
    // Lift the grip above the portrait Gather button while preserving desktop height.
    this.restY = -.064 - .11 * (.8 - fit);
    this.root.position.y = this.restY;
  }

  setVisible(visible: boolean): void {
    if (!visible) {
      this.resetTravel();
      this.resetFishing();
    }
    this.root.visible = visible;
  }

  private resetTravel(): void {
    this.breath = this.walk = this.sprint = this.turn = this.lift = this.lower = 0;
    this.lastYaw = this.lastPhase = undefined;
    this.gait = 0;
    this.wasAirborne = false;
    this.shown = null;
    this.root.position.set(0, this.restY, 0);
    this.root.rotation.z = 0;
  }

  // Apply travel independently of wrist animation.
  // The foreground camera and the world camera never inherit these offsets.
  private travelPose(frame: FirstPersonHandsFrame, travel?: HandTravel): FirstPersonHandsFrame {
    if (!travel || frame.reducedMotion) {
      this.resetTravel();
      return frame;
    }
    const dt = THREE.MathUtils.clamp(travel.deltaSeconds, 0, .1);
    const active = (frame.motion !== 'idle' && frame.motion !== 'magic') || !!frame.fishing;
    const previous = this.shown;
    const swapping = frame.motion === 'idle' && previous && previous.motion === 'idle' && !active &&
      (previous.tool !== frame.tool || (frame.tool !== 'hands' && previous.tier !== frame.tier));
    // Reverse smoothly if the slot changes again. An action always displays
    // its actual item immediately.
    if (active) this.lower = 0;
    else if (swapping) this.lower = Math.min(1, this.lower + dt / .11);
    else this.lower = Math.max(0, this.lower - dt / .16);
    this.shown = swapping && this.lower < 1 ? previous : frame;

    const smooth = 1 - Math.exp(-13 * dt);
    const moving = travel.airborne || active ? 0 : ease(travel.speed / 1.6);
    this.walk += (moving - this.walk) * smooth;
    this.sprint += ((travel.sprinting ? moving : 0) - this.sprint) * smooth;
    this.breath = (this.breath + dt * 1.55) % (2 * Math.PI);
    const change = travel.yaw - (this.lastYaw ?? travel.yaw);
    this.lastYaw = travel.yaw;
    const angle = Math.atan2(Math.sin(change), Math.cos(change));
    this.turn = THREE.MathUtils.clamp(this.turn * Math.exp(-12 * dt) + angle * .042, -.018, .018);
    if (this.wasAirborne && !travel.airborne) this.lift = -.019;
    this.wasAirborne = travel.airborne;
    this.lift += ((travel.airborne ? .018 : 0) - this.lift) * smooth;

    // Advance at half the body's gait (wrapping the shared 0..1 phase) and keep
    // the motion small: walking hands should barely drift, never rock.
    const step = travel.phase - (this.lastPhase ?? travel.phase);
    this.lastPhase = travel.phase;
    this.gait = (this.gait + .5 * (step - Math.round(step))) % 1;
    const stride = this.gait * Math.PI * 2;
    const sway = Math.sin(stride) * (.0036 * this.walk + .002 * this.sprint);
    const bob = -Math.cos(2 * stride) * (.002 * this.walk + .0012 * this.sprint);
    const breathing = Math.sin(this.breath) * .003 * (1 - this.walk);
    const weight = active ? 1 - ease(frame.progress * 5) : 1;
    const scale = this.root.scale.y;
    this.root.position.set((sway + this.turn) * scale * weight,
      this.restY + (breathing + bob + this.lift - .048 * this.sprint) * scale * weight
        - .85 * ease(this.lower), 0);
    this.root.rotation.z = (this.turn * .45 - this.sprint * .035) * weight;
    return this.shown;
  }

  lightFrom(hemisphere: THREE.HemisphereLight, sun: THREE.DirectionalLight, camera: THREE.Camera,
    room?: THREE.PointLight): void {
    this.inverseLook.copy(camera.quaternion).invert();
    this.ambient.position.copy(hemisphere.position).applyQuaternion(this.inverseLook);
    this.ambient.color.copy(hemisphere.color);
    this.ambient.groundColor.copy(hemisphere.groundColor);
    this.ambient.intensity = hemisphere.intensity;
    this.key.color.copy(sun.color);
    this.key.intensity = sun.intensity * .75;
    this.key.position.copy(sun.position).sub(sun.target.position).normalize();
    // Follow the room's existing doorway fade without adding a foreground light.
    if (room && room.intensity > .001) {
      const mix = ease(room.intensity / 2.4);
      this.ambient.color.lerp(room.color, .25 * mix);
      this.ambient.groundColor.lerp(room.color, .16 * mix);
      this.ambient.intensity = THREE.MathUtils.lerp(hemisphere.intensity, .65 + .42 * hemisphere.intensity, mix);
      this.key.color.lerp(room.color, mix);
      this.key.intensity = THREE.MathUtils.lerp(this.key.intensity, room.intensity * .56, mix);
      this.roomDirection.subVectors(room.position, camera.position);
      this.roomDirection.y = Math.max(.4, this.roomDirection.y);
      this.key.position.lerp(this.roomDirection.normalize(), mix);
    }
    this.key.position.applyQuaternion(this.inverseLook);
  }

  update(requested: FirstPersonHandsFrame, travel?: HandTravel): void {
    const frame = this.travelPose(requested, travel);
    const clothing = `${frame.glovesId ?? ''}|${frame.chestId ?? ''}`;
    if (clothing !== this.clothingSignature) {
      this.clothingSignature = clothing;
      const gloves = frame.glovesId ? equipmentDefinition(frame.glovesId) : null;
      const chest = frame.chestId ? equipmentDefinition(frame.chestId) : null;
      const palette = {
        ...(chest ? { cloth: chest.color } : {}),
        ...(gloves ? { style: gloves.style, woven: gloves.id === 'cloth-gloves', leather: gloves.color, skin: gloves.color,
          edge: gloves.style === 'armour' ? 0xc1ab77 : 0xdcd1bd } : {}),
      };
      for (const [side, arm] of [[-1, this.left], [1, this.right]] as const) {
        const replacement = createFirstPersonArm(side, palette);
        for (const name of ['first-person.sleeve-and-bracer', 'first-person.open-palm', 'first-person.tool-grip', 'first-person.fist']) {
          const old = arm.root.getObjectByName(name) as THREE.Mesh, fresh = replacement.root.getObjectByName(name) as THREE.Mesh;
          old.geometry.dispose();
          for (const material of Array.isArray(old.material) ? old.material : [old.material]) material.dispose();
          old.geometry = fresh.geometry; old.material = fresh.material;
        }
      }
      this.root.userData.equipment = { gloves: frame.glovesId ?? null, chest: frame.chestId ?? null };
    }
    const { tool, motion, reducedMotion } = frame;
    const p = Number.isFinite(frame.progress) ? THREE.MathUtils.clamp(frame.progress, 0, 1) : 0;
    this.root.userData.tool = tool;
    this.root.userData.motion = motion;
    this.root.userData.progress = p;
    this.selectTool(tool, frame.tier);
    this.selected?.finish.update(frame.condition, reducedMotion ? 0 : this.breath);
    const left = this.left.root, right = this.right.root;
    const [x, y, z, pitch, yaw, roll] = wristPoses[tool];
    const wide = THREE.MathUtils.clamp((this.camera.aspect - 1) / .78, 0, 1);
    left.position.set(-.29 - wide * .09, -.33, -.68); left.rotation.set(.04, .50, -.40);
    right.position.set(x + wide * .125, y, z);
    right.rotation.set(pitch, yaw, roll);
    const wind = reducedMotion ? 0 : envelope(p, 0, .20, .46);
    const hit = reducedMotion ? 0 : envelope(p, .20, .47, 1);
    const gather = motion === 'gather';
    const casting = motion === 'magic' || (gather && tool === 'staff');
    const punching = tool === 'hands' && (gather || motion === 'melee');
    if (punching) {
      const last = this.lastSwing;
      if (!last || last.motion !== motion || last.swingId !== frame.swingId || (frame.swingId === undefined && p < last.progress)) {
        this.punchLeft = this.nextLeft;
        this.nextLeft = !this.nextLeft;
      }
    }
    this.lastSwing = punching ? frame : null;
    left.visible = casting || (punching && this.punchLeft);
    right.visible = tool !== 'hands' || (punching && !this.punchLeft);
    this.left.open.visible = casting;
    this.left.grip.visible = false;
    this.left.fist.visible = punching && this.punchLeft;
    this.right.open.visible = false;
    this.right.grip.visible = !punching;
    this.right.fist.visible = punching && !this.punchLeft;

    if (tool === 'bow') this.updateBow(frame, p, wide);
    if (punching) {
      const fist = this.punchLeft ? left : right;
      const side = this.punchLeft ? -1 : 1;
      const raised = reducedMotion ? 1 : envelope(p, 0, .24, 1);
      fist.position.set(side * (x + wide * .125 - (.22 + wide * .10) * hit),
        y + wind * .05 + hit * .19 - .30 * (1 - raised), z - hit * .25);
      fist.rotation.set(pitch - .33 - hit * .24, side * yaw, side * (roll + .54));
      fist.rotateY(side * (1.08 + .22 * hit));
    } else if ((gather || motion === 'melee') && !casting && !reducedMotion) {
      this.swing(tool, p, wide);
    }
    if (tool === 'rod' && !reducedMotion && (motion === 'idle' || casting)) {
      this.updateFishing(frame.fishing, travel?.deltaSeconds ?? 0);
    } else this.resetFishing();
    if (tool !== 'hands') {
      // Only the right arm carries the item. A left-hand spell leaves it at rest.
      const usingTool = motion !== 'idle' && motion !== 'magic';
      const raise = usingTool && !reducedMotion
        ? ease(p / (tool === 'bow' ? .16 : .21)) * ease((1 - p) / .32) : 0;
      // Portrait fitting scales down the arm. Compensate at rest so the
      // smaller model still settles near the bottom of the screen.
      const drop = restDrop[tool] + .68 * Math.max(0, .8 - this.root.scale.y);
      right.position.y -= drop * (1 - Math.max(raise, ease(this.fishingRaise)));
      const depth = this.selected!.root.position.z;
      right.translateZ(depth).rotateY(gripTurn[tool]).translateZ(-depth);
    }
    if (casting) {
      left.position.x += wind * .11 + hit * .14;
      left.position.y += wind * .10 + hit * .16;
      left.position.z -= hit * .24;
      left.rotation.set(-.30 - hit * .29, .50 - hit * .43, -.40 + hit * .52 - wind * .18);
    }
    this.rune.visible = casting;
    this.rune.material.color.setHex(frame.castColor ?? 0x9fe5d8);
    // A local wash on the casting palm and cuff, strongest under the casting rune.
    // No point lights or shader variants, including in Performance mode.
    const glow = casting && !reducedMotion ? .14 * wind + .23 * hit : 0;
    this.lightGlove(this.left, glow);
    this.rune.material.opacity = reducedMotion ? .45 : .20 + wind * .60 + hit * .15;
    this.rune.scale.setScalar(reducedMotion ? 1 : 1 + wind * .30);
    const bend = reducedMotion || motion === 'idle' ? 0 : envelope(p, 0, .36, 1);
    this.alignSleeve(this.right, 1, right.visible && !casting ? bend : 0);
    this.alignSleeve(this.left, -1, left.visible ? bend : 0);
  }

  private lightGlove(arm: FirstPersonArm, intensity: number): void {
    const hand = arm.open.material as THREE.MeshStandardMaterial;
    const cuff = arm.sleeve.material as THREE.MeshStandardMaterial;
    hand.emissive.copy(this.rune.material.color);
    hand.emissiveIntensity = intensity;
    cuff.emissive.copy(hand.emissive);
    cuff.emissiveIntensity = intensity * .22;
  }

  // Keep the elbow below the viewport while the hand rotates independently.
  // Compensate at the cuff so the sleeve stays joined to the wrist.
  private alignSleeve(arm: FirstPersonArm, side: number, bend: number): void {
    const sleeve = arm.sleeve;
    sleeve.quaternion.identity();
    sleeve.position.set(0, 0, 0);
    if (!bend) return;
    this.forearmPose.setFromEuler(this.forearmAngles.set(-.18, 0, side * .32))
      .premultiply(this.inverseLook.copy(arm.root.quaternion).invert());
    sleeve.quaternion.slerp(this.forearmPose, bend);
    sleeve.position.set(0, .083, -.017).applyQuaternion(sleeve.quaternion);
    sleeve.position.y -= .083;
    sleeve.position.z += .017;
  }

  // All offsets are relative to the item's resting wrist. The gameplay clock
  // supplies p for both the short gathering cycle and the longer combat cycle.
  private swing(tool: FirstPersonTool, p: number, wide: number): void {
    const right = this.right.root;
    const pos = right.position, rot = right.rotation;
    const load = envelope(p, 0, .21, .45);
    const contact = envelope(p, .20, .47, 1);
    const follow = envelope(p, .43, .62, 1);
    const reach = .10 * wide;
    switch (tool) {
      case 'axe':
        pos.x += .055 * load - (.21 + reach) * contact - .065 * follow;
        pos.y += .115 * load + .055 * contact - .075 * follow;
        pos.z += .04 * load - .24 * contact;
        rot.x += .36 * load - .91 * contact - .23 * follow;
        rot.z += -.21 * load + .48 * contact + .22 * follow;
        break;
      case 'pick': {
        const drop = envelope(p, .26, .47, 1);
        const rebound = envelope(p, .47, .60, .79);
        pos.x -= (.23 + reach) * drop + .045 * load;
        pos.y += .145 * load - .025 * drop + .038 * rebound;
        pos.z -= .23 * drop - .045 * rebound;
        rot.x += .43 * load - 1.02 * drop + .21 * rebound;
        rot.y -= .44 * drop;
        rot.z += .11 * drop;
        break;
      }
      case 'sickle':
        pos.x += .04 * load - (.22 + reach) * contact - .095 * follow;
        pos.y += .035 * load - .045 * contact + .075 * follow;
        pos.z -= .24 * contact - .14 * follow;
        rot.x -= .78 * contact;
        rot.y += .38 * load - .52 * contact;
        rot.z += -.26 * load + .62 * contact + .44 * follow;
        break;
      case 'sword': {
        const sweep = envelope(p, .22, .50, 1);
        pos.x += .045 * load - (.24 + reach) * sweep - .115 * follow;
        pos.y += .065 * load + .115 * sweep - .045 * follow;
        pos.z -= .22 * sweep;
        rot.x += .18 * load - .72 * sweep;
        rot.y -= .39 * load - .25 * sweep;
        rot.z += -.46 * load + .40 * sweep + .65 * follow;
        break;
      }
      case 'bow':
        // The close-range fallback is separate from a ranged release.
        pos.x -= (.15 + reach) * contact;
        pos.z -= .18 * contact;
        rot.z += .32 * contact;
        break;
    }
  }

  private resetFishing(): void {
    this.fishingStage = undefined;
    this.fishingRaise = 0;
    this.fishingSeconds = this.linePull = this.reel = 0;
  }

  private updateFishing(session: FirstPersonHandsFrame['fishing'], dt: number): void {
    if (this.fishingStage !== session?.stage) {
      this.fishingStage = session?.stage;
      this.fishingSeconds = 0;
    }
    this.fishingSeconds += dt;
    this.fishingRaise = THREE.MathUtils.clamp(this.fishingRaise + (session ? 1 : -1) * dt / .16, 0, 1);
    const t = this.fishingSeconds;
    const lift = session?.stage === 'waiting' ? envelope(t, 0, .14, .32) : 0;
    const cast = session?.stage === 'waiting' ? envelope(t, .14, .33, .69) : 0;
    const bite = session?.stage === 'bite' ? envelope(t, 0, .10, .38) : 0;
    const fight = session?.stage === 'fight';
    const smooth = 1 - Math.exp(-14 * dt);
    this.linePull += ((fight ? session.tensionBps / 10000 : 0) - this.linePull) * smooth;
    this.reel += ((fight && session.reeling ? 1 : 0) - this.reel) * smooth;
    const pull = .45 * cast + .22 * bite + .21 * this.linePull;
    const wrist = this.right.root;
    wrist.position.y += .072 * lift - .08 * pull + .045 * this.reel;
    wrist.position.z += .04 * lift - .16 * cast;
    wrist.rotation.x += .31 * lift - pull + .12 * this.reel;
    wrist.rotation.z += .10 * cast + .035 * this.reel * Math.sin(t * 13);
  }

  private selectTool(tool: FirstPersonTool, tier: FirstPersonToolTier): void {
    if (this.selected) this.selected.root.visible = false;
    this.selected = null;
    if (tool === 'hands') return;
    const key = `${tool}:${tier}`;
    let model = this.models.get(key);
    if (!model) {
      model = createFirstPersonTool(tool, tier);
      // Apply the inverse once per cached tool, including the arrow and string.
      model.root.rotateY(-gripTurn[tool]);
      this.right.root.add(model.root);
      this.models.set(key, model);
    }
    model.root.visible = true;
    this.selected = model;
  }

  private updateBow(frame: FirstPersonHandsFrame, p: number, wide: number): void {
    const model = this.selected;
    if (!model?.string || !model.arrow) return;
    const firing = frame.motion === 'ranged';
    const draw = firing && !frame.reducedMotion ? ease(p / .16) * (1 - ease((p - .16) / .08)) : 0;
    const release = firing && !frame.reducedMotion ? envelope(p, .16, .28, .65) : 0;
    const aim = firing && !frame.reducedMotion ? envelope(p, 0, .16, .68) : 0;
    const settle = firing && !frame.reducedMotion ? envelope(p, .27, .40, .65) : 0;
    this.right.root.position.set(.23 + wide * .09 - aim * (.12 + wide * .06),
      -.175 + aim * .115 + release * .018, -.70 - aim * .075 + release * .03);
    this.right.root.rotation.set(.04 + release * .12 - settle * .04, .10, -.15 + aim * .18 - release * .09);
    const string = model.string.geometry.getAttribute('position') as THREE.BufferAttribute;
    string.setZ(1, -.10 + draw * .22);
    string.needsUpdate = true;
    model.string.geometry.computeBoundingSphere();
    model.arrow.position.z = -.10 + draw * .22;
    model.arrow.visible = frame.arrowsAvailable && (!firing || p < .23 || p > .80);
  }

  dispose(): void { releaseArt(this.scene); this.scene.clear(); this.models.clear(); }
}
