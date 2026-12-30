import { afterEach, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createInitialState, type ToolDefinitionId } from '../../src/simulation/state';
import { FirstPersonHands, firstPersonHandsFrame, type FirstPersonHandsFrame } from '../../src/three/firstPersonHands';
import type { ThreePresentationState } from '../../src/three/presentationState';
import { HeldFinish } from '../../src/three/firstPersonFinishes';

const rigs: FirstPersonHands[] = [];
const rig = (): FirstPersonHands => { const model = new FirstPersonHands(); rigs.push(model); return model; };
afterEach(() => { rigs.splice(0).forEach(model => model.dispose()); });
const frame = (overrides: Partial<FirstPersonHandsFrame> = {}): FirstPersonHandsFrame => ({
  tool: 'axe', tier: 'iron', motion: 'idle', progress: 0, resourceKind: null, arrowsAvailable: true,
  reducedMotion: false, ...overrides,
});
const presentation = (overrides: Partial<ThreePresentationState> = {}): ThreePresentationState => ({
  placement: null, selection: null, target: null, gathering: false, prefersReducedMotion: false, ...overrides,
});
function equip(definitionId: ToolDefinitionId) {
  const state = createInitialState(42);
  state.tools = [{ instanceId: 'held', definitionId, durability: 100, maxDurability: 100, powerRank: 0, speedRank: 0, durabilityRank: 0 }];
  state.equippedToolId = 'held';
  return state;
}
const pose = (root: THREE.Object3D): number[] => [...root.position.toArray(), ...root.quaternion.toArray()];

