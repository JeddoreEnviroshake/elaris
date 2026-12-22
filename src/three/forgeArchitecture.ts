import * as THREE from 'three';
import { CraftGeometry } from './craftGeometry';
import { Sculpt, type Point } from './characterSculpt';
import { acquire } from './gateSurfaces';

const basalt=0x39373d, iron=0x252831, ash=0x80746a, copper=0xb46938, brass=0xe5a653;
const coal=0xff4910, flame=0xffac32;
const front:Point=[0,0,0];

// The forked furnace crest repeats above the gate, each threshold and the crucible.
function crest(c:CraftGeometry, glow:Sculpt, x:number,y:number,z:number,r:number) {
  c.add(new THREE.CylinderGeometry(r,r,.25*r,12),iron,[x,y,z],[1,1,1],[Math.PI/2,0,0]);
  c.ring([x,y,z+.15*r],r,.085*r,copper,front);
  for(const s of [-1,1]) {
    c.box([x+s*.45*r,y-.14*r,z+.18*r],[r*.17,r*1.13,r*.12],brass,[0,0,-s*.44]);
    glow.add(new THREE.OctahedronGeometry(),coal,[x+s*.32*r,y-.23*r,z+.24*r],
      [.14*r,.53*r,.11*r],[0,0,-s*.37]);
  }
  glow.add(new THREE.OctahedronGeometry(),flame,[x,y+.08*r,z+.24*r],[.23*r,.75*r,.19*r]);
}

export function buildFireGate(c:CraftGeometry, glow:Sculpt, z:number) {
  // Exhaust stacks above the cliff, firebrick grates in the buttresses.
  for (const s of [-1,1]) {
    const x=s*8.36;
    c.box([x,5.36,z-.54],[4.58,10.72,3.67],basalt);
    c.box([x,5.54,z+1.33],[3.46,8.32,.21],iron);
    for(const d of [-1,1]) {
      c.box([x+1.84*d,5.35,z+1.26],[.52,10.65,.82],ash);
      c.box([x+1.84*d,5.35,z+1.7],[.12,9.64,.12],copper);
    }
    for(let i=-2;i<=2;i++) {
      const h=4.75-Math.abs(i)*.82;
      glow.add(new THREE.BoxGeometry(.36,h,.12),p=>p.y>0?0x9c260b:i%2?flame:0xffdb72,
        [x+i*.54,3.24+h/2,z+1.47]);
      c.box([x+i*.54,3.51+h,z+1.51],[.48,.48,.28],copper,[0,0,.785]);
    }
    for(const y of [.43,1.11,2.94,4.31,8.95,10.65]){
      c.box([x,y,z-.08],[4.83,.42,3.95],y===4.31?iron:basalt);
      c.box([x,y+.19,z-.08],[4.91,.088,4.04],copper);
    }
    c.add(new THREE.CylinderGeometry(1.32,2.07,5.8,10),basalt,[x,13.46,z-.71]);
    for(const y of [11.31,13.92,15.64,16.41])
      c.add(new THREE.CylinderGeometry(1.64,1.73,.32,10),y===13.92?copper:ash,[x,y,z-.71]);
    for(let i=0;i<7;i++) {
      const a=i*2.4;
      glow.add(new THREE.OctahedronGeometry(),i%2?coal:flame,
        [x+Math.sin(a)*.79,16.48,z-.71+Math.cos(a)*.79],[.68,1.1+i%3*.71,.61],[.19,a,.22]);
    }
    for(let i=0;i<8;i++){
      const a=s*(10.81+i*.94),h=3+Math.sin(i*4+s)*1.41+i*.38;
      c.add(new THREE.CylinderGeometry(.73,.99,h,6),i%2?basalt:0x594644,
        [a,h*.44,z-1.6-i*1.03],[1,1,1],[.08,i,-s*.16]);
      glow.add(new THREE.OctahedronGeometry(),coal,[a,h*.31,z-.79-i*1.03],[.065,h*.32,.081]);
    }
    const jamb=s*4.6;
    for(const y of [.38,1.32,5.19,8.5,9.62]) {
      c.box([jamb,y,z],[2.79,.34,3.96],iron);
      c.box([jamb,y+.18,z],[2.8,.075,4.02],brass);
    }
    for(const d of [-1,1]) {
      c.box([jamb+d*1.17,4.88,z+1.76],[.31,7.3,.42],basalt);
      c.box([jamb+d*1.17,4.88,z+2],[.079,7.3,.08],copper);
    }
    for(let i=0;i<6;i++) {
      const a=s*(.62+i*.91),h=4.4-i*.65;
      c.box([a,10.72+h*.5,z+.26],[.9,h,2.32],i%2?basalt:ash);
      c.box([a,10.75+h,z+.26],[.94,.16,2.5],copper);
      glow.add(new THREE.BoxGeometry(.13,h*.67,.09),coal,[a,10.86+h*.51,z+1.46]);
    }
    c.box([s*2.77,.062,z+6],[.086,.03,8.8],copper);
    // The player can still walk straight through the open gate.
    for(const depth of [7,13,19]) {
      c.box([s*4.15,4,z-depth],[.42,8,1.04],iron);
      c.box([s*3.06,7.82,z-depth],[3.45,.55,1],ash,[0,0,-s*.57]);
      glow.add(new THREE.BoxGeometry(.11,3.46,.39),coal,[s*3.92,3.25,z-depth]);
    }
  }
  c.box([0,9.32,z-11],[9,.65,18],basalt);
  c.box([0,.026,z-9.5],[7.96,.052,21.6],0x675956);
  crest(c,glow,0,11.1,z+2.42,2.08);
}

