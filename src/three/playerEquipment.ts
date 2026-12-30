import { sculptLeg, type LegPalette } from './playerLegwear';
import { sculptOutfit } from './playerOutfit';
import { sculptHeadwear } from './playerHeadwear';
import { cloakGeometry } from './playerModel';
import * as THREE from 'three';
import { EQUIPMENT_SLOTS, equipmentDefinition, type EquipmentSlot } from '../content/equipment';
import type { PlayerRig } from './characterRigs';
import { dyeCloak } from './characterFinish';
import { Sculpt } from './characterSculpt';

export type EquipmentAppearance = Partial<Record<EquipmentSlot, string>>;

/** Articulated clothing uses the same joints as tools, walking and riding. */
export function equipmentAppearance(rig: Pick<PlayerRig, 'root' | 'joints'>): (appearance: EquipmentAppearance) => void {
  let signature = '';
  const roots: THREE.Group[] = [];
  const cloak = rig.root.getObjectByName('player.cloak') as THREE.Mesh;
  const cloakColors = cloak.geometry.getAttribute('color').array.slice();
  const brooch = rig.root.getObjectByName('warden.leaf-brooch');
  let wornCloak: string | undefined;
  const hood = rig.root.getObjectByName('warden.default-hood');
  const coat = rig.root.getObjectByName('warden.tailored-coat');
  let wornLegs: string | undefined, wornBoots: string | undefined;
  const limbs = [rig.joints.leftLeg, rig.joints.rightLeg].map(group => {
    const mesh = group.children.find(child => child instanceof THREE.Mesh) as THREE.Mesh;
    return { mesh, name: mesh.name, palette: group.userData.legPalette as LegPalette };
  });
  let wornChest: string | undefined;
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
    // Reuse the animated arm surface so the cuffs follow the elbow flex.
    if (wornChest !== appearance.chest) {
      wornChest = appearance.chest;
      const chest = wornChest ? equipmentDefinition(wornChest) : undefined;
      const tint = chest && new THREE.Color(chest.color);
      const edge = new THREE.Color(chest?.style === 'arcane' ? 0xd7bfee : 0xe0ad68);
      for (const sleeve of sleeves) {
        const colors = sleeve.mesh.geometry.getAttribute('color') as THREE.BufferAttribute;
        colors.array.set(sleeve.colors);
        if (tint) {
          const positions = sleeve.mesh.geometry.getAttribute('position'), normals = sleeve.mesh.geometry.getAttribute('normal');
          for (let i = 0; i < colors.count; i++) {
            const y = positions.getY(i);
            if (y <= -.38) continue;
            const pigment = y < -.11 && y > -.16 ? edge : tint;
            const light = (y < -.16 ? .58 : .94) + normals.getY(i) * .12;
            colors.setXYZ(i, pigment.r * light, pigment.g * light, pigment.b * light);
          }
        }
        colors.needsUpdate = true;
      }
    }
    if (wornLegs !== appearance.legs || wornBoots !== appearance.boots) {
      wornLegs = appearance.legs;
      wornBoots = appearance.boots;
      const legs = wornLegs ? equipmentDefinition(wornLegs) : undefined;
      const boots = wornBoots ? equipmentDefinition(wornBoots) : undefined;
      for (const { mesh, palette, name } of limbs) {
        // Preserve the animator and shadow materials. Match the original flex padding.
        const geometry = sculptLeg(palette, legs, boots).finishGeometry();
        geometry.boundingSphere!.radius += .18;
        mesh.geometry.dispose();
        mesh.geometry = geometry;
        const item = legs ?? boots;
        mesh.name = item ? 'equipment.' + item.slot + '.' + item.id + '.' + name : name;
      }
    }
    if (wornCloak !== appearance.cloak) {
      wornCloak = appearance.cloak;
      if (brooch) brooch.visible = !wornCloak;
      const definition = wornCloak ? equipmentDefinition(wornCloak) : undefined;
      // Keep the original GPU buffers, soft joints and padded bounds.
      const indexed = cloakGeometry(cloak.userData.detail, definition?.style);
      const cut = indexed.toNonIndexed();
      for (const key of ['position', 'normal']) {
        const target = cloak.geometry.getAttribute(key);
        target.array.set(cut.getAttribute(key).array);
        target.needsUpdate = true;
      }
      cut.dispose();
      indexed.dispose();
      cloak.geometry.boundingBox = null;
      if (definition) {
        const trim = definition.style === 'arcane' ? 0xdad6eb : definition.style === 'armour' ? 0xf4c26a : 0xe2dca1;
        dyeCloak(cloak,definition.color,trim,definition.style);
      } else {
        const colors = cloak.geometry.getAttribute('color');
        colors.array.set(cloakColors);
        colors.needsUpdate = true;
      }
    }
    for (const slot of EQUIPMENT_SLOTS) {
      const id = appearance[slot]; if (!id) continue;
      const definition = equipmentDefinition(id), color = definition.color;
      const metal = definition.style === 'armour', arcane = definition.style === 'arcane';
      const trim = metal ? 0xc1ab77 : arcane ? 0xdcd1ed : 0xd3c39a;
      const name = `equipment.${slot}.${id}`;
      if (slot === 'head') {
        add(rig.joints.head, sculptHeadwear(definition), name, metal);
      } else if (slot === 'chest') {
        add(rig.joints.torso, sculptOutfit(definition), name, metal);
      } else if (slot === 'gloves') {
        for (const [side, joint] of [[-1,rig.joints.leftElbow],[1,rig.joints.rightElbow]] as const) {
          const s = new Sculpt('full');
          s.loft([[-.37,0,0],[-.36,.082,.08],[-.26,.09,.09],[-.07,.096,.09],[-.06,0,0]],color);
          s.ellipsoid([0,-.32,.02],[.085,.10,.077],color);
          s.ellipsoid([-side*.07,-.32,.05],[.035,.055,.037],color);
          for (const y of [-.11,-.18]) s.tube([[-.085,y,.04],[0,y,.10],[.085,y,.04]],[.01,.01,.01],trim,8,5);
          add(joint,s,`${name}.${side}`,metal);
        }
      } else if (slot === 'cloak') {
        const s = new Sculpt('full');
        s.ellipsoid([-.19,.43,.19],[.06,.055,.025],metal ? 0x889498 : trim);
        if (metal) {
          for (const side of [-1,1]) {
            s.add(new THREE.SphereGeometry(1,8,6),color,[side*.29,.35,-.08],[.15,.088,.20]);
            s.tube([[side*.42,.36,-.11],[side*.34,.33,-.26],[side*.19,.33,-.22]],
              [.014,.014,.01],trim,5,4);
          }
        } else if (arcane) {
          s.add(new THREE.OctahedronGeometry(.04),0x71f3df,[-.19,.43,.216],[.72,1.1,.55]);
        } else if (appearance.chest) {
          // The starter coat already includes the travel roll and straps.
          s.add(new THREE.CylinderGeometry(.078,.078,.45,10),0xc3ae77,[0,.29,-.30],[1,1,1],[0,0,Math.PI/2]);
          for (const x of [-.14,.14]) s.tube([[x,.32,-.22],[x,.37,-.32],[x,.29,-.38],[x,.20,-.30]],
            [.016,.016,.016,.016],0x493124,8,5);
        }
        add(rig.joints.torso,s,name);
      }
    }
    rig.root.userData.equipment = { ...appearance };
  };
}
