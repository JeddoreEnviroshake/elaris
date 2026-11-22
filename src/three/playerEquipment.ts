import * as THREE from 'three';
import { EQUIPMENT_SLOTS, equipmentDefinition, type EquipmentSlot } from '../content/equipment';
import type { PlayerRig } from './characterRigs';
import { Sculpt } from './characterSculpt';

export type EquipmentAppearance = Partial<Record<EquipmentSlot, string>>;

/** Articulated clothing uses the same joints as tools, walking and riding. */
export function equipmentAppearance(rig: Pick<PlayerRig, 'root' | 'joints'>): (appearance: EquipmentAppearance) => void {
  let signature = '';
  const roots: THREE.Group[] = [];
  const cloak = rig.root.getObjectByName('player.cloak') as THREE.Mesh;
  const cloakColors = cloak.geometry.getAttribute('color').array.slice();
  const hood = rig.root.getObjectByName('warden.default-hood');
  const coat = rig.root.getObjectByName('warden.tailored-coat');
  const sleeves = [rig.joints.leftArm, rig.joints.rightArm].map(arm => {
    const mesh = arm.children.find(child => child instanceof THREE.Mesh) as THREE.Mesh;
    return { mesh, colors: mesh.geometry.getAttribute('color').array.slice() };
  });
  const add = (parent: THREE.Object3D, sculpt: Sculpt, name: string, metal = false): void => {
    const group = new THREE.Group(); group.name = name; parent.add(group); roots.push(group);
    const mesh = sculpt.finish(group, `${name}.surface`, metal ? .48 : .88);
    (mesh.material as THREE.MeshStandardMaterial).metalness = metal ? .4 : 0;
  };
  return appearance => {
    const next = EQUIPMENT_SLOTS.map(slot => appearance[slot] ?? '').join('|');
    if (next === signature) return;
    signature = next;
    for (const root of roots) {
      root.removeFromParent();
      root.traverse(object => {
        if (!(object instanceof THREE.Mesh)) return;
        object.geometry.dispose();
        for (const material of Array.isArray(object.material) ? object.material : [object.material]) material.dispose();
      });
    }
    roots.length = 0;
    if (hood) hood.visible = !appearance.head;
    if (coat) coat.visible = !appearance.chest;
    for (const sleeve of sleeves) {
      const colors = sleeve.mesh.geometry.getAttribute('color') as THREE.BufferAttribute;
      for (let i = 0; i < colors.array.length; i++) colors.array[i] = sleeve.colors[i]!;
      if (appearance.chest) {
        const tint = new THREE.Color(equipmentDefinition(appearance.chest).color);
        const positions = sleeve.mesh.geometry.getAttribute('position'), normals = sleeve.mesh.geometry.getAttribute('normal');
        for (let i = 0; i < colors.count; i++) if (positions.getY(i) > -.38) {
          const light = .94 + normals.getY(i) * .055;
          colors.setXYZ(i, tint.r * light, tint.g * light, tint.b * light);
        }
      }
      colors.needsUpdate = true;
    }
    const colors = cloak.geometry.getAttribute('color') as THREE.BufferAttribute;
    for (let i = 0; i < colors.array.length; i++) colors.array[i] = cloakColors[i]!;
    if (appearance.cloak) {
      const definition = equipmentDefinition(appearance.cloak);
      const color = new THREE.Color(definition.color);
      const trim = new THREE.Color(definition.style === 'arcane' ? 0xdad6eb : definition.style === 'armour' ? 0xc8a56d : 0xc6c88c);
      const uv = cloak.geometry.getAttribute('uv');
      for (let i = 0; i < colors.count; i++) {
        const edge = uv.getY(i) > .91 || Math.abs(uv.getX(i) - .5) > .455;
        const star = definition.style === 'arcane' && Math.sin(uv.getX(i) * 63) * Math.cos(uv.getY(i) * 44) > .92;
        colors.setXYZ(i, ...(edge || star ? trim : color).toArray() as [number, number, number]);
      }
    }
    colors.needsUpdate = true;
    for (const slot of EQUIPMENT_SLOTS) {
      const id = appearance[slot]; if (!id) continue;
      const definition = equipmentDefinition(id), color = definition.color;
      const metal = definition.style === 'armour', arcane = definition.style === 'arcane';
      const trim = metal ? 0xc1ab77 : arcane ? 0xdcd1ed : 0xd3c39a;
      const name = `equipment.${slot}.${id}`;
      if (slot === 'head') {
        const s = new Sculpt('full');
        if (metal) {
          s.add(new THREE.SphereGeometry(1, 16, 10, 0, Math.PI * 2, 0, Math.PI * .47), color, [0,.08,0], [.30,.31,.29]);
          for (const side of [-1, 1]) s.ellipsoid([side*.255,-.04,-.04],[.04,.15,.17],color);
          s.tube([[-.25,.095,.13],[0,.13,.264],[.25,.095,.13]],[.035,.039,.035],trim,12,6);
        } else if (arcane) {
          s.tube([[-.22,.11,.05],[-.14,.11,.20],[0,.08,.235],[.14,.11,.20],[.22,.11,.05],[.15,.12,-.18],[-.15,.12,-.18],[-.22,.11,.05]], [.018,.018,.026,.018,.018,.018,.018,.018],trim,24,6);
          s.ellipsoid([0,.09,.26],[.045,.06,.025],color);
        } else {
          s.add(new THREE.SphereGeometry(1,16,10,Math.PI,Math.PI,0,Math.PI*.8),color,[0,.025,-.035],[.30,.34,.29]);
          s.tube([[-.26,-.12,.035],[-.28,.09,.065],[-.19,.28,.08],[0,.37,.065],[.19,.28,.08],[.28,.09,.065],[.26,-.12,.035]], [.032,.032,.032,.032,.032,.032,.032],trim,24,6);
          s.leaf([.20,.23,0],[.40,.43,-.12],.07,0xcbb575,.025);
        }
        add(rig.joints.head,s,name,metal);
      } else if (slot === 'chest') {
        const s = new Sculpt('full');
        s.loft([[-.37,0,0],[-.36,.32,.23],[-.17,.29,.22],[.10,.29,.225],[.35,.32,.22],[.43,.20,.17],[.45,0,0]],color);
        if (arcane) {
          s.loft([[-.61,0,0],[-.60,.35,.25],[-.35,.31,.235],[-.15,.28,.225],[-.14,0,0]],color);
          for (const side of [-1,1]) s.tube([[side*.17,.38,.20],[side*.08,.05,.24],[side*.12,-.35,.24],[side*.20,-.57,.24]],[.015,.013,.015,.02],trim,12,6);
          s.ellipsoid([0,.15,.25],[.04,.065,.018],trim);
        } else if (metal) {
          for (const y of [-.22,-.08,.06,.20]) s.tube([[-.25,y,.15],[0,y-.03,.245],[.25,y,.15]],[.018,.02,.018],trim,12,5);
          for (const side of [-1,1]) s.ellipsoid([side*.30,.34,.02],[.14,.11,.23],color);
        } else {
          for (const side of [-1,1]) s.ellipsoid([side*.20,-.13,.20],[.08,.10,.035],trim);
          s.tube([[0,.34,.235],[0,-.30,.245]],[.012,.012],0x493929,8,5);
        }
        add(rig.joints.torso,s,name,metal);
        for (const [side,arm] of [[-1,rig.joints.leftArm],[1,rig.joints.rightArm]] as const) {
          const sleeve = new Sculpt('full');
          sleeve.loft([[-.29,0,0],[-.28,.10,.11],[-.10,.125,.13],[.04,.14,.14],[.07,0,0]],color);
          sleeve.tube([[-.10,-.25,.06],[0,-.25,.12],[.10,-.25,.06]],[.012,.012,.012],trim,9,5);
          add(arm,sleeve,`${name}.sleeve.${side}`,metal);
        }
      } else if (slot === 'gloves') {
        for (const [side, joint] of [[-1,rig.joints.leftElbow],[1,rig.joints.rightElbow]] as const) {
          const s = new Sculpt('full');
          s.loft([[-.37,0,0],[-.36,.082,.08],[-.26,.09,.09],[-.07,.096,.09],[-.06,0,0]],color);
          s.ellipsoid([0,-.32,.02],[.085,.10,.077],color);
          s.ellipsoid([-side*.07,-.32,.05],[.035,.055,.037],color);
          for (const y of [-.11,-.18]) s.tube([[-.085,y,.04],[0,y,.10],[.085,y,.04]],[.01,.01,.01],trim,8,5);
          add(joint,s,`${name}.${side}`,metal);
        }
      } else if (slot === 'legs') {
        for (const [side, thigh, knee] of [[-1,rig.joints.leftLeg,rig.joints.leftKnee],[1,rig.joints.rightLeg,rig.joints.rightKnee]] as const) {
          const s = new Sculpt('full');
          s.loft([[-.28,0,0],[-.27,.10,.12],[-.12,.13,.14],[.04,.135,.14],[.06,0,0]],color);
          s.tube([[side*.08,.02,.115],[side*.08,-.23,.10]],[.012,.012],trim,8,5);
          add(thigh,s,`${name}.thigh.${side}`,metal);
          const shin = new Sculpt('full');
          shin.ellipsoid([0,-.015,.06],[.115,.09,.09],metal?trim:color);
          shin.loft([[-.20,0,0],[-.19,.082,.10],[-.05,.105,.115],[.01,.10,.10],[.02,0,0]],color);
          add(knee,shin,`${name}.shin.${side}`,metal);
        }
      } else if (slot === 'boots') {
        for (const [side,knee,ankle] of [[-1,rig.joints.leftKnee,rig.joints.leftAnkle],[1,rig.joints.rightKnee,rig.joints.rightAnkle]] as const) {
          const shaft = new Sculpt('full');
          shaft.loft([[-.26,0,0],[-.25,.091,.10],[-.10,.11,.11],[-.015,.115,.10],[0,0,0]],color);
          shaft.tube([[-.09,-.03,.07],[0,-.03,.12],[.09,-.03,.07]],[.016,.016,.016],trim,9,6);
          add(knee,shaft,`${name}.shaft.${side}`,metal);
          const foot = new Sculpt('full');
          foot.ellipsoid([0,-.044,.085],[.11,.078,.185],color);
          foot.ellipsoid([0,-.085,.09],[.115,.025,.19],0x35342f);
          foot.tube([[-.07,-.01,.13],[.07,-.01,.13]],[.016,.016],trim,7,5);
          add(ankle,foot,`${name}.foot.${side}`,metal);
        }
      } else {
        const s = new Sculpt('full');
        s.ellipsoid([-.19,.43,.19],[.06,.055,.025],trim);
        if (metal) s.ellipsoid([.29,.29,-.08],[.15,.11,.20],color);
        else if (!arcane) s.ellipsoid([0,.30,-.37],[.27,.09,.085],color);
        add(rig.joints.torso,s,name);
      }
    }
    rig.root.userData.equipment = { ...appearance };
  };
}
