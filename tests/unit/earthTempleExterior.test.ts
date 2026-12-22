import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { EARTH_EXTERIOR, earthExteriorSolidTile } from '../../src/content/earthTempleExterior';
import { templeDefinition } from '../../src/content/temples';
import { createInitialState, type GameState } from '../../src/simulation/state';
import { enterWorldArea } from '../../src/simulation/areas';
import { terrainAt, terrainAtWithBuildings } from '../../src/simulation/landscape';
import { enterTemple, leaveTemple } from '../../src/simulation/temples';
import { createGridMovementState, stepMovement } from '../../src/simulation/commands';
import { FIXED_STEP_MS } from '../../src/config/platform';
import { TempleExterior, TEMPLE_ART_ANCHORS } from '../../src/three/templeExteriors';

const px=(tile:number)=>(tile+.5)*16;
function outside():GameState {
  const state=createInitialState(42);enterWorldArea(state,3,3);
  state.wildCreatures=[];state.raiders=[];state.resourceNodes=[];state.buildings=[];
  // Isolate structural collision from generated lakes/ridges beside the building.
  state.currentArea.landClearingTiles=Array.from({length:160*160},(_,i)=>`${i%160},${Math.floor(i/160)}`);
  return state;
}

describe('north-facing Earth temple exterior',()=>{
  it('rotates the whole model and shares the new north door with the simulation',()=>{
    const art=new TempleExterior('earth');
    expect(art.root.rotation.y).toBe(Math.PI);
    expect(TEMPLE_ART_ANCHORS.earth).toEqual({x:80,z:28});
    expect(templeDefinition('earth').door).toEqual(EARTH_EXTERIOR.door);
    art.root.updateMatrixWorld(true);
    const sockets=art.sockets.root.getWorldPosition(new THREE.Vector3());
    expect(sockets.z).toBeCloseTo(25.92);
    art.setState({earth:true,fire:false,water:false,air:false});
    expect(art.root.getObjectByName('socket.earth')?.userData.lit).toBe(true);
    expect(art.root.getObjectByName('socket.fire')?.userData.lit).toBe(false);
    // Keep the scanned facade within the original exterior's mesh budget.
    let triangles=0, meshes=0;
    art.root.traverse(child=>{
      if (!(child instanceof THREE.Mesh)) return;
      meshes++;
      triangles+=(child.geometry.index?.count ?? child.geometry.getAttribute('position').count)/3;
      child.geometry.dispose();
      for(const material of Array.isArray(child.material)?child.material:[child.material]) {
        material.map?.dispose();
        material.dispose();
      }
    });
    expect(meshes).toBeLessThanOrEqual(10);
    expect(triangles).toBeLessThanOrEqual(24096);
  });

  it.each([
    {name:'west',x:14,y:80,dx:1,dy:0},
    {name:'east',x:145,y:80,dx:-1,dy:0},
    {name:'south / old door',x:80,y:144,dx:0,dy:-1},
    {name:'north base',x:60,y:39,dx:0,dy:1},
    {name:'west doorway jamb',x:75,y:25,dx:0,dy:1},
    {name:'east doorway jamb',x:84,y:25,dx:0,dy:1},
  ])('blocks held walking into the $name wall',({x,y,dx,dy})=>{
    const state=outside();state.player.x=px(x);state.player.y=px(y);
    expect(terrainAt(state.seed,state.currentArea,x,y)).toBe('ground');
    const movement=createGridMovementState();
    for(let i=0;i<180;i++)stepMovement(state,{x:dx,y:dy,slow:false,continuous:true},FIXED_STEP_MS,movement);
    expect(earthExteriorSolidTile(Math.floor(state.player.x/16),Math.floor(state.player.y/16))).toBe(false);
    expect(Math.abs(state.player.x-px(x))+Math.abs(state.player.y-px(y))).toBeLessThan(16);
  });

  it('keeps the approach and entrance open but closes the back of the vestibule',()=>{
    const state=outside();
    for(let y=14;y<40;y++)expect(terrainAt(state.seed,state.currentArea,80,y)).toBe('ground');
    expect(terrainAt(state.seed,state.currentArea,80,40)).toBe('rock-wall');
    state.player.x=px(80);state.player.y=px(25);
    const movement=createGridMovementState();
    for(let i=0;i<45;i++)stepMovement(state,{x:0,y:1,slow:false,continuous:true},FIXED_STEP_MS,movement);
    expect(state.player.y).toBeGreaterThan(px(27));
    state.player.y=px(27);
    expect(enterTemple(state,'earth').ok).toBe(true);
    expect(leaveTemple(state).ok).toBe(true);
    expect(state.player).toMatchObject({x:px(80),y:px(26),facing:'up'});
  });

  it('returns an old saved interior to the new north exit',()=>{
    const state=outside();state.player.x=px(80);state.player.y=px(27);
    expect(enterTemple(state,'earth').ok).toBe(true);
    state.templeInstance!.returnY=px(134);
    expect(leaveTemple(state).ok).toBe(true);
    expect(state.player.y).toBe(px(26));
    expect(terrainAt(state.seed,state.currentArea,80,26)).toBe('ground');
  });

  it('cannot replace a structural wall with a legacy player bridge or channel',()=>{
    const state=outside();
    for(const definitionId of ['wood-bridge','water']){
      const building={id:'legacy',definitionId,tileX:80,tileY:80,rotated:false} as GameState['buildings'][number];
      state.buildings=[building];
      expect(terrainAtWithBuildings(state.seed,state.currentArea,state.buildings,80,80)).toBe('rock-wall');
      expect(state.buildings[0]).toBe(building);
    }
  });
});
