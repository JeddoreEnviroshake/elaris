import * as THREE from 'three';
import { Sculpt, joint, surface } from './characterSculpt';

const maps=new Map<string,THREE.Texture>();
function texture(name:string){
  let map=maps.get(name);
  if(!map){
    map=new THREE.TextureLoader().load('/assets/3d/wildlife/'+name+'.webp');
    map.name='wildlife.'+name;
    map.wrapS=map.wrapT=THREE.RepeatWrapping;
    if(name==='coat')map.repeat.set(3,2);
    map.anisotropy=2;
    maps.set(name,map);
  }
  return map;
}

export function disposeWildlife(){
  for(const map of maps.values())map.dispose();
  maps.clear();
}

// Assign after cloning so cached templates never retain disposed textures.
export function wildlifeFinish(mesh:THREE.Mesh){
  if(typeof document==='undefined'||mesh.name==='painted-eye-surfaces'||mesh.name.endsWith('crystals'))return;
  const mat=mesh.material as THREE.MeshStandardMaterial;
  const kind=mesh.name.includes('painted-wings')?'silk':mesh.name.includes('layered-feathers')?'plume':
    mesh.name.startsWith('craghopper.')?'shale':'coat';
  mat.map=texture(kind);
  mesh.userData.sharedModelTextures=true;
  mat.color.setScalar(1.29);
  mat.roughness=kind==='silk'?.48:kind==='plume'?.64:.84;
  if(!mesh.name.endsWith('.sculpt')&&!mesh.name.endsWith('talons')){
    mat.bumpMap=mat.map;
    mat.bumpScale=kind==='shale'?.0035:.00085;
  }
}

// Recessed lids with a radial iris, a dark limbal ring and a convex wet surface.
// Blink around the eye line, including on the stag's long neck.
export function animalEyes(parent:THREE.Group,spread:number,y:number,z:number,size:number,iris:number,tilt=.54){
  const face=joint(parent,'expressive-eyes',[0,y,z]);
  const s=new Sculpt(), segments=16;
  const base=new THREE.Color(iris),shade=new THREE.Color();
  const rings=[[1.42,1.04,-.32],[1.24,.88,.09],[1.05,.77,.14],[.87,.71,.22],
    [.77,.65,.29],[.50,.49,.39],[.44,.45,.41],[0,0,.48]] as const;
  for(const side of [-1,1]){
    const vertices:number[]=[],uv:number[]=[],indices:number[]=[];
    for(const [r,[w,h,d]] of rings.entries()){
      for(let i=0;i<segments;i++){
        const a=i*Math.PI*2/segments,x=Math.cos(a);
        vertices.push(w*x,h*Math.sin(a)+side*x*w*.12,-d);
        uv.push(r,i);
        const k=r*segments+i,next=r*segments+(i+1)%segments;
        if(r)indices.push(k-segments,k,next-segments,k,next,next-segments);
      }
    }
    const position=[side*spread,0,0] as const;
    s.add(surface(vertices,uv,indices),(p,t)=>{
      if(t.x===0)return 0x51392c;
      if(t.x===1)return 0x2b1e19;
      if(t.x===4||t.x===5)return shade.copy(base).multiplyScalar((.75-p.y*.68)*(1+.32*Math.sin(t.y*13.7))).getHex();
      return 0x0c1114;
    },position,[size,size,size],[0,-side*tilt,0]);
    s.add(new THREE.SphereGeometry(1,6,4),0xfff7df,
      [side*spread+size*(side*Math.sin(tilt)*.41-.19),size*.23,-size*(.44*Math.cos(tilt)+side*.19*Math.sin(tilt))],
      [size*.14,size*.12,size*.085]);
  }
  const mesh=s.finish(face,'painted-eye-surfaces',.16);
  mesh.castShadow=false;
}

// Grow tapered tufts directly from the painted triangles. Keep their normals,
// colour and UVs so the fringe follows the lighting and deforms with the coat.
export function fringe(mesh:THREE.Mesh,count:number,length:number){
  const g=mesh.geometry,p=g.getAttribute('position'),n=g.getAttribute('normal');
  const color=g.getAttribute('color'),uv=g.getAttribute('uv');
  const attrs=[p,n,color,uv];
  const arrays=attrs.map(a=>{
    const data=new Float32Array((a.count+count*3)*a.itemSize);
    data.set(a.array);return data;
  });
  const normal=new THREE.Vector3(),flow=new THREE.Vector3(),across=new THREE.Vector3();
  let seed=291;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  for(let i=0;i<count;i++){
    const k=3*Math.floor(random()*p.count/3);
    const a=random(),b=random()*(1-a),c=1-a-b;
    const interpolate=(attr:THREE.BufferAttribute|THREE.InterleavedBufferAttribute,j:number)=>
      a*attr.getComponent(k,j)+b*attr.getComponent(k+1,j)+c*attr.getComponent(k+2,j);
    normal.set(interpolate(n,0),interpolate(n,1),interpolate(n,2)).normalize();
    flow.set(random()*.4-.2,-.48,1);
    flow.addScaledVector(normal,.5-flow.dot(normal)).normalize();
    across.crossVectors(flow,normal).normalize();
    const reach=length*(.4+random()*.8),width=reach*(.06+.10*random());
    for(let v=0;v<3;v++){
      const index=p.count+3*i+v;
      for(let j=0;j<3;j++){
        arrays[0]![index*3+j]=interpolate(p,j)+(v===2?reach*flow.getComponent(j):
          (v?width:-width)*across.getComponent(j)-.002*normal.getComponent(j));
        arrays[1]![index*3+j]=normal.getComponent(j);
        arrays[2]![index*3+j]=interpolate(color,j)*(v===2?1.28:.84);
      }
      arrays[3]![index*2]=interpolate(uv,0);
      arrays[3]![index*2+1]=interpolate(uv,1)+(v===2?.035:0);
    }
  }
  ['position','normal','color','uv'].forEach((key,i)=>g.setAttribute(key,new THREE.BufferAttribute(arrays[i]!,attrs[i]!.itemSize)));
  g.computeBoundingSphere();
}