// The room decoration lives in two merged meshes. Keep the tile mask clear
// below head height, including levitation routes and the timed cooling lanes.
export function buildFoundry(vault:THREE.Group) {
  const c=new CraftGeometry(), glow=new Sculpt('compact');
  for(const [x,z] of [[80.5,140],[80.5,120],[80.5,96],[47.5,100],[47.5,86],
    [111.5,100],[111.5,84],[71.5,84],[71.5,58],[63.5,40],[89.5,56],[89.5,45],
    [89.5,20],[89.5,17]] as const) {
    for(const s of [-1,1]) {
      const a=x+2*s;
      c.box([a,4.03,z-.12],[.86,2.15,.97],basalt);
      c.box([a,4.76,z+.09],[.97,.19,.92],copper);
      c.box([x+s*1.52,4.35,z],[1.77,.39,.64],ash,[0,0,-s*.69]);
      glow.add(new THREE.BoxGeometry(.16,1.09,.13),flame,[a,3.82,z+.43]);
    }
    c.box([x,5.08,z],[5.24,.48,1.12],basalt);
    c.box([x,5.37,z],[5.43,.095,1.24],copper);
    crest(c,glow,x,5.11,z+.63,.73);
  }

  // Furnace banks sit on the wall faces. Cooling tubes carry a blue glaze.
  function bank(x:number,z:number,angle:number,cool=false) {
    const at=(u:number,y:number,d:number):Point=>[x+Math.cos(angle)*u+Math.sin(angle)*d,y,z+Math.cos(angle)*d-Math.sin(angle)*u];
    const rot:Point=[0,angle,0];
    c.box(at(0,4.8,.014),[3.1,3.9,.28],iron,rot);
    for(let i=-2;i<=2;i++){
      const h=2.63-Math.abs(i)*.47;
      glow.add(new THREE.BoxGeometry(.29,h,.08),p=>cool ? (p.y>0?0x195171:0x7efaff)
        : p.y>0 ? 0x8d170c : i%2 ? 0xffdf74 : flame,at(i*.46,3.52+h/2,.18),[1,1,1],rot);
    }
    for(const s of [-1,1])
      c.add(new THREE.CylinderGeometry(.21,.24,4.63,8),cool?0x538493:copper,at(s*1.5,5.12,.28));
    for(const y of [3.16,6.57]) c.box(at(0,y,.18),[3.85,.27,.76],ash,rot);
    c.box(at(0,4.12,.22),[2.9,.11,.14],copper,rot);
  }
  for(const [x,z,spacing] of [[80.5,96,6],[89.5,20,6.5],[89.5,20,12],[89.5,56,5.5],
    [47.5,100,4.75],[47.5,86,5],[111.5,100,4.6],[111.5,84,4.6],[89.5,6,4.2],[80.5,140,4.4]] as const)
    for(const s of [-1,1]) bank(x+s*spacing,z,0);
  for(const s of [-1,1]){
    for(const dz of [-7,0,7]) {
      bank(80.5+s*12.5,107.5+dz,-s*Math.PI/2);
      bank(89.5+s*15.5,32.5+dz,-s*Math.PI/2);
      bank(71.5+s*5.5,71+dz,-s*Math.PI/2,true);
    }
    for(const dz of [-4,4]) bank(64.5+s*8.5,48+dz,-s*Math.PI/2,true);
  }
  for(const [x,z,width] of [[80.5,105.5,25],[89.5,32.5,31],[89,64,20],[71.5,71,11],
    [48,107,16],[112,107,14],[89.5,10,15]] as const) {
    for(const dz of [-3.8,3.8]){
      c.box([x,7.64,z+dz],[width,.54,.61],iron);
      c.box([x,7.31,z+dz],[width,.11,.74],copper);
      for(const s of [-1,1]) c.box([x+s*(width/2-1.5),6.15,z+dz],[4.6,.4,.51],basalt,[0,0,-s*.79]);
    }
  }

  // A suspended ladle above the pit leaves the far door visible beneath it.
  const x=80.5,z=105.5;
  c.add(new THREE.CylinderGeometry(2.38,1.31,2.04,16),basalt,[x,5.14,z]);
  for(const [h,r] of [[4.14,1.38],[4.54,1.64],[5.92,2.35],[6.18,2.5]] as const)
    c.ring([x,h,z],r,.12,copper);
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6;
    c.box([x+Math.sin(a)*1.89,5.12,z+Math.cos(a)*1.89],[.23,2.2,.17],iron,[.48,a,0]);
  }
  for(const s of [-1,1]) {
    for(let i=0;i<9;i++) c.add(new THREE.TorusGeometry(.23,.069,4,8),copper,
      [x+s*(2.21+i*.12),6.1+i*.37,z],[1,1.33,1],[0,i%2?1.1:0,-s*.28]);
    glow.add(new THREE.CylinderGeometry(.16,.072,4.32,8),coal,[x+s*1.06,2.08,z]);
    glow.add(new THREE.CylinderGeometry(.085,.036,4.18,6),flame,[x+s*1.06,2.08,z+.077]);
  }
  glow.add(new THREE.CylinderGeometry(1.27,1.18,.12,16),flame,[x,4.09,z]);
  crest(c,glow,x,5.12,z+2.06,.73);
  // The rising flue behind Levitation echoes the gate in pale gold.
  for(let i=-4;i<=4;i++){
    const h=5.9-Math.abs(i)*.76;
    c.box([89.5+i*.48,h/2,6.01],[.42,h,.28],basalt);
    c.box([89.5+i*.48,h,6.13],[.47,.16,.45],brass);
    glow.add(new THREE.BoxGeometry(.083,h*.78,.09),p=>p.y>0?0xffeba5:0x993514,
      [89.5+i*.48,h*.53,6.19]);
  }
  for(const r of [1.4,2.45,2.63]) c.ring([89.5,.044,9.5],r,.024,brass);
  for(const mesh of c.finish(vault,'foundry')) mesh.castShadow=false;
  const hot=glow.finish(vault,'foundry.vents');
  (hot.material as THREE.Material).dispose();
  hot.material=new THREE.MeshBasicMaterial({vertexColors:true});
  hot.castShadow=false;
}

