import * as THREE from 'three';
import { surface, type Point } from './characterSculpt';
import { HandSculpt, type HandFinish } from './handSurfaces';

type Glove = 'bare' | 'leather' | 'steel' | 'silk' | 'cloth';
const bareRings = [0,.09,.17,.23,.29,.36,.407,.44,.477,.52,.60,.67,.716,.75,.79,.84,.89,.93,.965,.987,1];
const plateRings = [0,.14,.19,.23,.33,.375,.397,.425,.454,.476,.61,.658,.68,.71,.74,.766,.91,.948,.98,1];

// One continuous digit, with the broad nail bed on the dorsal side. The
// gripping fingers turn through the knuckles around the existing haft.
export function finger(sculpt: HandSculpt, points: readonly Point[], radii: readonly number[],
  glove: Glove, pigment: number, side: number, curled=false, scale=1) {
  const curve = new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)));
  const bare=glove==='bare', steel=glove==='steel';
  const rings=bare ? bareRings : plateRings, sides=bare ? 12 : 10;
  const positions: number[]=[], uv: number[]=[], indices: number[]=[];
  const tint=new THREE.Color(pigment), warm=new THREE.Color(0xb45f49);
  const frame=(t:number)=>{
    const center=curve.getPointAt(t), tangent=curve.getTangentAt(t);
    const normal=curled ? new THREE.Vector3(-side*tangent.z,0,side*tangent.x) : new THREE.Vector3(0,0,1);
    const across=new THREE.Vector3().crossVectors(tangent,normal).normalize();
    normal.crossVectors(across,tangent).normalize();
    const k=curve.getUtoTmapping(t,0)*(radii.length-1), i=Math.floor(k);
    const radius=THREE.MathUtils.lerp(radii[i]!,radii[Math.min(i+1,radii.length-1)]!,k-i)*scale;
    return {center,across,normal,radius};
  };
  for (const [i,t] of rings.entries()) {
    const {center,across,normal,radius}=frame(t);
    const joint=Math.min(Math.abs(t-.44),Math.abs(t-.716));
    const ridge=steel ? (joint<.032 ? .99 : joint<.07 ? 1.135 : 1.055)
      : 1+.065*Math.exp(-joint*joint*230)-.027*Math.exp(-joint*joint*4300);
    for (let j=0;j<sides;j++) {
      const angle=j*Math.PI*2/sides, c=Math.cos(angle);
      const z=c>0 ? Math.pow(c,.80) : c;
      const p=center.clone().addScaledVector(across,Math.sin(angle)*radius*ridge)
        .addScaledVector(normal,z*radius*ridge*(steel ? 1.04 : .91));
      positions.push(p.x,p.y,p.z);
      uv.push(t,j/sides);
      if(i) {
        const k=i*sides+j, next=i*sides+(j+1)%sides;
        indices.push(k-sides,next-sides,k,k,next-sides,next);
      }
    }
  }
  sculpt.finishId=bare ? 'finger' : glove as HandFinish;
  const geometry=surface(positions,uv,indices);
  sculpt.add(geometry,(_,v)=>{
    const t=v.x, joint=Math.min(Math.abs(t-.44),Math.abs(t-.716));
    const shade=bare ? 1 : .64+.36*THREE.MathUtils.smoothstep(t,.035,.29);
    if(steel && joint<.034) return 0x463f39;
    if(steel && joint<.056) return 0xb19a6d;
    const color=tint.clone();
    if(bare) color.lerp(warm,.31*Math.exp(-joint*joint*270)+.16*t);
    if(!bare && joint<.033) color.multiplyScalar(.53);
    return color.multiplyScalar(shade).getHex();
  });
  if (!bare) return;

  const nails: number[]=[], tex: number[]=[], faces: number[]=[];
  for (const [row,t] of [.775,.804,.87,.917,.937].entries()) {
    for(let j=0;j<=5;j++) {
      const u=j/2.5-1;
      const {center,across,normal,radius}=frame(t+u*u*(row===0 ? .021 : row===4 ? -.013 : 0));
      const x=u*(row===0 || row===4 ? .51 : .67);
      const p=center.addScaledVector(across,x*radius)
        .addScaledVector(normal,radius*(.932-.4*x*x)+.00034);
      nails.push(p.x,p.y,p.z); tex.push(u,t);
      const k=row*6+j;
      if(row&&j) faces.push(k-7,k-6,k,k-7,k,k-1);
    }
  }
  sculpt.finishId='nail';
  sculpt.add(surface(nails,tex,faces),(_,t)=>t.y>.925 ? 0xf3dac0 : t.y<.79 ? 0xb87562 :
    Math.abs(t.x)>.95 ? 0xc18171 : 0xd79f8d);
}

