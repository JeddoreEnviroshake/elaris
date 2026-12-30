// Run against a Vite development server. Each pass uses disposable browser storage.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync, copyFileSync, readFileSync } from 'node:fs';
import assert from 'node:assert/strict';


const [from='0',to='2',study='final',mode='quality']=process.argv.slice(2);
const quick=!!process.env.QUICK;
const dir='tmp/hollow/'+study+(quick?'-quick':'');
const nested=study==='paired' && !quick;
// The same two complete passes are compared against each earlier stage.
const passes=nested ? [0,1,2,2,1,0] : quick || from===to ? [Number(from)] : [Number(from),Number(to),Number(to),Number(from)];
const frames=quick?30:180;
mkdirSync(dir, {recursive:true});
const browser = await chromium.launch({channel:'chromium',args:['--enable-gpu']});
const results = [];
const errors = [];

async function run(stage, index) {
  const page = await browser.newPage({viewport:{width:1440,height:900}});
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',m=>{if (/Shader Error|INVALID_OPERATION|VALIDATE_STATUS|Gate material failed|Terrain scan unavailable/.test(m.text())) errors.push(m.text())});
  const label = nested ? 'stage'+stage : stage===Number(from)?'before':'after';

  page.on('pageerror',e=>console.error(e.message));
  // Keep file-watcher notifications from restarting the isolated capture page.
  await page.routeWebSocket(/.*/,()=>{});
  await page.route('**/*',route=>new URL(route.request().url()).origin==='http://localhost:5173'?route.continue():route.abort());
  const start=Date.now();
  await page.goto('http://localhost:5173/?hollowRaid=1&localBalance=1&admin=1&graphics='+mode+'&hollowStage='+stage);
  await page.waitForFunction(()=>window.__game?.scene.getScene('world')?.loop && window.__renderer3d?.worldRoot);
  const loadMs = Date.now()-start;
  const device = await page.evaluate(async()=>{
    const scene=window.__game.scene.getScene('world'), r=window.__renderer3d;
    const {firstPersonView:v}=await import('/src/three/firstPersonView.ts');
    v.setRequested('first-person'); v.setThirdPerson(false);
    window.pose=(x,z,yaw,pitch)=>{
      Object.assign(scene.state.player,{x:x*16,y:z*16});
      scene.gridMovement.lastSafe=null; scene.snapRenderPoseToState();
      Object.assign(v.look,{yawDegrees:yaw,pitchDegrees:pitch});
    };

    scene.loop.advance=()=>0;
    const s=scene.state;
    const {createHollowRaidPlaytest}=await import('/src/simulation/hollowRaidPlaytest.ts');
    const initial=createHollowRaidPlaytest();
    s.tick=initial.tick+480;
    window.originXY=[initial.player.x/16,initial.player.y/16];
    s.raiders=initial.raidEmergences.map(({id,kindId,x,y})=>({id,kindId,x,y,hp:100,maxHp:100,level:1,targetBuildingId:null,nextAttackTick:s.tick+90}));
    s.raidEmergences=[];
    window.pose(...window.originXY,0,-7);
    const sync=r.syncRaiders;
    r.syncRaiders=function(t,...args){return sync.call(this,window.animTime??1200,...args)};
    const {graphicsDevice,graphicsMode,renderWidth,renderHeight}=r.getSnapshot();
    return {graphicsDevice,graphicsMode,renderWidth,renderHeight,seed:scene.state.seed};
  });
  console.log(index,label,device,loadMs);
  await page.waitForTimeout(2500);

  const samples={};
  const [x,y]=await page.evaluate(()=>window.originXY);
  const views=[
    ['rise',x,y-2,0,-12],['wave',x,y,0,-5],
    ['scavenger',x-1,y-3.7,0,-43],['stalker',x+2,y-5.4,0,-13],
    ['breaker',x,y-5.5,0,9],['spitter',x-2,y-5.55,0,-34],
    ['route',x-3,y,0,-6],
    ['cave',70.5,86.5,0,-6,'72,64'],['nest',84.5,73.6,0,-29],
    ['vault',40.5,51.5,0,-5,'74,64'],['survey',42.5,37.5,-90,-24],
    ['bastion',45.5,60.5,0,-6,'80,64'],['keystone',46.5,30.6,0,-22]
  ];
  for(const [name,a,b,yaw,pitch,key] of views){
    console.log(name);
    await page.evaluate(async({name,a,b,yaw,pitch,key})=>{
      const scene=window.__game.scene.getScene('world'),s=scene.state;
      if(key){
        const {enterDungeonArea}=await import('/src/simulation/areas.ts');
        if(!enterDungeonArea(s,key))throw Error(key);
        scene.rebuildAreaWorld();
      }
      if(s.currentArea.key==='1,0') for(const enemy of s.raiders){
        enemy.emergedAtTick=s.tick-(name==='rise'?16:100);
        enemy.windupStartTick=enemy.kindId===name?s.tick-40:undefined;
        enemy.impactTick=enemy.kindId===name?s.tick+8:undefined;
        enemy.strikeX=enemy.x; enemy.strikeY=enemy.y+32;
      }
      window.pose(a,b,yaw,pitch);
    },{name,a,b,yaw,pitch,key});
    if(key) await page.waitForFunction(()=>window.__renderer3d.worldRoot.getObjectByName('dungeon.interior')!==undefined);
    await page.waitForTimeout(key?2200:quick?450:1300);
    if(index===passes.indexOf(stage))await page.screenshot({path:dir+'/'+label+'-'+name+'.png'});
    samples[name]=await page.evaluate(async({name,frames,x,y})=>{
      const r=window.__renderer3d;
      const rows=[];
      // Collect asynchronous elapsed-time queries without stalling the GPU.
      const gl=r.renderer.getContext(), ext=gl.getExtension('EXT_disjoint_timer_query_webgl2');
      const draw=r.renderFrameNow, pending=[], gpu=[];
      const collect=()=>{
        if(!ext) return;
        if(gl.getParameter(ext.GPU_DISJOINT_EXT)) {
          for(const q of pending.splice(0)) gl.deleteQuery(q);
        }
        while(pending.length && gl.getQueryParameter(pending[0],gl.QUERY_RESULT_AVAILABLE)) {
          const q=pending.shift();
          gpu.push(gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6);
          gl.deleteQuery(q);
        }
      };
      let prev=await new Promise(requestAnimationFrame);
      if(ext) r.renderFrameNow=function(time) {
        const query=gl.createQuery();
        gl.beginQuery(ext.TIME_ELAPSED_EXT,query);
        try { return draw.call(this,time); }
        finally { gl.endQuery(ext.TIME_ELAPSED_EXT); pending.push(query); }
      };
      for(let i=0;i<frames;i++){
        window.animTime=1200+i*3000/frames;
        if(name==='route')for(const enemy of window.__game.scene.getScene('world').state.raiders) enemy.y+=32/frames;
        if(name==='route') window.pose(x-3+6*i/(frames-1),y,0,-6);
        const now=await new Promise(requestAnimationFrame);
        const {drawCalls,triangles}=r.getSnapshot();
        rows.push([now-prev,drawCalls,triangles]);
        collect();
        prev=now;
      }
      r.renderFrameNow=draw;
      for(let i=0;i<12 && pending.length;i++) {await new Promise(requestAnimationFrame); collect()}
      for(const q of pending) gl.deleteQuery(q);
      const ms=rows.map(row=>row[0]).sort((a,b)=>a-b);
      const mean=k=>rows.reduce((total,row)=>total+row[k],0)/frames;
      return {gpu,gpuMs:gpu.length ? gpu.reduce((a,b)=>a+b,0)/gpu.length : null,
        fps:1000/mean(0),p95:ms[Math.ceil(frames*.95)-1],slow:ms.filter(t=>t>25).length,
        calls:mean(1),triangles:mean(2),textures:r.renderer.info.memory.textures,night:r.dangerFogStrength,rows};
    },{name,frames,x,y});
    await page.evaluate(()=>window.animTime=1200);
    const {rows,gpu,...summary}=samples[name];
    console.log(summary.fps,summary.calls,summary.triangles);
    if(name==='wave'){
      const dressed=await page.evaluate(()=>[...window.__renderer3d.raiderVisuals.values()].map(v=>!!v.rig.root.userData.hollow));
      assert.deepEqual(dressed,Array(4).fill(stage===2));
    }
    if(key)assert.equal(await page.evaluate(()=>!!window.__renderer3d.worldRoot.getObjectByName('hollow.scree')),stage!==0);
  }
  await page.close();
  results.push({label,stage,device,loadMs,samples});
  writeFileSync(dir+'/results.json',JSON.stringify({from,to,views,results,errors}));
}
try {
  for(const [index,demo] of passes.entries()) await run(demo,index);
  assert.deepEqual(errors,[]);
  for(const result of results) assert.deepEqual(result.device,results[0].device);
  if(nested){
    for(const [name,base] of [['environment',0],['creatures',1],['final',0]]){
      const start=base,finish=name==='environment'?1:2;
      const path='tmp/hollow/'+name;
      mkdirSync(path,{recursive:true});
      const paired=results.filter(r=>[start,finish].includes(r.stage)).map(r=>({...r,label:r.stage===start?'before':'after'}));
      const {views}=JSON.parse(readFileSync(dir+'/results.json','utf8'));
      writeFileSync(path+'/results.json',JSON.stringify({from:start,to:finish,views,results:paired,errors}));
      for(const [view] of views)for(const r of paired.slice(0,2))
        copyFileSync(dir+'/stage'+r.stage+'-'+view+'.png',path+'/'+r.label+'-'+view+'.png');
    }
  }
} finally {await browser.close()}

