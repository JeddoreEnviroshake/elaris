import * as THREE from 'three';
import surfaceUrl from './buildingSurfaces.png';
import type { BuildingState } from '../simulation/state';
import { buildableById } from '../content/buildingParts';

// Assign each unindexed face a coating and cut direction once, before instancing.
// The three channels of the texture contain oak, limestone and hammered iron.
function cutFaces(g: THREE.BufferGeometry, id: BuildingState['definitionId'], fittings:boolean) {
  if(g.hasAttribute('finishId')) return;
  const p=g.getAttribute('position'), color=g.getAttribute('color'), uv=g.getAttribute('uv');
  const material=buildableById(id).material;
  const finish=new Float32Array(p.count);
  const a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3(),normal=new THREE.Vector3(),normal2=new THREE.Vector3();
  for(let i=0;i<p.count;i+=3) {
    a.fromBufferAttribute(p,i); b.fromBufferAttribute(p,i+1); c.fromBufferAttribute(p,i+2);
    normal.subVectors(b,a).cross(normal2.subVectors(c,a));
    const horizontal=Math.abs(normal.y)>Math.max(Math.abs(normal.x),Math.abs(normal.z));
    const side=!horizontal && Math.abs(normal.x)>Math.abs(normal.z);
    const r=color.getX(i),green=color.getY(i),blue=color.getZ(i);
    const warm=r>green*1.17 && green>blue*1.12;
    const metal=fittings || material==='metal' || (!material && blue>r*1.03);
    const stone=material==='stone'||id==='stone-bridge'||(!material && !warm && !metal);
    const kind=metal?2:stone?1:material==='thatch'?3:0;
    const u=side?2:0, v=horizontal?2:1;
    const du=Math.max(a.getComponent(u),b.getComponent(u),c.getComponent(u))-Math.min(a.getComponent(u),b.getComponent(u),c.getComponent(u));
    const dv=Math.max(a.getComponent(v),b.getComponent(v),c.getComponent(v))-Math.min(a.getComponent(v),b.getComponent(v),c.getComponent(v));
    const vertical=(kind===0||kind===3)&&dv>du;
    for(let j=i;j<i+3;j++) {
      finish[j]=kind;
      const x=p.getComponent(j,vertical?v:u),y=p.getComponent(j,vertical?u:v);
      uv.setXY(j,x*.71,y*(kind===3?2.8:.71));
    }
  }
  g.setAttribute('finishId',new THREE.BufferAttribute(finish,1));
}

const vertex = `
#include <project_vertex>
vec4 site = vec4(transformed,1.);
#ifdef USE_INSTANCING
  site = instanceMatrix * site;
  vMapUv += drift*fract(instanceMatrix[3].xz * vec2(.37,.61));
#endif
vSite = (modelMatrix*site).xyz;
vCoat = finishId;
vCut = position;
vec3 anchor=modelMatrix[3].xyz;
#ifdef USE_INSTANCING
  anchor=instanceMatrix[3].xyz;
#endif
vSeed=fract(dot(anchor,vec3(.377,.739,.619)));
`;

const fragment = `
vec3 samples = texture2D(map,vMapUv).rgb;
float timber = 1. - step(.5,vCoat) + step(2.5,vCoat);
float iron = step(1.5,vCoat)*(1.-step(2.5,vCoat));
float grain = mix(mix(samples.g,samples.b,iron),samples.r,timber);
float tone = .36 + 1.56*grain*grain;
diffuseColor.rgb *= tone;
diffuseColor.rgb *= mix(vec3(1.),vec3(1.34,.62,.32),iron*(1.-smoothstep(.31,.54,grain)));
float lightSum=0.;
for(int i=0;i<4;i++){
  vec3 delta=vSite-stove[i].xyz;
  float reach=max(0.,1.-dot(delta,delta)*.115);
  lightSum+=stove[i].w*reach*reach;
}
vec3 reflectedFire = vec3(.62,.31,.115)*lightSum;
if(wear>0.){
  // Wounds run along the grain on timber. Masonry shears diagonally.
  vec2 q=vec2(vCut.x+vCut.z*.42,vCut.y);
  q.x=(q.x+(vSeed-.5)*.42)*mix(-1.,1.,step(.5,vSeed));
  q.y+=(fract(vSeed*3.)-.5)*.31;
  float jag=.031*sin(q.y*37.)+.054*sin(q.y*16.)+.09*(samples.g-.68);
  float seam=abs(q.x-.06+jag+(q.y-.56)*mix(.43,.04,timber));
  float branch=abs(q.x+.06+jag*.64-(q.y-.66)*.92)+max(0.,.48-q.y);
  if(wear>.55)seam=min(seam,branch);
  float chip=(1.-smoothstep(.012,.065,seam))*wear;
  float split=(1.-smoothstep(.004,.019,seam))*wear;
  diffuseColor.rgb *= 1.-.31*wear-.43*chip;
  diffuseColor.rgb += vec3(.23,.105,.036)*chip*timber;
  diffuseColor.rgb *= 1.-.96*split;
  reflectedFire *= 1.-split;
}
`;

export class BuildingFinishes {
  readonly lamps=Array.from({length:4},()=>new THREE.Vector4(0,0,0,0));
  private map?:THREE.Texture;

  apply(mesh:THREE.Mesh,id:BuildingState['definitionId'],wear:number) {
    const mat=mesh.material;
    if(!(mat instanceof THREE.MeshStandardMaterial)||!mat.vertexColors||mat.emissive.getHex())return;
    if(!this.map){
      this.map=typeof document==='undefined'?new THREE.Texture():new THREE.TextureLoader().load(surfaceUrl);
      this.map.wrapS=this.map.wrapT=THREE.RepeatWrapping;
      this.map.anisotropy=4;
    }
    cutFaces(mesh.geometry,id,mesh.name.endsWith('.fittings'));
    mesh.userData.sharedModelTextures=true;
    mat.map=this.map;
    mat.customProgramCacheKey=()=> 'base-finishes';
    mat.onBeforeCompile=shader=>{
      shader.uniforms.stove={value:this.lamps};
      shader.uniforms.wear={value:wear};
      // Batched parts slide the grain along so repeats do not show. Ceilings
      // were never batched before and keep the even grain they always had.
      shader.uniforms.drift={value:buildableById(id).layer==='ceiling'?0:1};
      const vary='varying vec3 vSite, vCut; varying float vCoat, vSeed;\n';
      shader.vertexShader=vary+'attribute float finishId; uniform float drift;\n'+shader.vertexShader.replace('#include <project_vertex>',vertex);
      shader.fragmentShader=vary+'uniform vec4 stove[4]; uniform float wear;\n'+shader.fragmentShader
        .replace('#include <map_fragment>',fragment)
        .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n totalEmissiveRadiance+=reflectedFire*diffuseColor.rgb;')
        .replace('#include <normal_fragment_maps>',`
          #include <normal_fragment_maps>
          #ifdef STANDARD
            vec3 across=cross(dFdy(-vViewPosition),normal);
            vec3 along=cross(normal,dFdx(-vViewPosition));
            vec3 slope=across*dFdx(grain)+along*dFdy(grain);
            float area=dot(dFdx(-vViewPosition),across);
            normal=normalize(normal-.006*sign(area)*slope/max(.00005,abs(area)));
          #endif
        `)
        .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n roughnessFactor=clamp(.86-.42*iron+.44*(grain-.7),.28,1.);');
    };
  }
  dispose(){this.map?.dispose();}
}
