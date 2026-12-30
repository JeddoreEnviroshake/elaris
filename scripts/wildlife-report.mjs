import { readFileSync,writeFileSync } from 'node:fs';
const folder='tmp/wildlife/';
const [before,after]=['before','after'].map(label=>JSON.parse(readFileSync(folder+label+'.json','utf8')));
const percentile=(values,p)=>values.length?[...values].sort((a,b)=>a-b)[Math.ceil(p*values.length)-1].toFixed(2):'Unavailable';
const rows=[
  ['FPS',r=>(1000*r.times.length/r.times.reduce((a,b)=>a+b)).toFixed(2)],
  ['Frame p95 (ms)',r=>percentile(r.times,.95)],
  ['Frames over 25 ms',r=>r.times.filter(v=>v>25).length],
  ['Draw calls',r=>r.calls],['Triangles',r=>r.triangles.toLocaleString('en-US')],['Textures',r=>r.textures],
  ['GPU median (ms)',r=>percentile(r.gpu,.5)],['GPU p95 (ms)',r=>percentile(r.gpu,.95)],['GPU samples',r=>r.gpu.length]
];
writeFileSync(folder+'index.html',`<!doctype html>
<html lang="en"><meta charset=utf-8><meta name=viewport content="width=device-width, initial-scale=1">
<title>Elaris • Wildlife and companions</title>
<style>
body{background:#131e1c;color:#f5efde;font:16px/1.5 system-ui;max-width:1152px;margin:3% auto;padding:0 4%}
h1,h2{font:normal clamp(25px,4vw,46px) Georgia;margin:10px 0}h2{font-size:27px}
a,small{color:#eac381}small{letter-spacing:.2em}p{color:#c3cebf}
figure{position:relative;margin:18px 0 0;--pos:50%}img{width:100%;display:block}
#new{position:absolute;inset:0;clip-path:inset(0 0 0 var(--pos))}
figure:after{content:"";position:absolute;inset:0 auto 0 var(--pos);width:2px;background:#eac381;pointer-events:none}
input{width:100%;accent-color:#eac381;margin:12px 0}nav{display:flex;justify-content:space-between}
table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}td,th{text-align:right;border-bottom:1px solid #364944;padding:7px}td:first-child,th:first-child{text-align:left}
</style>
<small>ELARIS &nbsp; / &nbsp; FIELD STUDY</small>
<h1>Wildlife and companions</h1>
<nav><a href="before.png">Original</a><a href="after.png">Updated</a></nav>
<figure><img src="before.png" alt="Original nine species"><img id="new" src="after.png" alt="Updated nine species"></figure>
<input type=range min=0 max=100 value=50 aria-label="Comparison position" oninput="document.querySelector('figure').style.setProperty('--pos',this.value+'%')">
<p>Tuftle, Snarlfox, Glade Stag<br>Craghopper, Slingtail, Masonmole<br>Quillfinch, Mistmoth, Bulwark Boar</p>
<h2>Nine creatures running together</h2>
<table><tr><th>Measure</th><th>Original</th><th>Updated</th></tr>
${rows.map(([key,get])=>'<tr><td>'+key+'</td><td>'+get(before)+'</td><td>'+get(after)+'</td></tr>').join('')}</table>
<p>Isolated 1440 × 900 stage. One run of 180 frame intervals per version after 30 warmup frames. The frame cap limits the comparison. GPU queries tracked the display interval closely and may include waiting. These timings do not predict full world or phone performance.</p>
<p>${after.device}</p>
</html>`);
