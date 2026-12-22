import * as THREE from 'three';
import { TILE_SIZE } from '../config/platform';
import type { GameState } from '../simulation/state';
import { KEEPERS, MINERS, OPEN_TICKS, RECOVERY_TICKS, impactDiscs, keeperAtRest, windup, type KeeperId } from '../simulation/earthKeepers';
import { CraftGeometry } from './craftGeometry';

const iron = 0x233344, shale = 0x62717a, sandstone = 0xb1a582, bronze = 0xc4863a;
const gold = 0xffcb67, coal = 0x121928;

function bake(c: CraftGeometry, parent: THREE.Group, name: string) {
  const mesh = c.finish(parent,name)[0]!;
  mesh.castShadow=false;
  return mesh;
}

function echo(index:number) {
  const root = new THREE.Group(), c = new CraftGeometry();
  const miner=MINERS[index]!;
  root.name='kingdom.echo.'+miner.id;
  root.position.set(miner.x+.5,0,miner.y+.5);
  const robe = [0x478ca2,0x40927e,0x666eaf][index]!;
  c.add(new THREE.CylinderGeometry(.22,.34,.79,8),robe,[0,.69,0],[1,1,.74]);
  c.add(new THREE.CylinderGeometry(.32,.24,.39,8),robe,[0,1.17,0],[1,1,.79]);
  c.add(new THREE.CylinderGeometry(.26,.27,.09,8),0x9acbc9,[0,.97,0],[1,1,.86]);
  c.sphere([0,1.54,0],[.23,.27,.22],iron);
  c.sphere([0,1.69,-.02],[.26,.18,.25],robe);
  c.add(new THREE.CylinderGeometry(.28,.3,.061,12),0x96dedb,[0,1.66,0]);
  for (const s of [-1,1]) {
    c.box([s*.084,1.55,.204],[.062,.034,.03],0xe2ffff);
    c.tube([[s*.16,1.36,.14],[s*.09,1.2,.23],[0,1.13,.24]],.024,0xa6ebed);
    c.tube([[s*.22,1.28,0],[s*.37,1.02,.08],[s*.37,1.03+s*.12,.33]],.093,robe);
    c.sphere([s*.37,1.03+s*.12,.33],[.081,.1,.088],0x90d3ce);
    c.box([s*.135,.24,0],[.15,.33,.16],iron);
    c.box([s*.135,.1,.05],[.18,.13,.27],0x48778a);
  }
  // A running satchel, maker's apron and keeper's tablet distinguish the three.
  if(index===0) {
    c.box([0,1.13,.215],[.078,.73,.04],0xcbeae2,[0,0,.76]);
    c.box([.25,.85,.18],[.28,.23,.11],iron);
  } else if(index===1) c.box([0,.86,.221],[.37,.74,.035],0xb2d6db);
  else c.box([-.28,1,.39],[.36,.48,.055],0x9eaedc,[.25,0,.3]);
  const body = bake(c,root,'echo');
  const mat=body.material as THREE.MeshStandardMaterial;
  mat.transparent=true; mat.opacity=.66; mat.depthWrite=false;
  mat.emissive.setHex(0x226575);
  const lamp = new CraftGeometry();
  lamp.tube([[.37,1.15,.32],[.26,1.01,.33],[.48,1.01,.33],[.37,1.15,.32]],.016,bronze);
  lamp.add(new THREE.CylinderGeometry(.09,.1,.21,6),gold,[.37,.89,.33]);
  for(const y of [.77,1.01]) lamp.box([.37,y,.33],[.22,.04,.22],bronze);
  const light=bake(lamp,root,'shift-lamp');
  (light.material as THREE.MeshStandardMaterial).emissive.setHex(0xff9133);
  return root;
}

