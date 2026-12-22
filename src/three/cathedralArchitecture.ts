import * as THREE from 'three';
import { WATER_TEMPLE_LAYOUT } from '../content/waterTemple';
import { templeLayoutTerrain } from '../simulation/templeTerrain';
import { CraftGeometry } from './craftGeometry';
import { Sculpt, type Point } from './characterSculpt';

const slate = 0x294655, pearl = 0xc6d7c9, brass = 0xe0ae60, patina = 0x41767b;
const glass = [0x36d9d6, 0x448aea, 0x83ffed, 0xffbc63];

// A dark lead bed between two rings of cut glass. Repeated at the gate,
// above each choir and on the far wall behind the Serpent.
function rose(c: CraftGeometry, light: Sculpt, x:number, y:number, z:number, r:number) {
  c.add(new THREE.CircleGeometry(r,32),slate,[x,y,z]);
  c.add(new THREE.TorusGeometry(r,.08*r,5,32),pearl,[x,y,z]);
  c.add(new THREE.TorusGeometry(.87*r,.025*r,4,32),brass,[x,y,z+.03*r]);
  for (let i=0;i<12;i++) {
    const a=i*Math.PI/6;
    for (const outer of [false,true]) {
      const angle=outer?a+Math.PI/12:a, d=r*(outer?.73:.42);
      light.add(new THREE.OctahedronGeometry(1),outer?glass[i%3===0?3:1]!:glass[i%2===0?0:2]!,
        [x-Math.sin(angle)*d,y+Math.cos(angle)*d,z+.03*r],
        [r*(outer?.16:.099),r*(outer?.185:.31),r*.045],[0,0,angle]);
    }
  }
  light.add(new THREE.OctahedronGeometry(.145*r),0xffe696,[x,y,z+.05*r]);
}

export function buildCathedralGate(c:CraftGeometry, light:Sculpt, z:number) {
  c.box([0,15,z-1],[10,9,2],slate);
  rose(c,light,0,15.2,z+.3,3.96);
  for (const s of [-1,1]) {
    c.box([s*3.2,20,z-1],[8.2,.78,3.4],pearl,[0,0,-s*.55]);
    c.box([s*3.2,20.5,z-1],[8.5,.32,3.6],patina,[0,0,-s*.55]);
    // Bell towers, stepped buttresses and copper spires.
    for (const [offset,depth,h,w] of [[8,4,22,5.6],[14,9,14,4]] as const) {
      const x=s*offset, front=z-depth;
      c.box([x,h/2,front-w/2],[w,h,w],0x668992);
      for (const y of [.7,h*.46,h-5,h]) {
        c.box([x,y,front-w/2],[w+.85,.68,w+.85],pearl);
        c.box([x,y-.45,front-w/2],[w+.4,.2,w+.4],brass);
      }
      for(const side of [-1,1]) {
        c.box([x+side*w*.42,h/2,front],[.64,h,.88],pearl);
        c.box([x+side*w*.42,h*.2,front+.56],[.94,h*.4,1.2],patina);
      }
      for(const i of [-1,0,1]) {
        const a=x+i*w*.215, height=i===0?3.6:2.6;
        c.box([a,h-2.55,front+.06],[w*.19,4.15,.14],slate);
        light.add(new THREE.OctahedronGeometry(1),i===0?0xffcd79:0x53dce9,
          [a,h-2.55,front+.18],[w*.082,height/2,.18]);
      }
      c.add(new THREE.ConeGeometry(w*.84,w*1.75,4),0x245767,[x,h+w*.91,front-w/2],[1,1,1],[0,Math.PI/4,0]);
      light.add(new THREE.OctahedronGeometry(.55),0xffda88,[x,h+w*1.8,front-w/2],[1,2,1]);
    }
    // Recessed archivolts leave the full playable doorway clear.
    for (let j=0;j<3;j++) {
      const a=3.42+j*.38, d=z+1.92-j*.14;
      c.tube([[s*a,.25,d],[s*a,6,d],[s*a*.78,8,d],[0,9.35+j*.45,d]],.16,j===1?brass:pearl);
    }
    for(const y of [.6,5.3,8.65]) c.box([s*4.7,y,z+1.76],[2.55,.3,.55],pearl);
    for (const d of [46,52,58,64]) {
      const x=.5+s*2.9;
      c.box([x,.85,d],[.82,1.7,.82],slate);
      c.box([x,1.74,d],[1,.2,1],brass);
      light.add(new THREE.OctahedronGeometry(.42),0x68f6ee,[x,2.28,d],[1,1.65,1]);
    }
  }
}