// One gate scan for the entire scene. Project before model transforms so
// the grain follows moving parts, but after instance transforms for tiles.
type Finish = 'gateway'|'wall'|'floor'|'metal'|'crust'|'vault';
const forgeVertex = `
#include <project_vertex>
vec4 rock=vec4(transformed,1.);
vec3 axis=abs(normal);
#ifdef USE_INSTANCING
  rock=instanceMatrix*rock;
  axis=abs(mat3(instanceMatrix)*normal);
#endif
vForge=rock.xyz;
vMapUv=axis.y>max(axis.x,axis.z)?rock.xz:axis.x>axis.z?rock.zy:rock.xy;
`;
const forgePigment = `
vec3 scan = texture2D(map,vMapUv*.38).rgb;
float grain = clamp(dot(scan,vec3(.25,.62,.13))*6.55,.14,2.25);
float closeUp = 1.-smoothstep(9.,32.,length(vViewPosition));
float wear = mix(1.,grain,.45+.45*closeUp);
float relief = wear*.009;
vec3 p = vForge;
vec3 spill = vec3(0.);
#if defined(FORGE_floor) || defined(FORGE_wall) || defined(FORGE_gateway)
  vec2 cut = vMapUv;
  vec2 size = vec2(1.);
  #ifdef FORGE_wall
    size=vec2(1.18,.5);
  #endif
  #ifdef FORGE_gateway
    size=vec2(1.55,.75);
  #endif
  vec2 cell = cut/size;
  #ifndef FORGE_floor
    cell.x += .5*mod(floor(cell.y),2.);
  #endif
  vec2 edge = (.5-abs(fract(cell)-.5))*size;
  float pixel = min(.095,max(fwidth(cut.x),fwidth(cut.y)));
  float joint = smoothstep(.004-.5*pixel,.037+.5*pixel,min(edge.x,edge.y)+.012*(grain-1.));
  float seam = closeUp*(1.-smoothstep(.028,.095,pixel));
  #ifdef FORGE_gateway
    seam *= p.y<.08 || abs(p.x)<10.7 && p.z>49. ? 1. : 0.;
  #endif
  wear *= mix(1.,(.22+.78*joint)*(.84+.31*fract(dot(floor(cell),vec2(.377,.721)))),seam);
  relief += .016*seam*joint;
#endif
#ifdef FORGE_gateway
  vec3 grate=vec3(abs(p.x)-8.36,p.y-5.55,p.z-53.5);
  float heat=max(0.,1.-dot(grate,grate)*.073);
  spill=vec3(3.4,.57,.11)*heat*heat;
  wear *= .68+.32*smoothstep(0.,2.,p.y+.45*grain);
#elif defined(FORGE_floor) || defined(FORGE_wall) || defined(FORGE_vault)
  // Distance to the lips, with the dark coping and painted guide bands intact.
  vec2 lip=max(abs(p.xz-vec2(80.5,105.5))-vec2(5.5,4.5),0.);
  vec2 forge=max(abs(p.xz-vec2(89.,64.))-vec2(10.,2.),0.);
  float heat=max(0.,1.-min(dot(lip,lip),dot(forge,forge))*.028-p.y*p.y*.024);
  vec3 entry=vec3(abs(p.x-80.5)-2.,p.y-3.3,p.z-140.);
  heat+=max(0.,1.-dot(entry,entry)*.064);
  spill=vec3(3.6,.72,.13)*heat*heat;
  wear *= .77+.36*smoothstep(-.6,.65,sin(.73*p.x+.27*p.z)+cos(.84*p.z+p.y));
  #ifdef FORGE_wall
    wear*=.52+.48*smoothstep(.0,1.4,p.y+.22*grain);
  #endif
#endif
diffuseColor.rgb *= wear*mix(vec3(1.),scan*5.,.19)*(1.+spill);
`;
const forgeRelief = `
#include <normal_fragment_maps>
vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition);
vec3 rx = cross(dy,normal), ry = cross(normal,dx);
float det = dot(dx,rx);
normal = normalize(normal-sign(det)*(rx*dFdx(relief)+ry*dFdy(relief))/max(abs(det),.000001));
`;

