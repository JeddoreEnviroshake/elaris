import * as THREE from 'three';
import type { TownBuildingId } from '../content/townBuildings';
import { SETTLEMENT_ROOFS } from './visualDirection';
import { DOOR_HEIGHT } from '../simulation/wallStacking';
import { townArt } from './townFinishes';
import type { Sculpt, Point } from './characterSculpt';

export interface FramePanel {
  key: string; x: number; y: number; z: number; width?: number; height?: number; rotation?: number;
}

/** Joinery goes into an existing craft surface. The doorway and window openings
 * stay clear and only intact shells receive the finish. */
export function dressFrame(batch: Sculpt, panels: readonly FramePanel[], width: number, depth: number,
  origin = { x: 0, z: 0, rotation: 0 }, service: TownBuildingId = 'weaponsmith'): void {
  const roof = panels.find(p => p.key === 'entrance.roof');
  if (!roof?.y) return;
  const height = roof.y;
  const c = Math.cos(origin.rotation), s = Math.sin(origin.rotation);
  const beam = (x: number, y: number, z: number, size: Point, color: number, yaw = 0, roll = 0) => {
    const dx = x - origin.x, dz = z - origin.z;
    const geometry = size[2] ? new THREE.BoxGeometry(...size) : new THREE.PlaneGeometry(size[0],size[1]);
    batch.add(geometry, color, [dx*c-dz*s,y,dx*s+dz*c],
      [1,1,1], [0,yaw-origin.rotation,roll]);
  };
  const enchanted = service === 'magic-shop';
  const accent = SETTLEMENT_ROOFS[service];
  const oak = enchanted ? 0x614247 : 0x71452a;
  const trim = enchanted ? 0xb58a54 : 0x9c6436;
  const brass = enchanted ? 0x8de0ce : 0xd8a959;
  const rise = roof.height ?? 1.9;
  for (const side of [-1,1]) {
    // Both tiled gables face along Z. Set the infill behind the projecting tiles.
    const face = side*(depth/2+.19);
    const half = width*.46, peak = rise*.86;
    const infill = new THREE.BufferGeometry();
    infill.setAttribute('position',new THREE.Float32BufferAttribute([
      -half,0,0, half,0,0, 0,peak,0,
    ],3));
    const dz = face-origin.z;
    batch.add(infill,enchanted ? 0x76608d : service === 'church' ? 0xb6c4bd : 0xd2ae7a,
      [-origin.x*c-dz*s,height,dz*c-origin.x*s],[1,1,1],[0,-origin.rotation,0]);
    beam(0,height+.07,face,[width+.31,.16,.25],trim);
    if (townArt) {
      // Stacked fascia with a recessed shadow line and projecting drip edge.
      beam(0,height+.17,face+side*.106,[width+.36,.052,.10],0xb47c4c);
      beam(0,height-.031,face+side*.085,[width+.28,.041,.114],0x422c21);
      for (let i=-3;i<=3;i++) {
        const x=i*width/8;
        beam(x,height-.105,face,[.11,.12,.236],0x61412b);
        beam(x,height-.17,face-side*.045,[.093,.08,.14],trim);
      }
    }
    beam(0,height+peak*.5,face+side*.045,[.14,peak,.13],oak);
    for (const slope of [-1,1]) {
      beam(slope*half*.5,height+peak*.5,face+side*.05,
        [Math.hypot(half,peak),.14,.13],oak,0,-slope*Math.atan2(peak,half));
      // Painted fan panels share the rake of the roof. Their seams are
      // battens in the same batch, with a different rhythm for each trade.
      const bays = service === 'market' ? 4 : service === 'armoury' ? 2 : 3;
      const foot = height + .13;
      for (let i = 0; i < bays; i++) {
        const t = i / bays, next = (i + 1) / bays;
        const x = slope*half*t, y = height + peak*(1-t);
        if (i % 2 === 0) {
          const pane = new THREE.BufferGeometry();
          pane.setAttribute('position', new THREE.Float32BufferAttribute([
            0,.13,0, x,peak*(1-t),0, slope*half*next,peak*(1-next),0,
          ],3));
          const offset = dz + side*.016;
          batch.add(pane, accent, [-origin.x*c-offset*s,height,offset*c-origin.x*s],
            [1,1,1],[0,-origin.rotation,0]);
        }
        if (i === 0) continue;
        beam(x/2,(foot+y)/2,face+side*.045,[Math.hypot(x,y-foot),.08,.09],oak,0,Math.atan2(y-foot,x));
        beam(x*.88,foot+(y-foot)*.88,face+side*.096,[.11,.11,0],brass,0,Math.PI/4);
      }
    }
    const hasRosette = (service === 'church' || enchanted || service === 'tavern') && side*origin.z > 0;
    if (!hasRosette) {
      beam(0,height+peak*.48,face+side*.13,[.36,.36,.07],oak,0,Math.PI/4);
      beam(0,height+peak*.48,face+side*.17,[.21,.21,0],brass,0,Math.PI/4);
    }
    beam(0,height-.1,side*depth/2,[width+.34,.19,.31],oak);
    beam(side*width/2,height-.1,0,[.31,.19,depth+.28],oak);
    for (const end of [-1,1]) {
      const x = side*width/2, z = end*depth/2;
      beam(x,height/2,z,[.28,height,.28],oak);
      if (townArt) {
        for (let row=0;row<3;row++) {
          const w=row===0?.435:row===1?.37:.392;
          beam(x,.107+row*.215,z,[w,.203,w],row===1?0x847c6c:0xa09a87);
        }
        for (const y of [.81,height-.42]) {
          beam(x,y,z,[.305,.087,.305],0x3d3932);
          beam(x,y,z+end*.156,[.038,.038,.018],brass,0,.785);
        }
      } else beam(x,.32,z,[.36,.64,.36],0x70635a);
      beam(x,.68,z,[.39,.09,.39],trim);
      beam(x,height-.27,z,[.35,.13,.35],trim);
      beam(x-side*.35,height-.5,z+end*.1,[.125,.98,.13],oak,0,side*.78);
      beam(x+side*.1,height-.5,z-end*.35,[.125,.98,.13],oak,Math.PI/2,-end*.78);
    }
  }
  for (const panel of panels) {
    if (panel.key === 'entrance.wall-door' && service !== 'weaponsmith') {
      // In the entrance frame +Z is always streetward, even on the market.
      for (const side of [-1,1]) {
        batch.add(new THREE.BoxGeometry(.14, DOOR_HEIGHT, .18), oak, [side*.88,DOOR_HEIGHT/2,.105]);
        for (const y of [.22, DOOR_HEIGHT-.16]) {
          batch.add(new THREE.BoxGeometry(.18,.19,.21), trim, [side*.88,y,.105]);
          batch.add(new THREE.PlaneGeometry(.085,.085), brass, [side*.88,y,.214],[1,1,1],[0,0,Math.PI/4]);
        }
      }
      batch.add(new THREE.BoxGeometry(2.06,.15,.23),oak,[0,DOOR_HEIGHT+.08,.105]);
    }
    if (panel.key !== 'entrance.wall-window' || panel.y !== 0) continue;
    const yaw = panel.rotation ?? 0;
    const span = Math.min(1.38, (panel.width ?? 1.4) * .94);
    const x = panel.x + Math.sin(yaw)*.13, z = panel.z + Math.cos(yaw)*.13;
    beam(x,height*.29,z,[span,.105,.29],oak,yaw);
    if (townArt) {
      beam(x,height*.29+.071,z,[span+.025,.045,.34],0xb4a084,yaw);
      for (const side of [-1,1]) {
        const d=side*span*.32;
        beam(x+Math.cos(yaw)*d,height*.29-.12,z-Math.sin(yaw)*d,[.10,.14,.185],trim,yaw);
      }
    }
    beam(x,height*.29+.06,z,[span+.04,.04,.32],trim,yaw);
    beam(x,height*.79,z,[span,.105,.18],oak,yaw);
    beam(x,height*.81,z,[span+.14,.075,.37],trim,yaw);
    // A recessed transom keeps the lower opening clear for views into rooms.
    beam(x,height*.655,z,[span*.88,.047,.059],oak,yaw);
    beam(x,height*.72,z,[.045,height*.12,.057],oak,yaw);
    for (const side of [-1,1]) {
      const offset = side*(span*.5-.07);
      const px = x+Math.cos(yaw)*offset, pz = z-Math.sin(yaw)*offset;
      beam(px,height*.54,pz,[.085,height*.47,.11],oak,yaw);
      // Narrow folded leaves stop flush with the edge of their own bay.
      const leaf = span*.155;
      const along = side*(span-leaf)/2;
      const shutter = (y: number, out: number, h: number, color: number) =>
        beam(x+Math.cos(yaw)*along+Math.sin(yaw)*out,y,z-Math.sin(yaw)*along+Math.cos(yaw)*out,
          [leaf,h,0],color,yaw);
      shutter(height*.545,.075,height*.415,accent);
      if (townArt) {
        for (const offset of [-.22,.22]) {
          const d=along+offset*leaf;
          beam(x+Math.cos(yaw)*d+Math.sin(yaw)*.078,height*.545,
            z-Math.sin(yaw)*d+Math.cos(yaw)*.078,[.013,height*.41,0],0x3c3026,yaw);
        }
        for (const y of [.405,.675]) shutter(height*y,.092,.032,0x383431);
      }
      for (const band of [.39,.70]) shutter(height*band,.083,.054,trim);
      beam(px+Math.sin(yaw)*.087,height*.70,pz+Math.cos(yaw)*.087,[.052,.052,0],brass,yaw,Math.PI/4);
    }
  }
}
