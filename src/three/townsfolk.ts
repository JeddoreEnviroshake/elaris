import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { townBuildingsInArea, type TownBuildingId } from '../content/townBuildings';
import { isTownBuildingStanding } from '../simulation/elarisFall';
import type { GameState } from '../simulation/state';
import { effectiveBuildingDimensions } from '../simulation/buildingGeometry';
import { Sculpt } from './characterSculpt';
import { peopleLook } from './residentFaces';
import { pedestrians } from './pedestrians';

// All walks are straight, with a stop at either end. The final angle faces
// the stall, conversation partner or district landmark during the stop.
type Walk = readonly [TownBuildingId, number, number, number, number, number, number];
export const WALKS: readonly Walk[] = [
  ['market', 83,86.9,90.5,86.9,0,0xb44d39],
  ['tavern', 70,85.9,75.9,85.9,0,0x397588],
  ['church', 65.7,76.6,65.7,82.1,-1.57,0x7b5e9c],
  ['weaponsmith', 76.6,81.6,81,81.6,3.14,0x476950],
  ['armoury', 88.8,75.4,93.4,75.4,3.14,0x954735],
  ['magic-shop', 98.6,81.1,103.8,81.1,3.14,0x69488d],
  ['market', 95.7,87.2,95.7,83.6,0,0x3a826f],
  ['arena', 71.7,96.5,76.5,92.5,1.57,0x994345],
  ['tavern', 82,99.5,89.7,99.5,0,0x587a47],
  ['church', 68,83.7,76.8,83.7,3.14,0x976036],
  ['tavern', 74.3,89.3,77.1,89.3,0,0x8063a2],
  ['market', 99,84.5,108,84.5,1.57,0x356578],
];

/** Hysteresis keeps the crowd from repeatedly changing at the frame cap. */
export class CrowdBudget {
  private slow = 0;
  private fast = 0;
  private pressure = 0;
  limit = 12;
  step(ms: number, mobile: boolean, capped: boolean): number {
    const target = capped ? 1000/30 : 1000/60;
    if (ms > 0 && ms < 250) {
      this.slow = ms > target*1.2 ? this.slow + ms : Math.max(0,this.slow-ms*.5);
      this.fast = ms <= target*1.1 ? this.fast + ms : Math.max(0,this.fast-3*ms);
      if (this.slow > 1200) { this.pressure = Math.min(3,this.pressure+1); this.slow = 0; }
      if (this.fast > 6000) { this.pressure = Math.max(0,this.pressure-1); this.fast = 0; }
    }
    this.limit = (mobile ? 6 : 12) - this.pressure*(mobile ? 2 : 4);
    return this.limit;
  }
}

