import * as THREE from 'three';
import { dungeonFloorAt, type DungeonDefinition } from '../content/dungeons';
import { CraftGeometry } from './craftGeometry';
import { weather } from './gateSurfaces';
import { worldLight } from './pointLightPool';
import { hollowLandscape } from './hollowStage';

export function hollowSite(d: DungeonDefinition) {
  return hollowLandscape && !!d.evidence;
}

// One open underside per slab. The bevel lies below the original walking plane.
export function flagstone(width:number) {
  const h=width*.5, q=h-.022;
  const vertices:number[]=[];
  function ring(r:number,y:number) {
    return [[-r,y,-r],[-r,y,r],[r,y,r],[r,y,-r]];
  }
  const top=ring(q,.06), edge=ring(h,-.002);
  vertices.push(...top[0]!,...top[1]!,...top[2]!,...top[2]!,...top[3]!,...top[0]!);
  for(const [a,b] of [[top,edge]] as const) for(let i=0;i<4;i++){
    const j=(i+1)%4;
    vertices.push(...a[i]!,...b[i]!,...b[j]!,...b[j]!,...a[j]!,...a[i]!);
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  g.computeVertexNormals();
  return g;
}

// Bake the contact band into the existing vertex colours. Sample on both
// sides of a tile seam so adjacent slabs share the same occlusion.
function stone(mesh:THREE.Mesh,d:DungeonDefinition,floor=false){
  weather(mesh,'granite');
  const m=mesh.material as THREE.MeshStandardMaterial;
  const g=mesh.geometry,p=g.getAttribute('position'),c=g.getAttribute('color');
  const cave=d.style==='cave', ice=d.style==='bastion';
  m.color.setScalar(floor?3.7:4.6);
  m.normalScale.setScalar(floor?.68:1.03);
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),z=p.getZ(i),y=p.getY(i);
    const patch=Math.sin(x*1.9+z*.71)+Math.cos(z*2.3-x*.48)+Math.sin(x*6+y*5-z*4)*.4;
    let ao=THREE.MathUtils.clamp(.62+y*.26,.42,1);
    if(floor){
      ao=.99;
      for(const u of [-.11,.11]) for(const v of [-.11,.11])
        if(!dungeonFloorAt(d,Math.floor(x+u),Math.floor(z+v)))ao-=.165;
      if(y<-.01)ao*=.53;
    }
    const moss=THREE.MathUtils.smoothstep(patch-y,.1,1.6)*(ice?.12:.55);
    const shade=ao*(1+patch*.095);
    c.setXYZ(i,c.getX(i)*shade*(1-moss*.65),c.getY(i)*shade*(1+moss*.32),c.getZ(i)*shade*(1-moss*.6));
  }
  // Broad damp patches interrupt the scan. Keep the stone's own fine relief
  // visible through the water film and use the scene environment for specular.
  if(floor){
    m.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
        #include <map_fragment>
        vec2 pWet=vMapUv*3.;
        float film=smoothstep(.78,1.18,sin(pWet.x+sin(pWet.y*1.4))+cos(pWet.y*1.7+pWet.x*.65)
          +.24*sin(pWet.x*5.+pWet.y*6.)-diffuseColor.g*2.);
        diffuseColor.rgb*=mix(vec3(1.),vec3(.39,.54,.56),film);`)
        .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
          roughnessFactor=mix(roughnessFactor,.16,film*.92);`);
    };
    m.customProgramCacheKey=()=> 'hollow-seepage-1';
  }
  if(cave && !floor)m.color.multiplyScalar(1.23);
}

