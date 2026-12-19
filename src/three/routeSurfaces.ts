import { hollowLandscape } from './hollowStage';
import * as THREE from 'three';
import { areaFrame } from './areaFrame';
import { disposeRiverLandscape, finishRiverGround, riverLook } from './riverLandscape';
import routeColourUrl from './assets/route-colour.png?url';
import routeSurfaceUrl from './assets/route-surface.png?url';

type SurfaceKind = 'ground' | 'gravel' | 'rock' | 'paving' | 'bank';
interface SurfaceOptions {
  kind: SurfaceKind;
  cell?: { x: number; y: number };
  origin?: THREE.Vector2;
  bounded?: boolean;
}

let maps: { colour: THREE.Texture; surface: THREE.Texture; ready: { value: number } } | undefined;
function surfaceMaps() {
  if (maps) return maps;
  const ready = { value: 0 }; let loaded = 0;
  const loader = new THREE.TextureLoader(), finish = () => { if (++loaded === 2) ready.value = 1; };
  const colour = loader.load(routeColourUrl, finish);
  const surface = loader.load(routeSurfaceUrl, finish);
  colour.colorSpace = THREE.SRGBColorSpace;
  for (const texture of [colour, surface]) {
    texture.flipY = false;
    texture.minFilter = THREE.LinearMipmapLinearFilter; texture.magFilter = THREE.LinearFilter;
    texture.anisotropy = 4;
    texture.name = texture === colour ? 'route.colour' : 'route.normal-roughness';
  }
  maps = { colour, surface, ready }; return maps;
}

/** Shared across streamed areas, released only with the renderer. Two 512px
 * maps including mipmaps use 2.67 MiB; no light, render target or new pass. */
export function disposeRouteSurfaces(): void {
  disposeRiverLandscape();
  maps?.colour.dispose(); maps?.surface.dispose(); maps = undefined;
}

/** World-space extent of the first art slice. Shared by shaders and planting. */
export function onSilverfallRoute(areaKey: string, x: number, z: number): boolean {
  if (areaKey === '0,-1') return x > 25 && x < 150 && z > 35;
  if (areaKey !== '0,0' || z > 64) return false;
  const t = THREE.MathUtils.clamp((z - 30) / 36, 0, 1);
  return Math.abs(x - (80 + t * 24.5)) < 17;
}

/** Adds fine relief to existing draws. Derivative-correct atlas sampling keeps
 * distant gravel from shimmering. Performance mode retains colour only. */
