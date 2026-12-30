import * as THREE from 'three';
import { CraftGeometry } from './craftGeometry';
import { Sculpt } from './characterSculpt';
import type { StoneWardenState, TempleLayout } from '../content/temples';
import { WARDEN } from '../simulation/stoneWarden';
import { TILE_SIZE } from '../config/platform';
import { WardenArena } from './wardenArena';

/** Joint poses read the saved phase and deadlines; this rig never advances the boss. */
export class StoneWardenArt {
  readonly root=new THREE.Group();
  private readonly golem=new THREE.Group();
  private readonly torso=new THREE.Group();
  private readonly head=new THREE.Group();
  private readonly arms=[new THREE.Group(),new THREE.Group()];
  private readonly legs=[new THREE.Group(),new THREE.Group()];
  private readonly seams:THREE.Mesh[]=[];
  private readonly eyes:THREE.Mesh;
  private readonly arena:WardenArena;
  private readonly plates:THREE.Mesh[]=[];
  private readonly core=new THREE.Group();
  constructor(layout:TempleLayout) {
    this.root.name='temple.boss.stone-warden';this.golem.name='golem';this.root.add(this.golem);
    this.torso.position.y=1.35;this.golem.add(this.torso);
    const body=new CraftGeometry();
    body.add(new THREE.DodecahedronGeometry(1,1),0x78856c,[0,.75,0],[.97,1.02,.92]);
    for(const side of [-1,1]) {
      body.add(new THREE.DodecahedronGeometry(.6,0),0x92977b,[side*.66,1.32,.02],[.9,.7,1.3]);
      body.box([side*.58,.45,.78],[.34,.8,.2],0x4f6452,[0,0,side*.14]);
      body.tube([[side*.8,1.35,0],[side*.77,.9,.66],[side*.58,.2,.78]],.065,0x676444);
      for(let i=0;i<4;i++)body.sphere([side*(.57+i*.09),1.57-i*.12,-.18],[.18,.07,.22],0x5f7b4d);
    }
    body.box([0,.35,.81],[.18,.72,.08],0xaca681);
    body.box([0,.8,.85],[.65,.14,.1],0xaca681);
    body.finish(this.torso,'warden.ancient-stone');
    this.head.position.set(0,1.72,.08);this.torso.add(this.head);
    const face=new CraftGeometry();
    face.add(new THREE.DodecahedronGeometry(.58,0),0x8b9277,[0,.06,0],[1,1,.84]);
    face.box([0,.08,.48],[.83,.21,.1],0x344b3e);
    face.box([0,-.2,.4],[.55,.23,.25],0x687a61);
    for(const side of [-1,1])face.box([side*.43,.2,.24],[.18,.55,.3],0xaca583,[0,0,side*-.18]);
    face.finish(this.head,'warden.carved-mask');
    const eye=new Sculpt('compact');
    for(const side of [-1,1])eye.add(new THREE.BoxGeometry(.23,.075,.03),0xd6e7b2,[side*.22,.11,.55]);
    this.eyes=eye.finish(this.head,'warden.eyes',.8,0xa8c97e);this.eyes.castShadow=false;
    for(let i=0;i<2;i++) {
      const side=i===0?-1:1,arm=this.arms[i]!,leg=this.legs[i]!;
      arm.position.set(side*1.04,2.5,0);this.golem.add(arm);
      const stone=new CraftGeometry();
      stone.add(new THREE.DodecahedronGeometry(.48,0),0x7c886d,[0,-.19,0],[.85,1.05,.9]);
      stone.add(new THREE.DodecahedronGeometry(.5,0),0x697c63,[side*.04,-.85,.09],[.88,1.1,.9]);
      stone.box([side*.02,-1.27,.1],[.6,.35,.6],0x939879);
      for(let finger=0;finger<3;finger++)stone.box([(finger-1)*.16,-1.45,.18],[.13,.19,.38],0x7d8b6c);
      stone.finish(arm,`warden.arm-${i}`);
      leg.position.set(side*.5,1.12,0);this.golem.add(leg);
      const foot=new CraftGeometry();
      foot.add(new THREE.DodecahedronGeometry(.5,0),0x78896b,[0,-.3,0],[.85,1.2,.85]);
      foot.box([0,-.85,.15],[.71,.43,.95],0x949a7d);
      for(const x of [-.22,0,.22])foot.box([x,-.94,.57],[.17,.17,.16],0x6b7e62);
      foot.finish(leg,`warden.leg-${i}`);
    }
    for(let i=0;i<3;i++) {
      const seam=new Sculpt('compact'),x=(i-1)*.6;
      seam.tube([[x,.76,-.89],[x-.07,.52,-.96],[x+.05,.24,-.97],[x-.04,-.06,-.93]],
        [.055,.065,.045,.025],0xeac27c,10,4);
      const mesh=seam.finish(this.torso,`seam-${i}`,.8,0xe5a959);mesh.castShadow=false;this.seams.push(mesh);
    }
    if(layout.boss?.kind!=='stone-warden') throw new Error('Expected a Stone Warden arena');
    this.arena=new WardenArena(layout.boss);
    this.root.add(this.arena.root);
    for(const side of [-1,1]) {
      const plate=new CraftGeometry();
      plate.add(new THREE.DodecahedronGeometry(.76),0x334553,[side*.91,1.28,0],[.91,.89,1.19]);
      plate.box([side*.49,.85,.94],[.92,1.29,.28],0x283c47,[0,0,-side*.19]);
      for(const face of [-1,1]) {
        plate.box([side*.52,.91,face*1.05],[.79,.79,.14],0xe0ac51,[0,0,.785]);
        plate.box([side*.52,.91,face*1.13],[.58,.58,.08],0x304758,[0,0,.785]);
        plate.box([side*.52,.91,face*1.2],[.22,.22,.1],0xffcc71,[0,0,.785]);
      }
      plate.add(new THREE.OctahedronGeometry(.39),0xe0ac51,[side*1.04,1.97,0],[.62,1.42,.68],[0,0,-side*.37]);
      this.plates.push(plate.finish(this.torso,'warden.plate')[0]!);
    }
    const heart=new CraftGeometry();
    for(const side of [-1,1]) {
      heart.add(new THREE.OctahedronGeometry(.56),0xffbf5d,[0,.76,side*.97],[.84,1.1,.66]);
      // Broken channels lead into the exposed crystal on either face.
      for(let j=0;j<8;j++){
        const a=j*Math.PI/4+.13, x=Math.sin(a), y=Math.cos(a);
        heart.tube([[x*.39,.76+y*.39,side*1.02],
          [x*.59-.07*y,.76+y*.59+.07*x,side*.99],
          [x*.67+.04*y,.76+y*.67-.04*x,side*.79],
          [x*.88,.76+y*.88,side*.54]],.019,0xff8c28);
      }
      heart.ring([0,.76,side*.99],.59,.065,0xf4c075,[0,0,0]);
    }
    for(const mesh of heart.finish(this.core,'warden.core')) {
      const material=mesh.material as THREE.MeshStandardMaterial;
      material.emissive.setHex(0xff6712);
      material.emissiveIntensity=mesh.name.endsWith('.fittings')?.28:1.35;
    }
    this.torso.add(this.core);
  }
  update(state:StoneWardenState|null,tick:number,reducedMotion=false):void {
    this.arena.update(state,tick,reducedMotion);
    this.golem.visible=!!state && state.phase!=='defeated';
    if(!state)return;
    this.plates.forEach((mesh,i)=>{ mesh.visible=i>=state.seamsBroken; });
    this.core.visible=state.seamsBroken===WARDEN.plates && state.phase==='stunned';
    this.golem.position.set(state.x/TILE_SIZE,0,state.y/TILE_SIZE);
    this.golem.rotation.y=Math.atan2(state.dirX,state.dirY);
    const phase=state.phase,remaining=Math.max(0,state.phaseUntilTick-tick);
    const windup=phase==='windup'?(reducedMotion?.65:THREE.MathUtils.clamp(1-remaining/WARDEN.windupTicks,0,1)):0;
    const charge=phase==='charge',stuck=phase==='stunned';
    const stride=charge&&!reducedMotion?Math.sin(tick*.58):0;
    this.torso.rotation.x=charge?.21:stuck?.3:-windup*.12;
    this.torso.position.y=1.35-windup*.15+(charge?Math.abs(stride)*.07:0);
    this.head.rotation.x=stuck?-.12:windup*.14;
    for(let i=0;i<2;i++) {
      const side=i===0?-1:1;
      this.arms[i]!.rotation.set(charge?-.5+side*stride*.38:stuck?.3:-windup*.45,0,side*(.1+windup*.14));
      this.legs[i]!.rotation.x=charge?side*stride*.45:windup*.13;
    }
    let slamProgress=0;
    if(state.rockfall) {
      slamProgress=reducedMotion?.85:THREE.MathUtils.clamp(1-(state.rockfall.at-tick)/WARDEN.rockWarning,0,1);
      for(const arm of this.arms)arm.rotation.x=-slamProgress*2.35;
      this.torso.rotation.x=-slamProgress*.15;
    }
    this.seams.forEach((mesh,index)=>{
      const material=mesh.material as THREE.MeshStandardMaterial,broken=index<state.seamsBroken;
      material.color.setHex(broken?0x394638:0xffffff);
      material.emissiveIntensity=broken?0:stuck?1.15:.28;
      mesh.userData.broken=broken;
    });
    const eyes=this.eyes.material as THREE.MeshStandardMaterial;
    eyes.emissive.setHex(charge?0xe3a15a:0xa8c97e);eyes.emissiveIntensity=stuck?.25:.55+slamProgress*.5;
  }
}
