import * as THREE from 'three';
import { VisibleGroup } from './visibleGroup';
import { MotionTracker, turnTowards } from './animationMotion';
import { buildCraftedFurniture } from './craftedFurniture';
import { CraftGeometry } from './craftGeometry';
import { buildInteriorCraft, finishInteriorFloor } from './interiorCraft';
import { creatureStride } from './creatureAnimation';
import type { ModelLibrary } from './modelLibrary';
import { QuaterniusArt } from './quaterniusArt';
import {
  townInteriorDefinition,
  isInsideTownShell,
  shellDoorstep,
  townBuildingShell,
  type InteriorDefinition,
  type InteriorNpcActivity,
  type InteriorPropPrefab,
  type TownBuildingShell,
} from '../content/interiors';
import { npcDefinition, type NpcId } from '../content/npcs';
import type { TownBuildingDefinition } from '../content/townBuildings';
import type { Facing } from '../simulation/state';
import { residentPalette } from './characterFinish';
import { createCreatureRig, createPlayerRigSteps, type CreatureRig, type PlayerRig } from './characterRigs';

/** Everything a room needs from the frame: where the player is, and what they are focused on. */
export interface TownRoomFrame {
  /** Player position in tiles (three.js x/z). */
  readonly playerX: number;
  readonly playerZ: number;
  /** Hotspot id under the context action in this building, if any. */
  readonly focusedHotspotId: string | null;
  readonly timeMs: number;
  readonly reducedMotion: boolean;
  /** Eye-level view: keepers' name plates would fill the screen, so they hide. */
  readonly firstPerson: boolean;
  readonly hostileNpcIds?: readonly NpcId[];
}

export interface TownRoomSnapshot {
  readonly buildingId: string;
  readonly areaKey: string;
  readonly visible: boolean;
  readonly playerInside: boolean;
  readonly propPrefabs: readonly InteriorPropPrefab[];
  readonly npcIds: readonly NpcId[];
  readonly ghostNpcIds: readonly NpcId[];
}

interface NpcVisual {
  readonly ghost: boolean;
  readonly npcId: NpcId;
  readonly activity: InteriorNpcActivity;
  readonly rig: PlayerRig;
  readonly label: THREE.Sprite;
  readonly baseRotation: number;
}

interface AnimatedObject {
  readonly object: THREE.Object3D;
  readonly kind: 'float' | 'rune' | 'flame' | 'banner';
  readonly baseY: number;
  readonly phase: number;
}

interface CreatureVisual {
  readonly rig: CreatureRig;
  readonly phase: number;
  readonly baseX: number;
  readonly baseZ: number;
}

/** Furniture is only animated and drawn while the player is near enough to see it. */
const ROOM_VISIBLE_RADIUS = 13;
/** Overhead, a room shows through its open door within this many tiles of the doorstep. */
const ROOM_DOORWAY_VIEW_RADIUS = 3.5;

/**
 * The furnished room inside one walk-in town building, built in the world at
 * the building's footprint. It owns no lights — the renderer keeps a single
 * room light that it moves to whichever building the player is in — so adding
 * rooms never changes the scene's light count or recompiles a shader.
 */
export class TownRoom {
  readonly root = new VisibleGroup();
  readonly shell: TownBuildingShell;
  readonly interior: InteriorDefinition | null;
  private readonly art: QuaterniusArt;
  private readonly npcVisuals: NpcVisual[] = [];
  private readonly patrons: PlayerRig[] = [];
  private readonly creatures: CreatureVisual[] = [];
  private readonly animatedObjects: AnimatedObject[] = [];
  private embers: { points: THREE.Points; bases: THREE.Vector3[]; rise: number } | null = null;
  private readonly motionTracker = new MotionTracker();
  private playerInside = false;
  private lastPoseTime=0;
  /** Whether furniture currently casts sun shadows; null until first applied. */
  private furnitureShadows: boolean | null = null;
  private shadowRefreshCountdown = 0;
  /**
   * The room's build. Run to completion in the constructor unless
   * `deferBuild` is set; then the caller steps it, a few props at a time, so
   * a world built ahead spreads the room over frames.
   */
  readonly construction: Generator<void, void>;

