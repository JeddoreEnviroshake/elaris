import * as THREE from 'three';
import { Sculpt, type Point } from './characterSculpt';
import { CraftGeometry } from './craftGeometry';

const ivory = 0xe2e2e9, night = 0x343553, gold = 0xe4ae59, iris = 0x635b96;
const ice = 0x86edff, violet = 0xc1a1ff;

// The same six swept vanes turn over the threshold and the Hollow Spire.
// Only the vanes move. The winged frame and its suspended jewel stay fixed.
function windWheel(parent: THREE.Group, c: CraftGeometry, light: Sculpt, at: Point, r: number) {
  const [x,y,z] = at;
  const rotor = new Sculpt('compact');
  for (let i=0; i<6; i++) {
    const angle=i*Math.PI/3;
    rotor.add(new THREE.OctahedronGeometry(1), i%2 ? ice : violet,
      [-Math.sin(angle)*.52, Math.cos(angle)*.52, 0], [.145,.4,.06], [0,0,angle-.32]);
    rotor.add(new THREE.BoxGeometry(.04,.77,.05), gold,
      [-Math.sin(angle)*.48,Math.cos(angle)*.48,-.04], [1,1,1], [0,0,angle]);
  }
  const vanes=rotor.finish(parent,'storm-crown.vanes',.4,0x8270e8);
  vanes.position.set(x,y,z);
  vanes.scale.setScalar(r);
  vanes.castShadow=false;
  for (const [radius,width,color] of [[1,.065,gold],[1.14,.032,ivory],[.28,.045,gold]] as const) {
    c.add(new THREE.TorusGeometry(radius*r,width*r,6,40),color,[x,y,z]);
  }
  light.add(new THREE.OctahedronGeometry(r*.23),0xffdf8b,[x,y,z+r*.13],[1,1.42,1]);
  for (const s of [-1,1]) {
    for (let i=0;i<4;i++) {
      const a=x+s*r*(1.78-i*.11), b=y+r*(.45-i*.33);
      const tilt=-s*(1.01+i*.105);
      c.add(new THREE.OctahedronGeometry(1),i%2 ? 0xbfc6e9 : ivory,[a,b,z-r*.12],
        [.18*r,(1.22-i*.15)*r,.13*r],[0,0,tilt]);
      c.add(new THREE.OctahedronGeometry(1),gold,[a,b,z],
        [.036*r,(1.22-i*.15)*r,.04*r],[0,0,tilt]);
    }
    for(const i of [-1,0,1]) {
      const d=s*r*(1.28+i*.19), length=r*(i===0?1.15:.82);
      c.box([x+d,y-r*.51-length*.5,z-r*.18],[.035*r,length,.035*r],gold);
      light.add(new THREE.OctahedronGeometry(.095*r),ice,[x+d,y-r*.51-length,z-r*.18],[.7,2,.7]);
    }
  }
  for(const i of [-1,0,1]) {
    const h=i===0?.78:.52;
    c.add(new THREE.ConeGeometry(.16*r,h*r,5),gold,[x+i*.44*r,y+r*(1.02+h*.5),z],
      [1,1,1],[0,0,-i*.4]);
  }
  return vanes;
}

function pinnacle(c:CraftGeometry, light:Sculpt, x:number, base:number, z:number, h:number, r:number) {
  c.add(new THREE.CylinderGeometry(r*.78,r,h,8),night,[x,base+h*.5,z]);
  for(let i=0;i<8;i++) {
    const a=Math.PI*i/4;
    c.add(new THREE.OctahedronGeometry(1),i%2 ? ivory : 0x9097c0,
      [x+Math.sin(a)*r*.85,base+h*.55,z+Math.cos(a)*r*.85],[.29*r,h*.46,.23*r],[0,a,0]);
  }
  for(const t of [.06,.74,.97]) {
    c.add(new THREE.CylinderGeometry(r*1.12,r,.24*r,8),gold,[x,base+t*h,z]);
  }
  c.add(new THREE.CylinderGeometry(r*1.2,r*.85,.4*r,8),ivory,[x,base+h,z]);
  c.add(new THREE.ConeGeometry(r*1.17,r*2.6,8),iris,[x,base+h+r*1.48,z]);
  light.add(new THREE.OctahedronGeometry(r*.28),ice,[x,base+h+r*3,z],[1,2,1]);
}