function stoneScan() {
  return typeof document==='undefined' ? new THREE.Texture() : acquire('rock_face_03_diff',512);
}
function finish(mesh:THREE.Mesh,kind:Finish,map:THREE.Texture) {
  const mat=mesh.material;
  if(!(mat instanceof THREE.MeshStandardMaterial) || mat.map) return;
  mat.map=map;
  mat.roughness=kind==='metal' ? .48 : .81;
  mat.customProgramCacheKey=()=>'fire-temple-'+kind;
  mat.onBeforeCompile=shader=>{
    const varying='varying vec3 vForge;\n';
    shader.vertexShader=varying+shader.vertexShader.replace('#include <project_vertex>',forgeVertex);
    shader.fragmentShader='#define FORGE_'+kind+'\n'+varying+shader.fragmentShader
      .replace('#include <map_fragment>',forgePigment)
      .replace('#include <normal_fragment_maps>',forgeRelief);
  };
}

export function finishFireGate(root:THREE.Group) {
  const map=stoneScan();
  root.traverse(mesh=>{
    if(!(mesh instanceof THREE.Mesh)) return;
    if(mesh.name==='temple.fire.carved') finish(mesh,'gateway',map);
    if(mesh.name.startsWith('cold-iron.')) finish(mesh,'metal',map);
  });
}

