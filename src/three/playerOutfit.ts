import * as THREE from 'three';
import type { EquipmentDefinition } from '../content/equipment';
import { Sculpt, surface, type Ring } from './characterSculpt';

/** Open the lower front for the stride. The back falls inside the cloak. */
function robeSkirt(s: Sculpt, shade: number, trim: number): void {
  const vertices: number[] = [], uv: number[] = [], indices: number[] = [];
  const columns = 16;
  for (const [row, t] of [0, .36, .78, .94, 1].entries()) {
    const gap = .08 + t * 1.05;
    for (let i = 0; i <= columns; i++) {
      const angle = gap + i / columns * (2 * Math.PI - 2 * gap);
      const x = Math.sin(angle) * (.27 + .10 * t);
      const y = -.121 - t * (.52 - .10 * Math.max(0, Math.cos(angle)));
      const z = Math.cos(angle) * (.215 + .055 * t) + .004;
      vertices.push(x, y, z);
      uv.push(i / columns, t);
      if (!row || !i) continue;
      const k = row * (columns + 1) + i;
      indices.push(k-columns-2,k,k-columns-1, k-columns-2,k-1,k);
    }
  }
  s.add(surface(vertices, uv, indices), (_, p) =>
    p.x === 0 || p.x === 1 || p.y > .95 ? trim : shade);
}

/** Keep the back shallow under the cloak while leaving room for the chest in front. */
export function sculptOutfit(item: EquipmentDefinition): Sculpt {
  const s = new Sculpt();
  const metal = item.style === 'armour', robes = item.style === 'arcane';
  const cloth = item.color;
  const shade = new THREE.Color(cloth).multiplyScalar(.53).getHex();
  const trim = metal ? 0xe6bc70 : robes ? 0xd7bfee : 0xe0ad68;
  const leather = 0x493029;
  const body: Ring[] = [
    [-.34,0,0],[-.335,.296,.194,.019],[-.31,.298,.195,.019],
    [-.14,.246,.178,.018],[.02,.24,.171,.017],[.20,.278,.186,.022],
    [.34,.292,.175,.027],[.415,.182,.137,.028],[.43,0,0],
  ];
  s.loft(body, p => p.y < -.32 ? trim : p.y < -.11 ? shade : cloth, [0,0,0], 'y', 12);
  if (metal) {
    // Each lapped plate has a recessed lower lip and a shallow centre ridge.
    for (let i = 0; i < 3; i++) {
      const y = .005 + i * .103, width = .245 + i * .013;
      s.loft([[y,width,.18,.030],[y+.017,width,.18,.030],
        [y+.034,width,.19,.029],[y+.117,width+.01,.168,.022]],
        (_,uv) => uv.y < .1 ? shade : uv.y < .5 ? trim : cloth, [0,0,0], 'y', 12);
      for (const side of [-1,1]) {
        s.add(new THREE.OctahedronGeometry(.016),trim,[side*width*.5,y+.052,.193]);
      }
    }
    s.add(new THREE.OctahedronGeometry(1),trim,[0,.16,.224],[.063,.074,.018]);
    s.add(new THREE.OctahedronGeometry(1),shade,[0,.16,.239],[.036,.047,.012]);
  } else if (robes) {
    robeSkirt(s, shade, trim);
    for (const side of [-1,1]) {
      for (const y of [-.19,-.273]) {
        s.add(new THREE.OctahedronGeometry(1),trim,[side*.043,y,.215],[.023,.034,.01]);
      }
    }
    s.add(new THREE.OctahedronGeometry(1),trim,[0,.183,.223],[.052,.077,.023]);
    s.add(new THREE.OctahedronGeometry(1),0x62e0d0,[0,.183,.24],[.033,.048,.017]);
  } else {
    // A buttoned chest pocket and a deeper hip pocket opposite the satchel.
    for (const [x,y,z,w,h] of [[-.118,.179,.19,.127,.105],[.158,-.201,.182,.147,.144]] as const) {
      const angle = x > 0 ? .44 : -.30;
      s.add(new THREE.BoxGeometry(w,h,.053),shade,[x,y,z],[1,1,1],[0,angle,0]);
      s.add(new THREE.BoxGeometry(w+.008,.055,.025),cloth,[x,y+h*.32,z+.031],[1,1,1],[0,angle,0]);
      s.add(new THREE.OctahedronGeometry(.015),trim,[x,y+h*.22,z+.046]);
    }
    s.tube([[0,.22,.216],[0,.09,.205],[0,-.31,.22]],[.01,.01,.01],leather,6,4);
    for (const y of [.137,.066,-.18,-.25]) s.add(new THREE.OctahedronGeometry(.014),trim,[0,y,.219]);
  }
  for (const side of [-1,1]) {
    s.leaf([side*.148,.40,.144],[side*.025,.244,.213],.056,robes ? shade : trim,.018);
    s.tube([[side*.154,.397,.127],[side*.112,.317,.197],[0,.217,.226]],
      [.036,.029,.016],robes ? trim : leather,6,5);
  }
  s.loft([[-.12,.255,.194,.019],[-.103,.258,.196,.019],[-.047,.257,.196,.019],[-.033,.253,.19,.019]],
    (_,uv) => uv.y === 0 || uv.y === 1 ? trim : robes ? 0x392558 : leather, [0,0,0], 'y', 12);
  s.add(new THREE.BoxGeometry(.116,.085,.032),trim,[0,-.077,.219]);
  s.add(new THREE.BoxGeometry(.079,.049,.02),leather,[0,-.077,.238]);
  return s;
}
