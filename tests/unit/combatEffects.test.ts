import {describe,it,expect,vi} from 'vitest';
import * as THREE from 'three';
import {CombatEffects,type CombatEffectCue,type CombatEffectKind} from '../../src/three/combatEffects';
const cue=(kind:CombatEffectKind,at=100):CombatEffectCue=>({kind,at,duration:1000,from:{x:-1,y:1,z:.3},to:{x:1,y:1,z:0},color:0x91ffe0});
const batch=(effects:CombatEffects,name:string):THREE.InstancedMesh=>effects.root.getObjectByName(name) as THREE.InstancedMesh;

describe('combat effect presentation',()=>{
  it('keeps slashes facing the camera without tipping ground rings',()=>{
    const effects=new CombatEffects(), camera=new THREE.PerspectiveCamera();
    const matrix=new THREE.Matrix4(),normal=new THREE.Vector3();
    effects.emit(cue('nova',0));
    effects.emit(cue('slash',0));
    const glyph=batch(effects,'combat-glyph-batch');
    for(const yaw of [0,Math.PI/2,Math.PI]){
      camera.rotation.set(-.24,yaw,0,'YXZ');
      effects.update(400,false,camera);
      glyph.getMatrixAt(0,matrix);
      normal.setFromMatrixColumn(matrix,2).normalize();
      expect(normal.dot(camera.getWorldDirection(new THREE.Vector3()))).toBeCloseTo(-1);
      glyph.getMatrixAt(2,matrix);
      expect(normal.setFromMatrixColumn(matrix,2).y).toBeCloseTo(1);
    }
    effects.dispose();
  });
  it('keeps the reduced-motion nova boundary at its damage radius',()=>{
    const effects=new CombatEffects(), matrix=new THREE.Matrix4();
    effects.emit({...cue('nova',0),radius:2});
    effects.update(300,true);
    batch(effects,'combat-glyph-batch').getMatrixAt(0,matrix);
    expect(matrix.elements[0]*.9).toBeCloseTo(2);
    expect(effects.instanceCount).toBe(1);
    effects.dispose();
  });
  it('tracks live spell heads without allocating cues or replaying an expired flight',()=>{
    const effects=new CombatEffects();
    const shot={id:1,originX:0,originY:0,x:32,y:48,height:1.3,dx:1,dy:0,slope:0,distance:32,range:80,damage:1};
    const matrix=new THREE.Matrix4();
    for(const kind of ['lightning','fireball'] as const){
      effects.update(200,false,undefined,[{...shot,kind}]);
      batch(effects,'combat-glyph-batch').getMatrixAt(0,matrix);
      expect(matrix.elements[12]).toBe(2);
      expect(matrix.elements[13]).toBeCloseTo(1.3);
      expect(matrix.elements[14]).toBe(3);
      expect(effects.activeCount).toBe(0);
      expect(effects.instanceCount).toBeGreaterThan(2);
      effects.update(220,true,undefined,[{...shot,kind}]);
      expect(effects.instanceCount).toBe(2);
      effects.update(240,false);
      expect(effects.instanceCount).toBe(0);
    }
    effects.dispose();
  });
  it('carries sparks along the incoming direction without increasing the burst size',()=>{
    const effects=new CombatEffects();
    for (const side of [-1,1]) {
      effects.clear();
      effects.emit({...cue('impact',0),from:{x:-side*2,y:1,z:0},to:{x:0,y:1,z:0}});
      effects.update(350,false);
      const sparks=batch(effects,'combat-shard-batch');
      expect(sparks.count).toBe(18);
      let x=0;
      for(let i=0;i<sparks.count;i++)x+=sparks.instanceMatrix.array[i*16+12]!;
      expect(side*x/sparks.count).toBeGreaterThan(.18);
    }
    effects.dispose();
  });
  it('samples identical geometry at a given age regardless of frame rate',()=>{
    const render=(fps:number):number[]=>{
      const effects=new CombatEffects();effects.emit(cue('bolt',0));
      for(let frame=0;frame<=fps;frame++)effects.update(frame*500/fps,false);
      const mesh=batch(effects,'combat-glyph-batch'),result=Array.from(mesh.instanceMatrix.array).slice(0,mesh.count*16);
      effects.dispose();return result;
    };
    expect(render(10)).toEqual(render(60));
  });
  it('reuses two batches and bounds work during an attack flood',()=>{
    const effects=new CombatEffects();const glyph=batch(effects,'combat-glyph-batch'),shards=batch(effects,'combat-shard-batch');
    const matrices=glyph.instanceMatrix.array;
    for(let i=0;i<1000;i++)effects.emit({...cue('impact',0),critical:true});
    effects.update(250,false);
    expect(effects.activeCount).toBe(24);expect(glyph.count).toBeLessThanOrEqual(192);expect(shards.count).toBeLessThanOrEqual(512);
    expect(effects.root.children).toHaveLength(2);expect(glyph.instanceMatrix.array).toBe(matrices);
    effects.update(1100,false);expect(effects.instanceCount).toBe(0);expect(effects.activeCount).toBe(0);effects.dispose();
  });
  it('keeps reduced-motion symbols stationary and omits all sparks',()=>{
    const effects=new CombatEffects();effects.emit(cue('bolt',0));effects.update(250,true);
    const glyph=batch(effects,'combat-glyph-batch'),matrix=new THREE.Matrix4();glyph.getMatrixAt(0,matrix);const before=matrix.clone();
    effects.update(650,true);glyph.getMatrixAt(0,matrix);
    expect(matrix.elements).toEqual(before.elements);expect(batch(effects,'combat-shard-batch').count).toBe(0);effects.dispose();
  });
  it('renders finite transforms for every effect, respects future starts, and clears all instances',()=>{
    const effects=new CombatEffects();
    const kinds:CombatEffectKind[]=['charge','bolt','arrow','slash','impact','fizzle','snare','capture','guard','heal','wind','stone','dodge','nova','chain','meteor'];
    for(const kind of kinds)effects.emit(cue(kind));
    effects.update(0,false);expect(effects.instanceCount).toBe(0);
    for(const t of [100,250,500,800,1099]){
      effects.update(t,false);expect(effects.instanceCount).toBeGreaterThan(0);
      for(const child of effects.root.children){const mesh=child as THREE.InstancedMesh;
        expect(Array.from(mesh.instanceMatrix.array).slice(0,mesh.count*16).every(Number.isFinite)).toBe(true);}
    }
    effects.clear();expect(effects.instanceCount).toBe(0);expect(effects.activeCount).toBe(0);effects.dispose();
  });
  it('releases instance buffers and owned resources once and ignores subsequent emissions',()=>{
    const effects=new CombatEffects(),glyph=batch(effects,'combat-glyph-batch'),dispose=vi.fn(),geometry=vi.fn();
    glyph.addEventListener('dispose',dispose);glyph.geometry.addEventListener('dispose',geometry);
    effects.dispose();effects.dispose();effects.emit(cue('impact'));
    expect(dispose).toHaveBeenCalledTimes(1);expect(geometry).toHaveBeenCalledTimes(1);expect(effects.activeCount).toBe(0);
  });
});
