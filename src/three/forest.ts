import * as THREE from 'three';
import { Sculpt, surface, type Point } from './characterSculpt';
import { weather } from './gateSurfaces';
import fir from './forestMaterials/fir.png';
import oak from './forestMaterials/oak.png';
import bark from './forestMaterials/bark.png';
import grass from './forestMaterials/grass.png';
import fern from './forestMaterials/fern.png';

export const forestLook = !import.meta.env.DEV || typeof window === 'undefined'
  || new URLSearchParams(window.location.search).get('forest') !== '0';

const textures = new Map<string, THREE.Texture>();
function texture(url: string) {
  let map = textures.get(url);
  if (!map) {
    map = new THREE.TextureLoader().load(url);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 2;
    map.name = 'forest.' + url.split('/').pop();
    textures.set(url, map);
  }
  return map;
}

export function disposeForest() {
  for (const map of textures.values()) map.dispose();
  textures.clear();
}

// Orient sprays around each limb. Inclined upper sprays fill the silhouette
// when looking straight up. Lower ones hang past the end of the branch.
export function oakSprays(crown: Sculpt, center: Point, phase: number, size: number, detailed: boolean) {
  for (let i = 0; i < (detailed ? 10 : 8); i++) {
    const a = phase + i * 2.4;
    const rise = .23 + .71 * Math.cos(i * 2.68 + phase);
    const reach = size * (1.02 + .16 * Math.sin(a * 3));
    const blade = new THREE.PlaneGeometry(size * 1.38, reach * 1.31, 2, 1);
    const points = blade.getAttribute('position');
    for (const j of [0,2,3,5]) points.setZ(j, -.23 * size);
    blade.computeVertexNormals();
    blade.translate(0, reach * .56, 0);
    const light = THREE.MathUtils.clamp(.70 + rise * .24 + (center[1]-3.6)*.11, .42, 1);
    const tint = new THREE.Color(light, light, light*.92).getHex();
    blade.rotateY(Math.sin(a*3.4)*1.18).rotateX(Math.acos(rise));
    crown.add(blade, tint, center, [1,1,1], [0,a,0]);
  }
}

export function dressOak(trunk: THREE.Mesh, crown: THREE.Mesh, conifer = false) {
  const wood = trunk.material as THREE.MeshStandardMaterial;
  wood.map = texture(bark);
  wood.bumpMap = wood.map;
  wood.bumpScale = .045;
  wood.color.setScalar(1.95);
  const leaves = crown.material as THREE.MeshStandardMaterial;
  leaves.map = texture(conifer ? fir : oak);
  leaves.alphaTest = .33;
  leaves.emissiveMap = leaves.map;
  leaves.emissive.setHex(0xbacb89);
  leaves.emissiveIntensity = .38;
  leaves.forceSinglePass = true;
  trunk.userData.sharedModelTextures = crown.userData.sharedModelTextures = true;
}

// Bent strips keep a vertex halfway up each frond for wind and contact.
function sprays(isFern: boolean) {
  const vertices:number[]=[], uv:number[]=[], indices:number[]=[];
  for (let i=0;i<(isFern?11:3);i++) {
    const a=i*2.4, dx=Math.cos(a), dz=Math.sin(a);
    const length=isFern ? .35+.09*Math.cos(i*4) : .43+.05*Math.cos(i*4);
    for(let j=0;j<=2;j++){
      // Pull the roots together and let the three sprays lean apart. Most
      // of the grass texture's top corners are transparent. Taper the
      // existing strips, keeping the whole atlas and the bend at half height.
      const width=isFern ? .078 : j===0 ? .30 : j===1 ? .39 : .25;
      const t=j/2, r=isFern ? length*t*(1-i*.054) : (.09 + .048*i)*t*t;
      const h=isFern ? length*(t*(1.16+i*.085)-t*t*.91) : length*t;
      const k=vertices.length/3;
      for (const s of [-1,1]) {
        vertices.push(dx*r-s*width*dz,h,dz*r+s*width*dx);
        uv.push((s+1)/2,t);
      }
      if (j<2) indices.push(k,k+1,k+2,k+2,k+1,k+3);
    }
  }
  const geometry=surface(vertices,uv,indices);
  const normals=geometry.getAttribute('normal');
  for(let i=0;i<normals.count;i++) normals.setXYZ(i,normals.getX(i)*.25,1,normals.getZ(i)*.25);
  geometry.normalizeNormals();
  return geometry;
}

export function meadowGrass(material: THREE.MeshStandardMaterial) {
  material.map=texture(grass);
  material.vertexColors=false;
  material.alphaTest=.29;
  material.emissiveMap=material.map;
  material.emissive.setHex(0xe3e7ac);
  material.emissiveIntensity=.26;
  material.color.setRGB(.66,.82,.61);
  return sprays(false);
}

// ModelLibrary caches each source and keeps the normal placement, batching,
// harvesting and ore tint paths. No additional resource nodes are created.
export function forestModel(key:string):THREE.Group | undefined {
  if (!forestLook) return;
  const group=new THREE.Group();
  if (key==='entrance.fern' || key==='entrance.grass') {
    const material=new THREE.MeshStandardMaterial({side:THREE.DoubleSide,roughness:1,alphaTest:.32});
    const isFern=key==='entrance.fern';
    const geometry=isFern?sprays(true):meadowGrass(material);
    if(isFern) {
      material.map=texture(fern);
      material.color.setRGB(.64,.84,.63);
    }
    material.emissiveMap=material.map;
    material.emissive.setHex(0xc9d98a);
    material.emissiveIntensity=.45;
    group.add(new THREE.Mesh(geometry,material));
  } else if (key==='entrance.rock' || key==='entrance.pebble') {
    const stone=new Sculpt();
    const small=key==='entrance.pebble';
    const geometry=new THREE.IcosahedronGeometry(1,small?1:3);
    const p=geometry.getAttribute('position');
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
      const split=.075*Math.sin(x*6+z*4)*Math.cos(y*9-z*3);
      const r=1+split-.17*y;
      p.setXYZ(i,x*r,Math.max(-.58,Math.min(y+split,.69+.17*x-.13*z)),z*r*.83);
    }
    geometry.computeVertexNormals();
    stone.add(geometry,v=>v.y<-.31?0x716653:v.y<-.04?0x939276:v.y>.48?0xbcb7a4:0xa49e8e);
    const mesh=stone.finish(group,'forest.granite',.94);
    if (small) mesh.scale.y=.39;
    weather(mesh,'granite');
    const material=mesh.material as THREE.MeshStandardMaterial;
    // The model cache owns all three maps for this source.
    delete material.userData.ownedTextures;
    material.color.setRGB(1.32,1.49,1.62);
  } else return;
  return group;
}
