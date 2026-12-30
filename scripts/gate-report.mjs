// Generate a local, offline comparison beside the Playwright captures.
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const landscape=process.env.GATE_BASELINE==='landscape';
const forest=process.env.GATE_BASELINE==='forest';
const people=process.env.GATE_BASELINE==='people';
const town=people || process.env.GATE_BASELINE==='town';
const dir=people ? 'tmp/people/' : town ? 'tmp/town/' : forest ? 'tmp/forest/' : landscape ? 'tmp/landscape/' : process.env.GATE_BASELINE==='v1' ? 'tmp/gate-v2/' : 'tmp/gate/';
const title=people ? 'The residents of Elaris' : town ? 'The streets of Elaris' : forest ? 'The western grove' : landscape ? 'The river at Elaris' : 'The west entrance';
const {results,errors}=JSON.parse(readFileSync(dir+'results.json','utf8'));
assert.deepEqual(errors,[]);
assert.deepEqual(results.map(r=>r.label),['before','after','after','before']);
const labels=people ? {street:'Pedestrians',elowen:'Elowen',bram:'Bram',mara:'Mara',lyra:'Lyra',route:'Main street'}
  : town ? {church:'Church',tavern:'Tavern',market:'Market',detail:'Joinery',tower:'Magic shop',route:'Main street',night:'Poison fog'}
  : forest ? {grove:'Grove',canopy:'Canopy',stone:'Rock and grass',bank:'Shoreline',route:'Crossing',night:'Poison fog'}
  : landscape ? {water:'Water',bank:'Shoreline',grove:'Grove',bridge:'Approach',route:'Crossing',night:'Poison fog'}
  : {gate:'West gate',bridge:'Approach',detail:'Stonework',route:'Crossing',night:'Poison fog',ruin:'Ruined forge',restored:'Rebuilt forge',nell:'Nell'};
const before=dir==='tmp/gate-v2/' ? 'First demo' : 'Original';
const {device}=results[0];
const variants=['before','after'];
const passes=results.map(r=>{
  const samples=Object.values(r.samples);
  const times=samples.flatMap(s=>s.gpu ?? []).sort((a,b)=>a-b);
  const worst=Math.max(...samples.flatMap(s=>s.rows.map(row=>row[0])));
  return '<tr><th>'+r.label+'</th><td>'+(times.length?times[Math.floor(times.length/2)].toFixed(2):'—')+'</td><td>'+worst.toFixed(1)+'</td></tr>';
}).join('');
const runs=label=>results.filter(r=>r.label===label);
const gpuRows=[];
function metrics(label,scene) {
  const samples=runs(label).map(r=>r.samples[scene]);
  const rows=samples.flatMap(s=>s.rows);
  const mean=col=>rows.reduce((n,row)=>n+row[col],0)/rows.length;
  const times=rows.map(row=>row[0]).sort((a,b)=>a-b);
  const gpu=samples.flatMap(s=>s.gpu ?? []).sort((a,b)=>a-b);
  if (gpu.length) {
    const median=gpu[Math.floor(gpu.length/2)], p95=gpu[Math.ceil(.95*gpu.length)-1];
    gpuRows.push({scene,label,median,p95,count:gpu.length});
    console.log(scene,label,'GPU median, p95, samples',median,p95,gpu.length);
  }
  return [(1000/mean(0)).toFixed(2),times[Math.ceil(.95*times.length)-1].toFixed(1),
    times.filter(t=>t>25).length,mean(1).toFixed(1),Math.round(mean(2)).toLocaleString('en-US'),
    samples.map(s=>s.textures).join(' / ')];
}
const table=Object.keys(results[0].samples).map(scene=>{
  const [a,b]=variants.map(v=>metrics(v,scene));
  console.log(scene,a.join(' '),'→',b.join(' '));
  return '<tr><th>'+labels[scene]+'</th>'+a.map((v,i)=>'<td>'+v+' → <b>'+b[i]+'</b></td>').join('')+'</tr>';
}).join('');
const totals=variants.map(label=>{
  const rows=runs(label).flatMap(r=>Object.values(r.samples).flatMap(s=>s.rows));
  const slow=rows.filter(row=>row[0]>25).length;
  const fps=1000*rows.length/rows.reduce((sum,row)=>sum+row[0],0);
  const gpu=runs(label).flatMap(r=>Object.values(r.samples).flatMap(s=>s.gpu ?? [])).sort((a,b)=>a-b);
  console.log(label,{fps,slow,frames:rows.length,median:gpu[Math.floor(gpu.length/2)],p95:gpu[Math.ceil(.95*gpu.length)-1]});
  return fps.toFixed(2)+' FPS with '+slow+' of '+rows.length+' intervals over 25 ms';
});
const loads=variants.map(label=>runs(label).map(r=>(r.loadMs/1000).toFixed(2)).join(' / '));
const max=Math.max(1,...gpuRows.map(row=>row.p95));
const gpuChart=gpuRows.map(({scene,label,median,p95,count})=>
  '<div class="bar '+label+'"><div>'+(label==='before'?labels[scene]:'')+'</div>'+
  '<div class="track"><div style="width:'+100*p95/max+'%"></div><b style="width:'+100*median/max+'%"></b></div>'+
  '<div title="'+count+' valid samples">'+median.toFixed(2)+' / '+p95.toFixed(2)+' ms</div></div>'
).join('');
const buttons=Object.entries(labels).filter(([k])=>k!=='route').map(([key,name])=>
  '<button data-key="'+key+'">'+name+'</button>').join('');
