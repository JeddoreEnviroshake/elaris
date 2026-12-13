import * as THREE from 'three';
import type { Sculpt, Point } from './characterSculpt';

export interface FramePanel {
  key: string; x: number; y: number; z: number; width?: number; height?: number; rotation?: number;
}

/** Joinery goes into an existing craft surface. The doorway and window openings
 * stay clear and only intact shells receive the finish. */
export function dressFrame(batch: Sculpt, panels: readonly FramePanel[], width: number, depth: number,
  origin = { x: 0, z: 0, rotation: 0 }, enchanted = false): void {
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
    batch.add(infill,enchanted ? 0x5a455e : 0x9c7049,
      [-origin.x*c-dz*s,height,dz*c-origin.x*s],[1,1,1],[0,-origin.rotation,0]);
    beam(0,height+.07,face,[width+.31,.16,.25],trim);
    beam(0,height+peak*.5,face+side*.045,[.14,peak,.13],oak);
    for (const slope of [-1,1]) {
      beam(slope*half*.5,height+peak*.5,face+side*.05,
        [Math.hypot(half,peak),.14,.13],oak,0,-slope*Math.atan2(peak,half));
      beam(slope*half*.24,height+peak*.22,face+side*.05,
        [Math.hypot(half*.48,peak*.44),.095,.11],oak,0,-slope*Math.atan2(peak*.44,half*.48));
    }
    beam(0,height+peak*.48,face+side*.13,[.36,.36,.07],oak,0,Math.PI/4);
    beam(0,height+peak*.48,face+side*.17,[.21,.21,0],brass,0,Math.PI/4);
    beam(0,height-.1,side*depth/2,[width+.34,.19,.31],oak);
    beam(side*width/2,height-.1,0,[.31,.19,depth+.28],oak);
    for (const end of [-1,1]) {
      const x = side*width/2, z = end*depth/2;
      beam(x,height/2,z,[.28,height,.28],oak);
      beam(x,.32,z,[.36,.64,.36],0x70635a);
      beam(x,.68,z,[.39,.09,.39],trim);
      beam(x,height-.27,z,[.35,.13,.35],trim);
      beam(x-side*.35,height-.5,z+end*.1,[.125,.98,.13],oak,0,side*.78);
      beam(x+side*.1,height-.5,z-end*.35,[.125,.98,.13],oak,Math.PI/2,-end*.78);
    }
  }
  for (const panel of panels) {
    if (panel.key !== 'entrance.wall-window' || panel.y !== 0) continue;
    const yaw = panel.rotation ?? 0;
    const span = Math.min(1.38, (panel.width ?? 1.4) * .94);
    const x = panel.x + Math.sin(yaw)*.13, z = panel.z + Math.cos(yaw)*.13;
    beam(x,height*.29,z,[span,.105,.29],oak,yaw);
    beam(x,height*.29+.06,z,[span+.04,.04,.32],trim,yaw);
    beam(x,height*.79,z,[span,.105,.18],oak,yaw);
    beam(x,height*.81,z,[span+.14,.075,.37],trim,yaw);
    for (const side of [-1,1]) {
      const offset = side*(span*.5-.07);
      const px = x+Math.cos(yaw)*offset, pz = z-Math.sin(yaw)*offset;
      beam(px,height*.54,pz,[.085,height*.47,.11],oak,yaw);
      // Flush brass inlay on the outward face of the jamb.
      beam(px+Math.sin(yaw)*.058,height*.75,pz+Math.cos(yaw)*.058,[.085,.095,0],brass,yaw);
    }
  }
}
