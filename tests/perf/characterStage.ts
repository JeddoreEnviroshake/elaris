import * as THREE from 'three';
import { createPlayerRig, createCreatureRig } from '../../src/three/characterRigs';

import { NPC_DEFINITIONS, npcDefinition } from '../../src/content/npcs';
import { residentPalette } from '../../src/three/characterFinish';

export function renderStage(residents=false, gear?: 'cloaks' | 'headwear' | 'outfits' | 'legs') {
  const columns = residents || gear === 'headwear' ? 5 : gear === 'outfits' ? 3 : 4;
  const rows = residents ? 5 : gear === 'cloaks' ? 2 : 3;
  const renderer = new THREE.WebGLRenderer({antialias:true});
  const cell = gear === 'headwear' ? 220 : residents ? 256 : 320;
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
  if (gear === 'legs') {
    const sets = [
      { legs: 'raider-greaves', boots: 'iron-sabatons' },
      { legs: 'ranger-trousers', boots: 'scout-boots' },
      { legs: 'runic-leggings', boots: 'mistwalker-shoes' },
      { legs: 'deepstone-greaves', boots: 'scout-boots' },
    ];
    sets.forEach((set, i) => {
      [0, .96, Math.PI + .42].forEach((angle, row) => {
        const rig = createPlayerRig();
        rig.setEquipment(row === 2 ? { legs: set.legs } : set);
        rig.animate(480, row === 1 ? 'run' : 'idle', false);
        const pair = new THREE.Group();
        pair.add(rig.joints.leftLeg, rig.joints.rightLeg);
        place(set.legs + '-' + row, pair, i + row * columns, angle);
      });
    });
  } else if (gear === 'outfits') {
    const outfits = [
      { chest: 'raider-breastplate', cloak: 'wardens-mantle' },
      { chest: 'trailfinder-jacket', cloak: 'traveller-cloak' },
      { chest: 'arcanist-robes', cloak: 'starwoven-cloak' },
    ];
    outfits.forEach((outfit, i) => {
      [0, .86, Math.PI + .32].forEach((angle, row) => {
        const rig = createPlayerRig();
        rig.setEquipment(row ? outfit : { chest: outfit.chest });
        rig.animate(480, row === 1 ? 'run' : 'idle', false);
        place(outfit.chest + '-' + row, rig.root, i + row * columns, angle);
      });
    });
  } else if (gear === 'headwear') {
    ['starter','raider-helmet','beastkeeper-hood','arcanist-circlet','choirsilk-hood'].forEach((id,i) => {
      [0, id === 'starter' ? .86 : 1.35, Math.PI + .22].forEach((angle, row) => {
        const rig = createPlayerRig();
        if (id !== 'starter') rig.setEquipment({head:id});
        const head = rig.joints.head;
        head.removeFromParent();
        head.position.set(0,0,0);
        place(id + '-' + row, head, i + row * columns, angle);
      });
    });
  } else if (gear === 'cloaks') {
    ['default','traveller-cloak','wardens-mantle','starwoven-cloak'].forEach((id,i) => {
      for (const moving of [false,true]) {
        const rig = createPlayerRig();
        if (i) rig.setEquipment({cloak:id});
        rig.animate(480, moving ? 'run' : 'idle', false);
        place(id + (moving ? '-run' : ''), rig.root, i + (moving ? 4 : 0), Math.PI + (moving ? .62 : 0));
      }
    });
  } else if (residents) {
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
