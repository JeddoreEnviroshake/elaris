import * as THREE from 'three';
import { Sculpt, type Point } from './characterSculpt';
import { finishTownMesh } from './townFinishes';

const brass = 0xd79e48, slate = 0x465963, teal = 0x26545b, cream = 0xe3cc9f;
const turn = Math.PI*2;
export const fountainTime = { value: 0 };

export function courtBench(art:Sculpt,x:number,z:number,side:number,renewed:boolean) {
  // Three sections follow the edge of the court. Stone feet survive the fall.
  for (const i of [-1,0,1]) {
    const a=i*.19, dx=x+side*3*(Math.cos(a)-1), dz=z+3*Math.sin(a);
    function plank(r:number,y:number,w:number,h:number,d:number,color:number) {
      art.add(new THREE.BoxGeometry(w,h,d),color,
        [dx+side*r*Math.cos(a),y,dz+r*Math.sin(a)],[1,1,1],[0,-side*a,0]);
    }
    if (i) plank(0,.24,.48,.43,.21,0x8b8272);
    if (!renewed) continue;
    for (const j of [-1,0,1]) plank(.157*j,.48,.145,.085,.57+j*.03,j?0x93502b:0xb96e38);
    plank(.21,.67,.09,.59,.085,0x512e22);
    for (const y of [.72,.91]) plank(.23,y,.085,.16,.611,0x9e5935);
    plank(.18,.91,.03,.05,.05,brass);
  }
  const px=x-side*.22,pz=z+1.18;
  art.add(new THREE.CylinderGeometry(.34,.25,.43,10),0x9e5738,[px,.25,pz]);
  art.add(new THREE.CylinderGeometry(.37,.37,.09,10),0xc97f52,[px,.45,pz]);
  art.add(new THREE.CylinderGeometry(.32,.32,.02,10),0x483527,[px,.50,pz]);
  if (!renewed) return;
  for (let j=0;j<22;j++) {
    const a=j*2.4, r=.29*Math.sqrt(j/22), h=.8-r*.6+.08*Math.sin(j*7);
    const cx=px+r*Math.cos(a),cz=pz+r*Math.sin(a);
    art.ellipsoid([cx,.59,cz],[.118,h-.55,.108],j%2?0x437141:0x739239);
    art.leaf([cx,.54,cz],[cx+.17*Math.cos(a),h+.03,cz+.17*Math.sin(a)],.072,0x80a142);
    for(let k=0;k<5;k++){
      const b=a+k*turn/5;
      art.add(new THREE.CircleGeometry(.041,6),j%3?0xe54660:0xfff0be,
        [cx+.041*Math.cos(b),h+.017,cz+.041*Math.sin(b)],[1,1,1],[-1.2,b,.2]);
    }
    art.add(new THREE.OctahedronGeometry(.032),0xffc347,[cx,h+.035,cz]);
  }
}