export function dressDepths(root:THREE.Group,d:DungeonDefinition,sites:{x:number;z:number}[]) {
  const cave=d.style==='cave',ice=d.style==='bastion';
  const light=ice?0x7cd9ff:cave?0x49ffd0:0xffa953;
  const wood=new CraftGeometry(), trim=new CraftGeometry(), shards=new CraftGeometry();
  const vault=root.getObjectByName('underground.vault')!;
  for(const part of vault.children){
    if(!(part instanceof THREE.Mesh))continue;
    weather(part,'granite');
    const mat=part.material as THREE.MeshStandardMaterial;
    mat.color.setHex(ice?0x557785:cave?0x496262:0x685648).multiplyScalar(2.9);
    const uv=part.geometry.getAttribute('uv');
    if(part instanceof THREE.InstancedMesh && part.geometry.type==='BoxGeometry')
      for(let j=0;j<uv.count;j++)uv.setY(j,uv.getY(j)*4);
  }
  const debris=new THREE.InstancedMesh(new THREE.OctahedronGeometry(.95),
    new THREE.MeshStandardMaterial({roughness:.89}),sites.length*3);
  debris.name='hollow.scree';
  const transform=new THREE.Object3D();
  sites.forEach(({x,z},i)=>{
    const n=.5+Math.sin(x*71+z*33)*.5;
    const [dx,dz]=([[1,0],[-1,0],[0,1],[0,-1]] as const).find(([a,b])=>
      dungeonFloorAt(d,Math.floor(x+a),Math.floor(z+b)))!;
    const u=x+dx*.51,v=z+dz*.51;
    for(let k=0;k<3;k++){
      const t=Math.sin(k*4+i)*.43,r=.035+.12*n*(1-k*.21);
      transform.position.set(u+dx*r-dz*t,.018,v+dz*r+dx*t);
      transform.scale.set(r*1.4,r*.85,r);
      transform.rotation.set(n*.6,k*5+n,.23);
      transform.updateMatrix();
      debris.setMatrixAt(i*3+k,transform.matrix);
      debris.setColorAt(i*3+k,new THREE.Color(ice?0x73909c:k===0?0x536240:0x756e61).multiplyScalar(.55+n*.72));
    }
    if(i%5===0 && (cave || n>.52)){
      for(let k=0;k<3;k++){
        const t=(k-1)*.14;
        wood.body.tube([[u-dz*t-dx*.12,3.4,v+dx*t-dz*.12],[u+dx*.09,2.4,v+dz*.09],
          [u+dx*.16-dz*t*2,1.9-n-k*.22,v+dz*.16+dx*t*2]], [.08,.045,.002],0x615037,9,5);
      }
      wood.box([u,3.29,v],[.29,.17,.29],0x513c2d);
    }
    if(!cave && i%3===0){
      trim.box([x,3.37,z],[1.27,.19,1.27],0x938272);
      trim.box([x,2.82,z],[1.13,1,1.13],ice?0x658595:0x756554);
    }
    if(i%9!==2)return;
    const a=u+dx*.16,b=v+dz*.16;
    if(!cave){
      wood.box([u,1.55,v],[.19,3.1,.19],0x866649);
      for(const y of [.17,1.44,2.2,2.93]){
        trim.box([u,y,v],[.235,.11,.235],0x625749,[0,0,0],true);
        trim.sphere([u+.12*dx,y,v+.12*dz],[.035,.035,.035],0xc39559,true);
      }
      trim.box([a,1.58,b],[.32,.08,.32],0x755542,[0,0,0],true);
    }
    const h=cave?.35:1.86;
    for(let j=-1;j<=1;j++)shards.add(new THREE.OctahedronGeometry(1),light,
      [a-j*.12*dz,h,b+j*.12*dx],[.083,j?.23:.43,.09],[j*.25*dx,n,j*.25*dz]);
    const lamp=worldLight(light,5,5);
    lamp.position.set(a+dx*.36,h+.14,b+dz*.36);
    root.add(lamp);
  });
  root.add(debris);

  const x=d.evidence!.x+.5,z=d.evidence!.y+.5;
  if(cave){
    for(let k=-1;k<=1;k++)for(let i=0;i<14;i++){
      const angle=i*2.4,r=.146+.03*Math.sin(i);
      wood.add(new THREE.DodecahedronGeometry(1),i%3?0x776043:0x535338,
        [x+k*.32+r*Math.cos(angle),.063,z+r*Math.sin(angle)],[.041,.064,.07],[i,-angle,0]);
    }
    for(let j=0;j<4;j++)for(const side of [-1,1])for(let k=-1;k<=1;k++){
      trim.sphere([x+side*.09+k*.031+.08*j,.007,z+.38+.23*j+.07*side],[.012,.008,.055],0x242521);
    }
    trim.ring([x-.32,.17,z],.056,.009,0xdfaa62);
  }else if(ice){
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6,u=x+.39*Math.sin(a),v=z+.39*Math.cos(a);
      trim.box([u,.07,v],[.09,.12,.22],0x988253,[0,a,0],true);
      trim.add(new THREE.CylinderGeometry(.022,.037,i%4?.15:.34,7),0xd6af72,[u,.17,v],[1,1,1],[.15,a,.1],true);
    }
    trim.ring([x,.16,z],.26,.028,0xa57737);
    shards.add(new THREE.OctahedronGeometry(1),0xb8fffc,[x,.45,z],[.2,.384,.2]);
  }else{
    wood.boards([x,.535,z],.72,.86,5,0x886341,.056);
    for(const s of [-1,1])for(const t of [-1,1]){
      wood.box([x+.23*s,.26,z+.29*t],[.072,.52,.072],0x50372b);
      trim.box([x+.23*s,.1,z+.29*t],[.085,.08,.085],0x968568,[0,0,0],true);
    }
    for(const s of [-1,1])trim.add(new THREE.CylinderGeometry(.036,.036,.46,9),0xead5aa,
      [x,.609,z+s*.31],[1,1,1],[0,0,1.57]);
    trim.mug([x+.2,.563,z+.16]);
  }
  const beacon=worldLight(light,1.45,3.8);
  beacon.position.set(x,1.07,z+.13);root.add(beacon);
  for(const mesh of wood.finish(root,'hollow.timber'))weather(mesh,'oak');
  for(const mesh of trim.finish(root,'hollow.relic'))if(mesh.name.endsWith('carved'))weather(mesh,'granite');
  for(const mesh of shards.finish(root,'hollow.crystal')){
    const m=mesh.material as THREE.MeshStandardMaterial;
    m.emissive.setHex(light);m.emissiveIntensity=.76;m.roughness=.21;
  }
  for(const child of root.children){
    if(child instanceof THREE.Mesh && /^dungeon\.(walls|floor|evidence)\.carved/.test(child.name))
      stone(child,d,child.name.includes('floor'));
  }
  const dust=new THREE.BufferGeometry(),xyz=[];
  for(let i=0;i<sites.length*3;i++){
    const site=sites[i%sites.length]!;
    xyz.push(site.x+Math.sin(i*421)*3,.4+2.6*(.5+.5*Math.cos(i*43)),site.z+Math.cos(i*1.7)*3);
  }
  dust.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
  const motes=new THREE.Points(dust,new THREE.PointsMaterial({color:light,size:.014,opacity:.46,
    transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}));
  motes.name='hollow.motes';root.add(motes);
}

