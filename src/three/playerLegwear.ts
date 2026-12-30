import * as THREE from 'three';
import type { EquipmentDefinition } from '../content/equipment';
import { Sculpt, type SculptDetail } from './characterSculpt';

export interface LegPalette {
  boot: number;
  leather: number;
  detail: SculptDetail;
  side: number;
}

// One merged mesh per limb. The knee bends at -.30 and the ankle at -.56.
export function sculptLeg({ boot, leather, detail, side }: LegPalette,
  legs?: EquipmentDefinition, boots?: EquipmentDefinition): Sculpt {
  const s = new Sculpt(detail);
  const stone = legs?.id === 'deepstone-greaves';
  const plate = legs?.style === 'armour';
  const rune = legs?.style === 'arcane';
  const cloth = legs?.color ?? 0x4e5645;
  const shade = new THREE.Color(cloth).multiplyScalar(.6).getHex();
  const edge = stone ? 0xffad50 : rune ? 0xdec6ff : 0xe4b76d;
  const dark = 0x392d29;
  if (!legs && !boots) {
    s.loft([[-.54,0,0],[-.53,.068,.073],[-.32,.08,.09],[-.13,.11,.115],[.04,.12,.12],[.065,0,0]],0x4e5645);
    s.loft([[-.61,0,0],[-.60,.085,.09,.015],[-.43,.09,.088],[-.30,.103,.095],[-.285,0,0]],leather);
    s.ellipsoid([0,-.605,.075],[.095,.066,.174],boot);
    s.ellipsoid([0,-.645,.076],[.1,.025,.18],0x252d27);
    s.tube([[-.08,-.33,.06],[0,-.33,.097],[.08,-.33,.06]], [.014,.014,.014],0x987451,6,5);
    for(const y of [-.44,-.48])s.tube([[-.04,y,.085],[.04,y-.02,.09]], [.006,.006],0xb4a37a,3,4);
    return s;
  }

  const cuff = plate ? -.435 : boots?.style === 'arcane' ? -.49 : -.375;
  s.loft([[cuff-.03,.073,.078],[cuff,.084,.09],[-.30,.09,.098],
    [-.245,.10,.11],[-.13,.114,.12],[.04,.12,.12],[.065,0,0]],
    p => plate ? dark : p.y < -.30 && legs ? shade : cloth,
    [0,0,0],'y',12);
  if (plate) {
    // Lapped thigh plates above a separate knee boss. The stone set has split basalt ridges.
    for (const y of [-.24,-.14]) {
      const w = (y < -.2 ? .115 : .126) + (stone ? .009 : 0);
      s.loft([[y,w,.141],[y+.016,w,.14],[y+.042,w-.003,.132],[y+.117,w,.129]],
        (_,uv) => uv.y === 0 ? edge : uv.y === 1 ? dark : cloth,[0,0,0],'y',stone ? 10 : 12);
    }
    s.loft([[cuff,.092,.10],[cuff+.02,.10,.11],[-.33,.111,.116],[-.28,.102,.105]],
      (_,uv) => uv.y === 0 ? edge : cloth,[0,0,0],'y',8);
    s.add(new THREE.OctahedronGeometry(1),cloth,[0,-.30,.085],[.115,.077,.071]);
    s.add(new THREE.OctahedronGeometry(1),edge,[0,-.30,.148],[.047,.041,.016]);
    if (stone) {
      for (const x of [-.068,.068]) {
        s.add(new THREE.DodecahedronGeometry(1),0x463833,[x,-.314,.086],[.052,.063,.046]);
      }
    } else {
      s.add(new THREE.OctahedronGeometry(1),dark,[0,-.30,.161],[.024,.032,.01]);
    }
  } else if (rune) {
    for (const x of [-1,1]) {
      s.tube([[x*.072,-.12,.096],[0,-.23,.115],[x*.066,-.30,.071],[0,-.37,.097]],
        [.008,.012,.009,.007],edge,6,4);
    }
    s.add(new THREE.OctahedronGeometry(1),0x65ede1,[0,-.30,.099],[.027,.031,.014]);
  } else if (legs) {
    s.add(new THREE.BoxGeometry(.052,.132,.132),leather,[side*.102,-.174,0]);
    s.add(new THREE.BoxGeometry(.061,.053,.145),0xb28b54,[side*.104,-.126,0]);
    s.add(new THREE.OctahedronGeometry(.016),edge,[side*.134,-.14,0]);
    s.add(new THREE.DodecahedronGeometry(1),leather,[0,-.304,.078],[.084,.08,.037]);
  }

  const iron = boots?.style === 'armour', mist = boots?.style === 'arcane';
  const upper = boots?.color ?? leather;
  const binding = mist ? 0xe7dcff : iron ? 0xe4b76d : 0xd3ad77;
  const width = iron ? .116 : mist ? .095 : .104;
  s.loft([[-.61,.078,.084],[-.56,.085,.089], [cuff-.042,.099,.104],
    [cuff-.034,.108,.112],[cuff-.009,.108,.112],[cuff,.088,.095]],
    p => p.y > cuff-.04 ? binding : upper,[0,0,0],'y',12);
  // A flat outsole and a narrower upper keep the toe off the ground during ankle roll.
  for (const sole of [true,false]) {
    const y = sole ? -.657 : -.611, h = sole ? .015 : .046;
    const w = sole ? width : width-.005;
    s.loft([[-.099,0,0,y],[-.078,w*.74,h,y],[.016,w*.88,h,y],
      [.146,w,h,y],[.212,w*.91,h*.91,y],[.247,w*.58,h*.68,y],[.26,0,0,y]],
      sole ? 0x262623 : boots?.color ?? boot,[0,0,0],'z',12);
  }
  if (iron) {
    for (const z of [.064,.126,.188]) {
      s.loft([[z-.042,.105,.055,-.608],[z,.115,.058,-.608],[z+.022,.112,.051,-.608]],
        (_,uv) => uv.y === 1 ? binding : upper,[0,0,0],'z',10);
    }
  } else if (mist) {
    for (const x of [-1,1]) s.leaf([0,-.565,.14],[x*.072,-.545,.05],.036,binding,.018);
    s.add(new THREE.OctahedronGeometry(1),0x63e4dc,[0,-.56,.139],[.027,.017,.045]);
  } else {
    for (const x of [-1,1]) s.tube([[x*.056,-.568,.06],[0,-.555,.118],[-x*.057,-.568,.168]],
      [.009,.009,.009],binding,5,4);
  }
  return s;
}
