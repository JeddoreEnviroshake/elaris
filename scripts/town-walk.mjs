// Run with node scripts/town-walk.mjs on a machine with Chrome installed.
// Each pair is [median, p95] across 240 presented frames after a 60-frame warmup.
// GPU timers sample one submission in four. A null result means unsupported.
// Both viewports run on the host GPU. TOWN_SHOTS optionally sets a screenshot prefix.
import { chromium } from 'playwright';
import { createServer } from 'vite';
const server = await createServer({configLoader:'runner',server:{host:'127.0.0.1',port:5392,hmr:false,watch:null}});
await server.listen();
const browser = await chromium.launch({channel:'chrome',args:process.platform==='win32'?['--enable-gpu','--use-angle=d3d11']:['--enable-gpu']});
try {
  for (const [width,height,mode] of [[1366,768,'quality'],[390,844,'performance']]) {
    const page = await browser.newPage({viewport:{width,height},hasTouch:width<600});
    page.on('pageerror',e=>console.error(e.message));
    page.on('console',m=>{if(m.type()==='error' && m.text().includes('Shader'))console.error(m.text())});
    await page.addInitScript(()=>localStorage.setItem('elaris.testViewMode','overhead'));
    await page.goto(server.resolvedUrls.local[0]+'?localBalance=1&admin=1&render=3d&graphics='+mode);
    await page.getByRole('button',{name:'New Game',exact:true}).click();
    await page.getByLabel('World name',{exact:true}).fill('Town walk');
    await page.getByRole('button',{name:'Create world',exact:true}).click();
    await page.getByRole('button',{name:'Menu',exact:true}).waitFor({timeout:60000});
    await page.waitForFunction(()=>window.__renderer3d?.worldRoot.getObjectByName('elaris.districts'));
    const result=await page.evaluate(()=>new Promise((resolve,reject)=>{
      const timeout=setTimeout(()=>reject(new Error('Town walk timed out')),120000);
      const r=window.__renderer3d, s=window.__game.scene.getScene('world'), frame=r.renderFrameNow;
      const gl=r.renderer.getContext(), ext=gl.getExtension('EXT_disjoint_timer_query_webgl2');
      const cpu=[],gpu=[],interval=[],calls=[],people=[],pending=[];
      let i=-60, last=0;
      r.renderFrameNow=function(t){
        const prev=r.lastFrameAt;
        if(r.performanceMode && t-prev<1000/30-1)return frame.call(r,t);
        const x=82+12*Math.sin(i*Math.PI/120);
        s.state.player.x=x*16; s.state.player.y=85*16; s.snapRenderPoseToState();
        const q=ext&&i>=0&&i%4===0?gl.createQuery():null;
        if(q)gl.beginQuery(ext.TIME_ELAPSED_EXT,q);
        const start=performance.now();
        frame.call(r,t);
        const work=performance.now()-start;
        if(q){gl.endQuery(ext.TIME_ELAPSED_EXT);pending.push(q)}
        if(i>=0){
          cpu.push(work);interval.push(t-last);calls.push(r.finish.stats.drawCalls);
          people.push(r.world.townsfolk?.visibleCount??0);
          while(pending.length&&gl.getQueryParameter(pending[0],gl.QUERY_RESULT_AVAILABLE)){
            const p=pending.shift();
            if(!gl.getParameter(ext.GPU_DISJOINT_EXT))gpu.push(gl.getQueryParameter(p,gl.QUERY_RESULT)/1e6);
            gl.deleteQuery(p);
          }
        }
        last=t;
        if(++i===240){
          r.renderFrameNow=frame;clearTimeout(timeout);
          function stats(a){a.sort((a,b)=>a-b);return [.5,.95].map(f=>a.length?+a[Math.floor(a.length*f)].toFixed(2):null)}
          resolve({device:r.graphicsDevice,limit:r.world.townsfolk?.budget.limit,cpu:stats(cpu),gpu:stats(gpu),interval:stats(interval),calls:stats(calls),people:stats(people),maxPeople:Math.max(...people)});
        }
      };
    }));
    console.log(mode,JSON.stringify(result));
    if(process.env.TOWN_SHOTS)await page.screenshot({path:process.env.TOWN_SHOTS+'-'+mode+'.png'});
    await page.close();
  }
} finally {await browser.close();await server.close()}
