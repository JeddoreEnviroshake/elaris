import * as THREE from 'three';
import { createPlayerRig, createCreatureRig } from '../../src/three/characterRigs';

import { NPC_DEFINITIONS, npcDefinition } from '../../src/content/npcs';
import { residentPalette } from '../../src/three/characterFinish';

export function renderStage(residents=false) {
  const columns = residents ? 5 : 4, rows = residents ? 5 : 3;
  const renderer = new THREE.WebGLRenderer({antialias:true});
  const cell = residents ? 256 : 320;
  renderer.setSize(columns * cell, rows * cell);
  renderer.setClearColor(0xceddd6);
  document.body.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const sun = new THREE.DirectionalLight(0xffebcf,2.5);
  sun.position.set(-4,6,4);
  scene.add(sun,new THREE.HemisphereLight(0xe6f6ff,0xb9b7a0,1.95));
  const camera = new THREE.OrthographicCamera(-columns,columns,rows,-rows,.1,100);
  camera.position.set(0,0,12);
  const stats: Record<string,number[]> = {};
  function place(name:string, root:THREE.Group, index:number, facing:number) {
    root.rotation.y=facing;
    root.rotation.x=.12;
    const bounds = new THREE.Box3();
    let draws=0, triangles=0;
    root.updateMatrixWorld(true);
    root.traverseVisible(mesh=>{
      if (!(mesh instanceof THREE.Mesh)) return;
      mesh.geometry.computeBoundingBox();
      bounds.union(mesh.geometry.boundingBox!.clone().applyMatrix4(mesh.matrixWorld));
      draws++;
      triangles+=(mesh.geometry.index?.count ?? mesh.geometry.attributes.position.count)/3;
    });
    stats[name]=[draws, triangles];
    const size=bounds.getSize(new THREE.Vector3());
    const scale=1.78/Math.max(size.x,size.y);
    root.scale.multiplyScalar(scale);
    root.position.set(1-columns+(index%columns)*2,rows-1-Math.floor(index/columns)*2,0).addScaledVector(bounds.getCenter(new THREE.Vector3()),-scale);
    scene.add(root);
  }
  if (residents) {
    NPC_DEFINITIONS.forEach((npc,i)=>place(npc.id,createPlayerRig(residentPalette(npc)).root,i,.26));
  } else {
    place('warden',createPlayerRig().root,0,.28);
    place('back',createPlayerRig().root,1,Math.PI-.18);
    place('smith',createPlayerRig(residentPalette(npcDefinition('mara-smith'))).root,2,-.24);
    const mage=createPlayerRig();
    mage.setEquipment({cloak:'starwoven-cloak'});
    place('mage',mage.root,3,Math.PI);
    (['tuftle','snarlfox','glade-stag','craghopper','slingtail','masonmole','quillfinch','mistmoth'] as const)
      .forEach((id,i)=>place(id,createCreatureRig(id).root,4+i,Math.PI+.46));
  }
  renderer.render(scene,camera);
  return stats;
}

export function renderPortraits() {
  const renderer=new THREE.WebGLRenderer({alpha:true,antialias:true});
  renderer.setSize(192,192);
  const camera=new THREE.OrthographicCamera(-.5,.5,.5,-.5,.1,10);
  const scene=new THREE.Scene();
  const sun=new THREE.DirectionalLight(0xffebcf,2.5);
  sun.position.set(-4,6,4);
  scene.add(sun,new THREE.HemisphereLight(0xe6f6ff,0xb9b7a0,1.95));
  const result:Record<string,string>={};
  for(const npc of NPC_DEFINITIONS){
    const rig=createPlayerRig(residentPalette(npc));
    rig.root.rotation.y=.28;
    scene.add(rig.root);
    const head=rig.joints.head.getWorldPosition(new THREE.Vector3());
    camera.position.set(head.x,head.y-.02,4);
    renderer.render(scene,camera);
    result[npc.id]=renderer.domElement.toDataURL('image/webp',.94);
    scene.remove(rig.root);
  }
  renderer.dispose();
  return result;
}
