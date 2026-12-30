// Run against a Vite development server. Each pass uses disposable browser storage.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const prior = process.env.GATE_BASELINE === 'v1';
const forest = process.env.GATE_BASELINE === 'forest';
const people = process.env.GATE_BASELINE === 'people';
const town = people || process.env.GATE_BASELINE === 'town';
const landscape = town || forest || process.env.GATE_BASELINE === 'landscape';
const dir = (people ? 'tmp/people' : town ? 'tmp/town' : forest ? 'tmp/forest' : landscape ? 'tmp/landscape' : prior ? 'tmp/gate-v2' : 'tmp/gate') + (process.env.QUICK ? '/quick' : '');
const base = process.env.GATE_URL ?? (landscape ? 'http://localhost:5173/' : 'http://127.0.0.1:5196/');
const passes = process.env.QUICK ? [Number(process.env.QUICK!=='before')] : [0,1,1,0];
const frames = process.env.QUICK ? 30 : 180;
mkdirSync(dir, {recursive:true});
const browser = await chromium.launch({channel:'chromium',args:['--enable-gpu']});
const results = [];
const errors = [];

async function run(demo, index) {
  const page = await browser.newPage({viewport:{width:1440,height:900}});
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',m=>{if (/Shader Error|INVALID_OPERATION|VALIDATE_STATUS|Gate material failed|Terrain scan unavailable/.test(m.text())) errors.push(m.text())});
  const label = demo ? 'after' : 'before';
  if (prior) {
    await page.route('**/src/three/gateStudy.ts*', async route=>{
      const response=await route.fetch({url:demo ? route.request().url() : base+'tmp/gate-v2/baseline.ts'});
      assert.equal(response.status(),200);
      await route.fulfill({response});
    });
  }
  await page.goto(base+'?localBalance=1&admin=1&'+(people?(demo?'':'people=0'):town?'townArt='+demo:forest?'forest='+demo:landscape?'landscape='+demo:'gateDemo='+(prior ? 1 : demo)));
  const menu = page.getByRole('main',{name:'World menu'});
  await menu.getByRole('button',{name:'New Game',exact:true}).click();
  await menu.getByLabel('World name',{exact:true}).fill('Gate study');
  const start = Date.now();
  await menu.getByRole('button',{name:'Create world',exact:true}).click();
  await menu.waitFor({state:'hidden',timeout:90000});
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
    window.pose(54,85,-90,5);
    const {graphicsDevice,graphicsMode,renderWidth,renderHeight}=r.getSnapshot();
    return {graphicsDevice,graphicsMode,renderWidth,renderHeight,seed:scene.state.seed};
  });
  console.log(index,label,device,loadMs);
  await page.waitForTimeout(2500);
  if (landscape) {
    const waterKey=await page.evaluate(()=>window.__renderer3d.worldRoot
      .getObjectByName('landscape.water').material.customProgramCacheKey());
    assert.ok(waterKey.includes('quaternius-water-v7:true:true:'+(town || forest || !!demo)),waterKey);
  }
  assert.equal(await page.evaluate(()=>!!window.__renderer3d.worldRoot.getObjectByName('study.slate-roof')),landscape || !!demo);
  assert.equal(await page.evaluate(()=>!!window.__renderer3d.worldRoot.getObjectByName('study.oak-crossing')),landscape || prior || !!demo);
  if (demo || landscape) await page.waitForFunction(()=>window.__renderer3d.worldRoot.getObjectByName('study.oak-crossing').material.roughnessMap.image);
  const samples={};
  if(people) assert.equal(await page.evaluate(()=>window.__renderer3d.world.townsfolk.instances.geometry
    .hasAttribute('action')),!!demo);
  if (forest) {
    const meadow=await page.evaluate(()=>!!window.__renderer3d.worldRoot
      .getObjectByName('grove.wind-swept-understory')?.material.alphaTest);
    assert.equal(meadow,!!demo);
  }
  if (town) {
    await page.waitForFunction(()=>['church','tavern','market','magic-shop','armoury'].every(id=>
      window.__renderer3d.worldRoot.getObjectByName('town.'+id)?.userData.quaterniusReady));
    assert.equal(await page.evaluate(()=>window.__renderer3d.worldRoot.getObjectByName('tavern.joinery')
      .material.userData.townFinish==='oak'),people || !!demo);
  }
  for(const [name,...pos] of people ? [['street',85.95,86.9,90,-15],['elowen',68.05,72.15,0,-5],
      ['bram',70.6,91.25,180,-6],['mara',77.65,77.76,67,-7],['lyra',99.5,77.15,0,-6],['route',65,85,-90,3]]
    : town ? [['church',65,81,-12,9],['tavern',72.7,82,156,6],['market',80,85,-163,6],
      ['detail',67,85.4,-164,5],['tower',96,86,-24,10],['route',65,85,-90,3],['night',72.7,82,156,6]]
      : landscape ? [forest?['canopy',53,85,36,18]:['water',59,83.4,0,-18],['bank',55.6,83.6,-35,-13],
      ['grove',53,85,36,-12],forest?['stone',52.3,83.6,17,-26]:['bridge',54,85,-90,5],['route',54,85,-90,4],forest?['night',53,85,36,-6]:['night',59,83.4,0,-13]]
      : [['bridge',54,85,-90,5],['gate',56.5,85,-90,7],['route',54,85,-90,4],
      ['night',54,85,-90,5],['ruin',68,85.5,-30,3],['restored',68,85.5,-30,3]]) {
    await page.evaluate(async({name,pos})=>{
      const scene=window.__game.scene.getScene('world'), s=scene.state;
      if(name==='night') {
        if(s.onboarding.firstThreat) s.onboarding.firstThreat.mode='ordinary';
        s.tick=s.gameBalance.raid.safePhaseSeconds*60+120;
        s.player.hp=s.player.maxHp=100000;
      }
      if(name==='ruin') {
        s.tick=Math.floor(s.gameBalance.raid.safePhaseSeconds*24);
        s.restoration.fallenAtTick=0;
      }
      if(name==='restored') {
        const {civicBuilding,civicBuildingTotalLays}=await import('/src/content/civicBuild.ts');
        s.civic.lays.weaponsmith=civicBuildingTotalLays(civicBuilding('weaponsmith'));
        s.restoration.maraStage='returned';
      }
      window.pose(...pos);
    },{name,pos});
    if(name==='ruin'||name==='restored') {
      await page.waitForFunction(ruin=>{
        const r=window.__renderer3d;
        const mesh=r.worldRoot.getObjectByName('forge.ashlar-and-firebrick');
        return mesh && !!mesh.parent.parent.getObjectByName('ruin.broken-masonry')===ruin;
      },name==='ruin',{timeout:60000});
    }
    if (people && !['street','route'].includes(name)) {
      await page.waitForFunction(id=>window.__renderer3d.townRooms.some(e=>e.ready && e.room.root.visible &&
        e.room.root.getObjectByName('interior-npc:'+id)),{elowen:'elowen-caretaker',bram:'bram-innkeeper',mara:'mara-smith',lyra:'lyra-apprentice'}[name]);
      const finishes=await page.evaluate(()=> {
        const room=window.__renderer3d.townRooms.find(e=>e.ready && e.room.isPlayerInside);
        return ['resident.skin','resident.hair','warden.tailored-coat'].map(key=>
          !!room?.room.root.getObjectByName(key)?.material.customProgramCacheKey().includes(':resident:'));
      });
      assert.deepEqual(finishes,[!!demo,!!demo,!!demo]);
    }
    await page.waitForTimeout(['night','ruin'].includes(name)?4500:1500);
    if(people && ['street','route'].includes(name)) {
      await page.evaluate(()=>{
        const crowd=window.__renderer3d.world.townsfolk;
        crowd.clock=0; crowd.next=0;
        for(const actor of crowd.actors)actor.visible=false;
      });
      await page.waitForTimeout(650);
    }
    if(name==='ruin' && index<2) {
      await page.evaluate(()=>window.pose(62.9,85.2,-48,0));
      await page.waitForTimeout(500);
      await page.screenshot({path:dir+'/'+label+'-nell.png'});
      await page.evaluate(p=>window.pose(...p),pos);
      await page.waitForTimeout(900);
    }
    if(name==='gate' && index<2) {
      await page.evaluate(()=>window.pose(59.6,84,-63,14));
      await page.waitForTimeout(750);
      await page.screenshot({path:dir+'/'+label+'-detail.png'});
      await page.evaluate(p=>window.pose(...p),pos);
      await page.waitForTimeout(1000);
    }
    if(name!=='route' && index<2) await page.screenshot({path:dir+'/'+label+'-'+name+'.png'});
    samples[name]=await page.evaluate(async({name,frames,town})=>{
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
        if(name==='route') window.pose(town?65+17*i/(frames-1):54+10*i/(frames-1),85,-90,town?3:4);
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
    },{name,frames,town});
    const {rows,gpu,...summary}=samples[name];
    console.log(name,summary);
    if(name==='night') assert.ok(summary.night>.5);
  }
  await page.close();
  results.push({label,device,loadMs,samples});
  writeFileSync(dir+'/results.json',JSON.stringify({prior,results,errors}));
}
try {
  for(const [index,demo] of passes.entries()) await run(demo,index);
  assert.deepEqual(errors,[]);
  for(const result of results) assert.deepEqual(result.device,results[0].device);
} finally {await browser.close()}