// A single instanced draw. The joint attribute marks rigid parts by pivot
// height and swing direction. Only fabric receives the per-person dye.
function villagers() {
  const pieces: THREE.BufferGeometry[] = [];
  function part(pivot:number, swing:number, dye:number, build:(s:Sculpt)=>void) {
    const s = new Sculpt('compact');
    build(s);
    const g = s.finishGeometry(), count = g.getAttribute('position').count;
    const joints = new THREE.BufferAttribute(new Float32Array(count*3),3);
    for (let i=0;i<count;i++) joints.setXYZ(i,pivot,swing,dye);
    g.setAttribute('jointData',joints);
    pieces.push(g);
  }
  const boot=0x47312b, skin=0xd79b6e;
  part(0,0,1,s=>{
    s.loft([[.49,.27,.19],[.73,.21,.15],[1.02,.26,.16],[1.1,.15,.12]],0xffffff);

  });
  part(0,0,2,s=>s.ellipsoid([0,1.48,-.035],[.274,.105,.26],0xf1ebdc));
  part(0,0,0,s=>{
    s.add(new THREE.CylinderGeometry(.227,.237,.09,8),boot,[0,.74,0],[1,1,.76]);
    s.add(new THREE.BoxGeometry(.11,.08,.05),0xeeb95e,[0,.74,.17]);
    s.ellipsoid([0,1.29,0],[.24,.25,.224],skin);
    s.ellipsoid([0,1.36,-.069],[.258,.23,.225],boot);
    s.ellipsoid([0,1.083,0],[.245,.076,.195],0xefd392);
    for (const side of [-1,1]) s.add(new THREE.BoxGeometry(.041,.057,.026),0x30242a,[side*.087,1.3,.208]);
  });
  for (const side of [-1,1]) {
    const x=side*.119;
    part(.58,side,0,s=>{
      s.add(new THREE.CylinderGeometry(.099,.074,.42,6),0x403c47,[x,.39,0]);
      s.add(new THREE.CylinderGeometry(.098,.092,.216,6),boot,[x,.16,0]);
      s.ellipsoid([x,.078,.051],[.103,.078,.158],boot);
    });
    part(1.01,-side,1,s=>s.add(new THREE.CylinderGeometry(.106,.078,.37,6),0xefede6,[side*.272,.86,0]));
    part(1.01,-side,0,s=>s.ellipsoid([side*.272,.643,.025],[.081,.119,.086],skin));
  }
  const geometry = mergeGeometries(pieces,false)!;
  pieces.forEach(g=>g.dispose());
  const pose = new THREE.InstancedBufferAttribute(new Float32Array(WALKS.length*3),3);
  geometry.setAttribute('folkPose',pose);
  const material = new THREE.MeshLambertMaterial({vertexColors:true});
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'attribute vec3 jointData; attribute vec3 folkPose;\n' + shader.vertexShader
      .replace('#include <color_vertex>', `#include <color_vertex>
        vColor.rgb = color.rgb * mix(vec3(1.), instanceColor.rgb, min(1.,jointData.z));`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        float swing = jointData.y*folkPose.x;
        if(jointData.x>1. && jointData.y<0.) swing+=folkPose.z;
        mat2 bend=mat2(cos(swing),sin(swing),-sin(swing),cos(swing));
        objectNormal.yz=bend*objectNormal.yz;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        if(jointData.z>1.5 && instanceColor.g>instanceColor.r) transformed=vec3(0.,1.36,0.);
        transformed.yz=bend*(transformed.yz-vec2(jointData.x,0.))+vec2(jointData.x,0.);
        transformed.y+=folkPose.y*smoothstep(.15,.65,position.y);
        if(jointData.x==.58) transformed.y-=.46*(1.-cos(swing));`);
  };
  material.customProgramCacheKey=()=> 'elaris-villagers-v1';
  const mesh=new THREE.InstancedMesh(geometry,material,WALKS.length);
  mesh.name='elaris.townsfolk';
  mesh.setColorAt(0,new THREE.Color());
  mesh.frustumCulled=false;
  mesh.count=0;
  return {mesh,pose,action:undefined};
}

function resident(walk:Walk, index:number) {
  const [,ax,az,bx,bz,face,color]=walk;
  const distance=Math.hypot(bx-ax,bz-az), speed=1.05+.12*(index%4);
  const heading=Math.atan2(bx-ax,bz-az);
  const travel=distance/speed, stop=2.4+.52*(index%4);
  return {walk,heading,face,travel,stop,phase:index*3.73,scale:.89+.045*(index%5),
    tint:((index*7+4)%13)/12,stride:index*2.4,weight:0,
    color:new THREE.Color(color),x:ax,z:az,targetX:ax,targetZ:az,yaw:heading,aim:heading,
    distance:0,moving:false,visible:false};
}

export class Townsfolk {
  readonly budget=new CrowdBudget();
  private readonly batch=peopleLook ? pedestrians(WALKS.length) : villagers();
  private readonly actors: ReturnType<typeof resident>[];
  private readonly view=new THREE.Frustum();
  private readonly projection=new THREE.Matrix4();
  private readonly sphere=new THREE.Sphere(new THREE.Vector3(),1);
  private readonly transform=new THREE.Object3D();
  private last=0;
  private next=0;
  private clock=0;
  private detail=0;
  get detailedCount() { return this.detail; }
  get instances() { return this.batch.mesh; }
  get visibleCount() { return this.batch.mesh.count; }

  constructor(root:THREE.Group,state:GameState) {
    const open=new Set(townBuildingsInArea('0,0').filter(b=>isTownBuildingStanding(state,b)).map(b=>b.id));
    this.actors=WALKS.map(resident).filter(a=>open.has(a.walk[0]));
    root.add(this.batch.mesh);
  }

  update(time:number, camera:THREE.Camera, player:{x:number;z:number}, state:GameState,
    mobile:boolean, capped:boolean, reduced:boolean, indoors:boolean) {
    const {mesh,pose,action}=this.batch;
    const ms=this.last ? time-this.last : 0;
    this.last=time;
    const limit=this.budget.step(ms,mobile,capped);
    mesh.count=0;
    this.detail=0;
    if (!limit || !this.actors.length || indoors || Math.abs(player.x-85)>52 || Math.abs(player.z-85)>45) return;
    const dt=Math.min(ms*.001,.1);
    const interval=mobile ? 1/3 : .2;
    this.clock+=dt;
    this.view.setFromProjectionMatrix(this.projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    const sphere=this.sphere;
    if (this.clock>=this.next || !this.next) {
      this.next=this.clock+interval;
      for (const a of this.actors) {
        const [,ax,az,bx,bz]=a.walk;
        const half=a.travel+a.stop, t=(this.clock+a.phase)%(2*half);
        const leg=t%half, back=t>=half;
        const progress=Math.min(1,leg/a.travel);
        const f=back ? 1-progress : progress;
        a.targetX=ax+(bx-ax)*f; a.targetZ=az+(bz-az)*f;
        sphere.center.set(a.targetX,.85,a.targetZ);
        const dx=player.x-a.targetX,dz=player.z-a.targetZ;
        a.distance=dx*dx+dz*dz;
        const wasVisible=a.visible;
        a.visible=a.distance<32*32 && this.view.intersectsSphere(sphere);
        if (!a.visible) continue;
        // Leave existing player structures alone, including old saves.
        if (state.buildings.some(b=>{
          const size=effectiveBuildingDimensions(b);
          return a.targetX>b.tileX-.35 && a.targetX<b.tileX+size.tilesWide+.35
            && a.targetZ>b.tileY-.35 && a.targetZ<b.tileY+size.tilesHigh+.35;
        })) { a.visible=false; continue; }
        a.moving=leg<a.travel;
        a.aim=a.moving ? a.heading+(back?Math.PI:0) : a.face;
        if (!wasVisible) { a.x=a.targetX; a.z=a.targetZ; a.yaw=a.aim; }
      }
      // At a stop, turn to a nearby neighbour or greet a passing player.
      for (const a of this.actors) {
        if (!a.visible || a.moving) continue;
        const other=this.actors.find(b=>b!==a && b.visible && !b.moving &&
          (a.targetX-b.targetX)**2+(a.targetZ-b.targetZ)**2<9);
        if (other) a.aim=Math.atan2(other.targetX-a.targetX,other.targetZ-a.targetZ);
        else if (a.distance<6.25) a.aim=Math.atan2(player.x-a.targetX,player.z-a.targetZ);
      }
      this.actors.sort((a,b)=>a.distance-b.distance);
    }
    const blend=dt/Math.max(.00001,this.next-this.clock+dt);
    for (const a of this.actors) {
      if (!a.visible) continue;
      if (mesh.count>=limit) { a.visible=false; continue; }
      sphere.center.set(a.x,.85,a.z);
      if (!this.view.intersectsSphere(sphere)) { a.visible=false; continue; }
      const stepX=(a.targetX-a.x)*blend,stepZ=(a.targetZ-a.z)*blend;
      a.x+=stepX; a.z+=stepZ;
      a.yaw+=Math.atan2(Math.sin(a.aim-a.yaw),Math.cos(a.aim-a.yaw))*Math.min(1,dt*9);
      if ((player.x-a.x)**2+(player.z-a.z)**2<.36) continue;
      const near=this.detail<(mobile?3:6) && a.distance<14*14;
      if (near) this.detail++;
      const i=mesh.count++, t=this.clock+a.phase;
      const swing=a.moving && !reduced ? Math.sin(t*6.5)*(near ? .44 : .19) : 0;
      const gesture=!a.moving && near && !reduced ? .65+.43*Math.sin(t*4) : 0;
      if (action) {
        // A stride covers 1.16 metres. Fade the last step into a resting pose.
        a.stride+=Math.hypot(stepX,stepZ)*Math.PI*2/(1.16*a.scale);
        a.weight+=((a.moving?1:0)-a.weight)*Math.min(1,dt*10);
        const walking=reduced?0:a.weight, idle=near&&!reduced?1-walking:0;
        const wave=THREE.MathUtils.smoothstep(Math.sin(t*2.7),-.4,.9)*idle;
        pose.setXYZ(i,Math.sin(a.stride)*.39*walking,
          .015*Math.cos(2*a.stride)*walking+.006*Math.sin(t*2.3)*idle,wave*.96);
        const gaze=THREE.MathUtils.clamp(Math.sin(a.aim-a.yaw)*.46+.115*Math.sin(t*1.82),-.5,.5);
        action.setXYZW(i,-Math.cos(a.stride)*walking,near&&!reduced?gaze:0,
          reduced?1:THREE.MathUtils.smoothstep(Math.abs(t%4.2-2),.009,.098),a.tint);
      } else pose.setXYZ(i,swing,near && !reduced ? .016*Math.sin(t*(a.moving?13:2.4)) : 0,gesture);
      this.transform.position.set(a.x,0,a.z);
      this.transform.rotation.y=a.yaw;
      this.transform.scale.setScalar(a.scale);
      this.transform.updateMatrix();
      mesh.setMatrixAt(i,this.transform.matrix);
      mesh.setColorAt(i,a.color);
    }
    if (mesh.count) {
      pose.needsUpdate=true;
      if(action)action.needsUpdate=true;
      mesh.instanceColor!.needsUpdate=true;
      mesh.instanceMatrix.needsUpdate=true;
    }
  }
}