/** Cross-sections flatten toward the knuckles, with four metacarpal ridges
 * converging on the wrist. The little-finger edge drops below the index. */
export function handBody(sculpt: HandSculpt, side:number, open:boolean, skin:number) {
  const positions:number[]=[], uv:number[]=[], indices:number[]=[];
  const rows=[
    [-.097,.044,.037,.016],[-.071,.045,.034,.015],[-.049,.048,.032,.011],
    [-.028,.052,.03,.009],[-.005,.056,.028,.007],[.016,.058,.026,.005],
    [.028,.057,.024,.003],[.037,.054,.020,.002],[.044,.048,.014,0],[.048,0,0,-.002],
  ] as const;
  const count=40;
  for(const [i,[y,w,d,z]] of rows.entries()) {
    for(let j=0;j<count;j++) {
      const a=j*Math.PI*2/count, u=Math.cos(a), v=Math.sin(a);
      const f=THREE.MathUtils.smoothstep(y,-.063,.028);
      const line=Math.pow(Math.sin(Math.PI*2*u),4);
      const knuckles=open ? line : Math.pow(Math.cos((y-.031)*Math.PI/.026),4);
      const ridge=Math.max(0,v)*knuckles*f*(open ? .004 : .003);
      const shift=open ? 0 : .009*side*f;
      positions.push(w*u+shift,y-(open ? .006 : .003)*side*u*f,
        z+d*Math.sign(v)*Math.pow(Math.abs(v),.63)+ridge);
      uv.push(line,f);
      if(i) {
        const k=i*count+j,next=i*count+(j+1)%count;
        indices.push(k-count,k,next-count,k,next,next-count);
      }
    }
  }
  sculpt.finishId='skin';
  const geometry=surface(positions,uv,indices);
  sculpt.add(geometry,(p,t)=>new THREE.Color(skin)
    .lerp(new THREE.Color(0xb25945),.26*t.y*t.x*THREE.MathUtils.smoothstep(p.y,0,.031))
    .multiplyScalar(.73+.23*THREE.MathUtils.smoothstep(p.y,-.082,-.049)+.08*t.x*t.y).getHex());
}


/** Both the finger roots and palm use the same continuous dorsal normal field.
 * Keep the actual side silhouette, tips and nail surfaces untouched. */
export function blendKnuckles(mesh: THREE.BufferGeometry, side: number, open: boolean) {
  const p=mesh.getAttribute('position'), n=mesh.getAttribute('normal');
  const normal=new THREE.Vector3(), dorsal=new THREE.Vector3();
  const smooth=THREE.MathUtils.smoothstep;
  for (let i=0;i<p.count;i++) {
    const x=p.getX(i)*side, y=p.getY(i), z=p.getZ(i);
    const along=open ? y+x*.11 : x;
    const across=open ? x : y-.032;
    const blend=smooth(z,-.002,.013)*smooth(along,-.005,.027)*(1-smooth(along,.045,.062));
    if (!blend) continue;
    const groove=Math.sin(across*Math.PI/.0132)*(open ? -.19 : .26);
    const slope=.24+smooth(along,.028,.051)*.27;
    dorsal.set(side*(open ? x*8+groove : slope),open ? slope : y*7+groove,1).normalize();
    normal.fromBufferAttribute(n,i).lerp(dorsal,blend).normalize();
    n.setXYZ(i,normal.x,normal.y,normal.z);
  }
}
