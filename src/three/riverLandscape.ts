import * as THREE from 'three';
import grass from './riverMaterials/rocky_terrain_02_diff_1k.jpg?url';
import turfRelief from './riverMaterials/rocky_terrain_02_nor_gl_1k.jpg?url';
import gravel from './riverMaterials/forest_ground_04_diff_1k.jpg?url';
import gravelRelief from './riverMaterials/forest_ground_04_nor_gl_1k.jpg?url';

// The paired development run changes only this visual treatment.
export const riverLook = !import.meta.env.DEV || typeof window === 'undefined'
  || new URLSearchParams(window.location.search).get('landscape') !== '0';

type Shader = Parameters<THREE.Material['onBeforeCompile']>[0];
const scans = new Map<string, {map: THREE.Texture; ready: {value:number}}>();
function scan(url:string, colour:boolean) {
  const existing=scans.get(url);
  if (existing) return existing;
  const map=new THREE.Texture();
  const ready={value:0};
  const entry={map,ready};
  scans.set(url,entry);
  map.name=url;
  map.wrapS=map.wrapT=THREE.RepeatWrapping;
  map.anisotropy=4;
  if (colour) map.colorSpace=THREE.SRGBColorSpace;
  new THREE.ImageLoader().load(url,async image=>{
    let pixels: ImageBitmap | HTMLImageElement=image;
    if (!colour && typeof createImageBitmap==='function') {
      pixels=await createImageBitmap(image,{resizeWidth:512,resizeHeight:512,resizeQuality:'high',
        imageOrientation:'flipY',colorSpaceConversion:'none'}).catch(()=>image);
    }
    if (scans.get(url)!==entry) {
      if ('close' in pixels) pixels.close();
      return;
    }
    map.image=pixels;
    map.needsUpdate=true;
    ready.value=1;
  },undefined,()=>console.warn('Terrain scan unavailable',url));
  return entry;
}

/** Share the ground scans and their lifetime with the cliff materials. */
export function rockyTerrainScans() {
  return { colour: scan(grass, true), normal: scan(turfRelief, false) };
}

export function disposeRiverLandscape() {
  for (const {map} of scans.values()) {
    map.dispose();
    if (typeof ImageBitmap !== 'undefined' && map.image instanceof ImageBitmap) map.image.close();
  }
  scans.clear();
  waves?.dispose();
  waves=undefined;
}

/** Periodic height field, packed with its slopes and a coarse variation
 * channel. Built once and mipmapped to filter distant ripples. */
export function rippleField(size=128) {
  const count=size*size;
  const values=new Float32Array(count), data=new Uint8Array(count*4);
  let seed=41373;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296;
  for (const cells of [4,8,16,32,64]) {
    const lattice=Float32Array.from({length:cells*cells},()=>random()-.5);
    const sample=(x:number,y:number)=>lattice[(y%cells)*cells+x%cells]!;
    for (let i=0;i<count;i++) {
      const x=(i%size)*cells/size, y=Math.floor(i/size)*cells/size;
      const col=Math.floor(x),row=Math.floor(y);
      const a=THREE.MathUtils.smoothstep(x-col,0,1), b=THREE.MathUtils.smoothstep(y-row,0,1);
      const noise=(1-b)*((1-a)*sample(col,row)+a*sample(col+1,row))
        +b*((1-a)*sample(col,row+1)+a*sample(col+1,row+1));
      values[i]=values[i]!+noise*Math.pow(4/cells,.76);
      if (cells===8) data[4*i+3]=THREE.MathUtils.clamp(128+values[i]!*195,0,255);
    }
  }
  const height=(x:number,y:number)=>values[((y+size)%size)*size+(x+size)%size]!;
  for(let i=0;i<count;i++) {
    const x=i%size,y=Math.floor(i/size);
    data[i*4]=THREE.MathUtils.clamp(128+375*(height(x+1,y)-height(x-1,y)),0,255);
    data[i*4+1]=THREE.MathUtils.clamp(128+375*(height(x,y+1)-height(x,y-1)),0,255);
    data[i*4+2]=THREE.MathUtils.clamp(128+values[i]!*183,0,255);
  }
  const map=new THREE.DataTexture(data,size,size);
  map.wrapS=map.wrapT=THREE.RepeatWrapping;
  map.generateMipmaps=true;
  map.minFilter=THREE.LinearMipmapLinearFilter;
  map.magFilter=THREE.LinearFilter;
  map.needsUpdate=true;
  return map;
}

