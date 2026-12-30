import { describe, expect, it } from 'vitest';
import { Group, OrthographicCamera } from 'three';
import { TILE_SIZE } from '../../src/config/platform';
import { createInitialState } from '../../src/simulation/state';
import { isTownPositionBlocked } from '../../src/simulation/town';
import { CrowdBudget, Townsfolk, WALKS } from '../../src/three/townsfolk';

describe('ambient town life', () => {
  it('keeps the entire route of each pedestrian clear of walls and lots', () => {
    const state=createInitialState(456);
    for (const [district,x,z,x2,z2] of WALKS) {
      for (let i=0;i<=100;i++) {
        const px=x+(x2-x)*i/100, pz=z+(z2-z)*i/100;
        expect(isTownPositionBlocked(state,px*TILE_SIZE,pz*TILE_SIZE),district+' '+px+','+pz).toBe(false);
      }
    }
  });

  it('ignores isolated hitches and the 30 fps cap, then trims and slowly restores the crowd', () => {
    const budget=new CrowdBudget();
    for (let i=0;i<100;i++) budget.step(33.4,true,true);
    expect(budget.step(74,true,true)).toBe(6);
    for (let i=0;i<30;i++) budget.step(50,true,true);
    expect(budget.limit).toBe(4);
    for (let i=0;i<200;i++) budget.step(33.4,true,true);
    expect(budget.limit).toBe(6);
  });

  it('batches the crowd without shadows, honours visibility and keeps ruins empty', () => {
    const state=createInitialState(456);
    const root=new Group(), crowd=new Townsfolk(root,state);
    const view=new OrthographicCamera(-40,40,40,-40,.1,100);
    view.position.set(84,40,85);
    view.lookAt(84,0,85);
    view.updateMatrixWorld();
    const player={x:84,z:85};
    crowd.update(100,view,player,state,false,false,false,false);
    expect(root.children).toHaveLength(1);
    expect(root.children[0]!.castShadow).toBe(false);
    expect(crowd.visibleCount).toBe(12);
    expect(crowd.detailedCount).toBeLessThanOrEqual(6);
    crowd.update(133,view,player,state,true,true,false,false);
    expect(crowd.visibleCount).toBe(6);
    expect(crowd.detailedCount).toBeLessThanOrEqual(3);
    crowd.update(166,view,player,state,true,true,false,true);
    expect(crowd.visibleCount).toBe(0);
    view.position.x=0;
    view.updateMatrixWorld();
    crowd.update(200,view,player,state,true,true,false,false);
    expect(crowd.visibleCount).toBe(0);
    state.player.level=8;
    state.restoration.fallenAtTick=0;
    view.position.x=84;
    view.updateMatrixWorld();
    const ruins=new Townsfolk(new Group(),state);
    ruins.update(100,view,player,state,false,false,false,false);
    expect(ruins.visibleCount).toBe(0);
  });
});
