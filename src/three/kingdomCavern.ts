import * as THREE from 'three';
import { WARDEN_PILLARS } from '../content/earthTemple';
import { CraftGeometry } from './craftGeometry';

// All relief is above the playable galleries. Leave the authored doorways,
// jump clearances and the Warden's lines of fire untouched.
export function buildCavern(vault: THREE.Group, falloff: THREE.Texture) {
  const stone = new CraftGeometry();
  let seed = 743;
  const rand = () => (seed = (Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  for (const [cx,z,width] of [[80.5,83,18],[61,85,17],[98,85,12],[42,83,12],
    [80.5,25,36],[80.5,52,27],[80.5,74,12]] as const) {
    for(let i=0;i<width*2;i++) {
      const x=cx+(i-width)*.55;
      const h=.45+rand()**2*1.7;
      const depth=rand()*1.4;
      stone.add(new THREE.DodecahedronGeometry(1),i%3?0x394552:0x526069,
        [x,8.65,z+depth],[.75+rand(),h,1.35+rand()],[.21,rand(),.16*rand()]);
      for(let j=0;j<3;j++) {
        const length=.3+rand()**3*1.8;
        stone.add(new THREE.ConeGeometry(.11+rand()*.26,length,6),j?0x667373:0x939084,
          [x+rand()*.6,8.5-length*.5,z+depth+1.4],[1,1,1],[.08,rand(),Math.PI+.14*rand()]);
      }
    }
  }
  // Fractured stepped crowns flank both pairs of monumental masks.
  for(const z of [84,26]) for(const side of [-1,1]) {
    const x=80.5+side*4.7;
    for(let i=0;i<9;i++) {
      const dx=(i-4)*.39;
      const h=1.3-Math.abs(dx)*.57;
      stone.box([x+dx,6.51+h*.5,z+.6],[.354,h,.73],i%2?0x526366:0x3b494e);
      stone.box([x+dx,6.55+h,z+.61],[.38,.09,.81],0xc68d49);
    }
    for(const s of [-1,1]) {
      for(let i=0;i<4;i++) {
        stone.box([x+s*(.56+i*.12),4.21-i*.21,z+.62],[.62,.19,.32],
          i%2?0x5b6966:0x7e8576,[0,0,s*.34]);
      }
      stone.box([x+s*.61,4.58,z+.51],[.79,.19,.036],0x15242c,[0,0,s*.17]);
    }
  }
  for(const mesh of stone.finish(vault,'kingdom.strata')) mesh.castShadow=false;

  // Feathered, slanting shafts through roof fractures. No shadow-map passes.
  const shaft = new THREE.PlaneGeometry(1,1);
  const pos = shaft.getAttribute('position');
  for(let i=0;i<pos.count;i++) {
    const y=pos.getY(i);
    pos.setX(i,pos.getX(i)*(1-y*.95)+y*.64);
  }
  for(const [name,sites] of [
    ['city',[[80.5,89,7],[76,86,3],[85,86,3],[59,90,5],[65,89,3],[98,91,6],[80.5,78,5]]],
    ['arena',[[73,37,7],[80.5,35,10],[88,37,6],[80.5,45,5]]],
  ] as const) {
    const light = new THREE.InstancedMesh(shaft,new THREE.MeshBasicMaterial({
      map:falloff,color:0x91e4ef,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,
      transparent:true,depthWrite:false,
    }),sites.length*2);
    light.name='kingdom.shaft.'+name;
    sites.forEach(([x,z,w],i)=>{
      for(let j=0;j<2;j++) {
        const transform=new THREE.Matrix4().makeRotationY(j*.82-.26);
        transform.scale(new THREE.Vector3(w,16,1)).setPosition(x,6.5,z);
        light.setMatrixAt(i*2+j,transform);
      }
    });
    vault.add(light);
  }
  // Contact shadows remain under the fallen blocks after each charge.
  const feet = WARDEN_PILLARS.map(p=>[p.x+.5,p.y+.5,3.4] as const);
  const contacts = [...feet, ...([[95.5,90.5,3],[100.5,90.5,3],[95.5,95.5,3],[100.5,95.5,3],
    [75.8,84.6,6],[85.2,84.6,6],[57.5,77.9,4],[65.5,77.9,4]] as const)];
  const shade = new THREE.InstancedMesh(new THREE.PlaneGeometry(),new THREE.MeshBasicMaterial({
    map:falloff,color:0x03060a,transparent:true,depthWrite:false,opacity:.94,
  }),contacts.length);
  contacts.forEach(([x,z,w],i)=>shade.setMatrixAt(i,new THREE.Matrix4()
    .makeRotationX(-Math.PI/2).scale(new THREE.Vector3(w,w,1)).setPosition(x,.024,z)));
  vault.add(shade);
  const halos = new THREE.Group();
  const glow = new THREE.SpriteMaterial({map:falloff,blending:THREE.AdditiveBlending,
    transparent:true,depthWrite:false,color:0x57ffec,opacity:.38});
  for(const z of [84,26]) for(const s of [-1,1]){
    const x=80.5+s*4.7;
    for(const [dx,y,size] of [[0,6.28,2.6],[.62,4.58,1.45],[-.62,4.58,1.45]] as const){
      const halo=new THREE.Sprite(glow);
      halo.position.set(x+dx,y,z+(dx===0?1.33:.8));
      halo.scale.set(size,size*(dx===0?1:.51),1);
      halos.add(halo);
    }
  }
  vault.add(halos);
}

