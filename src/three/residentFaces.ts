import * as THREE from 'three';
import { Sculpt, surface, type Point } from './characterSculpt';

// The old models are available only for development comparisons.
export const peopleLook = !import.meta.env.DEV || typeof window==='undefined'
  || new URLSearchParams(window.location.search).get('people')!=='0';

function patch(cols:number,rows:number,point:(u:number,v:number)=>Point) {
  const p:number[]=[],uv:number[]=[],index:number[]=[];
  for(let j=0;j<=rows;j++) for(let i=0;i<=cols;i++) {
    p.push(...point(i/cols,j/rows));uv.push(i/cols,j/rows);
    const k=j*(cols+1)+i;
    if(i<cols && j<rows) index.push(k,k+1,k+cols+1,k+1,k+cols+2,k+cols+1);
  }
  return surface(p,uv,index);
}
const bell=(t:number)=>Math.exp(-t*t);
const shade=(color:number,value:number)=>new THREE.Color(color).multiplyScalar(value).getHex();

// Local +Z faces the visitor. Keep the eyes on the Y=0 plane for blinking.
// The jaw, cheeks, orbital rims, brow and nose share one continuous surface.
export function portrait(...args: Parameters<typeof portraitSteps>) {
  for (const _ of portraitSteps(...args)) { /* synchronous crowd builder */ }
}

export function* portraitSteps(face:Sculpt,eyes:Sculpt,hair:Sculpt,skin:number,base:number,style:string,compact=false) {
  const beard=style==='beard';
  const older=style==='silver';
  const lips=beard?0x984f3e:0xac5950;
  const brow=older?0x786456:shade(base,.63);
  const cols=compact?20:48, rows=compact?16:36;
  const skull=patch(cols,rows,(u,v)=>{
    const a=(u-.5)*Math.PI*2, y=(v-.5)*.36;
    const radius=Math.sqrt(Math.max(0,1-(y/.18)**2));
    const jaw=1-(beard?.025:.13)*THREE.MathUtils.smoothstep(-y,.04,.155);
    const x=Math.sin(a)*radius*.133*jaw;
    const front=Math.max(0,Math.cos(a));
    const eye=bell((Math.abs(x)-.051)/.033);
    const bridge=.026*bell(x/.018)*bell((y+.027)/.058);
    const nose=.029*bell(x/.022)*bell((y+.055)/.017);
    const cheek=.012*bell((Math.abs(x)-.071)/.04)*bell((y+.038)/.027);
    const chin=.04*bell((y+.147)/.039)*bell(x/.077);
    const mouth=.027*bell((y+.098)/.033)*bell(x/.07);
    const bone=eye*(.011*bell((y-.03)/.018)-.012*bell(y/.017));
    const z=.154*radius*Math.cos(a)+front*(bridge+nose+cheek+chin+mouth+bone);
    return [x,y,z];
  });
  const skinTone=new THREE.Color(skin), blush=new THREE.Color(0xc05646), tint=new THREE.Color();
  face.add(skull,p=>{
    const x=Math.abs(p.x),y=p.y;
    const flush=bell((x-.075)/.044)*bell((y+.046)/.033);
    const socket=bell((x-.052)/.038)*bell(y/.023);
    const c=tint.copy(skinTone).lerp(blush,.35*flush);
    return c.multiplyScalar(1-.35*socket-.32*THREE.MathUtils.smoothstep(Math.abs(y),.123,.18)).getHex();
  });
  face.loft([[-.267,.084,.079,-.018],[-.174,.073,.073,-.019],[-.07,.081,.077,-.03]],shade(skin,.8));
  for(const s of [-1,1]){
    yield;
    face.ellipsoid([s*.128,-.024,-.003],[.022,.045,.023],skin,[0,0,-s*.16]);
    face.ellipsoid([s*.135,-.021,.014],[.011,.026,.007],shade(skin,.59));
    face.ellipsoid([s*.015,-.061,.163],[.012,.009,.012],skin);
    face.ellipsoid([s*.012,-.067,.173],[.005,.002,.003],0x552b22);
    const x=s*.051;
    // Lower waterline and upper lash, with recessed outer corners.
    const lid=(u:number,v:number):Point=>{
      const q=u*2-1;
      return [x+.029*q,.012*(2*v-1)*(1-q*q)+s*q*.002,
        .145-.013*s*q-.008*q*q+.002*Math.sin(v*Math.PI)];
    };
    eyes.add(patch(10,3,lid),0xe6d5be);
    for(const [r,z,c] of [[.011,.148,0x30261e],[.009,.149,older?0x688889:beard?0x906039:0x647448],
      [.005,.150,0x191519]] as const) {
      eyes.add(new THREE.CircleGeometry(r,12),c,[x,0,z],[1,1,1],[0,s*.42,0]);
    }
    eyes.add(new THREE.CircleGeometry(.0026,6),0xfff7dc,[x-.003,.004,.153],[1,1,1],[0,s*.42,0]);
    for(const upper of [false,true]) {
      const path=Array.from({length:5},(_,i)=>lid(i/4,upper?1:0));
      eyes.tube(path,[.001,.002,.0023,.002,.001],upper?0x422720:shade(skin,1.12),6,4);
    }
    face.tube([[s*.021,.029,.15],[s*.048,.039,.144],[s*.068,.041,.134],[s*.091,.03,.114]],
      [.004,.007,.005,.001],brow,7,4);
    if(older) for(let i=0;i<2;i++)face.tube([[s*.036,-.017-i*.005,.145],[s*.063,-.02-i*.005,.143],
      [s*.081,-.014-i*.004,.129]],[.0006,.001,.0004],shade(skin,older?.54:.78),6,3);
  }
  const mouth=(x:number)=>.177-.03*x*x;
  for(const s of [-1,1])face.add(patch(16,4,(u,v)=>{
    const q=u*2-1;
    const h=s>0?.008+.004*bell((Math.abs(q)-.27)/.19):.012;
    return [.044*q,-.101+.004*q*q+s*h*v*(1-q*q),mouth(q)+.004*Math.sin(v*Math.PI)-v*.009];
  }),s>0?shade(lips,.78):lips);
  face.tube([[-.044,-.097,.149],[0,-.101,.18],[.044,-.097,.149]],[.0007,.0016,.0007],0x602e27,10,4);
  yield;
  // Swept hairline with a temple recess. Locks share the scalp draw.
  hair.add(patch(compact?18:36,9,(u,v)=>{
    const a=(u-.5)*Math.PI*2;
    const edge=-.36+1.02*Math.cos(a)-.16*bell((Math.abs(a)-1)/.22);
    const t=edge+(Math.PI/2-edge)*v, r=Math.cos(t)*(.149+.004*Math.sin(a*17+v*5));
    return [r*Math.sin(a),.204*Math.sin(t),r*Math.cos(a)*1.16-.012];
  }),(_p,t)=>shade(base,.68+.42*t.y+.14*Math.cos(t.x*100+t.y*8)));
  if(!compact)for(const s of [-1,1])for(let i=0;i<9;i++){
    const f=i/9;
    hair.tube([[s*.006,.137+f*.048,.108-f*.074],[s*.086,.114+f*.045,.109-f*.067],
      [s*.138,.048+f*.04,.038-f*.066],[s*.126,-.035,-.055-f*.026]],
      [.008,.013,.011,.003],shade(base,.75+(i%3)*.24),9,4);
  }
  if(style==='bun'||older)hair.ellipsoid([0,.116,-.141],[.091,.082,.087],base);
  if(style==='bob'||style==='braid')for(const s of [-1,1]){
    hair.tube([[s*.115,.081,-.048],[s*.12,-.048,-.1],[s*.112,-.179,-.083]],
      [.036,.048,.036],base,8,6);
  }
  if(style==='braid')for(let i=0;i<8;i++)hair.ellipsoid([.136+.012*(i%2),-.072-i*.038,-.014+i*.031],
    [.031,.052,.042],shade(base,i%2?.85:1.2));
  if(beard) {
    hair.loft([[-.202,.014,.018,.079],[-.174,.071,.062,.081],[-.139,.098,.087,.066],
      [-.119,.107,.095,.054]],base,[0,0,0],'y',16);
    for(const s of [-1,1]){
      hair.tube([[s*.118,-.027,.048],[s*.105,-.096,.07],[s*.057,-.148,.122]],
        [.013,.027,.029],base,7,6);
      hair.tube([[0,-.085,.17],[s*.025,-.086,.165],[s*.052,-.103,.142]],
        [.006,.011,.005],shade(base,.82),7,5);
    }
  }
}

