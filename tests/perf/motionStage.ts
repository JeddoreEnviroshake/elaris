import * as THREE from 'three';
import { createPlayerRig, createCreatureRig } from '../../src/three/characterRigs';
import { CombatEffects } from '../../src/three/combatEffects';

export async function recordMotion() {
  const renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
  renderer.setSize(1152,576);
  const canvas=renderer.domElement;
  document.body.appendChild(canvas);
  const scene=new THREE.Scene(), camera=new THREE.OrthographicCamera(-4,4,2,-2,.1,40);
  camera.position.set(0,3.5,10);
  camera.lookAt(0,.94,0);
  const sun=new THREE.DirectionalLight(0xffe6bc,2.6);
  sun.position.set(-4,6,4);
  const floor=new THREE.Mesh(new THREE.PlaneGeometry(80,80),new THREE.MeshStandardMaterial({color:0x758a72}));
  floor.rotation.x=-Math.PI/2;
  floor.position.y=-.04;
  const hero=createPlayerRig(), fox=createCreatureRig('snarlfox'), tuftle=createCreatureRig('tuftle');
  const effects=new CombatEffects();
  scene.add(floor,sun,new THREE.HemisphereLight(0xd7ebff,0xb9b7a0,1.9),hero.root,fox.root,tuftle.root,effects.root);
  hero.root.rotation.y=1.14;
  fox.root.rotation.y=2.04;
  tuftle.root.rotation.y=2.65;
  const shadows=[hero,fox,tuftle].map(() => {
    const shade=new THREE.Mesh(new THREE.CircleGeometry(1,24),new THREE.MeshBasicMaterial({color:0x263224,transparent:true,opacity:.29}));
    shade.rotation.x=-Math.PI/2;
    shade.scale.set(.58,.32,1);
    scene.add(shade);
    return shade;
  });
  const from={x:-.68,y:1.18,z:.15}, to={x:.82,y:.84,z:.42};
  for(const [kind,at,duration] of [['charge',2400,500],['bolt',2860,290],['impact',3150,500]] as const)
    effects.emit({kind,at,duration,from,to,color:0x66ead2});
  const render=(ms:number,dt:number)=>{
    const distance=Math.min(ms/1000,1.4)*1.5;
    const arc=Math.max(0,Math.min(1,(ms-500)/600));
    const jumpSpeed=arc>0&&arc<1?1-2*arc||.001:0;
    hero.root.position.y=3.3*arc*(1-arc);
    hero.root.position.x=-3.3+distance;
    fox.root.position.x=1.4;
    tuftle.root.position.set(2.98,0,-.66);
    const cast=ms>=2400&&ms<3500;
    hero.animate(ms,ms<1400?'walk':cast?'cast':'ready',false,
      {phase:(distance/.74)%1,speed:ms<1400?1.5:0,deltaSeconds:dt,jumpSpeed,...(cast?{progress:(ms-2400)/1100}:{})});
    const hit=ms>=3150&&ms<3600, attack=ms>=4350&&ms<5100;
    fox.animate(ms,hit?'hit':attack?'attack':ms<1450?'idle':'alert',false,
      {deltaSeconds:dt,glance:ms<1450?-.46:0,...(hit?{progress:(ms-3150)/450}:attack?{progress:(ms-4350)/750}:{})});
    tuftle.animate(ms,ms<1800?'idle':ms<3650?'alert':ms<4600?'assist':'idle',false,
      {deltaSeconds:dt,...(ms>=3650&&ms<4600?{progress:(ms-3650)/950}:{})});
    [hero,fox,tuftle].forEach((rig,i)=>shadows[i]!.position.set(rig.root.position.x,-.033,rig.root.position.z));
    effects.update(ms,false,camera);
    renderer.render(scene,camera);
  };
  render(0,0);
  const stream=canvas.captureStream(30), chunks:Blob[]=[];
  const recorder=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp8',videoBitsPerSecond:4000000});
  recorder.ondataavailable=e=>chunks.push(e.data);
  const done=new Promise<void>(resolve=>recorder.onstop=()=>resolve());
  recorder.start();
  const start=performance.now();
  let last=start, still='', jump='', landing='';
  while(last-start<5900){
    const now=await new Promise<number>(resolve=>requestAnimationFrame(resolve));
    render(now-start,(now-last)/1000);
    if (!jump && now-start>800) jump=canvas.toDataURL();
    if (!landing && now-start>1210) landing=canvas.toDataURL();
    if (!still && now-start>3260) still=canvas.toDataURL();
    last=now;
  }
  recorder.stop();
  await done;
  stream.getTracks().forEach(track=>track.stop());
  const reader=new FileReader();
  const ready=new Promise<string>(resolve=>reader.onload=()=>resolve(reader.result as string));
  reader.readAsDataURL(new Blob(chunks,{type:'video/webm'}));
  return {still,jump,landing,clip:await ready};
}
