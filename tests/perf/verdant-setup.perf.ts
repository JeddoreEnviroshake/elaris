import { test, expect } from '@playwright/test';
import { openApp, waitForDebugHandles } from '../e2e/app';

// Count both sides of the move from landmark scenery to the vegetation stream.
test('Verdant landmark and pasture setup together', async ({page})=>{
  await openApp(page,'render=3d');
  await waitForDebugHandles(page);
  const result=await page.evaluate(async()=>{
    const g=globalThis as any, world=g.__game.scene.getScene('world'), r=g.__renderer3d;
    const {enterWorldArea}=await import('/src/simulation/areas.ts' as string);
    const stream=(await import('/src/three/quaterniusArt.ts' as string)).VegetationStream.prototype;
    const build=stream.buildPasture, landmark=r.buildRegionalLandmark;
    enterWorldArea(world.state,1,0);
    Object.assign(world.state.player,{x:79*16,y:85*16});
    world.snapRenderPoseToState();
    const runs:number[][]=[[],[]];
    let ms=0, count=0;
    function measure(this:any, fn:Function) {
      if(this.state.currentArea.key!=='1,0') return fn.call(this);
      const start=performance.now();
      fn.call(this);
      ms+=performance.now()-start;
      count++;
    }
    stream.buildPasture=function(){measure.call(this,build);};
    r.buildRegionalLandmark=function(){measure.call(this,landmark);};
    try {
      for(let i=0;i<11;i++) for(const version of i%2?[1,0]:[0,1]) {
        g.__verdantV5=!version;
        world.state.regionalProgress.windmill=version?'searching':undefined;
        ms=count=0;
        r.rebuildWorld();
        if(count!==2 || !!r.world.vegetation.orchard!==!!version) throw Error('Unexpected setup');
        runs[version]!.push(ms);
        await Promise.all(r.world.settlementReady);
      }
    } finally {
      stream.buildPasture=build;
      r.buildRegionalLandmark=landmark;
      delete g.__verdantV5;
    }
    return runs.map(([first,...rest])=>{
      rest.sort((a,b)=>a-b);
      return {first,median:(rest[4]!+rest[5]!)/2,samples:rest};
    });
  });
  console.log(JSON.stringify(result));
  for(const row of result) expect(row.samples).toHaveLength(10);
});