function keeper(id: KeeperId) {
  const root=new THREE.Group(), torso=new THREE.Group(), arm=new THREE.Group();
  const def=KEEPERS[id];
  root.name='kingdom.'+id;
  root.position.set(def.x/TILE_SIZE,0,def.y/TILE_SIZE);
  root.scale.setScalar(id==='watch'?.64:1);
  root.add(torso); torso.add(arm); arm.position.set(.77,1.91,0);
  const feet=new CraftGeometry(), chest=new CraftGeometry(), hammer=new CraftGeometry();
  for(const s of [-1,1]) {
    feet.box([s*.39,.18,.08],[.58,.35,.86],iron);
    feet.box([s*.39,.52,0],[.49,.51,.54],shale);
    feet.box([s*.39,.64,.29],[.39,.32,.16],bronze,[0,0,.785]);
    feet.box([s*.39,.92,-.03],[.43,.48,.44],iron);
    chest.add(new THREE.DodecahedronGeometry(.49),shale,[s*.76,1.96,0],[1,.9,1]);
    chest.box([s*.75,2.08,.37],[.46,.095,.1],bronze,[0,0,-s*.31]);
    chest.box([s*.46,1.8,.4],[.24,.69,.24],sandstone,[0,0,-s*.38]);
    chest.box([s*.155,2.59,.322],[.23,.07,.09],gold,[0,0,s*.17]);
    chest.box([s*.174,2.68,.31],[.37,.09,.18],sandstone,[0,0,s*.18]);
    chest.box([s*.318,2.43,.13],[.11,.47,.28],bronze);
  }
  chest.box([0,1.19,0],[1.17,.24,.81],bronze);
  chest.add(new THREE.CylinderGeometry(.78,.57,.97,8),iron,[0,1.72,0],[1,1,.69]);
  chest.box([0,1.83,.51],[.65,.65,.18],bronze,[0,0,.785]);
  chest.box([0,1.83,.62],[.53,.53,.08],coal,[0,0,.785]);
  chest.box([0,2.54,0],[.65,.66,.59],iron);
  for(let j=-2;j<=2;j++) chest.box([j*.098,2.36,.34],[.071,.36-Math.abs(j)*.065,.095],shale);
  chest.add(new THREE.CylinderGeometry(.35,.5,.18,8),bronze,[0,2.91,0]);
  chest.add(new THREE.CylinderGeometry(.51,.51,.065,10),sandstone,[0,2.82,0]);
  chest.add(new THREE.OctahedronGeometry(.15),gold,[0,2.93,.43]);
  chest.box([-.91,1.51,0],[.41,.68,.44],iron);
  chest.box([-.94,1.18,.18],[.55,.5,.61],sandstone);
  for(let i=0;i<3;i++) chest.box([-.78-.16*i,.99,.41],[.12,.34,.2],iron);
  hammer.box([.14,-.35,.02],[.38,.81,.43],iron,[0,0,.29]);
  hammer.box([.25,-.81,.19],[.49,.54,.67],sandstone);
  hammer.box([.25,-.87,.49],[.51,.37,.35],shale);
  hammer.add(new THREE.CylinderGeometry(.093,.093,1.86,8),bronze,[.25,-1.19,.5]);
  hammer.box([.25,-1.88,.5],[1.05,.52,.63],iron);
  for(const s of [-1,1]) hammer.box([.25+s*.45,-1.88,.5],[.17,.61,.74],bronze);
  hammer.box([.25,-1.88,.84],[.24,.24,.055],gold,[0,0,.785]);
  bake(feet,root,'stone-boots'); bake(chest,torso,'guardian'); bake(hammer,arm,'maul');
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(.29),new THREE.MeshBasicMaterial({color:gold}));
  core.position.set(0,1.83,.7); torso.add(core);
  const seals = Array.from({length:def.seals},(_,i)=>{
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(.102),new THREE.MeshBasicMaterial({color:0xffcf6b}));
    gem.position.set((i-(def.seals-1)/2)*.28,1.18,.45); torso.add(gem);
    return gem;
  });
  return {id,root,torso,arm,core,seals};
}