// Fractured towers end in hanging shards rather than false landing platforms.
function skyIsland(c:CraftGeometry, light:Sculpt, x:number, y:number, z:number, r:number) {
  c.add(new THREE.CylinderGeometry(r,.13*r,1.72*r,7),night,[x,y-.86*r,z]);
  c.add(new THREE.CylinderGeometry(r,r*.94,.18*r,7),ivory,[x,y,z]);
  for(let i=0;i<5;i++) {
    const a=i*Math.PI*.4;
    c.add(new THREE.OctahedronGeometry(1),i%2 ? iris : 0x73719c,
      [x+r*.52*Math.sin(a),y-r*.61,z+r*.52*Math.cos(a)],[r*.29,r*(.68+i*.11),r*.29]);
  }
  pinnacle(c,light,x,y,z,r*1.55,r*.54);
  light.add(new THREE.OctahedronGeometry(r*.16),violet,[x,y-r*2,z],[1,2,1]);
}

export function buildStormGate(root:THREE.Group, c:CraftGeometry, light:Sculpt, z:number) {
  for(const s of [-1,1]) {
    pinnacle(c,light,s*7.4,0,z-1,12,1.48);
    pinnacle(c,light,s*10.6,0,z-3,7.5,1.06);
    for(const i of [0,1,2]) {
      const x=s*(3.36+i*.27);
      c.box([x,4.68,z+1.92],[.21,9.35,.33],i===1 ? gold : ivory);
    }
    for(const y of [.48,5.35,8.72]) c.box([s*4.6,y,z+1.87],[2.7,.32,.46],gold);
    c.box([s*3.25,10.14,z+2.07],[6.5,.61,.21],night);
    for(let i=0;i<5;i++) {
      c.box([s*(1+i*1.12),10.14,z+2.23],[.34,.34,.16],gold,[0,0,Math.PI/4]);
    }
    for(const i of [0,1,2]) skyIsland(c,light,s*(15+7*i),13+i*3,z-9-i*12,2.6+i*.6);
  }
  return windWheel(root,c,light,[0,14.1,z+1.5],2.96);
}

export function buildStormCrown(shell:THREE.Group) {
  const high=new THREE.Group();
  high.name='storm-crown.skyline';
  shell.add(high);
  high.add(stormSky());
  const c=new CraftGeometry(), light=new Sculpt('compact');
  for(const [x,z,width] of [[80.5,146,3],[80.5,118,3],[80.5,96,2],[21.5,62,2],
    [132.5,62,2],[80.5,76,2],[80.5,55,2],[80.5,12,9]] as const) {
    for(const s of [-1,1]) {
      pinnacle(c,light,x+s*width,2.94,z,3.3,.62);
      c.box([x+s*width*.5,6,z],[width+.14,.4,.58],night,[0,0,-s*.18]);
      c.box([x+s*width*.5,6.26,z],[width+.14,.105,.62],gold,[0,0,-s*.18]);
    }
    light.add(new THREE.OctahedronGeometry(.49),violet,[x,6+width*.09,z+.37],[1,1.8,.6]);
  }
  windWheel(high,c,light,[80.5,9.4,96],2.48);
  windWheel(high,c,light,[80.5,11.1,11.6],3.36);
  // The paired chimes mark the safe breaks on the Storm Stair.
  for(const z of [144,136.5,130,118.5]) for(const x of [77.5,83.5]) {
    c.box([x,3.8,z],[.42,1.65,.42],night);
    c.box([x,4.68,z],[.58,.2,2.6],gold);
    for(let i=-1;i<=1;i++) {
      const h=i===0?1.84:1.22;
      c.add(new THREE.CylinderGeometry(.12,.15,h,6),ivory,[x,4.62-h/2,z+i*.77]);
      light.add(new THREE.OctahedronGeometry(.19),ice,[x,4.6-h,z+i*.77]);
    }
  }
  // Elemental pennants over the four trials, in room order.
  c.box([80.5,8,76],[41,.28,.34],night);
  for(const [x,color] of [[64.5,0xbadd87],[75,0xff9950],[86,0x59e6ed],[96.5,violet]] as const) {
    c.box([x,7.9,76.1],[4,.22,.32],gold);
    for(const i of [-1,0,1]) {
      const h=i===0?4.1:3.18;
      c.box([x+i,7.8-h/2,76],[.94,h,.11],iris);
      light.add(new THREE.OctahedronGeometry(.41),color,[x+i,8.48-h,76.1],[.84,1.45,.26]);
    }
  }
  for(const x of [59.5,70,90.5,101.5]) pinnacle(c,light,x,2.9,75.5,5.1,.63);
  for(const [x,z] of [[76,145],[85,145],[69,95],[92,95],[63,102],[97.6,102],
    [12,99],[52,99],[109,99],[129,99],[13,61],[30,61],[123,61],[141,61],
    [64,47],[96,47],[55,29],[105,29],[65,11],[95,11],[75,1],[86,1]] as const) {
    pinnacle(c,light,x,2.92,z,5+(x%4),1.06);
  }
  for(const [x,z] of [[69,131],[92,136],[56,88],[106,88],[28,92],[41,121],
    [10,53],[38,52],[118,48],[147,81],[48,38],[111,22],[60,6],[99,5]] as const) {
    skyIsland(c,light,x,12+x%6,z,2.4+(x%3)*.5);
  }
  for(const mesh of c.finish(high,'storm-crown.spire')) mesh.castShadow=false;
  const gems=new THREE.Mesh(light.finishGeometry(),new THREE.MeshBasicMaterial({vertexColors:true}));
  gems.name='storm-crown.chimes';
  high.add(gems);
}

