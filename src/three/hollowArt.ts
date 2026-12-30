import * as THREE from 'three';
import { Sculpt } from './characterSculpt';
import type { RaiderMotion } from './raiderRigs';
import { hollowCreatures } from './hollowStage';
import { worldLight } from './pointLightPool';
import type { RaiderKindId } from '../simulation/state';

const library=new Map<string,THREE.BufferGeometry>();
let hide:THREE.DataTexture|undefined;

export function disposeHollowArt(){
  for(const g of library.values())g.dispose();
  library.clear();
  hide?.dispose();hide=undefined;
}

// Tileable fibrous grain, with broken scale boundaries and small pits.
// RGB carries linear albedo. Green doubles as roughness, red as bump.
function grain(){
  if(hide)return hide;
  const size=256, data=new Uint8Array(size*size*4);
  let seed=451;
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const u=x*Math.PI/128,v=y*Math.PI/128;
    const ridge=Math.sin(u*16+2*Math.sin(3*v)+Math.cos(5*u+v));
    const pits=Math.cos(v*23+Math.sin(u*9)*2);
    const noise=(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
    const marbling=Math.sin(u*3+Math.cos(v*5)+ridge*.32)+Math.cos(v*4+Math.sin(u*4));
    const shade=THREE.MathUtils.clamp(141+noise*56+ridge*21+pits*13+marbling*29-
      (ridge+pits>1.36?58:0)-(noise<.04?65:0),38,255);
    const i=(y*size+x)*4;
    data[i]=data[i+1]=data[i+2]=shade;data[i+3]=255;
  }
  hide=new THREE.DataTexture(data,size,size);
  hide.wrapS=hide.wrapT=THREE.RepeatWrapping;
  hide.generateMipmaps=true;hide.minFilter=THREE.LinearMipmapLinearFilter;
  hide.magFilter=THREE.LinearFilter;hide.needsUpdate=true;
  return hide;
}

function cached(key:string,build:()=>THREE.BufferGeometry){
  let geometry=library.get(key);
  if(!geometry){geometry=build();library.set(key,geometry);}
  return geometry;
}

const ivory=0xe3ce9f,coal=0x201925,bronze=0xb39460;
type Finish=(s:Sculpt)=>void;
function jointMesh(parent:THREE.Group,key:string,material:THREE.MeshStandardMaterial,build:Finish,
  detail:'compact'|'distant'='compact'){
  const g=cached(detail==='distant'?key+'.far':key,()=>{
    const s=new Sculpt(detail); build(s);
    const g=s.finishGeometry();
    const p=g.getAttribute('position'),uv=g.getAttribute('uv');
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
      uv.setXY(i,2.7*x+1.36*z,2.7*y-.95*z);
    }
    return g;
  });
  const mesh=new THREE.Mesh(g,material);
  mesh.userData.sharedModelGeometry=mesh.userData.sharedModelTextures=true;
  mesh.name='hollow.'+key+(detail==='distant'?'.far':'');
  mesh.castShadow=mesh.receiveShadow=true;
  parent.add(mesh);return mesh;
}

function skin(){
  const map=grain();
  const m=new THREE.MeshStandardMaterial({map,roughnessMap:map,bumpMap:map,bumpScale:.009,
    vertexColors:true,roughness:.82,side:THREE.DoubleSide});
  // Night bounce at grazing angles keeps the outer silhouette legible.
  m.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      float rim=pow(1.-abs(clamp(dot(normal,normalize(vViewPosition)),-1.,1.)),3.);
      outgoingLight+=diffuseColor.rgb*.052+vec3(.016,.038,.052)*rim;
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey=()=> 'hollow-hide-1';
  return m;
}

