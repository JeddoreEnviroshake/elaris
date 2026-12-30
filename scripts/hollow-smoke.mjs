import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch({channel:'chromium',args:['--enable-gpu']});
const page=await browser.newPage({viewport:{width:1440,height:900}});
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('console',m=>{if(/Shader Error|INVALID_OPERATION|VALIDATE_STATUS/.test(m.text()))errors.push(m.text())});
await page.route('**/*',route=>new URL(route.request().url()).origin==='http://localhost:5173'?route.continue():route.abort());
try{
  await page.routeWebSocket(/.*/,()=>{});
  await page.goto('http://localhost:5173/');
  const menu = page.getByRole('main',{name:'World menu'});
  await menu.getByRole('button',{name:'New Game',exact:true}).click();
  await menu.getByLabel('World name',{exact:true}).fill('Local smoke');
  await menu.getByRole('button',{name:'Create world',exact:true}).click();
  await menu.waitFor({state:'hidden',timeout:90000});
  await page.evaluate(async()=>{
    const scene=window.__game.scene.getScene('world'),s=scene.state;
    const {firstPersonView:v}=await import('/src/three/firstPersonView.ts');
    v.setRequested('first-person'); v.setThirdPerson(false);
    window.pose=(x,z,yaw,pitch)=>{
      Object.assign(s.player,{x:x*16,y:z*16});
      scene.gridMovement.lastSafe=null; scene.snapRenderPoseToState();
      Object.assign(v.look,{yawDegrees:yaw,pitchDegrees:pitch});
    };
    window.pose(54,85,-90,5);
  });
  const shot=async name=>{
    await page.waitForTimeout(1800);await page.screenshot({path:'tmp/hollow/'+name+'.png'});
    const stats=await page.evaluate(async()=>{
      const r=window.__renderer3d;
      const stamps=[];
      let last=r.lastFrameAt;
      for(let i=0;i<90;i++){
        await new Promise(requestAnimationFrame);
        if(r.lastFrameAt!==last){
          stamps.push(r.lastFrameAt-last);
          last=r.lastFrameAt;
        }
      }
      const {graphicsMode,renderWidth,renderHeight,drawCalls,triangles}=r.getSnapshot();
      return {graphicsMode,renderWidth,renderHeight,drawCalls,triangles,
        presented:stamps.length, fps:1000*stamps.length/stamps.reduce((a,b)=>a+b,0)};
    });
    console.log(name,stats);
  };
  await shot('elaris');
  await page.evaluate(()=>{const s=window.__game.scene.getScene('world').state;
    s.restoration.fallenAtTick=0;window.pose(62.9,85.2,-48,0)});
  await page.waitForFunction(()=>!!window.__renderer3d.worldRoot.getObjectByName('ruin.broken-masonry'));
  await shot('nell');
  await page.evaluate(async()=>{
    const s=window.__game.scene.getScene('world').state;
    const {civicBuilding,civicBuildingTotalLays}=await import('/src/content/civicBuild.ts');
    s.civic.lays.weaponsmith=civicBuildingTotalLays(civicBuilding('weaponsmith'));
    s.restoration.maraStage='returned';window.pose(68,85.5,-30,3);
  });
  await page.waitForFunction(()=>{
    const mesh=window.__renderer3d.worldRoot.getObjectByName('forge.ashlar-and-firebrick');
    return mesh && !mesh.parent.parent.getObjectByName('ruin.broken-masonry');
  });
  await shot('forge');
  await page.evaluate(async()=>{
    const scene=window.__game.scene.getScene('world'),s=scene.state;
    scene.loop.advance=()=>0;
    const {enterDungeonArea}=await import('/src/simulation/areas.ts');
    enterDungeonArea(s,'74,64');scene.rebuildAreaWorld();
    window.pose(40.5,51.5,0,-6);
  });
  await page.waitForFunction(()=>!!window.__renderer3d.worldRoot.getObjectByName('hollow.scree'));
  for(const mode of ['quality','performance']){
    await page.evaluate(async mode=>{
      const {graphicsSettings}=await import('/src/three/graphicsSettings.ts');
      graphicsSettings.set(mode);
      const s=window.__game.scene.getScene('world').state;
      s.wildCreatures=[];
      s.raiders=['scavenger','spitter','breaker','stalker'].map((kindId,i)=>({kindId,id:'qa'+i,x:(39.3+.8*i)*16,y:48.2*16,level:1,hp:100,maxHp:100}));
    },mode);
    await page.waitForFunction(()=>[...window.__renderer3d.raiderVisuals.values()].filter(v=>v.rig.root.userData.hollow).length===4);
    await shot(mode);
  }
  assert.deepEqual(errors,[]);
}finally{console.log(errors);await browser.close()}