function warning() {
  const group=new THREE.Group();
  const ring=new THREE.Mesh(new THREE.RingGeometry(.91,1,48),new THREE.MeshBasicMaterial({color:0xff5425,side:THREE.DoubleSide}));
  ring.rotation.x=-Math.PI/2;
  const disc=new THREE.Mesh(new THREE.CircleGeometry(.91,48),new THREE.MeshBasicMaterial({
    color:0xff5418,transparent:true,depthWrite:false,opacity:.34,side:THREE.DoubleSide}));
  disc.rotation.x=-Math.PI/2;
  const spikes = new CraftGeometry();
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6;
    spikes.add(new THREE.ConeGeometry(.064,.56,4),gold,[.95*Math.sin(a),.28,.95*Math.cos(a)]);
  }
  const edge=bake(spikes,group,'rockfall');
  (edge.material as THREE.MeshStandardMaterial).emissive.setHex(0xff541a);
  group.add(ring,disc);
  return {group,edge,disc};
}

export class EarthInhabitants {
  readonly root = new THREE.Group();
  private readonly echoes = MINERS.map((_,i)=>echo(i));
  private readonly guardians = [keeper('foreman'),keeper('watch')];
  private readonly marks = [warning(),warning(),warning()];
  constructor() {
    this.root.name='kingdom.inhabitants';
    this.root.add(...this.echoes,...this.guardians.map(k=>k.root),...this.marks.map(m=>m.group));
  }
  update(state: GameState, reduced: boolean) {
    const x=state.player.x/TILE_SIZE, z=state.player.y/TILE_SIZE;
    const fight=state.templeInstance?.keeper;
    const time=reduced?0:state.tick/60;
    for (const [i,ghost] of this.echoes.entries()) {
      const dx=x-ghost.position.x, dz=z-ghost.position.z;
      ghost.visible=Math.hypot(dx,dz)<16;
      ghost.rotation.y=Math.atan2(dx,dz);
      ghost.position.y=.11+.06*Math.sin(time*1.6+i);
    }
    for(const {id,root,arm,core,torso,seals} of this.guardians) {
      const resting=keeperAtRest(state,id);
      const active=fight?.id===id ? fight : undefined;
      root.visible=Math.hypot(x-root.position.x,z-root.position.z)<18;
      if(!root.visible) continue;
      const raising=active?.phase==='raising', exposed=active?.phase==='exposed';
      const left=active ? active.until-state.tick : 0;
      const lift=raising ? Math.min(1,(windup(active)-left)/38,Math.max(0,left/10)) : 0;
      root.rotation.y=active ? Math.atan2(x-root.position.x,z-root.position.z) : Math.PI/2;
      arm.rotation.x=raising ? (reduced?-2.5:-2.65*lift) : 0;
      torso.position.y=resting ? -.83 : exposed ? -.49 : -.06+.04*Math.sin(time*2.2);
      torso.rotation.x=resting?.23:exposed?.13:0;
      core.visible=!resting;
      core.material.color.setHex(exposed?0x82fff6:raising?0xff562e:0x835939);
      core.scale.setScalar(exposed?1.2+.14*Math.sin(time*7):.73);
      seals.forEach((gem,i)=>{gem.visible=!resting && i>=(active?.broken??0);});
    }
    const remaining=fight ? fight.until-state.tick : 0;
    const impactAge=fight ? (fight.phase==='exposed'?OPEN_TICKS:RECOVERY_TICKS)-remaining : 0;
    const zones=fight && (fight.phase==='raising' || (!reduced && fight.phase!=='recovering' && impactAge<14)) ? impactDiscs(fight) : [];
    this.marks.forEach(({group,edge,disc},i)=>{
      const d=zones[i];
      group.visible=!!d;
      if(!d) return;
      group.position.set(d.x/TILE_SIZE,.13,d.y/TILE_SIZE);
      group.scale.setScalar(d.r/TILE_SIZE);
      edge.scale.y=fight?.phase==='raising' ? .25+.58*(1-remaining/windup(fight)) : 1.2*(1-impactAge/14);
      disc.material.opacity=.32+.085*Math.sin(time*9);
    });
  }
}