describe('first-person hands and equipped tools', () => {
  const still = { deltaSeconds: 1 / 60, speed: 0, phase: 0, yaw: 0, airborne: false, sprinting: false };

  it('matches inventory wear thresholds and restores a repaired finish without losing ranks', () => {
    const state = equip('iron-axe');
    const item = state.tools[0]!;
    Object.assign(item, { maxDurability: 200, powerRank: 4, speedRank: 2, durabilityRank: 1 });
    const finish = new HeldFinish('axe');
    for (const [remaining, wear] of [[101, 0], [100, .48], [51, .48], [50, 1], [1, 1], [200, 0]] as const) {
      item.durability = remaining;
      const view = firstPersonHandsFrame(state, presentation());
      finish.update(view.condition, 0);
      expect(finish.condition.toArray()).toEqual([wear, 1, .5, .25]);
    }
  });

  it('resets all finish channels when switching between two items of the same tier', () => {
    const model = rig();
    const state = equip('iron-sword');
    const first = state.tools[0]!;
    first.durability = 10;
    first.speedRank = 3;
    state.tools.push({ ...first, instanceId: 'spare', durability: 100, speedRank: 0 });
    model.update(firstPersonHandsFrame(state, presentation()));
    const mesh = model.root.getObjectByName('first-person.sword-surface') as THREE.Mesh;
    const material = mesh.material as THREE.MeshStandardMaterial;
    const shader = { vertexShader: '', fragmentShader: '', uniforms: {} } as Parameters<typeof material.onBeforeCompile>[0];
    material.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
    const condition = shader.uniforms.uCondition!.value as THREE.Vector4;
    expect(condition.toArray()).toEqual([1, 0, .75, 0]);
    state.equippedToolId = 'spare';
    model.update(firstPersonHandsFrame(state, presentation()));
    expect(condition.toArray()).toEqual([0, 0, 0, 0]);
    expect(mesh.parent!.visible).toBe(true);
  });

  it('keeps the staff crystal lit but steady under reduced motion', () => {
    const model = rig();
    model.update(frame({ tool: 'staff' }), still);
    const mesh = model.root.getObjectByName('first-person.staff-surface') as THREE.Mesh;
    const material = mesh.material as THREE.MeshStandardMaterial;
    const shader = { vertexShader: '', fragmentShader: '', uniforms: {} } as Parameters<typeof material.onBeforeCompile>[0];
    material.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
    const crystal = shader.uniforms.uCrystal!.value as THREE.Vector2;
    const start = crystal.y;
    model.update(frame({ tool: 'staff' }), still);
    expect(crystal.y).toBeGreaterThan(start);
    for (let i = 0; i < 10; i++) {
      model.update(frame({ tool: 'staff', reducedMotion: true }), still);
      expect(crystal.y).toBe(.26);
    }
  });

  it('matches casting light to the spell and clears it on recovery or reduced motion', () => {
    const model = rig();
    const cast = frame({ tool: 'staff', motion: 'magic', progress: .47, castColor: 0xff7518 });
    const palm = model.left.open.material as THREE.MeshStandardMaterial;
    const cuff = model.left.sleeve.material as THREE.MeshStandardMaterial;
    model.update(cast);
    expect(palm.emissive.getHex()).toBe(cast.castColor);
    expect(palm.emissiveIntensity).toBeGreaterThan(cuff.emissiveIntensity);
    expect(cuff.emissiveIntensity).toBeGreaterThan(0);
    model.update({ ...cast, reducedMotion: true });
    expect(palm.emissiveIntensity).toBe(0);
    model.update(cast);
    model.update(frame());
    expect(palm.emissiveIntensity).toBe(0);
    expect(cuff.emissiveIntensity).toBe(0);
  });

  it('uses the room light on entry and restores the outdoor light on exit', () => {
    const model = rig();
    const sun = new THREE.DirectionalLight(0xfffdda, 3);
    const sky = new THREE.HemisphereLight(0xdceeff, 0x455533, 2);
    const room = new THREE.PointLight(0xff8a3d, 3.24);
    room.position.set(2, 3, 1);
    const camera = new THREE.PerspectiveCamera();
    camera.rotation.set(.35, 1.2, 0);
    const key = model.scene.children.find(c => c instanceof THREE.DirectionalLight) as THREE.DirectionalLight;
    const ambient = model.scene.children.find(c => c instanceof THREE.HemisphereLight) as THREE.HemisphereLight;
    model.lightFrom(sky, sun, camera, room);
    expect(key.color.getHex()).toBe(room.color.getHex());
    expect(ambient.intensity).toBeLessThan(sky.intensity);
    expect(key.position.clone().applyQuaternion(camera.quaternion).distanceTo(room.position.clone().normalize())).toBeLessThan(1e-6);
    room.intensity = 0;
    model.lightFrom(sky, sun, camera, room);
    expect(key.color.getHex()).toBe(sun.color.getHex());
    expect(ambient.color.getHex()).toBe(sky.color.getHex());
    expect(ambient.intensity).toBe(sky.intensity);
  });

  it('keeps surface finishes on whole triangles in one merged tool mesh', () => {
    const model = rig();
    for (const tool of ['axe', 'pick', 'sickle', 'sword', 'rod', 'staff', 'bow'] as const) {
      model.update(frame({ tool }));
      const group = model.root.getObjectByName(`first-person.tool-${tool}`)!;
      const mesh = group.children[0] as THREE.Mesh;
      const ids = mesh.geometry.getAttribute('toolFinish');
      expect(mesh.geometry.groups).toHaveLength(0);
      expect(ids.count).toEqual(mesh.geometry.getAttribute('position').count);
      expect(new Set(ids.array).size).toBeGreaterThanOrEqual(3);
      expect(ids.array.every((id, i) => id === ids.array[i - i % 3])).toBe(true);
    }
  });

  it.each([[1280,720],[390,844]])('lowers the held item between actions at %i by %i', (width,height) => {
    const model = rig();
    model.resize(width,height);
    for (const tool of ['axe','pick','sickle','sword','staff','bow'] as const) {
      const motion = tool === 'bow' ? 'ranged' : tool === 'sword' ? 'melee' : 'gather';
      model.update(frame({tool}));
      const idle = model.right.root.position.y;
      const sample = (progress:number) => {
        model.update(frame({tool,motion,progress}));
        return model.right.root.position.y;
      };
      expect(sample(0)).toBeCloseTo(idle);
      const lifting = sample(.08);
      expect(lifting).toBeGreaterThan(idle);
      expect(sample(.2)).toBeGreaterThan(lifting);
      expect(sample(1)).toBeCloseTo(idle);
    }
  });

  it('gives each gathering tool its own follow-through and returns to the resting pose', () => {
    const model = rig();
    const paths = new Set<string>();
    for (const tool of ['axe', 'pick', 'sickle', 'sword'] as const) {
      model.update(frame({ tool }));
      const rest = pose(model.right.root);
      const path = [];
      for (const progress of [.2, .47, .62, 1]) {
        model.update(frame({ tool, motion: 'gather', progress }));
        path.push(model.right.root.position.toArray().map((v, i) => (v - rest[i]!).toFixed(4)));
      }
      paths.add(JSON.stringify(path));
      expect(pose(model.right.root)).toEqual(rest);
      expect(pose(model.right.sleeve)).toEqual([0, 0, 0, 0, 0, 0, 1]);
    }
    expect(paths.size).toBe(4);
  });

  it.each(['melee', 'gather'] as const)('alternates one fist per unarmed %s action', motion => {
    const model = rig();
    const idle = frame({ tool: 'hands' });
    model.update(idle);
    expect([model.left.root.visible, model.right.root.visible]).toEqual([false, false]);
    for (const swingId of [1, 2, 3]) {
      const left = swingId === 2;
      for (const progress of [.1, .47, .65]) {
        model.update({ ...idle, motion, progress, swingId });
        expect([model.left.root.visible, model.right.root.visible]).toEqual([left, !left]);
        const fist = left ? model.left : model.right;
        expect(fist.fist.visible).toBe(true);
        expect(fist.grip.visible).toBe(false);
        if (progress === .47) expect(fist.root.position.z).toBeLessThan(-.9);
      }
      if (left) model.update(idle);
    }
  });

  it.each(['hands', 'axe', 'pick', 'sickle', 'sword', 'bow', 'rod', 'staff'] as const)('casts with the left hand while preserving %s', tool => {
    const model = rig();
    model.update(frame({ tool }));
    expect(model.left.root.visible).toBe(false);
    const rest = [pose(model.right.root), pose(model.right.sleeve)];
    model.update(frame({ tool, motion: 'magic', progress: .47 }));
    expect(model.left.root.visible && model.left.open.visible).toBe(true);
    expect(model.left.root.position.z).toBeLessThan(-.9);
    expect(model.right.root.visible).toBe(tool !== 'hands');
    expect([pose(model.right.root), pose(model.right.sleeve)]).toEqual(rest);
    model.update(frame({ tool }));
    expect(model.left.root.visible).toBe(false);
  });

  it('keeps the pick in the right hand and the sleeve attached throughout the action', () => {
    const model = rig();
    for (const progress of [0, .21, .47, .60, .82, 1]) {
      model.update(frame({ tool: 'pick', motion: 'gather', progress }));
      expect(model.left.root.visible).toBe(false);
      const arm = model.right;
      const pivot = new THREE.Vector3(0, -.083, .017);
      expect(arm.root.localToWorld(pivot.clone()).distanceTo(arm.sleeve.localToWorld(pivot))).toBeLessThan(1e-6);
    }
  });

  it('responds to a cast, bite, tension and reeling, with a stable reduced-motion pose', () => {
    const model = rig();
    const rod = frame({ tool: 'rod' });
    model.update(rod, still);
    const rest = pose(model.right.root);
    const sample = (stage: 'waiting' | 'bite' | 'fight', tensionBps = 0, reeling = false, reducedMotion = false) => {
      for (let i = 0; i < 6; i++) {
        model.update({ ...rod, fishing: { stage, tensionBps, reeling }, reducedMotion }, still);
      }
      return model.right.root.position.y;
    };
    const cast = sample('waiting');
    const bite = sample('bite');
    expect(cast).toBeGreaterThan(rest[1]!);
    expect(bite).toBeLessThan(cast);
    const slack = sample('fight');
    const taut = sample('fight', 9000);
    expect(bite).toBeLessThan(slack);
    expect(slack).toBeGreaterThan(rest[1]!);
    expect(taut).toBeLessThan(slack);
    expect(sample('fight', 9000, true)).toBeGreaterThan(taut);
    for (let i=0; i<60; i++) model.update(rod, still);
    expect(model.right.root.position.y).toBeCloseTo(rest[1]!, 5);
    sample('fight', 9000, true, true);
    expect(pose(model.right.root)).toEqual(rest);
  });

  it('breathes, follows stride and lowers for a sprint without moving the camera', () => {
    const model = rig();
    model.resize(1280, 720);
    const camera = pose(model.camera), rest = model.root.position.y;
    for (let i = 0; i < 60; i++) model.update(frame(), still);
    expect(model.root.position.y - rest).toBeCloseTo(.0024, 4);
    const walking = { ...still, speed: 4, phase: .25 };
    for (let i = 0; i < 30; i++) model.update(frame(), walking);
    expect(model.root.position.x).toBeGreaterThan(0);
    model.update(frame(), { ...walking, phase: .75 });
    expect(model.root.position.x).toBeLessThan(0);
    for (let i = 0; i < 30; i++) model.update(frame(), { ...walking, sprinting: true });
    expect(model.root.position.y).toBeLessThan(rest - .025);
    for (let i = 0; i < 30; i++) model.update(frame(), { ...still, airborne: true });
    expect(model.root.position.y).toBeGreaterThan(rest);
    model.update(frame(), still);
    expect(model.root.position.y).toBeLessThan(rest);
    expect(pose(model.camera)).toEqual(camera);
  });

  it('wraps look lag at the yaw boundary and resets it on leaving first person', () => {
    const model = rig();
    model.update(frame(), { ...still, yaw: Math.PI - .01 });
    model.update(frame(), { ...still, yaw: -Math.PI + .01 });
    expect(model.root.position.x).toBeCloseTo(.00084, 5);
    model.setVisible(false);
    model.setVisible(true);
    model.update(frame(), still);
    expect(model.root.position.x).toBe(0);
  });

  it('lowers the old item, raises the latest selection and yields immediately to actions', () => {
    const model = rig();
    model.resize(390, 844);
    const rest = model.root.position.y;
    const step = { ...still, deltaSeconds: .05 };
    model.update(frame(), step);
    model.update(frame({ tool: 'bow' }), step);
    expect(model.root.userData.tool).toBe('axe');
    expect(model.root.position.y).toBeLessThan(rest - .1);
    for (let i = 0; i < 6; i++) model.update(frame({ tool: 'pick' }), step);
    expect(model.root.userData.tool).toBe('pick');
    expect(model.root.position.y).toBeCloseTo(rest, 2);
    model.update(frame({ tool: 'hands' }), step);
    model.update(frame({ tool: 'sword', motion: 'melee', progress: .4 }), step);
    expect(model.root.userData.tool).toBe('sword');
    expect(model.root.position.y).toBe(rest);
  });

  it('cancels all foreground offsets and equips immediately under reduced motion', () => {
    const model = rig();
    model.resize(390, 844);
    const rest = pose(model.root);
    model.update(frame(), still);
    model.update(frame({ tier: 'stone' }), still);
    expect(pose(model.root)).not.toEqual(rest);
    model.update(frame({ tool: 'bow', reducedMotion: true }), { ...still, yaw: 1, speed: 6, sprinting: true });
    expect(pose(model.root)).toEqual(rest);
    expect(model.root.userData.tool).toBe('bow');
  });

  it('keeps the bare palm, webs and digits on one closed surface on both arms', () => {
    const model = rig();
    for (const arm of [model.left, model.right]) for (const mesh of [arm.open, arm.grip, arm.fist]) {
      const p = mesh.geometry.getAttribute('position');
      const vertices = new Map<string, number>();
      const edges = new Set<string>();
      const ids = Array.from({length: p.count}, (_, i) => {
        const key = [p.getX(i), p.getY(i), p.getZ(i)].join(',');
        if (!vertices.has(key)) vertices.set(key, vertices.size);
        return vertices.get(key)!;
      });
      // Each directed edge has exactly one opposite. A closed hand with
      // no separate shells or tunnels also has Euler characteristic two.
      for (let i = 0; i < ids.length; i += 3) for (let j = 0; j < 3; j++) {
        edges.add(`${ids[i+j]},${ids[i+(j+1)%3]}`);
      }
      expect(edges.size).toBe(ids.length);
      expect([...edges].every(edge => edges.has(edge.split(',').reverse().join(',')))).toBe(true);
      expect(vertices.size - edges.size / 2 + ids.length / 3).toBe(2);
    }
  });

  it('joins each nail boundary directly to the finger surface in all poses', () => {
    const model = rig();
    for (const arm of [model.left, model.right]) for (const mesh of [arm.open, arm.grip, arm.fist]) {
      const p = mesh.geometry.getAttribute('position');
      const finish = mesh.geometry.getAttribute('handFinish');
      const point = (i: number) => [p.getX(i), p.getY(i), p.getZ(i)].join(',');
      const edges = new Map<string, number[]>();
      for (let i = 0; i < p.count; i += 3) {
        if (finish.getX(i) < 2) continue;
        for (let j = 0; j < 3; j++) {
          const key = [point(i + j), point(i + (j + 1) % 3)].sort().join('|');
          const ids = edges.get(key) ?? [];
          ids.push(finish.getX(i));
          edges.set(key, ids);
        }
      }
      const nails = [...edges.values()].filter(ids => ids.includes(3));
      expect(nails.some(ids => ids.includes(2))).toBe(true);
      expect(nails.every(ids => ids.length === 2)).toBe(true);
    }
  });

  it('keeps nails on exposed fingers and separates cloth, leather and plate finishes in all poses', () => {
    const model = rig();
    for (const [glovesId, expected] of [
      [undefined, [1,2,3]], ['iron-gauntlets', [0,4,5]], ['slagforged-gauntlets', [0,4,5]],
      ['cloth-gloves', [6]], ['salvager-gloves', [0]], ['spellwoven-wraps', [7]],
    ] as const) {
      model.update(frame(glovesId ? { glovesId } : {}));
      for (const arm of [model.left, model.right]) for (const mesh of [arm.open,arm.grip,arm.fist]) {
        const finish = mesh.geometry.getAttribute('handFinish');
        expect([...new Set(finish.array)].sort()).toEqual(expected);
        expect(finish.count).toBe(mesh.geometry.getAttribute('position').count);
        let mixed = false;
        for (let i=0;i<finish.count;i+=3) {
          if (finish.getX(i)!==finish.getX(i+1) || finish.getX(i)!==finish.getX(i+2)) mixed=true;
        }
        expect(mixed).toBe(false);
        expect(Number.isFinite(mesh.geometry.boundingSphere?.radius)).toBe(true);
      }
    }
  });

  it('changes all glove poses only on equipment changes and restores the original hands', () => {
    const model = rig();
    const poses = [model.left.open, model.left.grip, model.left.fist, model.right.open, model.right.grip, model.right.fist];
    const counts = () => poses.map(mesh => mesh.geometry.getAttribute('position').count);
    const original = counts();
    const styles = new Set<number>();
    for (const glovesId of ['salvager-gloves', 'iron-gauntlets', 'spellwoven-wraps']) {
      const disposed = new Set<THREE.BufferGeometry>();
      for (const mesh of poses) mesh.geometry.addEventListener('dispose', e => disposed.add(e.target));
      model.update(frame({ glovesId }));
      expect(disposed.size).toBe(6);
      const sizes = counts();
      expect(sizes.every((count, i) => count <= original[i]!)).toBe(true);
      expect(sizes.slice(0, 3)).toEqual(sizes.slice(3));
      styles.add(sizes[0]!);
      const geometries = poses.map(mesh => mesh.geometry);
      model.update(frame({ glovesId, motion: 'magic', progress: .4 }));
      poses.forEach((mesh, index) => expect(mesh.geometry).toBe(geometries[index]));
    }
    expect(styles.size).toBe(3);
    model.update(frame({ tool: 'hands' }));
    expect(counts()).toEqual(original);
  });

  it('shows the actual equipped tool, preserves a depleted node kind, and never invents a gathering tool', () => {
    const state = equip('iron-sword');
    const before = JSON.stringify(state);
    const hit = presentation({ gathering: true, gatherKind: 'tree', gatherProgress: .4 });
    expect(firstPersonHandsFrame(state, hit)).toMatchObject({ tool: 'sword', motion: 'gather', resourceKind: 'tree', progress: .4 });
    expect(JSON.stringify(state)).toBe(before);
    state.equippedToolId = null;
    expect(firstPersonHandsFrame(state, hit).tool).toBe('hands');
    state.equippedToolId = 'held'; state.tools[0]!.durability = 0;
    expect(firstPersonHandsFrame(state, presentation()).tool).toBe('hands');
  });

  it('keeps equipped tools from the real combat presentation', () => {
    const action = { id: 1, kind: 'magic' as const, progress: .3, x: 0, y: 0, arrowTracked: false };
    expect(firstPersonHandsFrame(equip('magic-staff'), presentation({ playerAction: action })).tool).toBe('staff');
    expect(firstPersonHandsFrame(equip('iron-sword'), presentation({ playerAction: action })).tool).toBe('sword');
    expect(firstPersonHandsFrame(equip('bow'), presentation({ playerAction: { ...action, kind: 'ranged' } })))
      .toMatchObject({ tool: 'bow', motion: 'ranged', progress: .3 });
  });

  it.each(['axe', 'pick', 'sickle', 'sword'] as const)('gives each %s tier its own cached geometry', tool => {
    const model = rig();
    const shapes = new Set<string>();
    for (const tier of ['wooden', 'stone', 'iron'] as const) {
      model.update(frame({ tool, tier }));
      const item = model.right.root.children.find(c => c.visible && c.name === `first-person.tool-${tool}`)!;
      expect(item.children).toHaveLength(1);
      const mesh = item.children[0] as THREE.Mesh;
      shapes.add(mesh.geometry.getAttribute('position').array.join(','));
      model.update(frame({ tool: 'hands' }));
      expect(item.visible).toBe(false);
      model.update(frame({ tool, tier }));
      expect(item.visible).toBe(true);
    }
    expect(shapes.size).toBe(3);
  });

  it.each([[390, 844], [768, 768], [1280, 720]])('frames held items at %i by %i', (width, height) => {
    const model = rig();
    model.resize(width, height);
    model.setVisible(true);
    const point = new THREE.Vector3();
    for (const tool of ['axe', 'pick', 'sickle', 'sword', 'rod', 'staff', 'bow'] as const) {
      model.update(frame({ tool }));
      model.scene.updateMatrixWorld();
      expect(model.right.root.visible).toBe(true);
      expect(model.left.root.visible).toBe(false);
      const item = model.right.root.getObjectByName(`first-person.tool-${tool}`)!;
      let extent = 0, clearance = Infinity;
      item.traverseVisible(child => {
        if (!(child instanceof THREE.Mesh)) return;
        const positions = child.geometry.getAttribute('position');
        for (let i = 0; i < positions.count; i++) {
          point.fromBufferAttribute(positions, i).applyMatrix4(child.matrixWorld).project(model.camera);
          if (point.y < -1) continue;
          extent = Math.max(extent, Math.abs(point.x), point.y);
          clearance = Math.min(clearance, Math.hypot(point.x, point.y));
        }
      });
      expect(extent, tool).toBeLessThan(1);
      expect(clearance, tool).toBeGreaterThan(.1);
    }
  });

  it.each(['axe', 'pick', 'sickle', 'sword', 'staff', 'bow', 'rod', 'hands'] as const)('keeps %s still at rest and within a small visible geometry budget', tool => {
    const model = rig(); model.setVisible(true); model.resize(1280, 760);
    model.update(frame({ tool }));
    const left = pose(model.left.root), right = pose(model.right.root);
    model.update(frame({ tool, progress: .8 }));
    expect(pose(model.left.root)).toEqual(left);
    expect(pose(model.right.root)).toEqual(right);
    let triangles = 0;
    model.scene.traverseVisible(child => {
      if (child instanceof THREE.Mesh) triangles += (child.geometry.index?.count ?? child.geometry.getAttribute('position').count) / 3;
    });
    if (tool === 'hands') expect(triangles).toBe(0);
    else expect(triangles).toBeGreaterThan(100);
    expect(triangles).toBeLessThan(15_000);
  });

  it.each(['gather', 'melee', 'ranged', 'magic'] as const)('animates %s using action progress and leaves the camera untouched', motion => {
    const model = rig();
    const tool = motion === 'ranged' ? 'bow' : motion === 'magic' ? 'staff' : 'axe';
    const camera = [...pose(model.camera), model.camera.fov];
    model.update(frame({ tool, motion, progress: 0 }));
    const wrist = motion === 'magic' ? model.left.root : model.right.root;
    const start = pose(wrist);
    model.update(frame({ tool, motion, progress: .16 }));
    expect(pose(wrist)).not.toEqual(start);
    model.update(frame({ tool, motion, progress: .47 }));
    expect([...pose(model.camera), model.camera.fov]).toEqual(camera);
    model.update(frame({ tool, motion, progress: 1 }));
    expect(pose(wrist)).toEqual(start);
  });

  it('keeps action poses stable under reduced motion and clears tool visibility on unequip', () => {
    const model = rig();
    for (const motion of ['gather', 'melee', 'ranged', 'magic'] as const) {
      const tool = motion === 'ranged' ? 'bow' : 'staff';
      model.update(frame({ tool, motion, progress: .1, reducedMotion: true }));
      const before = [pose(model.left.root), pose(model.right.root)];
      model.update(frame({ tool, motion, progress: .7, reducedMotion: true }));
      expect([pose(model.left.root), pose(model.right.root)]).toEqual(before);
    }
    model.update(frame({ tool: 'hands' }));
    const visible: string[] = [];
    model.root.traverse(child => { if (child.name.startsWith('first-person.tool-') && child.visible) visible.push(child.name); });
    // Grip meshes have a similar name but no equipped tool group should survive.
    expect(visible.filter(name => name !== 'first-person.tool-grip')).toEqual([]);
  });

  it('draws the bowstring, releases its nocked arrow, and never shows an arrow for an empty quiver', () => {
    const model = rig(); model.update(frame({ tool: 'bow', motion: 'ranged', progress: .16 }));
    const string = model.root.getObjectByName('first-person.bowstring') as THREE.Line;
    const arrow = model.root.getObjectByName('first-person.nocked-arrow')!;
    expect(string.geometry.getAttribute('position').getZ(1)).toBeGreaterThan(0);
    expect(arrow.visible).toBe(true);
    model.update(frame({ tool: 'bow', motion: 'ranged', progress: .3 }));
    expect(arrow.visible).toBe(false);
    model.update(frame({ tool: 'bow', arrowsAvailable: false }));
    expect(arrow.visible).toBe(false);
  });
});