let waves: THREE.DataTexture | undefined;
export function waterOptics(shader:Shader, bank:boolean) {
  shader.uniforms.uWaves={value:waves??=rippleField()};
  if (bank) {
    const bed=scan(gravel,true);
    shader.uniforms.uBed={value:bed.map};
    shader.uniforms.uBedReady=bed.ready;
  }
  shader.fragmentShader='uniform sampler2D uWaves;\n'+(bank?'uniform sampler2D uBed; uniform float uBedReady;\n':'')+shader.fragmentShader;
}

// Shared by lakes, rivers and canals. Use the actual depth mask to estimate
// how much of the sky is blocked by the opposite bank. No second scene pass.
export function riverShader(bank:boolean) {
  return `
    vec3 ray=normalize(vWaterRay);
    float angle=abs(ray.y);
    float detail=smoothstep(.025,.23,angle);
    vec2 p=vWaterWorld;
    float t=uStyledWaterTime;
    vec4 swell=texture2D(uWaves,p*vec2(.118,.247)+vec2(.011,-.019)*t);
    vec2 eddy=vec2(.83*p.x+.55*p.y,.83*p.y-.55*p.x);
    vec4 wind=texture2D(uWaves,eddy*vec2(.39,.76)+vec2(-.027,.038)*t+swell.ba*.038);
    vec2 slope=(swell.rg-.5)*vec2(.23,.34)+(wind.rg-.5)*vec2(.18,.24);
    vec3 rippleNormal=normalize(vec3(slope.x*detail,1.,slope.y*detail));
    float ripple=(wind.b+swell.b-1.)*1.3;
    float crossWave=2.*swell.b-1.;
    vec3 reflected=reflect(ray,rippleNormal);
    float up=max(reflected.y,.0);
    float grazing=1.-clamp(abs(dot(ray,rippleNormal)),0.,1.);
    float fresnel=.045+.91*pow(grazing,4.);
    // Project the sky onto the moving normals. Cloud banks follow the
    // daylight tint, and the horizon remains visible in a storm.
    vec2 skyUv=reflected.xz/(up+.095)*.095-vec2(.0015,.0009)*t;
    float cloud=smoothstep(.53,.8,texture2D(uWaves,skyUv).a);
    vec3 sky=uWaterSky*mix(vec3(.94,1.,1.06),vec3(.23,.53,.9),smoothstep(.02,.56,up));
    sky=mix(sky,uWaterSky*1.48,cloud*smoothstep(.08,.32,up));
    vec3 body=diffuseColor.rgb*vec3(.33,.49,.44);
    float occlusion=0.;
    ${bank ? `
      vec2 shoreRay=reflected.xz/max(.065,up);
      float nearShore=texture2D(uWaterDepth,(p+shoreRay*.48)/160.).r;
      float farShore=texture2D(uWaterDepth,(p+shoreRay*2.7)/160.).r;
      occlusion=(1.-smoothstep(.07,.5,nearShore))*.69+(1.-smoothstep(.04,.55,farShore))*.31;
      sky=mix(sky,uWaterSky*vec3(.042,.09,.064),occlusion);
      float shallows=1.-smoothstep(.30,.76,depth+.052*ripple);
      vec3 pebbles=texture2D(uBed,p*.53+slope*.16).rgb;
      float sunlace=exp(-abs(wind.b+swell.b-.96)*23.);
      vec3 bed=pebbles*vec3(.97,1.18,.86)*(.86+.42*sunlace+.33*crossWave);
      body=mix(body,bed,shallows*.82*uBedReady);
      body*=1.-.38*shore;
      body+=uFoamColor*shore*smoothstep(.52,.83,wind.b+.16*crossWave)*.38;
      fresnel+=.09*shallows;
    ` : ''}
    float trail=clamp(dot(reflected,uWaterSun.xyz),0.,1.);
    float glitter=pow(trail,64.)*.55+pow(trail,560.)*4.;
    vec3 glint=vec3(1.,.8,.53)*uWaterSun.w*glitter*(1.-occlusion);
    diffuseColor.rgb=mix(body*uWaterLight*(1.+.21*ripple),sky,fresnel)+glint;
  `;
}

