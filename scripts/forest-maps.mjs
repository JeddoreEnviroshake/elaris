// Bake original cutout textures once, outside the game loop.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
const dir='src/three/forestMaterials';
mkdirSync(dir,{recursive:true});
const browser=await chromium.launch();
try {
  const page=await browser.newPage();
  const maps=await page.evaluate(()=>{
    let seed=12345;
    const random=()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=512;
    const c=canvas.getContext('2d'), maps={};
    const save=name=>{
      maps[name]=canvas.toDataURL().split(',')[1];
      c.clearRect(0,0,512,512);
    };
    const stroke=(x,y,u,v,w,color)=>{
      c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.lineWidth=w;c.strokeStyle=color;c.stroke();
    };
    function leaf(x,y,a,length,width,light) {
      c.save();c.translate(x,y);c.rotate(a);
      for(const side of [-1,1]){
        c.beginPath();c.moveTo(0,0);
        c.bezierCurveTo(.26*length,width*side,.68*length,width*side,length,0);
        c.fillStyle='hsl('+(68+random()*24)+' 39% '+(light+side*4)+'%)';c.fill();
      }
      stroke(0,0,length*.88,0,.8,'#e4e39a80');
      c.restore();
    }
    function twig(x,y,a,len,d){
      const u=x+Math.cos(a)*len,v=y+Math.sin(a)*len;
      stroke(x,y,u,v,1+d*1.1,'#554329');
      if(d){
        for(const s of [-1,0,1]) twig(u,v,a+s*(.5+.38*random())+.24*(random()-.5),len*(.58+random()*.2),d-1);
      }else{
        const light=24+random()*18;
        for(let i=0;i<11;i++){
          const t=random();
          leaf(x+(u-x)*t,y+(v-y)*t,a+(random()-.5)*4,18+random()*27,7+random()*11,light+random()*13);
        }
      }
    }
    c.save();c.translate(93,0);c.scale(.64,1);
    for(const s of [-1,1,-.5,.5,0]) twig(256,510,-1.57+.45*s,161,3);
    c.restore();
    save('oak');
    for(let i=0;i<130;i++){
      const x=random()-.5,y=500,base=256+235*x;
      const reach=245*x+(random()-.5)*88,tip=28+random()*300+Math.abs(x)*150;
      const mid=base+reach*.23,w=1+random()*4;
      const grad=c.createLinearGradient(0,y,0,tip);
      const hue=71+random()*34;
      grad.addColorStop(0,'#292919');grad.addColorStop(.46,'hsl('+hue+' 37% '+(18+random()*21)+'%)');
      grad.addColorStop(1,'hsl('+(hue-12)+' 46% '+(41+random()*32)+'%)');
      c.fillStyle=grad;c.beginPath();c.moveTo(base-w,512);
      c.quadraticCurveTo(mid-w,tip+40,base+reach,tip);
      c.quadraticCurveTo(mid+w,tip+50,base+w,512);c.fill();
      if(i%12===0) for(let j=0;j<9;j++) leaf(base+reach-j*reach*.016,tip+j*2,-1.6+reach*.003+(-1)**j*.45,9,2,58);
    }
    save('grass');
    stroke(256,512,256,6,5,'#8c963b');
    for(let i=0;i<31;i++) for(const side of [-1,1]){
      const t=i/31;
      leaf(256,485-462*t,-.43*side+(side<0?Math.PI:0),225*Math.sin(.55+2.55*t)**.73,6+random()*4,19+t*16+random()*6);
    }
    save('fern');
    const pixels=c.createImageData(512,512);
    const grid=Float32Array.from({length:512*512},()=>random()-.5);
    function noise(x,y,w,h){
      x=x*w/512+512;y=y*h/512+512;
      const i=Math.floor(x),j=Math.floor(y),a=x-i,b=y-j;
      const at=(u,v)=>grid[u%w+512*(v%h)];
      return (1-b)*((1-a)*at(i,j)+a*at(i+1,j))+b*((1-a)*at(i,j+1)+a*at(i+1,j+1));
    }
    for(let y=0;y<512;y++) for(let x=0;x<512;x++){
      const u=x+noise(x,y,8,8)*22+noise(x,y,32,24)*6+random()*2;
      const split=Math.abs(noise(u,y,28,9));
      const v=158+noise(u,y,56,13)*91+noise(u,y,129,61)*65+random()*58-97*Math.exp(-split*29);
      pixels.data.set([v,v*.96,v*.88,255],4*(y*512+x));
    }
    c.putImageData(pixels,0,0);save('bark');
    // A single tapered fir bough. Its stem begins at the bottom centre.
    stroke(256,512,256,42,7,'#504535');
    for(let i=0;i<44;i++) {
      const t=i/44, y=487-t*423, side=i%2?1:-1;
      const reach=(165-145*t)*(.74+random()*.48);
      const dx=side*reach,dy=-44-reach*.42;
      stroke(256,y,256+dx,y+dy,3,'#42482d');
      for(let k=0;k<85;k++) {
        const u=random(), x=256+dx*u, z=y+dy*u;
        const angle=Math.atan2(dy,dx)+(random()-.5)*2.4;
        const len=13+random()*28, light=17+random()*16+u*10;
        stroke(x,z,x+Math.cos(angle)*len,z+Math.sin(angle)*len,2+random()*3,
          'hsl('+(134+random()*28)+' 24% '+light+'%)');
      }
    }
    save('fir');
    return maps;
  });
  for(const [name,data] of Object.entries(maps))if(!process.argv[2] || process.argv[2]===name)writeFileSync(dir+'/'+name+'.png',Buffer.from(data,'base64'));
}finally{await browser.close()}
