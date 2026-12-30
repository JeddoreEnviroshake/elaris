import {PNG} from 'pngjs';
import {readFileSync,writeFileSync} from 'node:fs';

// Three periodic surface samples in one fetch. Reuse the kingdom's limestone.
const stone=PNG.sync.read(readFileSync(new URL('../src/three/kingdomStone.png',import.meta.url)));
const n=stone.width, out=new PNG({width:n,height:n});
let seed=24873;
const random=()=> (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
const values=Float32Array.from({length:n*n},random);
const mix=(a,b,t)=>a+(b-a)*t*t*(3-2*t);
function grain(u,v,w,h) {
  const x=u*w,y=v*h,i=Math.floor(x),j=Math.floor(y);
  const row=k=>mix(values[(k&(h-1))*n+(i&(w-1))],values[(k&(h-1))*n+((i+1)&(w-1))],x-i);
  return mix(row(j),row(j+1),y-j)-.5;
}
const byte=v=>Math.min(255,Math.max(14,v));
for(let i=0;i<n*n;i++) {
  const u=i%n/n, v=Math.floor(i/n)/n;
  let y=v+.011*grain(u,v,4,8)+.004*grain(u,v,8,16);
  let stain=0;
  for(const [a,b] of [[.34,.7],[.76,.21],[.89,.58],[.17,.32]]) {
    const d=(u-a)**2+4*(v-b)**2;
    y+=(v-b)*.95*Math.exp(-d*125);
    stain+=Math.exp(-d*2800)*127;
  }
  const line=Math.sin(6.283185*(y*33+1.2*grain(u,y,4,16)));
  const fibre=grain(u,y,8,256);
  const oak=173-stain+grain(u,y,4,32)*88+fibre*86+grain(u,y,32,512)*48-43*line**8+random()*31;
  const oxide=grain(u,v,8,8)+grain(u,v,32,32)*.56+grain(u,v,128,128)*.42;
  const iron=188+oxide*66+grain(u,v,16,512)*55+random()*25-(oxide<-.46?74:0);
  out.data.set([byte(oak),stone.data[i*4],byte(iron),255],i*4);
}
writeFileSync(new URL('../src/three/buildingSurfaces.png',import.meta.url),PNG.sync.write(out,{colorType:2}));
