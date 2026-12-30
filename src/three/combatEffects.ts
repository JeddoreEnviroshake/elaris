import { MASTERWORKS } from '../content/masterworks';
import * as THREE from 'three';
import { TILE_SIZE } from '../config/platform';
import type { PlayerArrow } from '../simulation/playerArrows';

export type CombatEffectKind = 'charge'|'bolt'|'arrow'|'slash'|'impact'|'fizzle'|'snare'|'capture'|'guard'|'heal'|'wind'|'stone'|'dodge'|'nova'|'chain'|'meteor';
export interface EffectPoint {readonly x:number;readonly y:number;readonly z:number}
export interface CombatEffectCue {
  readonly kind:CombatEffectKind;
  readonly at:number;
  readonly duration:number;
  readonly from:EffectPoint;
  readonly to:EffectPoint;
  readonly color:number;
  readonly critical?:boolean;
  readonly reducedTo?:EffectPoint;
  /** Area spells: blast radius in tiles, so the burst matches the damage. */
  readonly radius?:number;
}
export const COMBAT_PALETTE={arcane:0x6ff3dc,ivory:0xffefd0,gold:0xffcb70,leaf:0xa5df85,stone:0xd7ad81,enemy:0xf18f70,mist:0xb9b3f2,ember:0xff8a3d};
const clamp=(x:number):number=>Math.max(0,Math.min(1,x));
const ease=(x:number):number=>{const t=clamp(x);return t*t*(3-2*t);};
const MAX_CUES=24,MAX_GLYPHS=192,MAX_SHARDS=512;
const GROUND=-Math.PI/2;
const X_AXIS=new THREE.Vector3(1,0,0);
const Y_AXIS=new THREE.Vector3(0,1,0);
const Z_AXIS=new THREE.Vector3(0,0,1);

/** Two persistent GPU batches for every spell, trail, glyph and spark. No per-frame meshes or lights. */
export class CombatEffects {
  readonly root=new THREE.Group();
  private readonly cues:CombatEffectCue[]=[];
  private readonly glyphs:THREE.InstancedMesh<THREE.PlaneGeometry,THREE.ShaderMaterial>;
  private readonly shards:THREE.InstancedMesh<THREE.OctahedronGeometry,THREE.MeshBasicMaterial>;
  private readonly params=new THREE.InstancedBufferAttribute(new Float32Array(MAX_GLYPHS*3),3);
  private readonly transform=new THREE.Object3D();
  private readonly color=new THREE.Color();
  private readonly direction=new THREE.Vector3();
  private readonly facing=new THREE.Quaternion();
  private readonly roll=new THREE.Quaternion();
  private glyphCount=0;
  private shardCount=0;
  private disposed=false;

