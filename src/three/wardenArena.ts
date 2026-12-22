import * as THREE from 'three';
import { TILE_SIZE } from '../config/platform';
import { WARDEN_PILLARS } from '../content/earthTemple';
import type { StoneWardenBoss, StoneWardenState } from '../content/temples';
import { chargeStep, pillarState, WARDEN } from '../simulation/stoneWarden';
import { CraftGeometry } from './craftGeometry';

const brass=0xd99a3e, slate=0x425365, ivory=0xd8be8c, coal=0x182435;

function pillar(index:number) {
  const root=new THREE.Group(), shaft=new CraftGeometry(), ruins=new CraftGeometry(), lava=new CraftGeometry();
  const p=WARDEN_PILLARS[index]!;
  root.name='warden.pillar.'+index;
  root.position.set(p.x+.5,0,p.y+.5);
  // The road from the lift is framed by short markers. Taller side columns
  // carry the same brass collars and the split sun of the miners.
  const height=index<2?1.36:3.8;
  shaft.add(new THREE.CylinderGeometry(.48,.59,height,8),slate,[0,height/2,0]);
  for(const y of [.15,height-.19]){
    shaft.add(new THREE.CylinderGeometry(.69,.69,.26,8),brass,[0,y,0]);
    shaft.add(new THREE.CylinderGeometry(.71,.71,.075,8),coal,[0,y+.02,0]);
  }
  for(let j=0;j<8;j++) {
    const a=j*Math.PI/4;
    const x=Math.sin(a),z=Math.cos(a);
    shaft.box([x*.53,height/2,z*.53],[.12,height-.38,.085],ivory,[0,a,0]);
    if(j%2===0) shaft.box([x*.58,height/2,z*.58],[.38,.38,.12],brass,[0,a,Math.PI/4]);
    const h=.16+.09*Math.sin(j*19+index);
    ruins.add(new THREE.DodecahedronGeometry(.27),j%3?slate:ivory,[x*.67,h*.37,z*.67],[1,h*3,1],[j,a,.56]);
    lava.box([x*.69,.063,z*.69],[.09,.055,1.1],0xff671a,[0,a,0]);
  }
  shaft.add(new THREE.OctahedronGeometry(.47),brass,[0,height+.23,0],[1,1.38,1]);
  ruins.add(new THREE.CylinderGeometry(.66,.76,.09,8),coal,[0,.05,0]);
  lava.add(new THREE.CylinderGeometry(.48,.6,.17,8),0xff8518,[0,.18,0]);
  for (let j=-1;j<=1;j++)
    lava.add(new THREE.OctahedronGeometry(.36),0xffb935,[j*.23,.55,0],[.54,j===0?2.4:1.6,.61],[0,0,-j*.28]);
  // One batch of ballistic chips per collapsing pillar. Y is offset by the
  // same parabola for every chip, with their launch fan scaled from the base.
  const chips=new CraftGeometry();
  for(let i=0;i<14;i++){
    const a=i*2.4, r=.63+.3*Math.sin(i*8);
    chips.add(new THREE.IcosahedronGeometry(.044+.028*(i%3)),i%4?slate:brass,
      [r*Math.cos(a),.12+.22*(i%5),r*Math.sin(a)],[1,.7,1.3],[a,0,i]);
  }
  const burst=chips.finish(root,'pillar.chips')[0]!;
  burst.castShadow=false;
  const column=shaft.finish(root,'pillar.shaft')[0]!;
  const rubble=ruins.finish(root,'pillar.rubble')[0]!;
  const vein=lava.finish(root,'pillar.vein')[0]!;
  const heat=vein.material as THREE.MeshStandardMaterial;
  heat.emissive.setHex(0xff4b09);
  for(const mesh of [column,rubble,vein]) mesh.castShadow=false;
  return {root,column,burst,rubble,vein,heat,index,fallAt:-1};
}