// Regional terrain retains its biome pigment under the scanned detail.
export function finishRiverGround(shader:Shader,road:boolean,physical:boolean,regional=false) {
  const earth=scan(gravel,true), turf=scan(grass,true);
  shader.uniforms.uEarth={value:earth.map};
  shader.uniforms.uTurf={value:turf.map};
  shader.uniforms.uEarthReady=earth.ready;
  shader.uniforms.uTurfReady=turf.ready;
  if (physical) {
    const soil=scan(gravelRelief,false), blades=scan(turfRelief,false);
    shader.uniforms.uEarthN={value:soil.map};
    shader.uniforms.uTurfN={value:blades.map};
    shader.uniforms.uEarthNReady=soil.ready;
    shader.uniforms.uTurfNReady=blades.ready;
  }
  const point=road?'vRoadWorld':'vMeadow';
  const mask=road?'uEarthReady':'uEarthReady*uTurfReady';
  shader.fragmentShader = `
    uniform sampler2D uEarth,uTurf;
    uniform float uEarthReady,uTurfReady;
    ${physical ? 'uniform sampler2D uEarthN,uTurfN; uniform float uEarthNReady,uTurfNReady;' : ''}
    ${shader.fragmentShader}`
    .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      roughnessFactor=mix(roughnessFactor,.92-.54*wetMargin,soilWeight);`)
    .replace('#include <normal_fragment_maps>',physical ? `#include <normal_fragment_maps>
      vec3 earthNormal=texture2D(uEarthN,soilUv).xyz;
      vec3 grassNormal=${road?'earthNormal':'texture2D(uTurfN,grassUv).xyz'};
      vec2 grassSlope=mat2(.8,-.6,.6,.8)*(grassNormal.xy*2.-1.);
      vec2 slope=mix(grassSlope,earthNormal.xy*2.-1.,looseSoil)*.81;
      float relief=soilWeight*uEarthNReady*${road?'1.':'uTurfNReady'};
      normal=normalize(normal+mat3(viewMatrix)*vec3(slope.x,0.,slope.y)*relief);` : '#include <normal_fragment_maps>')
    .replace('#include <alphahash_fragment>',`#include <alphahash_fragment>
      vec2 soilPos=${point};
      vec3 landMask=${road?'roadSurface':'groundSurface'};
      float wetMargin=smoothstep(.13,.86,landMask.b);
      float looseSoil=${road?'1.':'smoothstep(.1,.53,max(landMask.r,landMask.b)+.26*(fine-.5))'};
      vec2 soilUv=soilPos*.53;
      vec2 grassUv=mat2(.8,.6,-.6,.8)*soilPos*.165;
      float border=min(min(soilPos.x,soilPos.y),min(160.-soilPos.x,160.-soilPos.y));
      float soilWeight=${mask}*smoothstep(.5,8.,border)*(1.-smoothstep(23.,53.,length(vViewPosition)));
      vec3 soilColour=texture2D(uEarth,soilUv).rgb;
      vec3 turfColour=${road?'soilColour':'texture2D(uTurf,grassUv).rgb*vec3(1.24,1.72,1.5)'};
      ${regional&&!road ? `
        // Preserve moss, peat, straw and mineral bands. The scan supplies
        // small-scale contrast while the biome controls the broad colour.
        float grainLight=dot(turfColour,vec3(.27,.61,.12));
        turfColour=mix(turfColour,diffuseColor.rgb*clamp(grainLight*5.8,.17,2.15),.74);
      ` : ''}
      vec3 closeColour=mix(turfColour,soilColour,looseSoil);
      closeColour*=mix(vec3(1.17,1.11,1.),vec3(.44,.51,.49),wetMargin);
      closeColour*=1.-.52*landMask.g;
      diffuseColor.rgb=mix(diffuseColor.rgb,closeColour,soilWeight*.91);`);
}