function mask(s:Sculpt,kind:RaiderKindId,skin:number,plate:number){
  const brute=kind==='breaker', lean=kind==='stalker'||kind==='poacher';
  const w=brute?.217:lean?.155:.191;
  const eye=brute?.09:lean?.075:.07, y=lean?.06:brute?0:.01,z=brute?.18:lean?.14:.15;
  s.loft([[-.188,w*.33,.04,.099],[-.137,w*.6,.105,.074],[-.045,w,.153],
    [.063,w,.156],[.14,w*.89,.15,-.022],[.198,w*.55,.104,-.044],[.216,.01,.018,-.065]],skin);
  s.ellipsoid([0,-.095,z],[w*.65,.064,.042],coal);
  s.tube([ [0,y+.06,z-.045],[0,y-.034,z+.009],[0,-.064,z+.057] ],
    [.047,.029,.012],plate);
  for(const a of [-1,1]){
    s.ellipsoid([eye*a,y,z-.015],[.069,.052,.028],coal,[0,a*.27,a*.27]);
    s.tube([[.012*a,y+.024,z+.022],[eye*a,y+.057,z+.005],[a*w,y+.08,.04],
      [a*w*1.17,y+.13,-.105]], [.018,.047,.054,.003],plate);
    s.tube([[a*w*.92,.018,.047],[a*w*.75,-.07,z],[a*w*.46,-.169,z+.034]],
      [.054,.041,.008],plate);
    s.tube([[a*w*.58,-.085,z+.026],[a*w*.47,-.14,z+.066],[a*w*.3,-.18,z+.042]],
      [.023,.015,.001],ivory);
    for(let i=0;i<3;i++){
      const x=a*(.013+.021*i);
      s.tube([[x,-.066,z+.039],[x,-.101,z+.046],[x,-.124-i*.005,z+.036]],
        [.013,.009,.001],ivory,4,4);
    }
    // Swept keratin crest and fine hanging fibres along the jaw.
    for(let i=0;i<4;i++){
      const h=.105+i*.021;
      s.tube([[a*w*.43,h,.08-i*.05],[a*w*.86,h+.074,-.04-i*.04],
        [a*(w+.025),h+(lean?.19:.098),-.27-i*.032]],
        [.042,.034,.001],i%2?plate:skin);
      s.tube([[a*w,-.012,-.04*i],[a*w*1.08,-.11,-.07*i],[a*w*.8,-.23-i*.034,-.09*i]],
        [.017,.012,.001],i%2?coal:skin);
    }
    // Hood the eyes from above and below. Leave the glow visible in profile.
    for(const side of [-1,1]){
      s.tube([[a*(eye-.047),y-.005,z+.023],[a*eye,y+side*.024,z+.035],
        [a*(eye+.055),y+.02,z+.01]],[.008,.014,.01],side===1?skin:coal);
    }
    s.ellipsoid([eye*a,y,z+.033],[.007,.024,.006],coal);
  }
}

