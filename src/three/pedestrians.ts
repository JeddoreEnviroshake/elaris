import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Sculpt } from './characterSculpt';
import { portrait, residentSurface } from './residentFaces';

// Regions stay in the original single crowd draw. Positive joint codes are
// paired limbs, negative codes distinguish the head, eyes and optional cap.
export function pedestrians(count:number) {
  const parts:THREE.BufferGeometry[]=[];
  function add(part:Sculpt,joint:number,side=0,dye=0) {
    const g=part.finishGeometry();
    if(joint<0) g.translate(0,1.526,0);
    const attr=new THREE.Float32BufferAttribute(new Float32Array(g.getAttribute('position').count*3),3);
    for(let i=0;i<attr.count;i++)attr.setXYZ(i,joint,side,dye);
    g.setAttribute('jointData',attr);
    parts.push(g);
  }
  const skin=0xc58a64, linen=0xe1c9a2, boot=0x453029, brass=0xca9951;
  const sculpt=()=>new Sculpt('compact');
  const face=sculpt(),eyes=sculpt(),hair=sculpt(),cap=sculpt();
  portrait(face,eyes,hair,skin,0x492b21,'crop',true);
  add(face,-1,0,2);add(eyes,-2);add(hair,-3);
  cap.ellipsoid([.018,.159,-.035],[.184,.079,.184],0xffffff,[0,0,.14]);
  cap.add(new THREE.CylinderGeometry(.162,.163,.033,12),0x935d32,[0,.124,0]);
  cap.add(new THREE.CylinderGeometry(.164,.164,.008,12),brass,[0,.116,0]);
  add(cap,-4,0,1);
  const locks=sculpt();
  for(const s of [-1,1]) locks.tube([[s*.102,.094,-.065],[s*.114,-.014,-.08],[s*.113,-.171,-.051]],
    [.045,.055,.021],0x583723,7,6);
  add(locks,-5);
  const coat=sculpt(),trim=sculpt();
  coat.loft([[.615,.228,.159],[.66,.224,.158],[.866,.166,.129],[1.03,.181,.131],
    [1.181,.222,.154],[1.259,.218,.126],[1.326,.092,.084]],0xffffff);
  trim.loft([[.611,.23,.162],[.634,.23,.162]],0xb99458);
  trim.loft([[.846,.176,.138],[.925,.181,.142]],boot);
  trim.add(new THREE.BoxGeometry(.084,.061,.018),brass,[0,.882,.14]);
  trim.add(new THREE.BoxGeometry(.062,.037,.021),boot,[0,.882,.141]);
  trim.ellipsoid([-.181,.822,.076],[.065,.092,.06],0x6b4931);
  trim.loft([[1.24,.222,.153],[1.302,.176,.132],[1.365,.111,.106]],linen);
  trim.tube([[-.173,1.24,.102],[-.068,1.073,.151],[.132,.929,.104]],[.028,.03,.026],boot,7,4);
  for(const s of [-1,1]) {
    trim.tube([[s*.144,1.279,.099],[s*.091,1.172,.16],[s*.023,1.096,.151]],
      [.015,.011,.008],linen,5,4);
    const leg=sculpt(),arm=sculpt(),hand=sculpt();
    leg.loft([[.12,.066,.078],[.27,.079,.078],[.44,.066,.07],[.68,.091,.1],[.771,.098,.09]],
      0x433937,[s*.099,0,0],'y',7);
    leg.loft([[.074,.075,.084],[.166,.071,.071],[.31,.086,.085],[.33,.089,.087]],boot,[s*.099,0,0],'y',7);
    leg.ellipsoid([s*.099,.074,.042],[.079,.074,.134],boot);
    leg.ellipsoid([s*.099,.035,.054],[.082,.034,.138],0x2d2321);
    arm.loft([[.741,.054,.059],[.933,.063,.067],[1.118,.087,.091],[1.226,.081,.083],
      [1.266,.024,.042]],0xffffff,[s*.239,0,0],'y',8);
    hand.loft([[.721,.057,.061],[.785,.062,.065]],linen,[s*.239,0,0],'y',8);
    hand.ellipsoid([s*.239,.664,0],[.048,.09,.054],skin);
    hand.ellipsoid([s*.208,.675,.042],[.024,.048,.022],skin);
    add(leg,1,s);add(arm,2,s,1);add(hand,2,s,2);
  }
  add(coat,0,0,1);add(trim,0);
  const geometry=mergeGeometries(parts,false)!;
  parts.forEach(g=>g.dispose());
  const pose=new THREE.InstancedBufferAttribute(new Float32Array(count*3),3);
  const action=new THREE.InstancedBufferAttribute(new Float32Array(count*4),4);
  geometry.setAttribute('folkPose',pose);geometry.setAttribute('action',action);
  const material=new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide});
  material.customProgramCacheKey=()=> 'elaris-pedestrians-v2';
  material.onBeforeCompile=shader=>{
    shader.vertexShader=`attribute vec3 jointData,folkPose;
      attribute vec4 action;
      mat2 pivotTurn(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
      ${shader.vertexShader}`
      .replace('#include <color_vertex>',`#include <color_vertex>
        vColor.rgb=color.rgb;
        if(jointData.z==1.)vColor.rgb*=instanceColor.rgb;
        if(jointData.z==2.)vColor.rgb*=mix(vec3(.56,.43,.34),vec3(1.24,1.17,1.09),action.w);
        if(jointData.x==-3. || jointData.x==-5.)vColor.rgb*=.65+1.7*action.w;`)
      .replace('#include <beginnormal_vertex>',`#include <beginnormal_vertex>
        float code=jointData.x, side=jointData.y;
        float swing=side*folkPose.x;
        float pivot=code==1.?.75:1.21;
        float knee=code==1.?max(0.,side*action.x)*.68:0.;
        float elbow=code==2.?-.22-(side>0.?folkPose.z:0.):0.;
        float hinge=code==1.?.423:.943;
        mat2 lower=pivotTurn((knee+elbow)*(1.-smoothstep(hinge-.047,hinge+.047,position.y)));
        mat2 upper=pivotTurn(code==1.?swing-knee*.48:-swing*.82);
        mat2 turn=pivotTurn(action.y);
        if(code>0.) objectNormal.yz=upper*lower*objectNormal.yz;
        if(code<0.) objectNormal.xz=turn*objectNormal.xz;`)
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        if(code>0.) {
          transformed.yz=lower*(transformed.yz-vec2(hinge,0.))+vec2(hinge,0.);
          transformed.yz=upper*(transformed.yz-vec2(pivot,0.))+vec2(pivot,0.);
          if(code==1.) transformed.y-=.65*(1.-cos(swing));
        } else if(code<0.) {
          if(code==-2.) transformed.y=1.526+(transformed.y-1.526)*action.z;
          if(code==-4. && instanceColor.g>instanceColor.r) transformed=vec3(0.,1.58,0.);
          if(code==-5. && instanceColor.g<=instanceColor.r) transformed=vec3(0.,1.58,0.);
          transformed.xz=turn*transformed.xz;
        }
        transformed.y+=folkPose.y*smoothstep(.16,.72,position.y);`);
  };
  residentSurface(material,'crowd');
  const mesh=new THREE.InstancedMesh(geometry,material,count);
  mesh.name='elaris.townsfolk';
  mesh.setColorAt(0,new THREE.Color());
  mesh.frustumCulled=false;
  mesh.count=0;
  return {mesh,pose,action};
}
