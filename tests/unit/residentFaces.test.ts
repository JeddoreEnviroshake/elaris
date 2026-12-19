import { describe,expect,it } from 'vitest';
import * as THREE from 'three';
import { createPlayerRig } from '../../src/three/characterRigs';
import { releaseArt } from '../../src/three/quaterniusArt';
import { Townsfolk } from '../../src/three/townsfolk';
import { createInitialState } from '../../src/simulation/state';

describe('Elaris residents',()=>{
  it('keeps NPC faces separate from the player and animates the eyes and greeting',()=>{
    const player=createPlayerRig();
    expect(player.root.getObjectByName('resident.skin')).toBeUndefined();
    releaseArt(player.root);
    const rig=createPlayerRig({townPortrait:true,resident:'bram-innkeeper'});
    const eyes=rig.root.getObjectByName('expressive-eyes')!;
    const face=rig.root.getObjectByName('resident.skin') as THREE.Mesh;
    expect(face.geometry.getAttribute('position').array.every(Number.isFinite)).toBe(true);
    rig.animate(0,'idle',false);
    const arm=rig.joints.rightElbow.rotation.x;
    rig.animate(2350,'idle',false);
    expect(rig.joints.rightElbow.rotation.x).toBeLessThan(arm-.5);
    rig.animate(3353,'idle',false);
    expect(eyes.scale.y).toBeLessThan(.2);
    rig.animate(3353,'idle',true);
    expect(eyes.scale.y).toBe(1);
    const head=rig.joints.head.quaternion.clone();
    rig.animate(6000,'idle',true);
    expect(head.equals(rig.joints.head.quaternion)).toBe(true);
    releaseArt(rig.root);
  });

  it('retains sleeve deformation and adds the weave on both render paths',()=>{
    const rig=createPlayerRig({townPortrait:true,resident:'mara-smith'});
    const sleeve=rig.root.getObjectByName('right-arm.tailored-sleeve') as THREE.Mesh;
    for(const type of ['standard','lambert'] as const) {
      const shader={...THREE.ShaderLib[type],uniforms:{}} as Parameters<THREE.Material['onBeforeCompile']>[0];
      (sleeve.material as THREE.Material).onBeforeCompile(shader,{} as THREE.WebGLRenderer);
      expect(shader.vertexShader).toContain('flexPosition(transformed)');
      expect(shader.fragmentShader).toContain('float weave');
    }
    releaseArt(rig.root);
  });

  it('submits a walking and a reduced-motion crowd through one mesh',()=>{
    const state=createInitialState(456), root=new THREE.Group(), crowd=new Townsfolk(root,state);
    const view=new THREE.OrthographicCamera(-40,40,40,-40,.1,100);
    view.position.set(84,40,85); view.lookAt(84,0,85); view.updateMatrixWorld();
    const update=(t:number,reduced:boolean)=>crowd.update(t,view,{x:84,z:85},state,false,false,reduced,false);
    for(let t=100;t<1100;t+=16)update(t,false);
    const pose=crowd.instances.geometry.getAttribute('folkPose');
    const action=crowd.instances.geometry.getAttribute('action');
    expect(root.children.length).toBe(1);
    expect(pose.array.some(v=>Math.abs(v)>.05)).toBe(true);
    update(1100,true);
    for(let i=0;i<crowd.visibleCount;i++){
      expect(Math.abs(pose.getX(i))+Math.abs(pose.getY(i))+Math.abs(pose.getZ(i))).toBe(0);
      expect(action.getZ(i)).toBe(1);
    }
    releaseArt(root);
  });
});
