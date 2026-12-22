// Original seamless surface studies. Bake once, never paint during play.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
const dir='public/assets/3d/wildlife';
mkdirSync(dir,{recursive:true});
const browser=await chromium.launch();
try {
  const page=await browser.newPage();
  const maps=await page.evaluate(()=>{
    const canvas=document.createElement('canvas'), size=512;
    canvas.width=canvas.height=size;
    const c=canvas.getContext('2d'), maps={};
    let seed=9471;
    const rand=()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
    const save=name=>maps[name]=canvas.toDataURL('image/webp',.93).split(',')[1];
    const grey=v=>'rgb('+v+' '+v+' '+v+')';
    c.fillStyle='#808080';c.fillRect(0,0,size,size);
    // Locks share a flow field but break apart into individual guard hairs.
    for(let i=0;i<3500;i++){
      const x=rand()*size,y=rand()*size;
      const wind=12*Math.sin(y*.02454+2*Math.cos(x*.03682))+10*rand()-5;
      const base=65+155*rand();
      for(let j=0;j<13;j++){
        const a=x+rand()*14,b=y+rand()*8,h=15+rand()*34;
        const tip=a+wind+rand()*10-5;
        c.strokeStyle=grey(base+rand()*112-28);
        c.lineWidth=.55+rand()*1.35;
        c.beginPath();
        for(const dx of [0,a<30?size:-size])for(const dy of [0,size]){
          c.moveTo(a+dx,b+dy);
          c.quadraticCurveTo(a+wind*.2+dx,b-h*.54+dy,tip+dx,b-h+dy);
        }
        c.stroke();
      }
    }
    save('coat');
    const noise=n=>{
      const field=Array.from({length:n*n},rand);
      const sample=(x,y)=>field[(x%n)+n*(y%n)];
      return (u,v)=>{
        const x=Math.floor(u*n),y=Math.floor(v*n),a=u*n-x,b=v*n-y;
        return (1-b)*((1-a)*sample(x,y)+a*sample(x+1,y))+b*((1-a)*sample(x,y+1)+a*sample(x+1,y+1));
      };
    };
    const octaves=[4,8,16,32,64,128,256].map(noise);
    function bake(name,pixel){
      const data=c.createImageData(size,size);
      for(let i=0;i<size*size;i++){
        const x=(i%size)/size,y=1-Math.floor(i/size)/size;
        const grain=octaves.reduce((sum,f,k)=>sum+(f(x,y)-.5)/(1+.25*k),0);
        const value=pixel(x,y,grain)+(rand()-.5)*42;
        data.data.set([value,value,value,255],4*i);
      }
      c.putImageData(data,0,0);save(name);
    }
    bake('shale',(x,y,n)=>{
      const seam=Math.abs(Math.sin(19*y+6*Math.sin(6.28*x)+2*n));
      return 161+n*87+(seam<.12?-76:seam<.21?40:0);
    });
    bake('plume',(x,y,n)=>{
      const d=Math.abs(x-.5),barb=300*y-55*d+6*Math.sin(y*13+d*3);
      return d<.016?228:152+36*n+36*Math.sin(barb)+23*Math.sin(barb*2.2)-48*d;
    });
    bake('silk',(x,y,n)=>{
      const z=y>.55?y-1:y;
      const vein=Math.abs(Math.sin(15*Math.atan2(z-.02,x+.03)+.8*Math.sin(8*x)));
      const scale=Math.cos(335*x+2*Math.sin(z*240));
      return 167+40*n+18*scale+(vein<.09?-92:vein<.16?45:0);
    });
    return maps;
  });
  for(const [name,data] of Object.entries(maps))writeFileSync(dir+'/'+name+'.webp',Buffer.from(data,'base64'));
}finally{await browser.close()}
