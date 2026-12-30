import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createRaiderRig } from '../../src/three/raiderRigs';
import { raiderDetail } from '../../src/three/hollowArt';
import { flagstone, hollowSite } from '../../src/three/hollowDepths';
import { DUNGEONS } from '../../src/content/dungeons';

describe('Hollow presentation',()=>{
  for(const kind of ['scavenger','stalker','breaker','spitter','drifter','poacher'] as const){
    it(kind+' shares geometry but keeps its own telegraph and detail level',()=>{
      const a=createRaiderRig(kind),b=createRaiderRig(kind);
      const name='hollow.'+kind+(kind==='spitter'?'.carapace':'.mask');
      const one=a.root.getObjectByName(name) as THREE.Mesh;
      const two=b.root.getObjectByName(name) as THREE.Mesh;
      expect(one.geometry).toBe(two.geometry);
      expect(one.material).not.toBe(two.material);
      const intensity=()=>{
        let n=0;
        a.root.traverseVisible(m=>{
          if(m instanceof THREE.Mesh && m.material.emissive?.getHex())n=Math.max(n,m.material.emissiveIntensity);
        });
        return n;
      };
      a.animate(100,'idle',true);
      const rest=intensity();
      a.animate(100,'windup',true,.96);
      expect(intensity()).toBeGreaterThan(rest);
      raiderDetail(a.root,20**2,false);
      expect(one.visible).toBe(false);
      expect(two.visible).toBe(true);
      expect(intensity()).toBeGreaterThan(rest);
      raiderDetail(a.root,12**2,false);
      expect(one.visible).toBe(true);
      raiderDetail(a.root,12**2,true);
      expect(one.visible).toBe(false);
      raiderDetail(a.root,4**2,true);
      for(const motion of ['walk','attack','stagger','charge','open','windup','idle'] as const){
        a.animate(270,motion,false,.75);
        a.root.updateMatrixWorld(true);
        const before=one.matrixWorld.clone();
        a.animate(270,motion,false,.75);
        a.root.updateMatrixWorld(true);
        expect(one.matrixWorld.equals(before)).toBe(true);
        expect(one.matrixWorld.elements.every(Number.isFinite)).toBe(true);
      }
    });
  }
  it('dresses the roamers outside raids in their own hide',()=>{
    for(const kind of ['poacher','drifter'] as const)
      expect(createRaiderRig(kind).root.userData.hollow).toBe(true);
    const hue=(kind:'drifter'|'scavenger')=>{
      const mesh=createRaiderRig(kind).root.getObjectByName('hollow.'+kind+'.mantle') as THREE.Mesh;
      return mesh.geometry.getAttribute('color').getX(0);
    };
    expect(hue('drifter')).not.toBe(hue('scavenger'));
  });
  it('stands in its own coarse Hollow twin at range, never the old rig',()=>{
    for(const kind of ['scavenger','stalker','breaker','spitter','drifter','poacher'] as const){
      const root=createRaiderRig(kind).root;
      const tris=(m:THREE.Mesh)=>(m.geometry.index?.count??m.geometry.getAttribute('position').count)/3;
      const visible=()=>{const meshes:THREE.Mesh[]=[];root.traverseVisible(m=>{if(m instanceof THREE.Mesh)meshes.push(m);});return meshes;};
      const near=visible().reduce((n,m)=>n+tris(m),0);
      raiderDetail(root,30**2,false);
      const far=visible();
      expect(far.some(m=>m.name.endsWith('.far'))).toBe(true);
      for(const m of far)expect(m.name.startsWith('hollow.')||m.material instanceof THREE.MeshStandardMaterial&&m.material.emissiveIntensity>0||m.name==='spitter.jaw').toBe(true);
      expect(far.reduce((n,m)=>n+tris(m),0)).toBeLessThan(near*.6);
    }
  });
  it('keeps the walking surface at the original height and only dresses evidence sites',()=>{
    const slab=flagstone(.994);
    slab.computeBoundingBox();
    expect(slab.boundingBox!.max.y).toBeCloseTo(.06);
    expect(DUNGEONS.filter(hollowSite).map(d=>d.name)).toEqual(['Glowstone Cave','Southwatch Vault','Rimegate Bastion']);
  });
});