export function buildCathedral(vault:THREE.Group) {
  const c=new CraftGeometry(), light=new Sculpt('compact');
  // Upper masonry belongs to the cutaway vault. The arches spring above
  // the three-tile walls so they never conceal a valve or a door socket.
  for(const [x,z] of [[80.5,146],[80.5,136],[80.5,120],[80.5,98],[71.5,98],
    [25.5,92],[67.5,66],[110.5,48],[102.5,14]] as const) {
    for(const s of [-1,1]) {
      c.box([x+s*2,4.03,z],[.89,2.28,.88],patina);
      for(const y of [3.16,4.75]) c.box([x+s*2,y,z],[1.06,.26,1.05],pearl);
      for(const layer of [0,1]) {
        const u=2+layer*.35;
        const path:Point[]=[[x+s*u,4.55,z],[x+s*u*.87,5.36,z],[x+s*u*.52,5.93,z],[x,6.45+layer*.34,z]];
        c.tube(path,layer?.13:.21,layer?brass:pearl);
      }
    }
    rose(c,light,x,6.6,z+.21,.74);
  }
  for(const [x,z,r] of [[76.5,146,1.38],[84.5,146,1.38],[74,136,1.6],[87,136,1.6],
    [76,98,1.92],[88,98,2.24],[27.5,76,2.12],[129,26,2.4],[150,26,2.23],
    [67.5,38,2.25],[86,70,2.23],[111,64,1.78],[95,14,2.52],[110,14,2.52],
    [102.5,1,2.34],[109.5,112,1.75]] as const) rose(c,light,x,4.36,z+.16,r);

  // Tall lancets and clustered columns down the side aisles.
  for(const [left,right,start,end,spacing] of [[74,87,148,153,4],[79,82,123,135,5],
    [66,95,101,119,6],[124,136,38,103,9],[58,78,69,84,6],[88,118,17,48,7],
    [109,112,51,63,5],[142,158,33,60,6],[50,53,10,94,12]] as const) {
    for(let z:number=start;z<end;z+=spacing) for(const s of [-1,1]) {
      const x=s===1?left:right;
      // Leave crossings and wall openings clear for the full window width.
      const behind = s===1 ? x-1 : x;
      if ([-2,-1,0,1].some(dz => templeLayoutTerrain(WATER_TEMPLE_LAYOUT,behind,z+dz)!=='rock-wall')) continue;
      c.box([x,3.8,z],[.26,5.8,2.7],slate);
      for(const i of [-1,0,1]) {
        light.add(new THREE.OctahedronGeometry(1),i===0?0x58dfdd:0x4386cf,
          [x+s*.16,4,z+i*.7],[.085,i===0?2.5:1.85,.32]);
      }
      for (const side of [-1,1]) {
        const a=z+side*1.48;
        c.add(new THREE.CylinderGeometry(.19,.28,7,7),patina,[x,3.5,a]);
        for(const y of [.5,2.8,6.45]) c.box([x,y,a],[.65,.23,.64],y===2.8?brass:pearl);
        c.tube([[x,6.5,a],[x+s*.35,7,a],[x+s*1.55,7.75,a],[x+s*2.4,10.4,a]],.18,pearl);
      }
    }
  }
  for(const mesh of c.finish(vault,'cathedral.arcades')) mesh.castShadow=false;
  const panes=new THREE.Mesh(light.finishGeometry(),new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide}));
  panes.name='cathedral.glass';
  vault.add(panes);
}


// Projection in tile space keeps the joints aligned across instanced blocks.
// Static light patterns remain still in reduced motion and cost no shadow pass.
export function glazeStone(mesh:THREE.Mesh) {
  const m=mesh.material as THREE.MeshStandardMaterial;
  m.roughness=.62;
  m.customProgramCacheKey=()=>'cathedral-stone';
  m.onBeforeCompile=shader=>{
    const varying='varying vec3 vTide;\n';
    shader.vertexShader=varying+shader.vertexShader.replace('#include <project_vertex>',`
      vec4 tidePosition=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        tidePosition=instanceMatrix*tidePosition;
      #endif
      vTide=tidePosition.xyz;
      #include <project_vertex>
    `);
    shader.fragmentShader=varying+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 p=vTide;
      vec3 n=abs(cross(dFdx(p),dFdy(p)));
      bool paving=n.y>max(n.x,n.z);
      vec2 uv=paving?p.xz:vec2(n.x>n.z?p.z:p.x,p.y*2.);
      if(!paving) uv.x+=.5*mod(floor(uv.y),2.);
      vec2 edge=.5-abs(fract(uv)-.5);
      float d=min(edge.x,edge.y);
      float aa=min(.08,fwidth(uv.x)+fwidth(uv.y));
      float joint=smoothstep(.005,.022+aa,d);
      float ripple=sin(3.1*uv.x+sin(4.*uv.y))+cos(3.3*uv.y+sin(4.2*uv.x));
      float shine=1.-smoothstep(.025,.21,abs(ripple));
      float tide=paving?.5:1.-smoothstep(.45,2.5,p.y);
      diffuseColor.rgb*=mix(vec3(1.),vec3(.52,.85,.94),tide)*(.53+.47*joint+.07*ripple);
      diffuseColor.rgb+=vec3(.02,.088,.095)*shine*tide;
      if(!paving && abs(p.y-1.66)<.034) diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.63,.46,.21),.74);
      if(paving && abs(d-.096)<.012 && aa<.06) diffuseColor.rgb*=1.3;
    `);
  };
}
