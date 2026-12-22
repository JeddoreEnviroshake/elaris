import * as THREE from 'three';
import { acquire } from './gateSurfaces';
import { Sculpt } from './characterSculpt';

export const townArt = !import.meta.env.DEV || typeof window === 'undefined'
  || new URLSearchParams(window.location.search).get('townArt') !== '0';

const maps = new Map<string, THREE.Texture>();
function scan(wood: boolean) {
  const key = wood ? 'weathered_brown_planks_diff' : 'rock_face_03_diff';
  let map = maps.get(key);
  if (!map) {
    map = acquire(key, wood ? 1024 : 512);
    maps.set(key,map);
  }
  return map;
}

export function disposeTownFinishes() {
  for (const map of maps.values()) map.dispose();
  maps.clear();
}

type Finish = 'oak' | 'lime' | 'stone' | 'tile' | 'cloth' | 'street';

// Preserve the imported atlas, including its painted mortar and tile edges.
// A separate UV set keeps the grain in metres across stretched wall modules.
// All inputs are owned, non-indexed meshes after batching.
export function finishTownMesh(mesh: THREE.Mesh, kind: Finish) {
  const material = mesh.material;
  if (!townArt || !(material instanceof THREE.MeshStandardMaterial) || material.userData.townFinish) return;
  const geo = mesh.geometry;
  if (geo.index || mesh.userData.sharedModelGeometry) return;
  const p = geo.getAttribute('position'), n = geo.getAttribute('normal');
  const uv = new THREE.BufferAttribute(new Float32Array(p.count * 2),2);
  const wood = kind==='oak' || kind==='street';
  for (let i=0;i<p.count;i+=3) {
    const nx=Math.abs(n.getX(i)), ny=Math.abs(n.getY(i)), nz=Math.abs(n.getZ(i));
    const top=ny>Math.max(nx,nz), side=nx>nz;
    const u=(j:number)=>side && !top ? p.getZ(j) : p.getX(j);
    const v=(j:number)=>top ? p.getZ(j) : p.getY(j);
    const span=(f:(j:number)=>number)=>Math.max(f(i),f(i+1),f(i+2))-Math.min(f(i),f(i+1),f(i+2));
    const upright=wood && span(v)>span(u);
    for(let j=i;j<i+3;j++) {
      const along=upright?v(j):u(j), across=upright?u(j):v(j);
      uv.setXY(j,along/(wood?2.3:1.65),across/(wood?2.75:1.65));
    }
  }
  geo.setAttribute('townUv',uv);
  const previous=material.onBeforeCompile, key=material.customProgramCacheKey();
  const strength={oak:.92,stone:.76,lime:.39,tile:.61,street:.55,cloth:.23}[kind];
  material.userData.townFinish=kind;
  material.customProgramCacheKey=()=>key+':elaris-town-v1:'+kind;
  material.onBeforeCompile=(shader,renderer)=>{
    previous.call(material,shader,renderer);
    shader.uniforms.uTownScan={value:scan(wood)};
    shader.vertexShader='attribute vec2 townUv; varying vec2 vTownUv;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nvTownUv=townUv;');
    shader.fragmentShader='uniform sampler2D uTownScan; varying vec2 vTownUv;\n'+shader.fragmentShader.replace(
      '#include <color_fragment>',`#include <color_fragment>
        vec3 scanRGB=texture2D(uTownScan,vTownUv).rgb;
        float townDetail=dot(scanRGB,vec3(.26,.61,.13));
        float townFade=1.-smoothstep(10.,29.,length(vViewPosition));
        float grain=clamp(sqrt(townDetail)*${wood?'3.32':'2.65'},.22,1.65);
        float patina=mix(1.,grain,${strength}*townFade);
        ${kind==='cloth' ? `
          vec2 threads=vTownUv*110.;
          vec2 weave=cos(threads*6.283)*max(vec2(0.),1.-fwidth(threads)*2.);
          patina+=.095*(weave.x+weave.y);` : ''}
        diffuseColor.rgb*=patina;
        ${kind==='lime' ? 'diffuseColor.rgb*=vec3(.97,.92,.83);' : ''}
        ${kind==='tile' ? 'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.3,.6,.1))),.24);' : ''}
      `);
    if (shader.fragmentShader.includes('#include <roughnessmap_fragment>')) {
      // Build a shallow surface gradient from the filtered scan. Lambert
      // performance mode only applies the pigment above.
      shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor-.11*townFade+.16*(1.-patina),.49,1.);`)
        .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
          vec3 tx=dFdx(-vViewPosition),ty=dFdy(-vViewPosition);
          vec3 rx=cross(ty,normal),ry=cross(normal,tx);
          float det=dot(tx,rx);
          vec3 relief=rx*dFdx(patina)+ry*dFdy(patina);
          normal=normalize(normal-sign(det)*.0035*relief/max(abs(det),.000001));`);
    }
  };
  material.needsUpdate=true;
}

export function finishTownShell(root:THREE.Group) {
  if (!townArt) return;
  root.traverse(child=>{
    if (!(child instanceof THREE.Mesh)) return;
    const name=child.name;
    if (/WoodTrim|\.joinery|roof-joinery|canopy-brackets|charred-beams/.test(name)) finishTownMesh(child,'oak');
    else if (/Plaster/.test(name)) finishTownMesh(child,'lime');
    else if (/Brick|RockTrim|masonry|doorway-stone|exposed-stone/.test(name)) finishTownMesh(child,'stone');
    else if (/RoundTiles|roof-debris/.test(name)) finishTownMesh(child,'tile');
    else if (/cloth-and-emblems/.test(name)) finishTownMesh(child,'cloth');
  });
}

/** One stone draw for the finished storm ward. The focus and its existing
 * light remain separate so restoration can switch them independently. */
export function carveWard(root:THREE.Group) {
  const s=new Sculpt('compact');
  for(const [y,h,r,c] of [[.095,.19,.94,0x305159],[.19,.035,.945,0xd79e48],[.27,.15,.85,0xcdbb9c],
    [.397,.09,.79,0x645949],[.49,.10,.82,0xc5b797],[.625,.17,.48,0x71736d],
    [.75,.08,.41,0xce9b55],[2.87,.1,.32,0xb08149],[2.98,.12,.38,0x53676a],
    [3.06,.045,.405,0xd9a55f]] as const) {
    s.add(new THREE.CylinderGeometry(r,r+.014,h,12),c,[0,y,0]);
  }
  s.add(new THREE.CylinderGeometry(.244,.34,2.08,8),0x9c9788,[0,1.81,0]);
  for(let i=0;i<8;i++){
    const a=(i+.5)*Math.PI/4, x=Math.sin(a), z=Math.cos(a);
    // Eight brass points echo the compass beneath the limestone steps.
    s.add(new THREE.OctahedronGeometry(.07),0xe3b665,[x*.62,.546,z*.62],[1,.32,1.82],[0,a,0]);
    s.add(new THREE.BoxGeometry(.087,2.06,.03).rotateX(-.046),0x374d52,[x*.276,1.8,z*.276],[1,1,1],[0,a,0]);
    s.add(new THREE.OctahedronGeometry(.08),0xe2b56b,[x*.303,1.78,z*.303],[1,1.9,1],[0,a,0]);
    s.add(new THREE.ConeGeometry(.054,.26,6),0xc29b60,[x*.351,3.18,z*.351]);
  }
  finishTownMesh(s.finish(root,'town.shield-carving'),'stone');
}