// Use rest coordinates so cloth detail follows elbow, knee and cape deformation.
export function residentSurface(material:THREE.Material, kind:'skin'|'hair'|'cloth'|'crowd') {
  const compile=material.onBeforeCompile, key=material.customProgramCacheKey();
  material.customProgramCacheKey=()=>key+':resident:'+kind;
  material.onBeforeCompile=(shader,renderer)=>{
    compile.call(material,shader,renderer);
    shader.vertexShader='varying vec3 vTailor;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nvTailor=position;');
    shader.fragmentShader='varying vec3 vTailor;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec2 local=vec2(vTailor.x+.46*vTailor.z,vTailor.y);
      float nearFade=1.-smoothstep(1.,5.,length(vViewPosition));
      vec2 grainCell=floor(local*640.);
      float fleck=fract(52.982*fract(dot(grainCell,vec2(.06711,.005837))))-.5;
      ${kind==='skin'?`
        diffuseColor.rgb*=1.+fleck*.09*nearFade;
        diffuseColor.rgb+=vec3(.032,.012,.007);
      `:kind==='hair'?`
        float strand=local.x+local.y*.19+.006*sin(local.y*32.);
        float streak=sin(strand*370.)*.12+cos(strand*1220.)*.14;
        diffuseColor.rgb*=1.+nearFade*(streak+fleck*.26);
      `:`
        vec2 thread=local*170.;
        vec2 strands=sin(thread*6.283)*max(vec2(0.),1.-fwidth(thread)*1.8);
        float seam=sin(75.*local.x+3.*sin(12.*local.y)+vTailor.z*30.);
        float fold=sin(97.*local.y+sin(28.*local.x)*2.);
        float weave=.17*(strands.x+strands.y)+fleck*.34;
        float cloth=${kind==='crowd'?'1.-smoothstep(1.29,1.40,vTailor.y)':'1.'};
        diffuseColor.rgb*=1.+nearFade*cloth*(weave+seam*.14+fold*.095-.08);
      `}
    `);
  };
}

export function finishResident(root:THREE.Group) {
  root.traverse(m=>{
    if (!(m instanceof THREE.Mesh) || !(m.material instanceof THREE.MeshStandardMaterial)) return;
    if(m.name==='resident.skin') residentSurface(m.material,'skin');
    else if(m.name==='resident.hair') residentSurface(m.material,'hair');
    else if(/tailored|trousers|satchel|cloak/.test(m.name)) residentSurface(m.material,'cloth');
  });
}
