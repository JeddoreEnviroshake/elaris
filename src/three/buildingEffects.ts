import * as THREE from 'three';
import { buildableById } from '../content/buildingParts';
import type { BuildingState } from '../simulation/state';
import { BuildingFinishes } from './buildingFinishes';

export function furnaceBurning(b:BuildingState):boolean {
  return b.definitionId==='furnace' && !!b.furnace?.queue.some(item=>!item.blocked && item.completedOutput===0 && item.remainingWorkMs>0);
}

interface Emitter {
  origin:THREE.Vector3;
  chimney:THREE.Vector3 | null;
  distance:number;
}
interface Breakage {
  center:THREE.Vector3;
  angle:number;
  age:number;
  timber:boolean;
  wall:boolean;
}
function disc() {
  const data=new Uint8Array(64*64*4);
  for(let i=0;i<4096;i++){
    const r=Math.hypot(i%64-31.5,Math.floor(i/64)-31.5)/32;
    data.set([255,255,255,Math.round(255*Math.max(0,1-r*r)**3)],i*4);
  }
  const t=new THREE.DataTexture(data,64,64);
  t.magFilter=THREE.LinearFilter;t.needsUpdate=true;
  return t;
}

// Pools belong to one area, so changing regions cannot replay a raid in town.
export class BuildingEffects {
  readonly root=new THREE.Group();
  readonly finishes=new BuildingFinishes();
  private readonly emitters=new Map<string,Emitter>();
  private readonly nearest:Emitter[]=[];
  private readonly fallen:Breakage[]=[];
  private readonly soft=disc();
  private readonly smoke=new THREE.InstancedMesh(new THREE.PlaneGeometry(),new THREE.MeshBasicMaterial({
    map:this.soft,color:0x746b61,transparent:true,depthWrite:false,opacity:.34,
  }),24);
  private readonly glow=new THREE.InstancedMesh(new THREE.PlaneGeometry(),new THREE.MeshBasicMaterial({
    map:this.soft,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
  }),40);
  private readonly pieces=new THREE.InstancedMesh(new THREE.BoxGeometry(),new THREE.MeshLambertMaterial(),64);
  private readonly pose=new THREE.Object3D();
  private readonly tint=new THREE.Color();
  constructor(){
    this.root.name='construction.effects';
    for(const mesh of [this.smoke,this.glow,this.pieces]){
      mesh.count=0;mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.root.add(mesh);
    }
    this.glow.setColorAt(0,this.tint);this.pieces.setColorAt(0,this.tint);
  }

  register(root:THREE.Group,b:BuildingState) {
    const furnace=furnaceBurning(b);
    const door=buildableById(b.definitionId).boundaryClass==='door';
    const house=b.definitionId==='barn'||b.definitionId==='warehouse';
    if(!furnace && !door && !house)return;
    root.updateMatrix();
    const at=(x:number,y:number,z:number)=>new THREE.Vector3(x,y,z).applyMatrix4(root.matrix);
    this.emitters.set(b.id,{
      origin:furnace?at(.5,.59,1.01):door?at(.413,1.69,.248):at(1,1.47,1.77),
      chimney:furnace?at(.5,2.08,0):null,distance:0,
    });
  }

  remove(root:THREE.Object3D,b:BuildingState){
    this.emitters.delete(b.id);
    // damageStructure writes zero to the removed object. Salvage, upgrades,
    // repair, queue changes and normal visual replacement never do.
    if(b.hp!==0)return;
    const def=buildableById(b.definitionId);
    root.updateMatrix();
    const wall=def.layer==='boundary';
    const center=wall?root.position.clone():new THREE.Vector3((def.tilesWide-1)/2,0,(def.tilesHigh-1)/2).applyMatrix4(root.matrix);
    if(this.fallen.length>=4)this.fallen.shift();
    this.fallen.push({center,angle:root.rotation.y,age:0,wall,
      timber:def.material!=='stone'&&def.material!=='metal'&&b.definitionId!=='furnace'});
  }

