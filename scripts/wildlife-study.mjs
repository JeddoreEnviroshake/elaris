import { chromium } from 'playwright';
import { mkdirSync,writeFileSync } from 'node:fs';
// Capture once before changing the models and again after. Use a clean
// disposable page, a fixed three-quarter pose and a running nine-rig workload.
const label=process.argv[2] || 'after';
const dir='tmp/wildlife';
mkdirSync(dir,{recursive:true});
const browser=await chromium.launch({channel:'chromium',args:['--enable-gpu']});
try {
const page=await browser.newPage();
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
await page.route('**/wildlife.html',r=>r.fulfill({contentType:'text/html',body:'<body></body>'}));
await page.goto('http://localhost:5173/wildlife.html');
const {photo,...stats}=await page.evaluate(async()=>{
  const {createCreatureRig}=await import('/src/three/characterRigs.ts');
  const THREE=await import('/node_modules/.vite/deps/three.js');
  const renderer=new THREE.WebGLRenderer({antialias:true});
  renderer.setSize(1440,900);
  renderer.setClearColor(0x374341);
  const scene=new THREE.Scene();
  const sun=new THREE.DirectionalLight(0xffebcf,2.35);
  sun.position.set(-4,6,4);
  const rim=new THREE.DirectionalLight(0xc4e5ff,2);
  rim.position.set(2,3,-4);
  scene.add(sun,rim,new THREE.HemisphereLight(0xe6f6ff,0xb9b7a0,1.6));
  const camera=new THREE.OrthographicCamera(-4.8,4.8,3,-3,.1,100);
  camera.position.z=12;
  const counts={},rigs=['tuftle','snarlfox','glade-stag','craghopper','slingtail','masonmole','quillfinch','mistmoth','bulwark-boar'].map((id,i)=>{
    const rig=createCreatureRig(id), root=rig.root;
    const pivot=new THREE.Group();pivot.add(root);
    root.rotation.y=Math.PI+.72;
    pivot.rotation.x=.14;
    const box=new THREE.Box3().setFromObject(pivot,true),size=box.getSize(new THREE.Vector3());
    const scale=Math.min(2.9/size.x,1.82/size.y);
    pivot.scale.setScalar(scale);
    pivot.position.set((i%3-1)*3.2,2-2*Math.floor(i/3),0).addScaledVector(box.getCenter(new THREE.Vector3()),-scale);
    scene.add(pivot);
    let n=0;root.traverse(o=>{if(o.isMesh)n+=o.geometry.attributes.position.count/3});
    counts[id]=n;
    return rig;
  });
  const maps=new Set();
  rigs.forEach(r=>r.root.traverse(o=>{if(o.material?.map)maps.add(o.material.map)}));
  for(let i=0;i<300&&[...maps].some(m=>!m.image);i++)await new Promise(requestAnimationFrame);
  await Promise.all([...maps].map(m=>m.image.decode()));
  renderer.render(scene,camera);
  const photo=renderer.domElement.toDataURL().split(',')[1];
  const gl=renderer.getContext(),ext=gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const times=[],gpu=[],pending=[];
  let last;
  for(let i=-30;i<180;i++){
    const now=await new Promise(requestAnimationFrame);
    if(i>=0)times.push(now-last);
    last=now;
    rigs.forEach(r=>r.animate(i*16.67,'run',false));
    if(ext&&i>=0){const q=gl.createQuery();pending.push(q);gl.beginQuery(ext.TIME_ELAPSED_EXT,q)}
    renderer.render(scene,camera);
    if(ext&&i>=0)gl.endQuery(ext.TIME_ELAPSED_EXT);
    if(ext&&gl.getParameter(ext.GPU_DISJOINT_EXT))pending.length=0;
    while(pending.length&&gl.getQueryParameter(pending[0],gl.QUERY_RESULT_AVAILABLE))
    {
      const query=pending.shift();
      gpu.push(gl.getQueryParameter(query,gl.QUERY_RESULT)/1e6);
      gl.deleteQuery(query);
    }
  }
  const device=gl.getExtension('WEBGL_debug_renderer_info');
  return {photo,counts,device:device&&gl.getParameter(device.UNMASKED_RENDERER_WEBGL),...renderer.info.render,textures:renderer.info.memory.textures,times,gpu};
});
if(errors.length)throw Error(errors.join('\n'));
writeFileSync(dir+'/'+label+'.png',Buffer.from(photo,'base64'));
writeFileSync(dir+'/'+label+'.json',JSON.stringify(stats));
console.log(stats.counts,stats.device,stats.calls,stats.triangles,stats.textures);
}finally{await browser.close()}