export function finishFoundry(root:THREE.Group) {
  const map=stoneScan();
  const drift={value:new THREE.Vector2()};
  root.traverse(mesh=>{
    if(!(mesh instanceof THREE.Mesh)) return;
    if(mesh.name==='temple.shell.floor') finish(mesh,'floor',map);
    else if(mesh.name==='temple.shell.walls') finish(mesh,'wall',map);
    else if(mesh.name==='core' && mesh.parent?.name==='body') {
      const core=mesh.material as THREE.MeshStandardMaterial;
      core.map=map;
      core.customProgramCacheKey=()=>'colossus-molten-core';
      core.onBeforeCompile=shader=>{
        shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`
          float molten=smoothstep(.045,.32,texture2D(map,vMapUv).r);
          totalEmissiveRadiance *= mix(vec3(.52,.07,.01),vec3(2.7,2.45,1.3),molten);
        `);
      };
    }
    else if(mesh.parent?.name==='underground.vault') finish(mesh,'vault',map);
    else if(mesh.parent?.name.startsWith('temple.part.bridge.')) {
      // The placeholder material cache is shared with the other temples.
      mesh.material=new THREE.MeshStandardMaterial({color:0x414454});
      finish(mesh,'crust',map);
    } else if(/^(door\.root-inlay|earth\.brazier|mana-well|attunement-shrine|plate\.moving-stone|pressure-plate|push-block|bramble|target-sigil|colossus\.cast|molten-heart\.rooted-pedestal|forge-seal)\.(carved|fittings)$/.test(mesh.name)) {
      if (mesh.name==='door.root-inlay.carved') mesh.material.color.setRGB(.79,.51,.54);
      finish(mesh,'metal',map);
    } else if(mesh.name==='temple.lava') {
      const mat=mesh.material as THREE.MeshBasicMaterial;
      mat.customProgramCacheKey=()=>'fire-clinker';
      mat.onBeforeCompile=shader=>{
        shader.uniforms.clinker={value:map};
        shader.uniforms.drift=drift;
        shader.fragmentShader='uniform sampler2D clinker; uniform vec2 drift;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
          float grit=texture2D(clinker,vMapUv*vec2(4.,2.)+drift).r;
          vec2 flow=vMapUv+vec2(.031,-.018)*(grit-.17);
          vec3 crust=texture2D(map,clamp(flow,.001,.999)).rgb;
          float heat=smoothstep(.025,.42,crust.g+grit*.16);
          diffuseColor.rgb*=mix(vec3(.14,.02,.009)*(.34+grit*5.),vec3(2.8,.26,.012),heat)
            +vec3(1.,.83,.16)*pow(heat,5.);
        `);
      };
    }
  });
  return drift.value;
}