  update(x:number,z:number,camera:THREE.Camera,time:number,dt:number,reduced:boolean) {
    const near=this.nearest, pose=this.pose;
    near.length=0;
    for(const source of this.emitters.values()){
      source.distance=(source.origin.x-x)**2+(source.origin.z-z)**2;
      if(source.distance>24**2)continue;
      let j=0;
      while(j<near.length&&near[j]!.distance<=source.distance)j++;
      if(j>=4)continue;
      near.splice(j,0,source);
      if(near.length>4)near.pop();
    }
    const t=reduced?0:time/1000;
    let haze=0,sparks=0,count=0;
    pose.quaternion.copy(camera.quaternion);
    for(let j=0;j<4;j++){
      const source=near[j],lamp=this.finishes.lamps[j]!;
      if(!source){lamp.w=0;continue;}
      const {origin:o,chimney:flue}=source;
      const strength=(1+.084*Math.sin(t*14+j)+.061*Math.cos(t*21-j))*(flue?1.26:.72);
      lamp.set(o.x,o.y,o.z,strength);
      pose.position.copy(o);pose.scale.setScalar(flue?1.24:.56);pose.updateMatrix();
      this.glow.setMatrixAt(sparks,pose.matrix);
      this.glow.setColorAt(sparks++,this.tint.setRGB(.4,.104,.015).multiplyScalar(strength));
      if(!flue||reduced)continue;
      for(let i=0;i<6;i++){
        const f=(t*.51+i/6+j*.27)%1, size=(.24+.9*f)*Math.sin(Math.PI*f);
        pose.position.set(flue.x+.38*f*f+.086*Math.sin(t*2+i),flue.y+f*1.88,flue.z+.086*Math.cos(t+i));
        pose.scale.set(size,size*1.24,1);pose.updateMatrix();this.smoke.setMatrixAt(haze++,pose.matrix);
      }
      for(let i=0;i<8;i++){
        const f=(t*(.89+(i%3)*.31)+i*.17)%1;
        pose.position.set(flue.x+.18*Math.sin(i*5+f*3),flue.y+f*.85,flue.z+.13*Math.cos(i*3));
        pose.scale.set(.039*(1-f),.11*(1-f),1);pose.updateMatrix();
        this.glow.setMatrixAt(sparks,pose.matrix);
        this.glow.setColorAt(sparks++,this.tint.setRGB(2.8,1.05,.18));
      }
    }
    if(reduced)this.fallen.length=0;
    for(let i=this.fallen.length-1;i>=0;i--){
      const event=this.fallen[i]!, age=event.age+=dt;
      if(age>=1.06){this.fallen.splice(i,1);continue;}
      const {center,angle,timber,wall}=event;
      for(let k=0;k<16;k++){
        const a=k*2.4, h=wall?.14+Math.floor(k/4)*.265:.25+(k%6)*.23;
        const offset=(k%4-1.5)*.24;
        const fall=Math.max(0,age-.045*(k%4));
        const size=Math.min(1,(1.06-age)*4);
        pose.position.set(center.x+offset*Math.cos(angle)+fall*.84*Math.cos(a),
          Math.max(.045,center.y+h+fall*(1.24+Math.sin(a)-5.7*fall)),
          center.z-offset*Math.sin(angle)+fall*.84*Math.sin(a));
        pose.rotation.set(fall*(k%4+1),angle+fall*Math.sin(a),fall*Math.cos(a)*3);
        pose.scale.set(timber?.42:.225,timber?.064:.182,.135).multiplyScalar(size);
        pose.updateMatrix();this.pieces.setMatrixAt(count,pose.matrix);
        this.pieces.setColorAt(count++,this.tint.setHex(timber?(k%2?0xbf8848:0x7a462c):(k%2?0x879084:0x555e61)));
      }
    }
    this.pieces.count=count;this.glow.count=sparks;this.smoke.count=haze;
    for(const m of [this.smoke,this.glow,this.pieces]){
      m.visible=m.count>0;
      if(m.visible){m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true;}
    }
  }

  clear(){
    this.emitters.clear();this.nearest.length=0;this.fallen.length=0;
    for(const lamp of this.finishes.lamps)lamp.w=0;
    this.smoke.count=this.pieces.count=this.glow.count=0;
  }

  dispose(){
    this.finishes.dispose();this.soft.dispose();
    for(const mesh of [this.smoke,this.glow,this.pieces]){
      mesh.dispose();mesh.geometry.dispose();mesh.material.dispose();
    }
    this.root.removeFromParent();
  }
}