export function buildFountain(root:THREE.Group,x:number,z:number,renewed:boolean) {
  const stone = new Sculpt('compact');
  function drum(y:number,base:number,top:number,h:number,color:number) {
    stone.add(new THREE.CylinderGeometry(top,base,h,32),color,[x,y,z]);
  }
  // A continuous mortar bed keeps the street pattern out of the joints.
  drum(.025,3.69,3.65,.05,0x786e60);
  const limestone=[0xcfbc9d,0xbdae94,0xd9c6aa,0xc7b598,0xb9aa94];
  function course(inner:number,outer:number,n:number,palette:number[],offset=0) {
    const step=turn/n;
    for(let i=0;i<n;i++){
      if(!renewed && (i*7+n)%17===0) continue;
      const color=palette[(i*7+Math.floor(i/3)+n)%palette.length]!;
      const slab=new THREE.RingGeometry(inner,outer,4,1,(i+offset)*step+.003,step-.006);
      stone.add(slab,color,[x,.063,z],[1,1,1],[-Math.PI/2,0,0]);
    }
  }
  course(1.42,1.65,32,[teal]);
  course(1.66,1.74,32,[brass]);
  for(let i=0;i<4;i++) course(1.75+i*.35,2.085+i*.35,28+i*4,limestone,i%2*.5);
  course(3.15,3.23,48,[brass]);
  course(3.24,3.47,48,[teal,0x396469]);
  course(3.48,3.65,48,limestone);
  for(let i=0;i<16;i++){
    const a=i*turn/16;
    stone.add(new THREE.BoxGeometry(.15,.012,.15),cream,[x+3.355*Math.sin(a),.072,z+3.355*Math.cos(a)],
      [1,1,1],[0,a+Math.PI/4,0]);
  }
  drum(.135,1.49,1.44,.15,slate);
  drum(.24,1.44,1.33,.08,cream);
  drum(.42,1.31,1.37,.31,teal);
  drum(.55,1.39,1.39,.045,brass);
  drum(.59,1.41,1.41,.05,slate);
  // Individual coping stones with recessed joints around the pool.
  for(let i=0;i<24;i++){
    const rim=new THREE.LatheGeometry([[1.16,.59],[1.16,.7],[1.19,.73],[1.4,.73],[1.44,.69],[1.44,.6]]
      .map(([r,y])=>new THREE.Vector2(r,y)),3,i*turn/24,.254);
    stone.add(rim,limestone[i%5]!,[x,0,z]);
    if(i%2===0){
      const a=(i+.5)*turn/24;
      stone.add(new THREE.OctahedronGeometry(.105),brass,[x+1.34*Math.sin(a),.402,z+1.34*Math.cos(a)],
        [1,1.14,.44],[0,a,0]);
    }
  }
  drum(.82,.46,.28,.42,slate);
  if(renewed){
    drum(1.04,.33,.33,.07,brass);
    drum(1.26,.26,.19,.4,cream);
    drum(1.46,.23,.32,.09,brass);
    drum(1.63,.29,.78,.28,teal);
    drum(1.775,.8,.8,.05,brass);
    drum(1.85,.82,.82,.1,cream);
    drum(1.96,.21,.13,.13,teal);
    stone.add(new THREE.OctahedronGeometry(.29),brass,[x,2.32,z],[.86,1.39,.86]);
  }
  finishTownMesh(stone.finish(root,'elaris.fountain'),'stone');
  if(!renewed) return;

  const water=new Sculpt();
  for(const [r,y] of [[1.17,.669],[.75,1.907]] as const)
    water.add(new THREE.CircleGeometry(r,48),0x439fa9,[x,y,z],[1,1,1],[-Math.PI/2,0,0]);
  for(let i=0;i<4;i++){
    const a=turn*i/4;
    // Outward velocity stays constant while gravity accelerates the falling jet.
    const point=(r:number,y:number):Point=>[x+r*Math.sin(a),y,z+r*Math.cos(a)];
    water.tube(Array.from({length:11},(_,j)=>point(.63+.037*j,1.915+.031*j-.016*j*j)),
      [.069,.05,.036,.03],0x9cdeeb,16);
    water.ellipsoid(point(.995,.677),[.102,.051,.102],0xe4ffff);
    for(let j=0;j<9;j++){
      const [sx,,sz]=point(.99,.67);
      water.ellipsoid([sx+.107*Math.sin(j*2.4),.71+.095*Math.sin(j*8)**2,sz+.107*Math.cos(j*2.4)],
        [.016,.032,.016],0xd9ffff);
    }
  }
  const mesh=water.finish(root,'elaris.fountain.water',.22);
  mesh.castShadow=false;
  const material=mesh.material as THREE.MeshStandardMaterial;
  material.onBeforeCompile=shader=>{
    shader.uniforms.uTime=fountainTime;
    shader.uniforms.uCentre={value:new THREE.Vector2(x,z)};
    shader.vertexShader='varying vec3 vPool; uniform vec2 uCentre;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nvPool=position-vec3(uCentre.x,0.,uCentre.y);');
    shader.fragmentShader='varying vec3 vPool; uniform float uTime;\n'+shader.fragmentShader.replace(
      '#include <color_fragment>',`#include <color_fragment>
      vec2 p=abs(vPool.xz);
      float d=length(vec2(max(p.x,p.y)-.99,min(p.x,p.y)));
      float wave=sin(d*52.-uTime*5.+sin(p.x*32.+p.y*17.)*.45);
      float flow=sin(vPool.y*31.+uTime*12.+p.x*9.);
      diffuseColor.rgb += vPool.y<.68 ?
        vec3(.5,.8,.9)*(.05*wave+.52*smoothstep(.67,1.,wave)*exp(-d*4.)) :
        vec3(.11,.14,.15)*flow;`);
  };
}