writeFileSync(dir+'index.html',`<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Elaris • ${title}</title>
<style>
*{box-sizing:border-box}body{margin:0 auto;padding:3vw;max-width:1320px;background:#0e1c1a;color:#eee8d8;font:16px/1.55 system-ui}
h1,h2{font:normal clamp(32px,4vw,58px) Georgia;margin:.2em 0 .4em}h2{font-size:30px;margin-top:1em}
small{color:#dfc486;text-transform:uppercase;letter-spacing:3px}button{cursor:pointer;background:#1c332d;color:#eee8d8;padding:10px 16px;font:inherit;border:1px solid #476054;border-radius:6px;margin:0 6px 8px 0}
button[aria-pressed=true],button:hover{background:#e1c58b;color:#182421}
figure{position:relative;margin:12px 0;--split:50%;border-radius:8px;overflow:hidden}
img{display:block;width:100%}#old{position:absolute;inset:0;clip-path:inset(0 calc(100% - var(--split)) 0 0)}
figure:after{content:"";position:absolute;inset:0 auto 0 var(--split);width:2px;background:white;pointer-events:none}
input{position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0;cursor:ew-resize}figure:focus-within{outline:2px solid #dfc486}
span{position:absolute;top:14px;background:#10231de0;padding:4px 12px;border-radius:5px;left:16%}span+span{left:auto;right:16%}
table{width:100%;white-space:nowrap;border-collapse:collapse;text-align:right;font-size:14px;font-variant-numeric:tabular-nums}
th,td{padding:11px 8px;border-bottom:1px solid #355046}th:first-child{text-align:left}b,a{color:#edd196}p,td{color:#b9cbbe}
.bar{display:grid;grid-template-columns:8em 1fr 9em;gap:1em;align-items:center;font-size:clamp(11px,1.3vw,15px);font-variant-numeric:tabular-nums;color:#a1c6b8}
.before{margin-top:10px}.after{color:#edc581}.track{position:relative;height:10px}
.track>*{position:absolute;height:100%;background:currentColor}.track div{opacity:.32}.track b{color:inherit}
figure:before{content:"↔";position:absolute;left:var(--split);top:50%;transform:translate(-50%,-50%);border-radius:50%;background:white;color:#0e1c1a;padding:4px 10px;z-index:1;pointer-events:none}
</style>
<small>Elaris &nbsp; / &nbsp; Graphics study</small><h1>${title}</h1>
<nav>${buttons}</nav>
<figure><img id="demo" alt="Upgraded view"><img id="old" alt="Earlier view"><span>${before}</span><span>Upgraded</span>
<input type="range" aria-label="Original image width" value="50"></figure>
Drag across the view or use the arrow keys to compare. <a id="a">Open before</a> · <a id="b">Open after</a>
<h2>${before} → Upgraded</h2>
<p>${before} averaged ${totals[0]}. The upgrade averaged ${totals[1]}.</p>
<p>${device.renderWidth} × ${device.renderHeight} · ${device.graphicsMode} · Seed ${device.seed}<br>${device.graphicsDevice}</p>
<div style="overflow:auto"><table><thead><tr><th>View</th><th>FPS</th><th>95th percentile (ms)</th><th>Over 25 ms</th><th>Draw calls</th><th>Triangles</th><th>Textures¹</th></tr></thead><tbody>${table}</tbody></table></div>
<p>Each pair compares 360 animation frame intervals per version. Four fresh browser contexts ran in before, after, after, before order. The moving view advances the camera from X ${town?'65 to 82':'54 to 64'} at Y 85. Other views are stationary. Counts include moving residents and other live simulation changes.</p>
<h2>GPU timings</h2>
<p>Each pair shows the earlier version in green and the upgrade in gold. Solid bars show median time. Faded ends show the 95th percentile. Shorter bars mean less elapsed time. WebGL timer queries cover the 3D render call, including any waits within it. GPU clock and system load can vary between runs.</p>
${gpuChart || 'GPU timing unavailable on this browser.'}
<h2>Individual passes in measurement order</h2>
<table><thead><tr><th>Version</th><th>Median GPU time (ms)</th><th>Longest frame interval (ms)</th></tr></thead><tbody>${passes}</tbody></table>
<p>Compare neighbouring passes as well as the combined results. When GPU times shift substantially between runs, the pooled median can exaggerate differences.</p>
<p>¹ Three.js texture counts for each run, not memory in bytes. Draw calls and triangles are means from the game's rendering counters. The browser's refresh cap can mask GPU costs. These timings exclude warm-up and screenshots.</p>
<p>New world to menu dismissal, in seconds, was ${loads[0]} originally and ${loads[1]} with the demo. This includes development server, browser cache and shader warm-up effects. Two runs cannot isolate loading costs.</p>
<p>The benchmark uses synthetic game states in disposable saves. ${people ? 'Both runs keep the town, grove and river upgrades. The walking crowd starts at the same point in its cycle. Indoor poses vary with the work and idle animations.' : town ? 'Both versions include the previous gate, river, lighting and woodland upgrades. Only the building finishes and street details change.' : forest ? 'Both versions include the upgraded gate, gauntlets, river, terrain and daylight. The grove view looks northwest from X 53, Y 85.' : landscape ? 'Both versions include the upgraded gate and gauntlets. The water approximates sky and bank reflections from the sky tint and water depth.' : 'The restored view completes only the forge. The neighbouring church stays ruined.'}${people?'':" Night uses the game's poison fog."} <a href="results.json">Raw measurements</a></p>
<script>
const slider=document.querySelector('input');
slider.oninput=()=>document.querySelector('figure').style.setProperty('--split',slider.value+'%');
const buttons=document.querySelectorAll('button');
for(const btn of buttons)btn.onclick=()=>{
  for(const item of buttons)item.setAttribute('aria-pressed',item===btn);
  const file=btn.dataset.key+'.png';
  document.querySelector('#old').src=document.querySelector('#a').href='before-'+file;
  document.querySelector('#demo').src=document.querySelector('#b').href='after-'+file;
};
buttons[0].click();
</script></html>`);
