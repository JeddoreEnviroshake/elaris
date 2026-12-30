import * as THREE from 'three';
import { CraftGeometry } from './craftGeometry';
import { Sculpt } from './characterSculpt';

const EMBER = {
  socket: 0x78846c, pedestal: 0x5d705b, ribs: 0x939b7b, trim: 0xbfa26c,
  core: 0xffe9ac, plume: 0xf1b05b, coreGlow: 0xffa658,
  thread: 0xecc17b, threadGlow: 0xf0ae54, mote: 0xf7ce7b, arrival: 0xf4d992,
};
const TIDE: typeof EMBER = {
  socket: 0x6e929c, pedestal: 0x52717f, ribs: 0x8baeb4, trim: 0xc6b592,
  core: 0xe1faf5, plume: 0x83ccdc, coreGlow: 0x65caeb,
  thread: 0xabe0e8, threadGlow: 0x5aa7cf, mote: 0xbce7ef, arrival: 0xbddfea,
};
const STORM: typeof EMBER = {
  socket: 0x8592a5, pedestal: 0x647189, ribs: 0xa4b2c6, trim: 0xc8b493,
  core: 0xf2f2ff, plume: 0xafaee7, coreGlow: 0x898de0,
  thread: 0xc2cefb, threadGlow: 0x818fd8, mote: 0xd5ddff, arrival: 0xd8d5fb,
};
const palettes = { ember: EMBER, tide: TIDE, storm: STORM };

/** Sanctum reward art. Claiming is supplied by the simulation, with no reward logic here. */
export class MoltenHeartArt {
  readonly root=new THREE.Group();
  private readonly heart=new THREE.Group();
  private readonly core:THREE.Mesh;
  private readonly orbit:THREE.Mesh;
  private readonly motes:THREE.InstancedMesh;
  private readonly arrival:THREE.Mesh<THREE.RingGeometry,THREE.MeshBasicMaterial>;
  private previousClaimed:boolean|null=null;
  private claimedAt:number|null=null;
  private readonly matrix=new THREE.Matrix4();
  constructor(theme: keyof typeof palettes = 'ember') {
    const palette = palettes[theme];
    this.root.name='earth.molten-heart';
    const c=new CraftGeometry();
    c.add(new THREE.CylinderGeometry(.48,.49,.14,8),palette.socket,[0,.07,0]);
    c.add(new THREE.CylinderGeometry(.31,.42,.7,6),palette.pedestal,[0,.48,0]);
    for(let i=0;i<3;i++) {
      const a=i*Math.PI*2/3;
      c.tube([[Math.cos(a)*.32,.2,Math.sin(a)*.32],[Math.cos(a)*.4,.65,Math.sin(a)*.4],
        [Math.cos(a)*.27,1.05,Math.sin(a)*.27]],.065,palette.ribs);
    }
    c.ring([0,.8,0],.31,.045,palette.trim);c.finish(this.root,'molten-heart.rooted-pedestal');
    this.heart.position.y=1.4;this.root.add(this.heart);
    const flame=new Sculpt('compact');
    flame.add(new THREE.SphereGeometry(.18,12,8),palette.core,[0,0,0],[1,1.25,1]);
    flame.tube([[0,-.12,0],[.14,.12,.02],[.06,.36,0],[-.09,.45,0]],
      [.15,.11,.06,.005],palette.plume,10,5);
    this.core=flame.finish(this.heart,'molten-heart.fireball-core',.7,palette.coreGlow);this.core.castShadow=false;
    const orbit=new Sculpt('compact');
    for(let i=0;i<3;i++)orbit.add(new THREE.TorusGeometry(.36,.015,3,24,Math.PI*1.25),palette.thread,
      [0,0,0],[1,1,1],[.7+i*.7,i,0]);
    this.orbit=orbit.finish(this.heart,'molten-heart.ember-threads',.7,palette.threadGlow);this.orbit.castShadow=false;
    this.motes=new THREE.InstancedMesh(new THREE.OctahedronGeometry(.035),
      new THREE.MeshBasicMaterial({color:palette.mote,transparent:true,opacity:.7,depthWrite:false}),12);
    this.motes.name='molten-heart.bounded-embers';this.motes.frustumCulled=false;this.root.add(this.motes);
    this.arrival=new THREE.Mesh(new THREE.RingGeometry(.35,.38,40),new THREE.MeshBasicMaterial({
      color:palette.arrival,transparent:true,opacity:.5,depthWrite:false,side:THREE.DoubleSide}));
    this.arrival.name='molten-heart.claim-flourish';this.arrival.rotation.x=-Math.PI/2;this.arrival.position.y=.03;
    this.arrival.visible=false;this.root.add(this.arrival);
  }
  update(claimed:boolean,tick:number,reducedMotion=false):void {
    if(this.previousClaimed===false&&claimed)this.claimedAt=tick;
    this.previousClaimed=claimed;this.heart.visible=!claimed;this.arrival.visible=false;
    const age=this.claimedAt===null?Infinity:Math.max(0,tick-this.claimedAt);
    const arriving=claimed&&age<90;
    this.motes.visible=!claimed||arriving;
    const t=reducedMotion?0:tick/60;
    this.heart.position.y=1.4+(reducedMotion?0:Math.sin(t*1.2)*.045);
    this.orbit.rotation.y=reducedMotion?0:t*.35;
    if(arriving) {
      this.arrival.visible=true;
      this.arrival.scale.setScalar(reducedMotion?1.9:1+age/90*2.1);
      this.arrival.material.opacity=reducedMotion?.28:(1-age/90)*.55;
    }
    const material=this.motes.material as THREE.MeshBasicMaterial;
    material.opacity=arriving?(1-age/90)*.7:.6;
    for(let i=0;i<12;i++) {
      const a=i*2.399+t*.22,r=.24+(i%3)*.065;
      const lift=arriving&&!reducedMotion?age/90*1.2:0;
      this.matrix.makeTranslation(Math.cos(a)*r,1.2+(i%5)*.13+lift,Math.sin(a)*r);
      this.motes.setMatrixAt(i,this.matrix);
    }
    this.motes.instanceMatrix.needsUpdate=true;
  }
}