// Project the joints onto the merged façade and the instanced blocks in tile
// space. Narrow brass borders are filtered out at grazing angles.
export function finishSkyStone(mesh:THREE.Mesh) {
  const material=mesh.material as THREE.MeshStandardMaterial;
  material.roughness=.57;
  material.customProgramCacheKey=()=>'storm-crown.stone';
  material.onBeforeCompile=shader=>{
    const varying='varying vec3 vSpire;\n';
    shader.vertexShader=varying+shader.vertexShader.replace('#include <project_vertex>',`
      vec4 spire=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        spire=instanceMatrix*spire;
      #endif
      vSpire=spire.xyz;
      #include <project_vertex>
    `);
    shader.fragmentShader=varying+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 p=vSpire;
      vec3 face=abs(cross(dFdx(p),dFdy(p)));
      bool floorFace=face.y>max(face.x,face.z);
      vec2 tile=floorFace?p.xz:vec2(face.x>face.z?p.z:p.x,p.y);
      vec2 q=abs(fract(tile)-.5);
      float edge=.5-max(q.x,q.y);
      float aa=min(.12,fwidth(tile.x)+fwidth(tile.y));
      float seam=smoothstep(.002,.016+aa,edge);
      float vein=sin(7.*tile.x+3.*tile.y+1.7*sin(4.*tile.y+tile.x));
      diffuseColor.rgb*= (.48+.52*seam)*(.98+.055*vein);
      float line=floorFace?abs(q.x+q.y-.79):abs(p.y-2.74);
      float trim=1.-smoothstep(.012,.023+aa,line);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.88,.59,.27),trim*(1.-smoothstep(.025,.11,aa)));
      if(!floorFace && p.y<3.) {
        float flute=smoothstep(.13,.18,q.x)-smoothstep(.2,.24,q.x);
        diffuseColor.rgb*=.78+.29*flute+.12*p.y;
      }
    `);
  };
}

// A camera-centred sky at the far plane, rendered behind the opaque towers.
// The horizon matches the instance fog. No render targets or scrolling textures.
function stormSky() {
  const sky=new THREE.Mesh(new THREE.SphereGeometry(1,32,16),new THREE.ShaderMaterial({
    side:THREE.BackSide, depthWrite:false,
    vertexShader:`
      varying vec3 ray;
      void main() {
        ray=position;
        vec4 clip=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position=clip.xyww;
      }
    `,
    fragmentShader:`
      varying vec3 ray;
      void main() {
        vec3 dir=normalize(ray);
        float height=max(dir.y,0.);
        vec2 p=dir.xz/(.23+height);
        float band=sin(p.x*3.+sin(p.y*4.))+.5*cos(p.y*6.+p.x*3.)+.2*sin(12.*p.x+7.*p.y);
        float ridge=height+.055*band;
        vec3 sky=mix(vec3(.27,.31,.58),vec3(.035,.036,.11),smoothstep(.11,.72,height));
        sky+=vec3(.21,.13,.18)*(1.-smoothstep(.01,.046,abs(ridge-.19)));
        sky*=1.-.38*smoothstep(.19,.23,ridge);
        sky+=vec3(.12,.13,.26)*smoothstep(.3,.44,ridge)*(1.-smoothstep(.44,.48,ridge));
        gl_FragColor=vec4(mix(vec3(.021,.034,.067),sky,smoothstep(0.,.145,height)),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  }));
  sky.name='storm-crown.clouds';
  sky.frustumCulled=false;
  sky.renderOrder=100;
  return sky;
}
