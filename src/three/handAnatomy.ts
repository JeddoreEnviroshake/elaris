import * as THREE from 'three';
import { surface, type Point } from './characterSculpt';
import type { HandSculpt } from './handSurfaces';

type Glove = 'bare' | 'leather' | 'steel' | 'silk' | 'cloth';
const bareRings = [.055,.1,.15,.21,.27,.33,.39,.42,.44,.46,.5,.56,.62,.67,.696,.716,.74,.75,.79,.84,.89,.93,.965,.987,1];
const gloveRings = [.1,.18,.26,.33,.39,.414,.44,.47,.52,.61,.66,.69,.716,.74,.79,.89,.95,.98,1];
const {smoothstep,lerp}=THREE.MathUtils;
const range=(length:number)=>Array.from({length},(_,i)=>i);

/** Build one closed skin in right-hand coordinates, then mirror the complete
 * mesh for the left arm. The palm perimeter provides five attachment loops.
 * Neighbouring digits share the web edge from the back through to the palm. */
export function handBody(sculpt:HandSculpt,side:number,pose:'open'|'grip'|'fist',skin:number,glove:Glove,leather:number) {
  const open=pose==='open';
  const bare=glove==='bare', steel=glove==='steel';
  const points:THREE.Vector3[]=[], uv:number[]=[];
  const palm:number[]=[], fingers:number[]=[], nails:number[]=[];
  const add=(p:THREE.Vector3,t=0,c=0)=>{
    uv.push(t,c);
    return points.push(p)-1;
  };
  const cols=open ? 24 : 12, rows=open ? 10 : 26;
  const front:number[][]=[], back:number[][]=[];
  for(let j=0;j<=rows;j++) {
    const dorsal:number[]=[], volar:number[]=[];
    const y=open ? -.094+j*.0128 : j<2 ? -.094+j*.020 : -.054+(j-2)*.00425;
    const spread=smoothstep(y,-.073,.005);
    for(let i=0;i<=cols;i++) {
      const u=2*i/cols-1;
      const x=open ? u*(.041+.012*spread) : lerp(.041*u, -.002+.033*u,spread);
      const line=open ? Math.cos((i-3)*Math.PI/3) : Math.cos((j-5)*Math.PI/3);
      const tendons=(line+1)*.5*spread*(open ? smoothstep(y,-.052,.024) : smoothstep(x,-.02,.024));
      const knuckle=open ? smoothstep(y,.004,.035) : smoothstep(x,.004,.028);
      const arch=Math.sqrt(1-(open ? .76 : .63)*u*u);
      // The index web slopes into the thumb saddle. Avoid a square
      // termination across the top of the clenched hand.
      const h=open ? y-.006*u*spread : y-.022*smoothstep(y,.008,.048)*((1-u)*.5)**2;
      const z=lerp(.015,open ? .004 : .003,spread);
      const depth=(.032-.008*spread+.004*Number(!bare))*arch;
      const crest=(!open && !bare) ? .009 : .005;
      const top=z+depth+(.002+.004*knuckle)*tendons-.008*knuckle+
        crest*spread*(1-knuckle)
        -(open ? 0 : .013*smoothstep(y,.023,.048)+.006*u*u*spread);
      const pad=Math.exp(-((u+.64)**2*6+((y+.016)/.039)**2));
      dorsal.push(add(new THREE.Vector3(x,h,top)));
      volar.push(add(new THREE.Vector3(x,h,z-depth-.012*pad+.004*knuckle-(open ? 0 : .005*spread))));
      if(i && j) {
        const prev=front[j-1]!, rear=back[j-1]!;
        palm.push(prev[i-1]!,prev[i]!,dorsal[i]!, prev[i-1]!,dorsal[i]!,dorsal[i-1]!);
        palm.push(rear[i-1]!,volar[i]!,rear[i]!,rear[i-1]!,volar[i-1]!,volar[i]!);
      }
    }
    front.push(dorsal); back.push(volar);
  }

  // Trace the rim clockwise, inserting a midpoint at each side wall.
  const rim=(i:number,j:number)=>{
    const a=front[j]![i]!, b=back[j]![i]!;
    const mid=points[a]!.clone().lerp(points[b]!,.5);
    if(i===0) mid.x-=.005;
    if(i===cols) mid.x+=.005;
    if(j===rows) {
      mid.y+=.004;
      if(!open) mid.z-=.009;
    }
    return [a,add(mid),b] as const;
  };
  const left=range(rows+1).map(j=>rim(0,j));
  const right=range(rows+1).map(j=>rim(cols,rows-j));
  const top=[left[rows]!,...range(cols-1).map(i=>rim(i+1,rows)),right[0]!];
  const bottom=[right[rows]!,...range(cols-1).map(i=>rim(cols-i-1,0)),left[0]!];
  type Rim=typeof left;
  function wall(edge:Rim) {
    for(let i=1;i<edge.length;i++) {
      const a=edge[i-1]!, b=edge[i]!;
      for(let k=0;k<2;k++) palm.push(a[k]!,b[k]!,b[k+1]!,a[k]!,b[k+1]!,a[k+1]!);
    }
  }
  wall(bottom);
  if(open) wall(right);
  else { wall(top); wall(right.slice(24)); }
  const thumbEnd=open ? 8 : 22;
  wall(left.slice(0,3)); wall(left.slice(thumbEnd));

  // Connect loops of different resolution without duplicating the vertices
  // along the wider base of the thumb.
  function bridge(a:number[],b:number[],target:number[]) {
    let i=0,j=0;
    while(i<a.length || j<b.length) {
      const x=a[i%a.length]!, y=b[j%b.length]!;
      if((i+1)*b.length<=(j+1)*a.length) target.push(x,a[++i%a.length]!,y);
      else target.push(x,b[++j%b.length]!,y);
    }
  }
  function digit(edge:Rim,path:Point[],radii:number[],thumb=false) {
    const mid=(edge.length-1)/2;
    let loop=[...edge.slice(mid).map(e=>e[0]),edge.at(-1)![1],
      ...edge.map(e=>e[2]).reverse(),edge[0]![1],...edge.slice(0,mid).map(e=>e[0])];
    const curve=new THREE.CatmullRomCurve3(path.map(p=>new THREE.Vector3(...p)));
    for(const t of bare ? bareRings : gloveRings) {
      const center=curve.getPointAt(t);
      if(t===1) {
        const tip=add(center,1,0);
        loop.forEach((a,j)=>fingers.push(a,loop[(j+1)%loop.length]!,tip));
        break;
      }
      const tangent=curve.getTangentAt(t);
      const normal=open ? new THREE.Vector3(0,0,1) :
        new THREE.Vector3(-tangent.z,0,tangent.x).multiplyScalar(thumb ? -1 : 1);
      // Opposition rolls the thumbnail toward the viewer as the pad
      // settles across the fingers. Keep the base aligned with the web.
      if(thumb && !open) normal.applyAxisAngle(tangent,.42*smoothstep(t,.28,.84));
      const across=new THREE.Vector3().crossVectors(tangent,normal).normalize();
      normal.crossVectors(across,tangent).normalize();
      const f=curve.getUtoTmapping(t,0)*(radii.length-1), k=Math.floor(f);
      const joint=Math.min(Math.abs(t-.44),Math.abs(t-.716));
      const ridge=steel ? (joint<.032 ? .99 : joint<.07 ? 1.11 : 1.045)
        : 1+.055*Math.exp(-joint*joint*290)-.022*Math.exp(-joint*joint*4300);
      const r=lerp(radii[k]!,radii[k+1]!,f-k)*ridge;
      const next=range(16).map(j=>{
        const angle=j*Math.PI/8, c=Math.cos(angle);
        const p=center.clone().addScaledVector(across,Math.sin(angle)*r)
          .addScaledVector(normal,(c>0 ? c**.8 : c)*r*(steel ? 1 : .94));
        // Compress the nail bed on the longer curled path.
        return add(p,!open && t>.75 ? .75+.25*((t-.75)/.25)**1.45 : t,c);
      });
      if(bare && t>.75 && t<=.965) {
        for(let j=0;j<16;j++) {
          const k=(j+1)%16, target=j<3 || j>=13 ? nails : fingers;
          target.push(loop[j]!,loop[k]!,next[j]!, next[j]!,loop[k]!,next[k]!);
        }
      } else bridge(loop,next,fingers);
      loop=next;
    }
  }
  for(let i=0;i<4;i++) {
    const edge=(open ? top : right).slice(i*6,i*6+7);
    if(open) {
      const x=(i-1.5)*.0265,y=.034-.004*(i-1.5);
      const length=[.081,.092,.085,.066][i]!, bend=[.024,.033,.046,.05][i]!;
      const end=x*[1.17,1.08,1.17,1.26][i]!;
      digit(edge,[[x,y,.004],[lerp(x,end,.25),y+length*.21,.003],
        [lerp(x,end,.57),y+length*.46,-bend*.18],[end,y+length*.73,-bend*.53],
        [end,y+length*.91,-bend*.81],[end,y+length*.976,-bend*.94],[end,y+length,-bend]],
        [.015,.0132,.012,.011,.0105,.006,0].map(r=>r*[1,1,.95,.83][i]!));
    } else if(pose==='fist') {
      // The distal pads fold back against the palm without a shaft inside.
      const y=.032-i*.0235, z=i===3 ? .005 : 0;
      digit(edge,[[.025,y,.004],[.037,y,-.005],[.039,y,-.026],
        [.031,y,-.044+z],[.012,y,-.052+z],[-.008,y,-.047+z],
        [-.016,y,-.036+z],[-.017,y,-.028+z],[-.016,y,-.023+z]],
        [.016,.014,.013,.0125,.012,.0115,.01,.007,0].map(r=>r*(i===3 ? .9 : 1)));
    } else {
      const y=.032-i*.024, reach=[.037,.038,.037,.034][i]!;
      const curl=[-.006,-.003,-.001,.002][i]!;
      const tip=[-.014,-.019,-.017,-.01][i]!;
      digit(edge,[[.025,y,.004],[reach,y+.001,-.008],[reach+.001,y,-.024],
        [.036,y+curl*.4,-.044],[.026,y+curl*.8,-.066],[.005,y+curl,-.077],
        [tip,y+curl,-.073],[tip-.007,y+curl,-.066],[tip-.01,y+curl,-.061]],
        [.016,.0148,.013,.0126,.012,.0118,.011,.007,0].map(r=>r*(i===3 ? .89 : 1)));
    }
  }
  const base=left.slice(2,thumbEnd+1);
  if(open) {
    digit(base,[[-.049,-.03,.002],[-.062,-.011,-.004],[-.075,.008,-.011],
      [-.084,.027,-.017],[-.087,.038,-.021],[-.087,.043,-.023],[-.087,.046,-.024]],
      [.024,.019,.016,.014,.012,.008,0],true);
  } else if(pose==='fist') {
    // The thumb crosses the folded index and rests on the middle finger.
    digit(base,[[-.035,-.014,.001],[-.04,.001,-.013],[-.033,.014,-.032],
      [-.023,.018,-.049],[-.009,.014,-.061],[.001,.005,-.066],
      [.006,-.005,-.068],[.007,-.01,-.068],[.007,-.014,-.067]],
      [.028,.022,.017,.015,.0135,.0125,.011,.0075,0],true);
  } else {
    // Follow the haft up to the thumb joint, then bend over the index pad.
    digit(base,[[-.035,-.014,.001],[-.043,.001,-.014],[-.042,.019,-.032],
      [-.04,.034,-.051],[-.035,.04,-.067],[-.023,.037,-.082],
      [-.013,.028,-.091],[-.008,.022,-.093],[-.005,.018,-.093]],
      [.028,.023,.018,.0155,.0145,.013,.012,.008,0],true);
  }

  // Relax only the webs and palm. Keep the nail beds and distal pads fixed.
  const all=[...palm,...fingers,...nails];
  const neighbours=points.map(()=>new Set<number>());
  for(let i=0;i<all.length;i+=3) for(let j=0;j<3;j++) {
    const a=all[i+j]!,b=all[i+(j+1)%3]!;
    neighbours[a]!.add(b); neighbours[b]!.add(a);
  }
  function relax(weights:number[],passes:number) {
    const active:number[]=[];
    weights.forEach((w,i)=>{ if(w>0) active.push(i); });
    const next=active.map(()=>new THREE.Vector3());
    for(let pass=0;pass<passes;pass++) {
      active.forEach((i,k)=>{
        const mean=next[k]!.set(0,0,0);
        for(const j of neighbours[i]!) mean.add(points[j]!);
        mean.divideScalar(neighbours[i]!.size);
      });
      active.forEach((i,k)=>points[i]!.lerp(next[k]!,weights[i]!));
    }
  }
  relax(points.map((_,i)=>.48*(1-smoothstep(uv[i*2]!,0,.28))),5);
  // Round the web between thumb and index. The broad palm rim narrows
  // into the first thumb rings here. Lift the web toward the index and
  // feather the transition on both sides, keeping the distal pads fixed.
  const web=points.map((p,i)=>{
    const d=open ? Math.hypot((p.x+.052)/.032,(p.y+.001)/.04,(p.z+.002)/.038)
      : Math.hypot((p.x+.035)/.04,(p.y-.023)/.045,(p.z+.008)/.054);
    return (1-smoothstep(d,.05,1))*(1-smoothstep(uv[i*2]!,.22,.5));
  });
  for(const [i,p] of points.entries()) {
    const fill=web[i]!;
    if(open) {
      p.x-=.005*fill;
      p.y+=.009*fill;
    } else {
      p.y+=.007*fill;
      p.z-=.009*fill;
    }
  }

  relax(web.map(w=>w*.55),12);
  if(!open) {
    // A clenched thumb sits lower than one braced around a handle.
    const height=pose==='fist' ? .030 : .041;
    const blend=points.map((p,i)=>{
      const d=Math.hypot((p.x+.032)/.038,(p.z+.026)/.045);
      const weight=(1-smoothstep(d,.23,1))*smoothstep(p.y,-.026,.010)*(1-smoothstep(uv[i*2]!,.34,.59));
      p.y=lerp(p.y,height-.011*d*d,.98*weight);
      return .45*weight;
    });
    relax(blend,2);
  }
  if(pose==='grip') {
    for(const p of points) {
      // The pads flatten against the leather, whose raised edges are 26 mm
      // from the shaft centre. Leave a small amount of compression.
      const radius=Math.hypot(p.x,p.z+.042);
      if(radius<.024) {
        p.x*=.024/radius;
        p.z=(p.z+.042)*.024/radius-.042;
      }
    }
  }
  if(side<0) {
    for(let i=0;i<all.length;i+=3) [all[i],all[i+1]]=[all[i+1]!,all[i]!];
  }
  // Calculate normals once across every join, before separating finishes.
  const geometry=surface(points.flatMap(p=>[side*p.x,p.y,p.z]),uv,all);
  const tint=new THREE.Color(skin), warm=new THREE.Color(0xb45f49);
  const part=(start:number,count:number)=>{
    const patch=new THREE.BufferGeometry();
    for(const key of ['position','uv','normal']) patch.setAttribute(key,geometry.getAttribute(key));
    return patch.setIndex(all.slice(start,start+count));
  };
  sculpt.finishId=bare ? 'skin' : steel ? 'leather' : glove;
  sculpt.add(part(0,palm.length),p=>bare ? tint.clone().multiplyScalar(.74+.26*smoothstep(p.y,-.085,-.048)).getHex()
    : steel ? 0x523928 : leather);
  sculpt.finishId=bare ? 'finger' : glove;
  sculpt.add(part(palm.length,fingers.length),(_,v)=>{
    const t=v.x,joint=Math.min(Math.abs(t-.44),Math.abs(t-.716));
    if(steel && joint<.034) return 0x463f39;
    if(steel && joint<.056) return 0xb19a6d;
    if(bare) return tint.clone().lerp(warm,.28*Math.exp(-joint*joint*270)+.16*t).getHex();
    return new THREE.Color(leather).multiplyScalar(joint<.033 ? .53 : 1).getHex();
  });
  if(bare) {
    sculpt.finishId='nail';
    sculpt.add(part(palm.length+fingers.length,nails.length),(_,v)=>tint.clone().lerp(warm,.16*v.x).getHex());
  }
  geometry.dispose();
}