  constructor(models: ModelLibrary, readonly building: TownBuildingDefinition, readonly ruined: boolean, deferBuild = false, interiorOverride?: InteriorDefinition | null) {
    this.shell = townBuildingShell(building);
    this.interior = interiorOverride === undefined ? ruined ? null : townInteriorDefinition(building) : interiorOverride;
    this.root.name = `town-room:${building.id}`;
    this.root.position.set(building.footprint.tileX, 0, building.footprint.tileY);
    this.art = new QuaterniusArt(models, this.root);
    this.construction = this.build();
    if (!deferBuild) while (!this.construction.next().done) { /* build now */ }
  }

  /** Whether a three.js x/z point (tiles) is between this building's walls. */
  contains(x: number, z: number): boolean {
    return isInsideTownShell(this.shell, x - this.building.footprint.tileX, z - this.building.footprint.tileY);
  }

  get centre(): { x: number; z: number } {
    return {
      x: this.building.footprint.tileX + this.building.footprint.tilesWide / 2,
      z: this.building.footprint.tileY + this.building.footprint.tilesHigh / 2,
    };
  }

  update(frame: TownRoomFrame): void {
    const centre = this.centre;
    const localX = frame.playerX - this.building.footprint.tileX;
    const localZ = frame.playerZ - this.building.footprint.tileY;
    this.playerInside = this.contains(frame.playerX, frame.playerZ);
    const near = Math.hypot(frame.playerX - centre.x, frame.playerZ - centre.z) < ROOM_VISIBLE_RADIUS;
    // Overhead, a room is hidden under its roof unless the player is in it
    // (the roof is cut away) or at its open door. Eye level sees in through
    // doorways and windows from anywhere nearby. The open-air arena always shows.
    const doorway = shellDoorstep(this.shell);
    const atDoor = Math.hypot(localX - doorway.x, localZ - doorway.y) < ROOM_DOORWAY_VIEW_RADIUS;
    const visible = near && (this.playerInside || frame.firstPerson || atDoor || this.shell.kind === 'ring');
    this.root.visible = visible;
    if (!visible) return;
    this.syncFurnitureShadows(this.shell.kind === 'ring' || (this.playerInside && !frame.firstPerson));
    const { timeMs, reducedMotion } = frame;
    const focused = this.interior?.hotspots.find((hotspot) => hotspot.id === frame.focusedHotspotId) ?? null;

    const deltaSeconds=Math.min(.1,Math.max(0,(timeMs-this.lastPoseTime)/1000));
    this.lastPoseTime=timeMs;
    for (const visual of this.npcVisuals) {
      const hostile = frame.hostileNpcIds?.includes(visual.npcId) ?? false;
      const acknowledged = focused?.kind === 'service' && focused.npcId === visual.npcId;
      const activeWork = timeMs % 3_800 < 2_450;
      const motion = activeWork
        ? visual.activity === 'arcane-study' ? 'cast'
          : ['hammering', 'armour-drill', 'coaching'].includes(visual.activity) ? 'gather' : 'idle'
        : 'idle';
      const defense = Math.hypot(localX - visual.rig.root.position.x, localZ - visual.rig.root.position.z) <= 2.5 ? 'melee' : 'throw';
      const local=visual.rig.root.userData.townPortrait;
      const phase=local ? visual.rig.root.position.x*431+visual.rig.root.position.z*617 : 0;
      const dx=localX-visual.rig.root.position.x, dz=localZ-visual.rig.root.position.z;
      const angle=Math.atan2(dx,dz)-visual.rig.root.rotation.y;
      const glance=Math.sin(angle)*.44*(1-THREE.MathUtils.smoothstep(Math.hypot(dx,dz),1.6,4));
      visual.rig.animate(timeMs+phase, hostile && this.playerInside ? defense : acknowledged ? 'idle' : motion,
        reducedMotion,local?{deltaSeconds,glance}:undefined);
      if (visual.ghost) visual.rig.root.position.y = reducedMotion ? .12 : .12 + Math.sin(timeMs * .0011) * .06;
      const desired = acknowledged || hostile
        ? Math.atan2(localX - visual.rig.root.position.x, localZ - visual.rig.root.position.z)
        : visual.baseRotation;
      visual.rig.root.rotation.y = reducedMotion ? desired : turnTowards(visual.rig.root.rotation.y, desired, local?deltaSeconds:1/30);
      // Names are read from inside the room; through a wall they would float
      // over the roof of a building nobody is looking into.
      visual.label.visible = !frame.firstPerson && (this.playerInside || this.shell.kind === 'ring');
    }
    this.patrons.forEach((rig, index) => rig.animate(timeMs + index * 830, 'idle', reducedMotion));
    for (const creature of this.creatures) {
      const walking = !reducedMotion && Math.sin(timeMs * 0.0012 + creature.phase) > 0.7;
      const oldX = creature.rig.root.position.x;
      const oldZ = creature.rig.root.position.z;
      if (walking) {
        creature.rig.root.position.x = creature.baseX + Math.sin(timeMs * 0.00055 + creature.phase) * 0.25;
        creature.rig.root.position.z = creature.baseZ + Math.cos(timeMs * 0.00045 + creature.phase) * 0.2;
      }
      const dx = creature.rig.root.position.x - oldX;
      const dz = creature.rig.root.position.z - oldZ;
      const heading = Math.hypot(dx, dz) > 0.001 ? Math.atan2(-dx, -dz) : creature.rig.root.rotation.y;
      const motion = this.motionTracker.sample(creature.rig.root, timeMs, creature.rig.root.position.x,
        creature.rig.root.position.z, heading, creatureStride(creature.rig.speciesId, this.motionTracker.speed(creature.rig.root)));
      creature.rig.root.rotation.y = reducedMotion ? heading : turnTowards(creature.rig.root.rotation.y, heading, motion.deltaSeconds ?? 1 / 60);
      creature.rig.animate(timeMs + creature.phase, (motion.speed ?? 0) > 0.04 ? 'walk' : 'idle', reducedMotion, motion);
    }
    if (!reducedMotion) {
      for (const animated of this.animatedObjects) {
        const phase = timeMs * 0.001 + animated.phase;
        if (animated.kind === 'float') {
          animated.object.position.y = animated.baseY + Math.sin(phase * 1.8) * 0.12;
          animated.object.rotation.y += 0.006;
        } else if (animated.kind === 'rune') {
          animated.object.rotation.y += 0.004;
          animated.object.scale.setScalar(1 + Math.sin(phase * 2.2) * 0.04);
        } else if (animated.kind === 'flame') {
          animated.object.scale.y = 0.9 + Math.sin(phase * 7) * 0.18;
        } else animated.object.rotation.z = Math.sin(phase * 1.3) * 0.035;
      }
    }
    if (this.embers) {
      this.embers.points.visible = !reducedMotion;
      if (!reducedMotion) {
        const attribute = this.embers.points.geometry.getAttribute('position') as THREE.BufferAttribute;
        this.embers.bases.forEach((base, index) => {
          const phase = (timeMs * 0.00022 * this.embers!.rise + index / this.embers!.bases.length) % 1;
          attribute.setXYZ(index,
            base.x + Math.sin(index * 19 + phase * Math.PI * 2) * 0.22,
            base.y + phase * this.embers!.rise,
            base.z + Math.cos(index * 13 + phase * Math.PI * 2) * 0.18);
        });
        attribute.needsUpdate = true;
      }
    }
  }

