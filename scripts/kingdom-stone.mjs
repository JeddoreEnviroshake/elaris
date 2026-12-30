import { PNG } from 'pngjs';
import { writeFileSync } from 'node:fs';

// Periodic, warped strata with calcite seams and small pits. Linear height/albedo.
const size = 512;
const image = new PNG({ width: size, height: size });
let seed = 7147;
const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
const field = Float32Array.from({length:size*size}, random);
const mix = (a,b,t) => a+(b-a)*t*t*(3-2*t);
function noise(x,y,n) {
  x*=n; y*=n;
  const i=Math.floor(x), j=Math.floor(y);
  const row = k => mix(field[(k & (n-1))*size+(i & (n-1))],
    field[(k & (n-1))*size+((i+1) & (n-1))],x-i);
  return mix(row(j),row(j+1),y-j)-.5;
}
function grain(x,y,n) {
  let sum=0, amplitude=1;
  for(;n<=256;n*=2,amplitude*=.63) sum+=amplitude*noise(x,y,n);
  return sum;
}
for(let i=0;i<size*size;i++) {
  const u=i%size/size, v=Math.floor(i/size)/size;
  const x=u+.052*grain(u,v,4), y=v+.086*grain(v,u,4);
  const bed=grain(x,y*3+x,4);
  const fracture=Math.abs(grain(x,y,4));
  const seam=Math.exp(-fracture*130);
  const rim=Math.exp(-Math.abs(fracture-.024)*105);
  const tone=182+bed*68+grain(x,y,32)*58+grain(u,v,128)*47
    +random()*32-16-seam*165+rim*55-(random()<.026?70:0);
  image.data.fill(Math.max(18,Math.min(255,tone)),i*4,i*4+3);
  image.data[i*4+3]=255;
}
writeFileSync(new URL('../src/three/kingdomStone.png',import.meta.url),PNG.sync.write(image,{colorType:0}));