function trunk(s:Sculpt,kind:RaiderKindId,flesh:number,plate:number){
  const brute=kind==='breaker', dig=kind==='scavenger'||kind==='drifter';
  const w=brute?.412:dig?.248:.205,h=brute?.46:dig?.295:.40;
  s.loft([[-.19,w*.49,w*.44],[-.08,w*.71,w*.56],[.074,w*.64,w*.52],
    [h*.72,w,w*.68],[h,w*1.07,w*.61],[h+.08,w*.72,w*.48],
    [h+.235,w*.42,w*.39,.055]],flesh);
  for(const a of [-1,1]){
    s.ellipsoid([a*w*.45,h*.81,w*.42],[w*.57,w*.36,w*.33],flesh,[0,0,a*.16]);
    for(let i=0;i<4;i++){
      const y=h*.68-i*.062;
      s.tube([[a*w*.05,y-.032,w*.62],[a*w*.58,y,w*.51],[a*w*.87,y+.074,.005]],
        [.009,.023,.008],i===3?bronze:plate);
    }
    for(let i=0;i<3;i++){
      const x=a*w*(.72+.18*i);
      s.ellipsoid([x,h+.055-i*.047,-.042],[w*.58,w*.32,w*.72],
        i%2?plate:flesh,[0,0,-a*.38]);
      s.tube([[x,h,-.096],[x*1.14,h+.124,-.15],[x*1.37,h+.235-i*.055,-.29]],
        [w*.23,w*.138,.003],plate);
    }
    for(let i=0;i<5;i++)s.ellipsoid([a*w*.5,.11*i,-w*.51],[w*.55,.11,.083],
      plate,[.42,0,a*.35]);
    s.tube([[a*w*.8,h+.09,-.11],[a*w*.7,h+.10,.092],[a*w*.32,h*.63,w*.75],
      [a*.014,.09,w*.68]],[.031,.034,.032,.025],0x694339);
    s.ellipsoid([a*w*.37,h*.68,w*.78],[.024,.024,.018],bronze);
  }
  if(brute){
    for(const side of [-1,1])for(let i=0;i<3;i++){
      const x=side*(.33+i*.094);
      s.add(new THREE.DodecahedronGeometry(1),i%2?0x534846:0x847772,[x,.561-i*.036,.012],
        [.168,.084,.263],[0,.14*i,-side*(.16+i*.23)]);
      s.ellipsoid([x,.55-i*.04,.263],[.021,.021,.019],bronze);
    }
  }
  for(let i=-2;i<=2;i++){
    const x=i*w*.28;
    s.loft([[-.236+Math.abs(i)*.04,w*.126,.021,.028],[-.102,w*.18,.023,0],
      [.02,w*.169,.035,-.01]],i%2?0x47332f:0x78533b,[x,0,w*(.65-.06*Math.abs(i))]);
  }
  s.ellipsoid([0,.075,w*.64],[.053,.064,.02],bronze);
  s.ellipsoid([0,.075,w*.69],[.032,.046,.018],0x374d51);
}

function limb(s:Sculpt,a:number,length:number,r:number,leg:boolean,flesh:number,plate:number,kind:RaiderKindId){
  const end=-length;
  s.tube([[0,.035,0],[a*r*.26,end*.22,0],[a*r*.45,end*.49,leg?.066:-.086],
    [a*r*.59,end*.69,leg?-.025:-.042],[a*r*.61,end,.015]],
    [r*.82,r*1.18,r*.75,r,r*.56],flesh,14,7);
  s.ellipsoid([a*r*.61,end*.59,leg?.077:.01],[r*.97,r*1.5,r*.76],plate,[.22,0,a*.06]);
  for(let i=0;i<2;i++){
    s.add(new THREE.CylinderGeometry(r*.94,r*.85,.038,8),i?bronze:coal,
      [a*r*.57,end*(.76+i*.076),-.01]);
  }
  const spread=kind==='scavenger'&&!leg?.065:r*.56;
  s.ellipsoid([a*r*.6,end+.02,.048],[r*1.14,r*.71,r*1.27],plate);
  for(let i=-1;i<=1;i++){
    const x=a*r*.6+i*spread;
    const reach=leg?r*1.74:kind==='stalker'||kind==='poacher'?.31:kind==='scavenger'?.26:.16;
    s.ellipsoid([x,end+.022,.083],[r*.39,r*.5,r*.73],flesh);
    s.tube([[x,end+.029,.075],[x*1.12,end-(leg?.006:.073),.12],
      [x*1.22,end-(leg?.012:reach*.91),.09+reach*(leg?.77:.47)]],
      [r*.36,r*.29,.002],ivory);
  }
}

type Motion=(time:number,motion:RaiderMotion,still:number,progress:number)=>void;
type Detail={near:THREE.Mesh[];far:THREE.Mesh[];distant:boolean};
const lod=new WeakMap<THREE.Group,Detail>();

/** Swap `near` meshes for `far` ones at the distance the Hollow do. */
export function registerRaiderDetail(root:THREE.Group,near:THREE.Mesh[],far:THREE.Mesh[]){
  lod.set(root,{near,far,distant:false});
}