  get isPlayerInside(): boolean { return this.playerInside; }

  /**
   * Under an intact roof the furniture's sun shadows fall inside the roof's
   * own shadow and cannot be seen, yet each caster still costs a shadow-pass
   * draw. They cast only while the room is open to the sky: the open-air
   * arena, or overhead with the player inside and the roof cut away. Re-applied
   * every second as well, so furniture whose model loads later is caught.
   */
  private syncFurnitureShadows(open: boolean): void {
    this.shadowRefreshCountdown -= 1;
    if (open === this.furnitureShadows && this.shadowRefreshCountdown > 0) return;
    this.furnitureShadows = open;
    this.shadowRefreshCountdown = 60;
    this.root.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      if (child.userData.roomCastsShadow === undefined) child.userData.roomCastsShadow = child.castShadow;
      child.castShadow = open && child.userData.roomCastsShadow === true;
    });
  }

  /** The keeper's head, for the renderer's single room light. */
  lightAnchor(): THREE.Vector3 {
    const spawn = this.interior?.npcSpawns[0];
    const x = spawn ? spawn.x : this.building.footprint.tilesWide / 2;
    const z = spawn ? spawn.y : this.building.footprint.tilesHigh / 2;
    return new THREE.Vector3(this.building.footprint.tileX + x, this.shell.kind === 'ring' ? 3 : 1.95,
      this.building.footprint.tileY + z);
  }

  snapshot(): TownRoomSnapshot {
    return {
      buildingId: this.building.id,
      areaKey: this.building.areaKey,
      visible: this.root.visible,
      playerInside: this.playerInside,
      propPrefabs: this.interior?.props.map((prop) => prop.prefab) ?? [],
      npcIds: this.npcVisuals.filter(visual => !visual.ghost).map((visual) => visual.npcId),
      ghostNpcIds: this.npcVisuals.filter(visual => visual.ghost).map((visual) => visual.npcId),
    };
  }

  /** Stop late-arriving models from attaching; the renderer disposes the meshes with worldRoot. */
  retire(): void { this.art.retire(); }

  private *build(): Generator<void, void> {
    const theme = this.building.interiorTheme;
    const floorColor = colorOf(theme.surface, theme.exteriorWall);
    const accentColor = colorOf(theme.accent, theme.exteriorAccent);
    const glowColor = colorOf(theme.glow, this.interior?.ambience.keyLightColor ?? theme.exteriorAccent);

    if (this.shell.kind === 'room') {
      const width = this.shell.right - this.shell.left;
      const depth = this.shell.bottom - this.shell.top;
      const floor = new THREE.Mesh(
        new THREE.PlaneGeometry(width, depth),
        new THREE.MeshStandardMaterial({ color: this.ruined ? 0x4b4640 : floorColor, roughness: 0.95 }),
      );
      floor.name = `room-floor:${this.building.id}`;
      floor.rotation.x = -Math.PI / 2;
      floor.position.set((this.shell.left + this.shell.right) / 2, 0.03, (this.shell.top + this.shell.bottom) / 2);
      floor.receiveShadow = true;
      const uv = floor.geometry.getAttribute('uv');
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * width / 2, uv.getY(i) * depth / 2);
      const timberRoom = ['tavern', 'farm', 'market'].includes(this.building.id);
      void this.art.surface(floor, timberRoom ? 'entrance.deck' : 'entrance.paving', timberRoom ? .7 : .55)
        .then(()=>{if(!this.ruined)finishInteriorFloor(floor,this.building);});
      this.root.add(floor);
      if (!this.ruined && ['tavern', 'church', 'magic-shop'].includes(this.building.id)) {
        this.addRug(width, depth, this.building.id === 'tavern' ? 0x744e43 : this.building.id === 'church' ? 0x4a6473 : 0x65516f);
      }
    }
    yield;
    buildInteriorCraft(this.root, this.building, this.ruined);
    if (!this.interior) return;
    if (this.interior.elementalSigils) this.addElementalSigils();
    yield;

    // Furnishings share their room's visibility and shadows. Moving pieces
    // keep their own transforms. Open training rings retain per-prop culling.
    const furniture = this.shell.kind === 'room' ? new CraftGeometry() : undefined;
    let props = 0;
    for (const prop of this.interior.props) {
      if (++props % 4 === 0) yield;
      const propRoot = new THREE.Group();
      propRoot.name = `interior-prop:${prop.prefab}:${prop.id}`;
      propRoot.position.set(prop.x, this.shell.kind === 'room' ? 0.03 : 0.1, prop.y);
      propRoot.rotation.y = THREE.MathUtils.degToRad(prop.rotationDegrees);
      // Scale fits furniture to the room's floor plan; a smaller table is not a lower one.
      propRoot.scale.set(prop.scale ?? 1, 1, prop.scale ?? 1);
      this.animatedObjects.push(...buildCraftedFurniture(propRoot, prop.prefab, { accent: accentColor, glow: glowColor },
        prop.prefab !== 'forge' || this.interior.ambience.effects.includes('forge-sparks'), furniture));
      if (propRoot.children.length) this.root.add(propRoot);
      if (prop.prefab === 'animal-pen' && this.interior.ambience.effects.includes('animal-idles')) {
        const rig = createCreatureRig('tuftle');
        rig.root.scale.setScalar(0.62);
        rig.root.position.set(prop.x, 0.03, prop.y);
        this.root.add(rig.root);
        this.creatures.push({ rig, phase: prop.x, baseX: prop.x, baseZ: prop.y });
      }
    }
    furniture?.finish(this.root, 'room-furniture');
    for (const spawn of this.interior.npcSpawns) {
      yield;
      yield* this.addNpc(spawn.npcId, spawn.activity, spawn.x, spawn.y, spawn.facing, spawn.ghost);
    }
    yield;
    for (const [index, patron] of this.interior.patrons.entries()) {
      const rig = yield* createPlayerRigSteps({ townPortrait:true, cloth: index % 2 ? 0x54796d : 0x805346, leather: 0x3f3128, skin: 0xb9825e, boot: 0x241c18, cloak: 0x3d4c42 }, 'compact');
      rig.root.name = `interior-patron:${index}`;
      rig.root.position.set(patron.x, 0.06, patron.y);
      rig.root.rotation.y = facingRotation(patron.facing);
      rig.root.scale.multiplyScalar(0.88);
      this.root.add(rig.root);
      this.patrons.push(rig);
    }
    yield;
    this.addEmbers(glowColor);
    // Character rigs carry a held staff's glow light. Rooms own no lights: one
    // that appeared as the player walked near would change the scene's light
    // count and recompile every lit material.
    const lights: THREE.Light[] = [];
    this.root.traverse((child) => { if (child instanceof THREE.Light) lights.push(child); });
    for (const light of lights) light.removeFromParent();
  }

  private addElementalSigils(): void {
    const colors = [0x85b574, 0xfc925d, 0x72c4e4, 0xcbb2fa];
    const sigils = new THREE.InstancedMesh(new THREE.BoxGeometry(.34, .34, .08), new THREE.MeshBasicMaterial(), colors.length);
    sigils.name = 'elemental-sigils';
    const plaque = new THREE.Object3D();
    plaque.rotation.z = Math.PI / 4;
    colors.forEach((color, index) => {
      plaque.position.set(2.42 + index * .72, 1.95, .38);
      plaque.updateMatrix();
      sigils.setMatrixAt(index, plaque.matrix);
      sigils.setColorAt(index, new THREE.Color(color));
    });
    this.root.add(sigils);
  }

  private addRug(width: number, depth: number, color: number): void {
    const pixels = new Uint8Array(64 * 64 * 4);
    for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
      const edge = Math.min(x, y, 63 - x, 63 - y);
      const decorative = edge < 2 || (edge > 4 && edge < 7) || ((Math.abs(x - 32) + Math.abs(y - 32) < 9) && ((x + y) % 4 < 2));
      const hex = decorative ? 0xc6aa70 : color;
      const offset = (y * 64 + x) * 4;
      const weave = (x + y) % 2 ? .94 : 1;
      pixels[offset] = ((hex >> 16) & 255) * weave;
      pixels[offset + 1] = ((hex >> 8) & 255) * weave;
      pixels[offset + 2] = (hex & 255) * weave;
      pixels[offset + 3] = 255;
    }
    const texture = new THREE.DataTexture(pixels, 64, 64);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.needsUpdate = true;
    const rug = new THREE.Mesh(new THREE.PlaneGeometry(width * .42, depth * .3),
      new THREE.MeshStandardMaterial({ map: texture, roughness: 1 }));
    rug.name = 'interior.woven-rug';
    rug.rotation.x = -Math.PI / 2;
    rug.position.set((this.shell.left + this.shell.right) / 2, .04, this.shell.top + depth * .62);
    rug.receiveShadow = true;
    this.root.add(rug);
  }

  /** One point cloud per room: a single draw call however many sparks it carries. */
  private addEmbers(glowColor: number): void {
    const interior = this.interior;
    if (!interior) return;
    const effects = new Set(interior.ambience.effects);
    const fiery = effects.has('forge-sparks') || effects.has('hearth-embers');
    const arcane = effects.has('rune-drift') || effects.has('floating-pages');
    if (!fiery && !arcane) return;
    const source = interior.props.find((prop) => fiery
      ? prop.prefab === 'forge' || prop.prefab === 'hearth'
      : prop.prefab === 'rune-circle');
    if (!source) return;
    const count = 12;
    const bases = Array.from({ length: count }, (_, index) => new THREE.Vector3(
      source.x + Math.sin(index * 2.4) * (arcane ? 0.7 : 0.3),
      fiery ? 0.95 : 0.2,
      source.y + Math.cos(index * 2.4) * (arcane ? 0.7 : 0.25),
    ));
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(bases.flatMap((base) => [base.x, base.y, base.z]), 3));
    const points = new THREE.Points(geometry, new THREE.PointsMaterial({
      color: fiery ? 0xffa24a : glowColor, size: fiery ? 0.07 : 0.06, transparent: true, opacity: 0.8,
      depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    points.name = 'interior-embers';
    points.frustumCulled = false;
    this.root.add(points);
    this.embers = { points, bases, rise: fiery ? 1.5 : 2.2 };
  }

  private *addNpc(npcId: NpcId, activity: InteriorNpcActivity, x: number, z: number, facing: Facing, ghost = false) {
    const npc = npcDefinition(npcId);
    const rig = yield* createPlayerRigSteps({...residentPalette(npc),townPortrait:true});
    rig.root.name = `interior-${ghost ? 'ghost' : 'npc'}:${npcId}`;
    rig.root.position.set(x, 0.06, z);
    const rotation = facingRotation(facing);
    rig.root.rotation.y = rotation;
    if (activity === 'hammering') rig.setGatherTool('pickaxe');
    else if (activity === 'armour-drill' || activity === 'coaching') rig.setGatherTool('axe');
    else if (activity === 'arcane-study') rig.setGatherTool('staff');
    else rig.setGatherTool('hands');
    if (ghost) {
      const material = new THREE.MeshStandardMaterial({ color: 0x96cfda, emissive: 0x28617a, emissiveIntensity: .6,
        vertexColors: true, roughness: 1, transparent: true, opacity: .48, depthWrite: false });
      rig.root.traverse(child => {
        if (child instanceof THREE.Mesh) { child.material = material; child.castShadow = false; child.receiveShadow = false; }
      });
      const mist = new THREE.Mesh(new THREE.RingGeometry(.2, .62, 24), new THREE.MeshBasicMaterial({ color: 0x8fbcc7, transparent: true, opacity: .16, depthWrite: false, side: THREE.DoubleSide }));
      mist.rotation.x = -Math.PI / 2; mist.position.set(x, .05, z); this.root.add(mist);
    }
    this.root.add(rig.root);
    const label = createNameLabel(ghost ? `${npc.name}’s ghost` : npc.name, ghost ? '#244653' : npc.appearance.primaryColor, ghost ? '#b4e6ed' : npc.appearance.accentColor);
    label.position.set(x, 2.05, z);
    label.visible = false;
    this.root.add(label);
    this.npcVisuals.push({ npcId, activity, rig, label, baseRotation: rotation, ghost });
  }


}

function createNameLabel(text: string, background = '#30150b', foreground = '#ffe2b4'): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 80;
  const context = canvas.getContext('2d');
  if (context) {
    context.fillStyle = '#183329';
    context.beginPath();
    context.roundRect(8, 8, 368, 64, 14);
    context.fill();
    context.strokeStyle = foreground;
    context.lineWidth = 2;
    context.stroke();
    context.fillStyle = background;
    context.fillRect(23, 25, 4, 30);
    context.fillStyle = '#f2e4c4';
    context.font = '400 30px Georgia, serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(text, 192, 41);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false }));
  sprite.scale.set(1.6, 0.33, 1);
  sprite.renderOrder = 12;
  sprite.name = 'interior-npc-label';
  return sprite;
}

function colorOf(value: string, fallback: number): number {
  const match = /^#([0-9a-f]{6})$/i.exec(value);
  return match ? Number.parseInt(match[1]!, 16) : fallback;
}

function facingRotation(facing: Facing): number {
  switch (facing) {
    case 'up': return Math.PI;
    case 'down': return 0;
    case 'left': return -Math.PI / 2;
    case 'right': return Math.PI / 2;
  }
}