  constructor(){
    this.root.name='woodland-combat-effects';
    const plane=new THREE.PlaneGeometry(2,2);plane.setAttribute('effectParams',this.params);
    const material=new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,
      vertexShader:`attribute vec3 effectParams;
        varying vec2 vUv; varying vec3 vColor; varying vec3 vEffect;
        void main(){vUv=uv*2.-1.;vColor=instanceColor;vEffect=effectParams;
          if(effectParams.x>1.5&&effectParams.x<2.5){
            vec4 center=modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.);
            vec3 axis=(modelMatrix*instanceMatrix*vec4(1.,0.,0.,0.)).xyz;
            float width=length((modelMatrix*instanceMatrix*vec4(0.,1.,0.,0.)).xyz);
            vec3 side=cross(axis,cameraPosition-center.xyz);
            side=dot(side,side)<1.e-10 ? vec3(viewMatrix[0].x,viewMatrix[1].x,viewMatrix[2].x) : normalize(side);
            center.xyz+=axis*position.x+side*width*position.y;
            /* combat-relief */
            gl_Position=projectionMatrix*viewMatrix*center;
          }else {
            vec4 center=modelMatrix*instanceMatrix*vec4(position,1.);
            /* combat-relief */
            gl_Position=projectionMatrix*viewMatrix*center;
          }}`,
      fragmentShader:`varying vec2 vUv; varying vec3 vColor; varying vec3 vEffect;
        float band(float d,float r,float w){return 1.-smoothstep(w,w+.025,abs(d-r));}
        void main(){vec2 p=vUv;float r=length(p),a=atan(p.y,p.x),mask=0.;float style=vEffect.x;
          if(style<.5){
            float runes=step(.42,sin(a*12.+vEffect.z))*band(r,.69,.035);
            float spokes=pow(max(0.,cos(a*6.+vEffect.z)),28.)*step(.72,r)*step(r,.9);
            mask=band(r,.9,.014)+band(r,.54,.012)*.65+runes*.9+spokes*.8;
          }else if(style<1.5){
            float sweep=smoothstep(-2.7,-1.1,a)*(1.-smoothstep(.55,1.6,a));
            float blade=band(r,.76,.042*sweep);
            mask=(blade+band(r,.68,.055)*.33+band(r,.58,.009)*.45)*sweep;
          }else if(style<2.5){
            mask=exp(-p.y*p.y*80.)*(1.-smoothstep(.4,1.,abs(p.x)));
          }else if(style<3.5){
            mask=exp(-r*r*5.)*(1.-smoothstep(.65,1.,r));
          }else if(style<4.5){
            float rays=pow(abs(cos(a*4.)),18.)*(1.-smoothstep(.1,.95,r));
            mask=rays+exp(-r*r*28.);
          }else if(style<5.5){
            float hex=cos(mod(a+3.141593/6.,3.141593/3.)-3.141593/6.)*r;
            mask=band(hex,.64,.022)+band(hex,.49,.014)*.5+(1.-smoothstep(.0,.8,r))*.10;
          }else if(style<6.5){
            mask=(1.-smoothstep(.10,.15,abs(p.x)))*(1.-smoothstep(.46,.55,abs(p.y)))
              +(1.-smoothstep(.10,.15,abs(p.y)))*(1.-smoothstep(.46,.55,abs(p.x)));
          }else{
            // A hot, scalloped leading edge and a dimmer inward wake.
            float edge=.94+.025*sin(17.*a+vEffect.z)+.012*sin(31.*a-vEffect.z);
            mask=band(r,edge,.019)+.55*band(r,edge-.085,.026)
              +.26*smoothstep(.36,edge,r)*(1.-smoothstep(edge,.995,r));
          }
          float alpha=min(1.,mask)*vEffect.y;
          if(alpha<.006)discard;gl_FragColor=vec4(vColor,alpha);
        }`,
    });
    this.glyphs=new THREE.InstancedMesh(plane,material,MAX_GLYPHS);
    this.glyphs.name='combat-glyph-batch';
    this.shards=new THREE.InstancedMesh(new THREE.OctahedronGeometry(1,0),new THREE.MeshBasicMaterial({
      transparent:true,opacity:.85,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false,
    }),MAX_SHARDS);
    this.shards.name='combat-shard-batch';
    for(const batch of [this.glyphs,this.shards]){
      batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);batch.frustumCulled=false;batch.count=0;batch.renderOrder=4;
    }
    // Allocate instance color buffers once, including before the first visible effect.
    this.glyphs.setColorAt(0,this.color);this.shards.setColorAt(0,this.color);
    this.params.setUsage(THREE.DynamicDrawUsage);
    this.root.add(this.glyphs,this.shards);
  }

  get activeCount():number{return this.cues.length;}
  get instanceCount():number{return this.glyphCount+this.shardCount;}
  emit(cue:CombatEffectCue):void {
    if(this.disposed||cue.duration<=0)return;
    if(this.cues.length===MAX_CUES)this.cues.shift();
    this.cues.push({...cue,from:{...cue.from},to:{...cue.to}});
  }
  clear():void {this.cues.length=0;this.glyphCount=this.shardCount=0;this.glyphs.count=this.shards.count=0;}
  update(timeMs:number,reducedMotion:boolean,camera?:THREE.Camera,flights:readonly PlayerArrow[]=[],
    fireTint=COMBAT_PALETTE.ember, boltTint=COMBAT_PALETTE.arcane):void {
    if(this.disposed)return;
    this.glyphCount=this.shardCount=0;
    if(camera)camera.getWorldQuaternion(this.facing);else this.facing.identity();
    for(const flight of flights)if(flight.kind){
      this.projectile(flight,flight.payload?.masterwork?MASTERWORKS[flight.payload.masterwork].color:flight.kind==='fireball'?fireTint:boltTint,reducedMotion);
    }
    for(let i=this.cues.length-1;i>=0;i--){
      const cue=this.cues[i]!;
      if(timeMs>=cue.at+cue.duration){this.cues.splice(i,1);continue;}
      if(timeMs<cue.at)continue;
      const t=clamp((timeMs-cue.at)/cue.duration);
      if(reducedMotion){
        // A stable, low-opacity symbol replaces travel, rotation, flashes and bursts.
        const at=cue.reducedTo??(cue.kind==='charge'?cue.from:cue.to);
        const opacity=.28*Math.min(1,t*6,(1-t)*6);
        const size=cue.kind==='nova'?(cue.radius??2)/.9:.52;
        this.glyph(at.x,.06,at.z,size,size,cue.color,opacity,cue.kind==='guard'?5:cue.kind==='heal'?6:0,0,true);
      }else this.draw(cue,t);
    }
    this.glyphs.count=this.glyphCount;this.shards.count=this.shardCount;
    this.glyphs.visible=this.glyphCount>0;this.shards.visible=this.shardCount>0;
    if(this.glyphCount){this.glyphs.instanceMatrix.needsUpdate=true;this.glyphs.instanceColor!.needsUpdate=true;this.params.needsUpdate=true;}
    if(this.shardCount){this.shards.instanceMatrix.needsUpdate=true;this.shards.instanceColor!.needsUpdate=true;}
  }
  dispose():void {
    if(this.disposed)return;this.clear();this.disposed=true;
    this.glyphs.dispose();this.shards.dispose();
    this.glyphs.geometry.dispose();this.glyphs.material.dispose();this.shards.geometry.dispose();this.shards.material.dispose();this.root.clear();
  }

  private glyph(x:number,y:number,z:number,sx:number,sy:number,color:number,alpha:number,style:number,rotation=0,ground=false):void {
    if(this.glyphCount>=MAX_GLYPHS||alpha<=0)return;
    this.transform.position.set(x,y,z);
    if(ground)this.transform.rotation.set(GROUND,0,rotation,'YXZ');
    else this.transform.quaternion.copy(this.facing).multiply(this.roll.setFromAxisAngle(Z_AXIS,rotation));
    this.transform.scale.set(sx,sy,1);
    this.writeGlyph(color,alpha,style,rotation);
  }
  private writeGlyph(color:number,alpha:number,style:number,phase:number):void {
    const i=this.glyphCount++;this.transform.updateMatrix();this.glyphs.setMatrixAt(i,this.transform.matrix);
    this.glyphs.setColorAt(i,this.color.setHex(color));this.params.setXYZ(i,style,alpha,phase);
  }
  private streak(ax:number,ay:number,az:number,bx:number,by:number,bz:number,width:number,color:number,alpha:number):void {
    if(this.glyphCount>=MAX_GLYPHS)return;
    this.direction.set(bx-ax,by-ay,bz-az);const length=this.direction.length();if(length<.001)return;
    this.transform.position.set((ax+bx)/2,(ay+by)/2,(az+bz)/2);
    this.transform.quaternion.setFromUnitVectors(X_AXIS,this.direction.divideScalar(length));
    this.transform.scale.set(length*.65,width,1);this.writeGlyph(color,alpha,2,0);
  }
  private shard(x:number,y:number,z:number,size:number,color:number,t:number,stretch=1):void {
    if(this.shardCount>=MAX_SHARDS||size<=.001)return;
    this.transform.position.set(x,y,z);this.transform.rotation.set(t*2,t*3,t);this.transform.scale.set(size,size*stretch,size*.55);
    this.transform.updateMatrix();this.shards.setMatrixAt(this.shardCount,this.transform.matrix);
    this.shards.setColorAt(this.shardCount++,this.color.setHex(color));
  }
  private arrowPart(x:number,y:number,z:number,width:number,length:number,color:number):void {
    if(this.shardCount>=MAX_SHARDS)return;
    this.transform.position.set(x,y,z);this.transform.quaternion.setFromUnitVectors(Y_AXIS,this.direction);
    this.transform.scale.set(width,length,width);this.transform.updateMatrix();
    this.shards.setMatrixAt(this.shardCount,this.transform.matrix);this.shards.setColorAt(this.shardCount++,this.color.setHex(color));
  }

  /** A stable zigzag with exact endpoints, even for an end-on cast. */
  private arc(ax:number,ay:number,az:number,bx:number,by:number,bz:number,color:number,alpha:number):void {
    const dx=bx-ax,dy=by-ay,dz=bz-az;
    const length=Math.hypot(dx,dz);
    const spread=Math.min(.19,length*.13);
    const scale=spread/Math.max(length,.001);
    let x=ax,y=ay,z=az;
    for(let i=1;i<=7;i++){
      const u=i/7, bend=i===7?0:(i%2?1:-1)*(.48+.17*(i%4));
      const nx=ax+dx*u-dz*scale*bend, nz=az+dz*u+dx*scale*bend;
      const ny=ay+dy*u+(i===7?0:spread*Math.sin(i*2.4));
      this.streak(x,y,z,nx,ny,nz,.18,color,alpha*.62);
      this.streak(x,y,z,nx,ny,nz,.045,COMBAT_PALETTE.ivory,alpha);
      if(i===3||i===5)this.streak(nx,ny,nz,nx-dz*scale*bend,ny+.18,nz+dx*scale*bend,.052,color,alpha*.74);
      x=nx;y=ny;z=nz;
    }
  }

  /** Heads follow authoritative flight positions. Trails never extend behind launch. */
  private projectile(shot:PlayerArrow,color:number,reduced:boolean):void {
    const x=shot.x/TILE_SIZE,y=shot.height,z=shot.y/TILE_SIZE;
    const fire=shot.kind==='fireball';
    const tail=Math.min(shot.distance/TILE_SIZE,fire?1.05:1.36);
    const size=fire?.18:.105;
    this.glyph(x,y,z,size*2.4,size*2.4,color,reduced?.38:.75,3);
    this.shard(x,y,z,size,color,reduced?0:tail,1.12);
    if(reduced)return;
    this.glyph(x,y,z,size,size,COMBAT_PALETTE.ivory,.94,4,shot.distance*.09);
    const tx=x-shot.dx*tail,ty=y-shot.slope*tail,tz=z-shot.dy*tail;
    if(!fire){this.arc(tx,ty,tz,x,y,z,color,.95);return;}
    this.streak(tx,ty,tz,x,y,z,.42,color,.8);
    for(let i=1;i<=9;i++){
      const u=i/10,a=i*2.4+shot.distance*.08,r=.14*u;
      this.shard(x-shot.dx*tail*u-shot.dy*r*Math.cos(a),y-shot.slope*tail*u+u*u*.19+r*Math.sin(a),
        z-shot.dy*tail*u+shot.dx*r*Math.cos(a),.085*(1-u),i%3?color:COMBAT_PALETTE.gold,a,1.55);
    }
  }

  private draw(cue:CombatEffectCue,t:number):void {
    const {from:f,to:p,color,kind}=cue,fade=1-ease(t),wave=Math.sin(t*Math.PI);
    if(kind==='chain'){
      this.arc(f.x,f.y,f.z,p.x,p.y,p.z,color,fade);
      this.glyph(p.x,p.y,p.z,.36,.36,color,fade,4,t*.3);
    }else if(kind==='meteor'){
      // The telegraph already tracks descent. Keep a fading column at contact.
      this.streak(f.x,f.y,f.z,p.x,p.y,p.z,.82*fade,color,fade*.72);
      this.streak(f.x,f.y,f.z,p.x,p.y,p.z,.22*fade,COMBAT_PALETTE.gold,fade);
    }else if(kind==='nova'){
      // A ground ring racing out to the blast radius, with embers thrown along it.
      const r=(cue.radius??2)*(.25+.75*ease(Math.min(1,t*1.6)));
      this.glyph(p.x,.07,p.z,r,r,color,fade*.93,7,t*.8,true);
      this.glyph(p.x,.08,p.z,r*.82,r*.82,COMBAT_PALETTE.gold,fade*.45,1,-t*2,true);
      this.glyph(p.x,p.y,p.z,.5+t*.6,.5+t*.6,COMBAT_PALETTE.ivory,fade*.6,4,t);
      for(let i=0;i<28;i++){const a=i*Math.PI*2/28+t;this.shard(p.x+Math.cos(a)*r,.2+Math.sin(i*1.7+t*6)*.15+t*.4,p.z+Math.sin(a)*r,.06*fade,i%4?color:COMBAT_PALETTE.gold,a+t*4,1.8);}
    }else if(kind==='charge'){
      this.glyph(f.x,.055,f.z,.8,.8,COMBAT_PALETTE.gold,wave*.7,0,-t*.5,true);
      this.glyph(f.x,f.y,f.z,.24+t*.15,.24+t*.15,color,wave*.8,3);
      for(let i=0;i<14;i++){const a=i*2.4+t*3,r=.62*(1-t)+.08;
        this.shard(f.x+Math.cos(a)*r,f.y+Math.sin(a)*r,f.z+Math.sin(a*2)*r*.5,.035*wave,color,a,1.6);}
    }else if(kind==='bolt'||kind==='arrow'||kind==='snare'){
      const travel=ease(t),arc=kind==='snare'?1.05:kind==='arrow'?.16:.25;
      const x=THREE.MathUtils.lerp(f.x,p.x,travel),y=THREE.MathUtils.lerp(f.y,p.y,travel)+Math.sin(travel*Math.PI)*arc,z=THREE.MathUtils.lerp(f.z,p.z,travel);
      if(kind==='snare'){
        this.glyph(x,y,z,.33,.33,color,.9,0,t*8,false);this.glyph(x,y,z,.34,.34,color,.6,0,-t*6,true);
      }else{
        for(let j=1;j<=8;j++){
          const back=ease(Math.max(0,t-j*.025)),bx=THREE.MathUtils.lerp(f.x,p.x,back),by=THREE.MathUtils.lerp(f.y,p.y,back)+Math.sin(back*Math.PI)*arc,bz=THREE.MathUtils.lerp(f.z,p.z,back);
          const next=ease(Math.max(0,t-(j-1)*.025)),nx=THREE.MathUtils.lerp(f.x,p.x,next),ny=THREE.MathUtils.lerp(f.y,p.y,next)+Math.sin(next*Math.PI)*arc,nz=THREE.MathUtils.lerp(f.z,p.z,next);
          this.streak(bx,by,bz,nx,ny,nz,(kind==='bolt'?.13:.025)*(1-j/10),color,(1-j/10)*.7);
          if(kind==='bolt'){
            const a=t*16-j;
            this.streak(bx,by+Math.sin(a)*.13,bz+Math.cos(a)*.13,nx,ny+Math.sin(a+1)*.13,nz+Math.cos(a+1)*.13,.025,color,(1-j/10)*.65);
            this.shard(bx,by+Math.sin(a)*.13,bz+Math.cos(a)*.13,.032*(1-j/10),j%3?color:COMBAT_PALETTE.gold,j+t);
          }
        }
        if(kind==='bolt')this.glyph(x,y,z,.35,.35,color,.65,3);
        this.glyph(x,y,z,kind==='bolt'?.12:.07,kind==='bolt'?.12:.07,COMBAT_PALETTE.ivory,.85,3);
        if(kind==='bolt')this.shard(x,y,z,.075,color,t,1.4);
        else{
          this.direction.set(p.x-f.x,p.y-f.y+Math.cos(travel*Math.PI)*arc*Math.PI,p.z-f.z).normalize();
          this.arrowPart(x,y,z,.016,.28,0xbba174);
          this.arrowPart(x+this.direction.x*.30,y+this.direction.y*.30,z+this.direction.z*.30,.055,.10,0xe6eee3);
          this.arrowPart(x-this.direction.x*.22,y-this.direction.y*.22,z-this.direction.z*.22,.06,.09,color);
        }
      }
    }else if(kind==='slash'){
      const x=THREE.MathUtils.lerp(f.x,p.x,.86),z=THREE.MathUtils.lerp(f.z,p.z,.86);
      const size=Math.min(.85,.25+.27*Math.hypot(p.x-f.x,p.z-f.z));
      this.glyph(x,p.y,z,size,size*.8,color,wave*.85,1,-.85+t*2.7);
      this.glyph(x,p.y+.05,z,size*.82,size*.68,COMBAT_PALETTE.gold,wave*.35,1,-1+t*2.7);
    }else if(kind==='impact'||kind==='stone'||kind==='fizzle'){
      const hit=kind!=='fizzle',size=cue.critical?1.3:kind==='stone'?1.15:.8;
      if(hit){
        this.glyph(p.x,p.y,p.z,size*(.45+t),size*(.45+t),color,fade*.8,4,t*.4);
        this.glyph(p.x,.065,p.z,(.35+t*1.1)*size,(.35+t*1.1)*size,color,fade*.5,0,0,true);
      }
      const count=hit?cue.critical?26:18:7;
      // Bias debris along the incoming strike. Point impacts still radiate evenly.
      const dx=p.x-f.x, dz=p.z-f.z, distance=Math.hypot(dx,dz);
      const push=hit && distance>.001 ? .76/distance : 0;
      const spread=t*(1.48-.48*t)*size;
      for(let i=0;i<count;i++){
        const a=i*2.399963, speed=.57+(i%5)*.135;
        const vx=Math.cos(a)*speed+dx*push, vz=Math.sin(a)*speed+dz*push;
        const lift=.28+(i%7)*.15;
        const width=(.035+(i%3)*.014)*fade;
        if(width<.001)continue;
        const tint=hit?i%4===0?COMBAT_PALETTE.ivory:color:0xa1afa4;
        this.direction.set(vx*(1.48-.96*t),lift-2.7*t,vz*(1.48-.96*t)).normalize();
        this.arrowPart(p.x+vx*spread,p.y+size*t*(lift-1.35*t),p.z+vz*spread,
          width,width*(kind==='stone'?1.1:3.6-2*t),tint);
      }
    }else if(kind==='guard'){
      this.glyph(p.x+.35,p.y,p.z,.76,.91,color,wave*.55,5);
      this.glyph(p.x,.065,p.z,.8,.8,color,wave*.45,0,0,true);
      for(let i=0;i<8;i++){const a=i*Math.PI/4;this.shard(p.x+.35+Math.cos(a)*.65,p.y+Math.sin(a)*.75,p.z,.035*wave,COMBAT_PALETTE.ivory,a);}
    }else if(kind==='capture'){
      for(let j=0;j<3;j++)this.glyph(p.x,.16+j*.43,p.z,(.84-j*.14)*(1-t*.25),(.84-j*.14)*(1-t*.25),j===1?COMBAT_PALETTE.gold:color,wave*.65,0,t*(j%2?-2:2),true);
      for(let i=0;i<22;i++){const a=i*2.4+t*5,r=.75*(1-t*.55);this.shard(p.x+Math.cos(a)*r,.15+(i%7)*.19+t*.55,p.z+Math.sin(a)*r,.035*wave,i%3?color:COMBAT_PALETTE.gold,a,1.6);}
    }else{
      // Healing, veils and evasive steps share leaves, with different paths and symbols.
      this.glyph(p.x,.065,p.z,.65+t*.35,.65+t*.35,color,wave*.5,0,-t*.7,true);
      if(kind==='heal')this.glyph(p.x,p.y+.3+t*.35,p.z,.25,.25,color,wave*.7,6);
      else if(kind==='dodge')this.glyph(p.x,p.y,p.z,.65,.7,color,wave*.3,1,-t*.3);
      for(let i=0;i<16;i++){
        const a=i*2.4+t*(kind==='heal'?2:4),r=.45+(i%3)*.1;
        this.shard(p.x+Math.cos(a)*r,.15+((i%5)/5+t)*.85,p.z+Math.sin(a)*r,.045*wave,color,a,2.1);
      }
    }
  }
}