export function raiderDetail(root:THREE.Group,distanceSquared:number,performance:boolean){
  const detail=lod.get(root);
  if(!detail)return;
  const limit=(performance?10:17)-(detail.distant?1:0);
  const distant=distanceSquared>limit*limit;
  if(distant===detail.distant)return;
  detail.distant=distant;
  for(const mesh of detail.near)mesh.visible=!distant;
  for(const mesh of detail.far)mesh.visible=distant;
}
type Joints=Record<string,THREE.Group>;

// Preserve the authored joint pivots and the simulation-driven attack curves.
// Only replace the rigid surfaces. Drifters share the Scavenger skeleton and
// Poachers the Stalker's, so each roamer wears its cousin's build in its own hide.
export function dressRaider(kind:RaiderKindId,root:THREE.Group,joints:Joints,glow:THREE.MeshStandardMaterial):Motion|undefined{
  if(!hollowCreatures)return;
  const m=skin();
  const brute=kind==='breaker',dig=kind==='scavenger',spit=kind==='spitter';
  const drift=kind==='drifter',poach=kind==='poacher';
  // Scavenger skeleton: its own pose drives the arms, so the dress leaves them be.
  const crouch=dig||drift;
  const flesh=brute?0x754d48:dig?0x906247:spit?0x528575:drift?0x6c6250:poach?0x4f5c44:0x46536a;
  const plate=brute?0x958781:dig?0xb39369:spit?0x3f6863:drift?0x8e866c:poach?0x727b58:0x657583;
  const torso=(spit?joints.body:joints.torso)!;
  const detail:Detail={near:[],far:[],distant:false};
  lod.set(root,detail);
  // The old rigid surfaces never show again: every piece below is sculpted
  // twice, and the coarse twin stands in at range so the look holds at any distance.
  root.traverse(child=>{
    if(child instanceof THREE.Mesh && child.material!==glow && !(spit && child.parent===torso && child.name==='spitter.jaw'))
      child.visible=false;
  });
  const piece=(group:THREE.Group,key:string,build:Finish)=>{
    const mesh=jointMesh(group,kind+'.'+key,m,build);
    const far=jointMesh(group,kind+'.'+key,m,build,'distant');
    far.visible=false;far.castShadow=false;
    mesh.userData.far=far;
    detail.near.push(mesh);detail.far.push(far);
    return mesh;
  };
  root.userData.hollow=true;
  const shadow=new THREE.Mesh(cached('contact',()=>new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2)),
    new THREE.MeshBasicMaterial({color:0x100e16,transparent:true,opacity:.71,depthWrite:false}));
  shadow.material.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec2 vFoot;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nvFoot=position.xz;');
    shader.fragmentShader='varying vec2 vFoot;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',
      'diffuseColor.a*=1.-smoothstep(.006,.24,dot(vFoot,vFoot));\n#include <opaque_fragment>');
  };
  shadow.name='hollow.contact'; shadow.userData.sharedModelGeometry=true;
  shadow.scale.setScalar(brute||spit?1.55:1.09);shadow.position.y=.016;
  root.add(shadow);detail.near.push(shadow);
  if(spit)return dressSpitter(torso,glow,piece);
  const head=joints.head!;
  piece(head,'mask',s=>{
    mask(s,kind,flesh,plate);
    for(const a of [-1,1]){
      if(dig){
        s.ellipsoid([a*.107,.126,-.062],[.154,.119,.203],plate,[.14,a*.21,.23*a]);
        s.tube([[.04*a,-.055,.162],[.063*a,-.117,.254],[.081*a,-.083,.298]],
          [.038,.024,.001],ivory);
      }else if(brute){
        s.tube([[a*.133,.105,-.005],[a*.252,.163,-.055],[a*.298,.268,-.139],
          [a*.277,.314,-.23]],[.084,.062,.036,.002],plate,12);
      }else{
        for(let k=0;k<4;k++)s.tube([[a*.115,.09,-.03],[a*.14,.14+.026*k,-.117],
          [a*(.122+.035*k),.24+k*.027,-.315]],[.031,.021,.001],k%2?ivory:plate);
      }
    }
  });
  piece(torso,'mantle',s=>{
    trunk(s,kind,flesh,plate);
    s.tube([[0,head.position.y-.27,0],[0,head.position.y-.14,.03],
    [0,head.position.y,head.position.z]], [.12,.116,.094],flesh);
  });
  for(const a of [-1,1]){
    const key=a<0?'left':'right';
    piece(joints[key+'Leg']!,key+'Leg',s=>limb(s,a,brute?.82:crouch?.56:.78,brute?.146:.087,true,flesh,plate,kind));
    piece(joints[key+'Arm']!,key+'Arm',s=>limb(s,a,brute?.62:crouch?.42:.54,brute?.157:.079,false,flesh,plate,kind));
  }
  if(brute){
    piece(joints.fist!,'maul',s=>{
      s.add(new THREE.DodecahedronGeometry(.28,1),0x625650,[0,0,0],[1,1.26,.95]);
      for(let i=0;i<4;i++){
        const y=.206-i*.135;
        s.add(new THREE.DodecahedronGeometry(1),i%2?0x978978:0xb1a598,[.017,y,.187],
          [.223,.103,.16],[.19*i,.28,.08*i]);
        s.tube([[-.136,y,.292],[0,y-.04,.335],[.16,y-.025,.25]],[.012,.008,.001],0x4b362d);
      }
      s.ellipsoid([-.197,.078,.165],[.133,.19,.15],0x807263,[.34,0,-.44]);
    });
  }
  const jaw=piece(head,'mandible',s=>{
    s.ellipsoid([0,-.14,.122],[.104,.045,.082],flesh);
    for(const a of [-1,1])s.tube([[.075*a,-.14,.183],[.09*a,-.108,.224],[.098*a,-.064,.223]],
      [.021,.014,.001],ivory);
  });
  const baseY=torso.position.y;
  return (time,motion,still,draw)=>{
    const walking=motion==='walk'||motion==='charge';
    const step=walking?Math.sin(time*(dig?.025:drift?.013:brute?.009:.02))*still:0;
    const breath=Math.sin(time*(dig?.004:.0028))*still;
    torso.scale.y=1+breath*.022;
    torso.rotation.y=step*(brute?.085:.16)+(motion==='attack'?Math.sin(time*.017)*.14*still:0);
    torso.rotation.z=step*.057;
    if(dig)torso.position.y=baseY+Math.abs(step)*.041;
    head.rotation.y=-torso.rotation.y*.64+(motion==='idle'?Math.sin(time*.0017)*.103*still:0);
    head.rotation.z=-torso.rotation.z*.53;
    head.rotation.x+=(dig?-.39:drift?-.3:brute?.088:.035)+breath*.032-draw*.09;
    jaw.position.y=-.016-.012*breath-.065*draw-(motion==='attack'?.045:0);
    (jaw.userData.far as THREE.Mesh).position.y=jaw.position.y;
    if(!crouch){
      joints.leftArm!.rotation.z=-.15-step*.07;
      if(!brute)joints.rightArm!.rotation.z=.15-step*.07;
    }
    if(!crouch && !brute && motion==='windup'){
      head.rotation.x+=draw*.32;
      joints.leftArm!.rotation.z-=draw*.34;
      joints.rightArm!.rotation.z+=draw*.34;
    }
    if(brute && motion==='windup')joints.rightArm!.rotation.z=.26*draw;
    if(motion==='open'||motion==='stagger')head.rotation.z+=motion==='open'?.18:-.24;
  };
}