export function finishRouteSurface(material: THREE.MeshStandardMaterial, options: SurfaceOptions): THREE.MeshStandardMaterial {
  const { kind, cell = { x: 0, y: -1 }, origin = new THREE.Vector2(), bounded = false } = options;
  const reach=hollowLandscape && cell.x===1 && cell.y===0;
  // The Silverfall atlas has no coverage in Verdant Reach. Attach only
  // the Elaris river scans here, avoiding two unused samplers and varyings.
  if (reach && bounded) {
    if (riverLook && (kind==='ground' || kind==='gravel')) {
      const compile=material.onBeforeCompile,key=material.customProgramCacheKey();
      material.onBeforeCompile=(shader,renderer)=>{
        compile.call(material,shader,renderer);
        if(shader.uniforms.uWoodlandSurface)
          finishRiverGround(shader,kind==='gravel',shader.fragmentShader.includes('#include <roughnessmap_fragment>'));
      };
      material.customProgramCacheKey=()=>key+':reach-'+kind;
    }
    return material;
  }
  if (bounded && (cell.x !== 0 || (cell.y !== 0 && cell.y !== -1))) return material;
  const atlas = surfaceMaps(), compile = material.onBeforeCompile, key = material.customProgramCacheKey();
  const river = riverLook && bounded && cell.y === 0 && (kind === 'ground' || kind === 'gravel');
  const tile = kind === 'ground' ? 0 : kind === 'rock' ? 2 : kind === 'paving' ? 3 : 1;
  const scale = kind === 'rock' ? .55 : kind === 'paving' ? .25 : .42;
  material.userData.routeSurface = kind;
  material.onBeforeCompile = (shader, renderer) => {
    compile.call(material, shader, renderer);
    const physical = shader.fragmentShader.includes('#include <roughnessmap_fragment>');
    shader.uniforms.uRouteColour = { value: atlas.colour };
    shader.uniforms.uRouteSurface = { value: atlas.surface };
    shader.uniforms.uRouteReady = atlas.ready;
    shader.uniforms.uRouteFrame = { value: areaFrame.origin };
    shader.uniforms.uRouteOrigin = { value: origin };
    shader.uniforms.uRouteCell = { value: new THREE.Vector2(cell.x * 160, cell.y * 160) };
    shader.vertexShader = `varying vec3 vRoutePosition; varying vec3 vRouteAxis;
      uniform vec2 uRouteFrame; uniform vec2 uRouteOrigin; uniform vec2 uRouteCell;
      ${shader.vertexShader}`.replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 routePosition=vec4(position,1.);
        #ifdef USE_INSTANCING
          routePosition=instanceMatrix*routePosition;
        #endif
        routePosition=modelMatrix*routePosition;
        vRoutePosition=vec3(routePosition.xz-uRouteFrame-uRouteOrigin+uRouteCell,routePosition.y).xzy;
        vRouteAxis=abs(mat3(modelMatrix)*normal);`);
    shader.fragmentShader = `varying vec3 vRoutePosition; varying vec3 vRouteAxis;
      uniform sampler2D uRouteColour; uniform sampler2D uRouteSurface; uniform float uRouteReady;
      float routeHash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float routeNoise(vec2 p){
        vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(routeHash(i),routeHash(i+vec2(1.,0.)),f.x),mix(routeHash(i+vec2(0.,1.)),routeHash(i+vec2(1.)),f.x),f.y);
      }
      float routeSegment(vec2 p,vec2 a,vec2 b){ vec2 d=b-a; return length(p-a-d*clamp(dot(p-a,d)/dot(d,d),0.,1.)); }
      float routeExtent(vec2 p){
        float road=min(routeSegment(p,vec2(80.,0.),vec2(80.,30.)),routeSegment(p,vec2(80.,30.),vec2(104.5,60.)));
        float elaris=(1.-smoothstep(10.,24.,road))*(1.-smoothstep(58.,70.,p.y));
        float heights=smoothstep(20.,30.,p.x)*(1.-smoothstep(145.,155.,p.x))*smoothstep(-132.,-122.,p.y)*(1.-smoothstep(-13.,-3.,p.y));
        return max(elaris,heights);
      }
      ${shader.fragmentShader}`.replace('#include <alphahash_fragment>', `#include <alphahash_fragment>
        vec2 routeUv=${kind === 'rock' ? '(vRouteAxis.y>.65?vRoutePosition.xz:(vRouteAxis.x>vRouteAxis.z?vRoutePosition.zy:vRoutePosition.xy))' : 'vRoutePosition.xz'}*${scale};
        // Compute gradients before branching/fract: atlas edges never force a blurry mip.
        vec2 routeDx=dFdx(routeUv)*.484375,routeDy=dFdy(routeUv)*.484375;
        vec2 routeAtlasUv=vec2(${tile % 2},${Math.floor(tile / 2)})*.5+vec2(.0078125)+fract(routeUv)*.484375;
        float routeMix=uRouteReady*${bounded ? 'routeExtent(vRoutePosition.xz)' : '1.'};
        routeMix*=1.-smoothstep(35.,65.,length(vViewPosition));
        vec4 routeDetail=vec4(.5,.5,1.,.95);
        if(routeMix>.001){
          vec4 routePigment=textureGrad(uRouteColour,routeAtlasUv,routeDx,routeDy);
          float patchLight=.72+routeNoise(vRoutePosition.xz*.19)*.52;
          vec3 routeColour=routePigment.rgb*patchLight*routePigment.a;
          ${kind === 'ground' ? `float soilPatch=smoothstep(.55,.82,routeNoise(vRoutePosition.xz*.32));
            routeColour*=mix(vec3(.80,1.,.81),vec3(1.34,.96,.63),soilPatch*.85);` : ''}
          ${kind === 'ground' && bounded && shader.uniforms.uWoodlandSurface ? `
            vec2 vergeMask=texture2D(uWoodlandSurface,vMeadow/160.).rg;
            float shoulder=smoothstep(.26,.56,vergeMask.r+(routeNoise(vRoutePosition.xz*2.1)-.5)*.17);
            vec4 shoulderGravel=textureGrad(uRouteColour,routeAtlasUv+vec2(.5,0.),routeDx,routeDy);
            routeColour=mix(routeColour,shoulderGravel.rgb*shoulderGravel.a*patchLight,shoulder);
            routeColour*=1.-.46*vergeMask.g;` : ''}
          ${kind === 'rock' ? `float moss=(1.-smoothstep(.25,2.6,vRoutePosition.y))*smoothstep(.30,.72,routeNoise(vRoutePosition.xz*.43));
            routeColour=mix(routeColour,vec3(.13,.19,.085),moss*.48);` : ''}
          ${kind === 'gravel' && bounded && shader.uniforms.uWoodlandSurface ? 'routeColour*=1.-.53*roadSurface.g;' : ''}
          ${kind === 'paving' ? 'routeColour*=mix(vec3(.37,.52,.38),vec3(.97,.99,1.),routePigment.a);' : ''}
          #ifdef USE_COLOR
            routeColour*=vColor.rgb;
          #endif
          diffuseColor.rgb=mix(diffuseColor.rgb,routeColour,routeMix);
          ${kind === 'gravel' && bounded && shader.uniforms.uWoodlandSurface ? `float wornEdge=roadSurface.r;
            diffuseColor.a*=mix(1.,smoothstep(.43,.58,wornEdge+(routeNoise(vRoutePosition.xz*2.1)-.5)*.09),routeMix);` : ''}
          ${physical ? 'routeDetail=textureGrad(uRouteSurface,routeAtlasUv,routeDx,routeDy);' : ''}
        }`);
    if (physical) {
      shader.fragmentShader = shader.fragmentShader.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor=mix(roughnessFactor,routeDetail.a,routeMix);`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          vec3 routeQ0=dFdx(-vViewPosition),routeQ1=dFdy(-vViewPosition);
          vec2 routeSt0=dFdx(routeUv),routeSt1=dFdy(routeUv);
          vec3 routeS=routeQ0*routeSt1.y-routeQ1*routeSt0.y;
          vec3 routeT=-routeQ0*routeSt1.x+routeQ1*routeSt0.x;
          float routeInv=inversesqrt(max(dot(routeS,routeS),dot(routeT,routeT))+1.e-8);
          vec3 routeN=routeDetail.xyz*2.-1.;
          routeN.xy*=.72*routeMix;
          normal=normalize(routeS*routeInv*routeN.x+routeT*routeInv*routeN.y+normal*routeN.z);`);
    }
    if (river && shader.uniforms.uWoodlandSurface) finishRiverGround(shader,kind==='gravel',physical);
  };
  material.customProgramCacheKey = () => `${key}:route-surfaces-v2:${kind}:${bounded}:${river}`;
  return material;
}
