import { expect, it } from 'vitest';
import { DEFAULT_WORLD_SEED, TILE_SIZE } from '../../src/config/platform';
import { APP_VERSION, CONTENT_VERSION, SAVE_SCHEMA_VERSION, WORLD_GEN_VERSION } from '../../src/config/versions';
import { npcServiceModel } from '../../src/presentation/npcServiceModel';
import { createInitialState, type GameState } from '../../src/simulation/state';
import { enterWorldArea, previewAreaActivation, describeArea } from '../../src/simulation/areas';
import { createGridMovementState, stepMovement } from '../../src/simulation/commands';
import { canonicalizeGameState } from '../../src/simulation/determinism';
import { helpOrin, recoverMillBelt } from '../../src/simulation/windmillRepair';
import { discoverNearbyRegionalLandmark } from '../../src/simulation/regionalProgress';
import { migrateToCurrent } from '../../src/persistence/migrations';
import { orchardPlan, buildOrchard } from '../../src/three/sunwheelOrchard';
import { releaseArt } from '../../src/three/quaterniusArt';

function move(state:GameState,x:number,z:number) {
  Object.assign(state.player,{x:x*TILE_SIZE,y:z*TILE_SIZE});
}
function farm(seed=DEFAULT_WORLD_SEED) {
  const state=createInitialState(seed);
  enterWorldArea(state,1,0);
  move(state,79,79);
  return state;
}
function action(state:GameState,id:string) {
  return npcServiceModel(state,'farm','orin-stockkeeper').offers.flatMap(o=>o.actions).find(a=>a.id===id);
}
function reload(state:GameState) {
  const save = {meta:{saveVersion:SAVE_SCHEMA_VERSION,worldGenVersion:WORLD_GEN_VERSION,
    contentVersion:CONTENT_VERSION,appVersion:APP_VERSION,savedAt:1},state};
  return migrateToCurrent(JSON.parse(JSON.stringify(save))).save.state;
}

it('keeps the job optional and world-owned through discovery, interrupted travel, repair and reload',()=>{
  const state=reload(farm());
  const civic=structuredClone(state.civic);
  const coins=state.coins;
  const start=action(state,'find-belt')!;
  expect(start.execute().ok).toBe(true);
  expect(start.execute().ok).toBe(false);
  expect(helpOrin(state,'repair').ok).toBe(false);
  expect(recoverMillBelt(state)).toBe(false);
  enterWorldArea(state,0,0);
  const restored=reload(state);
  expect(previewAreaActivation(restored,describeArea(restored.seed,1,0)).currentArea.verdantMill).toBeTruthy();
  expect(restored.regionalProgress.windmill).toBe('searching');
  enterWorldArea(restored,1,0);
  move(restored,103,69);
  stepMovement(restored,{x:0,y:0,continuous:true,slow:false},1000/60,createGridMovementState());
  expect(restored.regionalProgress.windmill).toBe('belt');
  expect(restored.coins).toBe(coins+80);
  expect(recoverMillBelt(restored)).toBe(false);
  expect(helpOrin(restored,'repair').ok).toBe(false);
  const back=reload(restored);
  move(back,79,79);
  const repair=action(back,'repair-mill')!;
  expect(repair.execute().ok).toBe(true);
  expect(repair.execute().ok).toBe(false);
  expect(back.civic).toEqual(civic);
  expect(back.coins).toBe(coins+80);
  expect(reload(back).regionalProgress.windmill).toBe('repaired');
  expect(canonicalizeGameState(reload(back))===canonicalizeGameState(back)).toBe(true);
});

it('respects earlier visits, closed services, player death, absent mill and invalid saves',()=>{
  const state=farm();
  move(state,104,68);
  expect(discoverNearbyRegionalLandmark(state)).toBeTruthy();
  expect(recoverMillBelt(state)).toBe(false);
  const coins=state.coins;
  move(state,79,79);
  expect(helpOrin(state,'accept').ok).toBe(true);
  move(state,104,68);
  state.player.hp=0;
  expect(recoverMillBelt(state)).toBe(false);
  state.player.hp=1;
  expect(recoverMillBelt(state)).toBe(true);
  expect(state.coins).toBe(coins);
  move(state,79,79);
  const repair=action(state,'repair-mill')!;
  state.npcConsequences.deaths['orin-stockkeeper']={tick:0,areaKey:'1,0',x:1,y:1,weapon:'hands',afterFall:true,order:1};
  expect(repair.execute().ok).toBe(false);
  expect(helpOrin(state,'repair').ok).toBe(false);
  const blocked=farm();
  blocked.currentArea.verdantMill=null;
  expect(action(blocked,'find-belt')).toBeUndefined();
  expect(npcServiceModel(blocked,'farm').offers.some(o=>o.id.startsWith('farm-order-'))).toBe(true);
  Object.assign(blocked.regionalProgress,{windmill:'invented'});
  expect(()=>reload(blocked)).toThrow(/windmill repair/);
});

it.each([DEFAULT_WORLD_SEED,731,42])('keeps a clear approach and batches the orchard on seed %i', seed=>{
  const state=farm(seed), plan=orchardPlan(state,[]);
  expect(plan.trees.length).toBeGreaterThanOrEqual(3);
  expect(plan.spills.length).toBeGreaterThan(8);
  expect(plan.belt).toBe(true);
  const art=buildOrchard(state,[]);
  expect(art.root.children.length).toBeLessThanOrEqual(3);
  expect(art.belt?.visible).toBe(false);
  const cover=[{tileX:77,tileY:63,tilesWide:35,tilesHigh:24}];
  const blocked=orchardPlan(state,cover);
  expect(blocked.trees).toHaveLength(0);
  expect(blocked.spills).toHaveLength(0);
  expect(blocked.belt).toBe(false);
  expect(buildOrchard(state,cover).root.children).toHaveLength(0);
  const rebuilt=buildOrchard(state,[]);
  expect(rebuilt.belt!.geometry).not.toBe(art.belt!.geometry);
  expect(rebuilt.belt!.geometry.attributes.position!.array).not.toBe(art.belt!.geometry.attributes.position!.array);
  releaseArt(art.root);
  releaseArt(rebuilt.root);
});
