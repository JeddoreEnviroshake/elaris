import * as THREE from 'three';
import { Sculpt, type Point } from './characterSculpt';
import { worldLight } from './pointLightPool';
import { finishTownMesh } from './townFinishes';

const slate = 0x3c5059, teal = 0x1d5958, brass = 0xdca54c, pale = 0xe2cba4;
const turn = Math.PI * 2;

/** Elowen's four civic stages clear the vents, reset the plinth, raise the filter and fit the bellows. */
export function buildGreatPurifier(root: THREE.Group, stage: number) {
  const stone = new Sculpt('compact'), metal = new Sculpt('compact'), glow = new Sculpt('compact');
  const working = stage >= 4;
  function drum(s: Sculpt, y: number, bottom: number, top: number, h: number, color: number) {
    s.add(new THREE.CylinderGeometry(top, bottom, h, 16), color, [0,y,0]);
  }
  // Alternating radial paving and recessed air grates. The outer step is walkable.
  drum(stone,.026,2.38,2.29,.092,slate);
  drum(stone,.086,2.27,2.23,.052,teal);
  drum(stone,.115,1.99,1.99,.028,0x584e42);
  for (let i=0;i<32;i++) {
    const a=i*turn/32;
    const at=(r:number,y:number):Point=>[r*Math.sin(a),y,r*Math.cos(a)];
    if (stage > 0 || i%7 !== 0) {
      stone.add(new THREE.RingGeometry(1,1.97,3,1,a+.007,turn/32-.014),
        [0xc9b496,pale,0xc3b197,0xd8c1a1][i%4]!,[0,.137,0],[1,1,1],[-Math.PI/2,0,0]);
    }
    if (i%4 === 0) {
      metal.add(new THREE.BoxGeometry(.33,.022,.54),slate,at(1.53,.151),[1,1,1],[0,a,0]);
      for (let j=-2;j<=2;j++)
        metal.add(new THREE.BoxGeometry(.31,.024,.035),brass,at(1.53+j*.094,.169),[1,1,1],[0,a,0]);
    } else {
      metal.add(new THREE.OctahedronGeometry(.077),i%2 ? pale : brass,at(2.1,.126),[1,.29,1.32],[0,a,0]);
    }
  }
  drum(stone,.22,1,.92,.2,slate);
  drum(stone,.34,.93,.92,.1,pale);
  if (stage === 0) {
    for (let i=0;i<12;i++) {
      const a=i*2.4, r=.38+i*.04;
      stone.add(new THREE.DodecahedronGeometry(.2),i%2 ? slate : 0x907f69,
        [Math.cos(a)*r,.42,Math.sin(a)*r],[1,.75,.65],[a,0,a]);
    }
    metal.add(new THREE.TorusGeometry(.57,.055,5,20),0x866436,[0,.54,0],[1,1,1],[1.26,.3,0]);
  }
  if (stage >= 2) {
    drum(stone,.5,.82,.72,.26,teal);
    drum(metal,.64,.76,.76,.07,brass);
    drum(stone,.715,.73,.62,.095,pale);
  }
  if (stage >= 3) {
    drum(metal,1.48,.51,.46,1.46,0x143738);
    for (let i=0;i<6;i++) {
      const r=.61-.014*i, y=.83+i*.265;
      drum(metal,y,r,r-.025,.094,brass);
      if (working && i<5) drum(glow,y+.095,r-.074,r-.072,.035,0x8af6bb);
    }
    drum(stone,2.25,.52,.64,.12,teal);
    drum(metal,2.345,.65,.65,.07,brass);
    drum(stone,2.425,.59,.37,.09,slate);
  }
  if (working) {
    // Four curved copper ducts frame the floating crystal, leaving the front open.
    for (let i=0;i<4;i++) {
      const a=(i+.5)*turn/4;
      const at=(r:number,y:number):Point=>[r*Math.sin(a),y,r*Math.cos(a)];
      metal.tube([at(.69,.49),at(.86,.83),at(.74,1.64),at(.72,2.47),at(.57,2.95),at(.32,3.21)],
        [.105,.102,.079,.069,.054,.022],brass,24);
      for (const y of [.95,1.97,2.46]) {
        metal.add(new THREE.CylinderGeometry(.123,.123,.115,8),teal,at(y<1?.85:.726,y));
      }
      metal.add(new THREE.OctahedronGeometry(.09),brass,at(.32,3.21),[1,1.62,1]);
    }
    glow.add(new THREE.OctahedronGeometry(.368),0x99ffd6,[0,2.98,0],[1,1.42,1],[0,Math.PI/4,0]);
    glow.finish(root,'great-purifier.crystal',.25,0x56ffad).castShadow=false;
    const vent=worldLight(0x7fe3b0,2.4,4,2);
    vent.position.y=2.86;
    root.add(vent);
  }
  finishTownMesh(stone.finish(root,'great-purifier.masonry'),'stone');
  const fittings=metal.finish(root,'great-purifier.fittings',.48);
  (fittings.material as THREE.MeshStandardMaterial).metalness=.26;
}