function dressSpitter(body:THREE.Group,glow:THREE.MeshStandardMaterial,
  piece:(parent:THREE.Group,key:string,build:Finish)=>THREE.Mesh){
  const shell=piece(body,'carapace',s=>{
    s.loft([[-.67,.02,.026],[-.46,.32,.22],[-.17,.43,.35],[.14,.41,.361],
      [.35,.36,.31],[.49,.18,.22]],0x477a66,[0,0,0],'z');
    for(let i=0;i<6;i++){
      const z=.22-i*.135,w=.42-i*.029;
      s.ellipsoid([0,.202-i*.018,z],[w,.21,.145],i%2?0x457e76:0x346462,[-.27,0,0]);
      s.tube([[0,.32,z],[0,.45,z-.05],[0,.5,z-.124]],[.061,.028,.001],0xa7c6a0);
    }
    for(const a of [-1,1])for(let i=0;i<3;i++)
      s.tube([[a*.33,.03,.36],[a*.41,.22+i*.033,.26],[a*.38,.35,.08-i*.076]],
        [.039,.024,.002],0x9dc890);
  });
  for(const child of [...body.children]){
    if(child instanceof THREE.Group){
      piece(child,child.name,s=>limb(s,Math.sign(child.position.x),.43,.089,true,0x457667,0x789889,'spitter'));
    }else if(child instanceof THREE.Mesh && child.material===glow){
      child.geometry.dispose();
      child.geometry=cached('sac',()=>new THREE.SphereGeometry(.23,18,12));
      child.userData.sharedModelGeometry=true;
      glow.map=grain();child.userData.sharedModelTextures=true;
      glow.roughness=.29;
      const ribs=piece(body,'gills',s=>{
        for(let i=0;i<12;i++){
          const a=i*Math.PI/6,x=Math.cos(a),y=Math.sin(a);
          s.tube([[x*.225,y*.225,0],[x*.191,y*.191,.137],[x*.096,y*.096,.211],[x*.045,y*.045,.227]],
            [.019,.014,.009,.005],0x436455);
        }
        s.add(new THREE.TorusGeometry(.052,.012,5,12),0x213d3c,[0,0,.224]);
        s.ellipsoid([0,0,.224],[.045,.045,.01],coal);
      });
      child.add(ribs,ribs.userData.far as THREE.Mesh);
    }else if(child instanceof THREE.Mesh && child.name==='spitter.jaw'){
      const a=Math.sign(child.position.x);
      child.geometry.dispose();
      child.geometry=cached('jaw'+a,()=>{
        const s=new Sculpt('compact');
        s.ellipsoid([0,0,0],[.223,.18,.194],0x376561);
        s.tube([[0,.088,-.03],[.09*a,.17,.06],[.155*a,.215,-.011]],[.08,.056,.004],ivory);
        s.tube([[0,.018,.11],[a*.089,-.082,.195],[0,-.247,.19]],[.075,.041,.002],ivory);
        s.ellipsoid([0,.06,.166],[.095,.078,.043],coal);
        s.ellipsoid([0,.063,.191],[.065,.051,.042],0xdaff8a);
        s.ellipsoid([0,.063,.229],[.013,.044,.014],coal);
        return s.finishGeometry();
      });
      child.material.dispose();child.material=shell.material;
      child.userData.sharedModelGeometry=child.userData.sharedModelTextures=true;
    }
  }
  const light=worldLight(0x57ffd8,.15,2.4);
  light.position.set(0,.23,.88);body.add(light);
  return (time:number,motion:RaiderMotion,still:number,draw:number)=>{
    glow.emissiveIntensity=.18+draw*1.35;
    light.intensity=.13+draw*1.06;
    body.position.y=.49+.019*Math.sin(time*.0035)*still;
    body.rotation.z=motion==='walk'?.072*Math.sin(time*.017)*still:0;
    body.rotation.y=motion==='idle'?.091*Math.sin(time*.0019)*still:0;
  };
}

