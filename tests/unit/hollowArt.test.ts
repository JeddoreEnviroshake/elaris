import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createRaiderRig } from '../../src/three/raiderRigs';
import { raiderDetail } from '../../src/three/hollowArt';
import { flagstone, hollowSite } from '../../src/three/hollowDepths';
import { DUNGEONS } from '../../src/content/dungeons';

describe('Hollow presentation',()=>{
  for(const kind of ['scavenger','stalker','breaker','spitter'] as const){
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
  it('does not dress shared roamer rigs',()=>{
    for(const kind of ['poacher','drifter'] as const)
      expect(createRaiderRig(kind).root.userData.hollow).toBeUndefined();
  });
  it('keeps the walking surface at the original height and only dresses evidence sites',()=>{
    const slab=flagstone(.994);
    slab.computeBoundingBox();
    expect(slab.boundingBox!.max.y).toBeCloseTo(.06);
    expect(DUNGEONS.filter(hollowSite).map(d=>d.name)).toEqual(['Glowstone Cave','Southwatch Vault','Rimegate Bastion']);
  });
});