export class WardenArena {
  readonly root=new THREE.Group();
  private readonly pillars=WARDEN_PILLARS.map((_,i)=>pillar(i));
  private readonly lane=new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial({
    color:0xffb733,transparent:true,opacity:.36,depthWrite:false,side:THREE.DoubleSide}));
  private readonly warning=new THREE.Group();
  private readonly stones=new THREE.Group();
  private readonly cracks:THREE.Mesh;
  private readonly remains:THREE.Mesh;
  private collapseTick=-1;

  constructor(private readonly def:StoneWardenBoss) {
    this.root.name='warden.foundations';
    this.root.add(...this.pillars.map(p=>p.root),this.lane,this.warning);
    this.lane.name='warden.charge-path';
    this.lane.rotation.order='YXZ';
    this.lane.rotation.x=-Math.PI/2;
    this.warning.name='warden.rockfall';
    const radius=WARDEN.rockRadius/TILE_SIZE;
    const ring=new THREE.Mesh(new THREE.RingGeometry(radius-.16,radius,48),
      new THREE.MeshBasicMaterial({color:0xff5219,side:THREE.DoubleSide}));
    const disc=new THREE.Mesh(new THREE.CircleGeometry(radius,48),
      new THREE.MeshBasicMaterial({color:0xff4212,transparent:true,opacity:.36,depthWrite:false,side:THREE.DoubleSide}));
    ring.rotation.x=disc.rotation.x=-Math.PI/2;
    const stones=new CraftGeometry(), teeth=new CraftGeometry(), fissures=new CraftGeometry();
    for(let i=0;i<18;i++) {
      const a=i*Math.PI/9, x=Math.sin(a),z=Math.cos(a),d=.28+((i*7)%11)*.15;
      teeth.add(new THREE.ConeGeometry(.13,.78,4),0xffb43f,[x*radius,.39,z*radius]);
      stones.add(new THREE.DodecahedronGeometry(.25+.17*Math.sin(i)),slate,[x*d,i%3*.55,z*d],[1,1.2,1],[a,i,0]);
      const r=8+(i*5)%8;
      fissures.tube([[80.5+x*2,.051,39.5+z*2],[80.5+x*5-.6,.051,39.5+z*5],
        [80.5+x*6.7+.38,.051,39.5+z*6.7],[80.5+x*r,.051,39.5+z*r*.83]],.045,0xff6118);
    }
    this.warning.add(ring,disc,this.stones);
    teeth.finish(this.warning,'warden.hazard');
    stones.finish(this.stones,'warden.debris');
    this.cracks=fissures.finish(this.root,'warden.fissures')[0]!;
    const heat=this.cracks.material as THREE.MeshStandardMaterial;
    heat.emissive.setHex(0xc83d10);
    heat.emissiveIntensity=.72;
    const ruin=new CraftGeometry();
    ruin.add(new THREE.DodecahedronGeometry(.86),slate,[0,.32,0],[1,.66,.85],[.23,.28,.05]);
    ruin.box([0,.56,.62],[1,.17,.13],coal,[0,0,.17]);
    for(const s of [-1,1]){
      ruin.box([s*.26,.57+s*.045,.7],[.29,.065,.09],0x74f7d2,[0,0,.17]);
      ruin.add(new THREE.IcosahedronGeometry(.39),ivory,[s*.88,.17,0]);
      ruin.add(new THREE.OctahedronGeometry(.3),0x5aceac,[s*.73,.55,.3],[.55,1.6,.58],[0,0,-s*.42]);
    }
    this.remains=ruin.finish(this.root,'warden.rest')[0]!;
  }

  update(w:StoneWardenState|null,tick:number,reduced:boolean) {
    const defeated=!w || w.phase==='defeated';
    this.remains.visible=defeated;
    this.remains.position.set(w?w.x/TILE_SIZE:80.5,0,w?w.y/TILE_SIZE:36.5);
    for(const p of this.pillars){
      const stage=w?pillarState(w,p.index):'ruin';
      if(stage==='standing') p.fallAt=-1;
      else if(p.fallAt<0) p.fallAt=reduced || !p.root.userData.initialized ? tick-30 : tick;
      p.root.userData.initialized=true;
      const fall=stage==='standing'?0:Math.min(1,(tick-p.fallAt)/26);
      p.burst.visible=!reduced && fall>0 && fall<1;
      if(p.burst.visible) {
        p.burst.scale.set(.55+1.65*fall,1,.55+1.65*fall);
        p.burst.position.y=fall*(4.8-6*fall);
        p.burst.rotation.y=fall*.54;
      }
      p.column.visible=fall<1;
      p.column.position.y=-fall*fall*4.9;
      p.column.rotation.z=fall*.49;
      p.rubble.visible=stage!=='standing';
      p.vein.visible=stage==='vein';
      p.heat.emissiveIntensity=reduced?1.5:1.5+.56*Math.sin(tick*.1);
    }
    this.cracks.visible=!!w && !defeated && w.seamsBroken===WARDEN.plates;
    this.lane.visible=!!w && (w.phase==='windup'||w.phase==='charge');
    if(w && this.lane.visible) {
      const step=chargeStep(w);
      const a=Math.atan2(step.x,step.y);
      const dx=Math.sin(a),dz=Math.cos(a),x=w.x/TILE_SIZE,z=w.y/TILE_SIZE;
      const room=this.def.arena;
      const l=Math.min(dx===0?Infinity:((dx>0?room.x+room.w:room.x)-x)/dx,
        dz===0?Infinity:((dz>0?room.y+room.h:room.y)-z)/dz);
      this.lane.rotation.y=a;
      this.lane.position.set(x+dx*l/2,.103,z+dz*l/2);
      this.lane.scale.set((WARDEN.radiusPx+5)*2/TILE_SIZE,l,1);
      const locked=w.phase==='charge'||w.phaseUntilTick-tick<=WARDEN.lockTicks;
      this.lane.material.color.setHex(locked?0xff4226:0xffb733);
    }
    if(w?.rockfall) {
      this.collapseTick=w.rockfall.at;
      this.warning.position.set(w.rockfall.x/TILE_SIZE,.12,w.rockfall.y/TILE_SIZE);
    }
    const left=this.collapseTick-tick;
    this.warning.visible=!!w?.rockfall || (!reduced && !!w?.awake && !defeated && this.collapseTick>=0 && left<=0 && left>-14);
    this.stones.position.y=reduced?5:Math.max(-2,7*(1-(1-Math.max(0,left)/WARDEN.rockWarning)**3)+Math.min(0,left)*.22);
  }
}
