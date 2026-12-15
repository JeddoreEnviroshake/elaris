import * as THREE from 'three';
import { CraftGeometry } from './craftGeometry';
import { Sculpt } from './characterSculpt';
import type { TemplePartDefinition, TemplePartState } from '../content/templeParts';
import { softenTempleHaze } from './templeHaze';

/** Presentation inputs only. The simulation owns all transitions and clocks. */
export type EarthPartKind = 'target-sigil' | 'purifier-vent' | 'cracked-wall' | 'root-barrier'
  | 'bramble' | 'pressure-plate' | 'push-block' | 'attunement-shrine' | 'mana-well' | 'temple-fog';
export interface EarthPartArtState {
  active?: boolean;
  destroyed?: boolean;
  burning?: boolean;
  pressed?: boolean;
  /** Remaining fraction from the authoritative timer; never decremented here. */
  remainingFraction?: number;
}

/** A tile-sized kit; parent placement/scale comes exclusively from chamber data. */
export class EarthTemplePartArt {
  readonly root = new THREE.Group();
  private readonly solid = new THREE.Group();
  private readonly moving = new THREE.Group();
  private readonly breakaway: THREE.Group[] = [];
  private readonly glow: THREE.Mesh;
  private readonly fire: THREE.Mesh;
  private state: EarthPartArtState = {};
  constructor(readonly kind: EarthPartKind) {
    this.root.name = `earth-kit.${kind}`; this.root.add(this.solid, this.moving);
    const c = new CraftGeometry(), light = new Sculpt('compact'), flame = new Sculpt('compact');
    // Batch loose stones and outer stems by damage stage, leaving the core
    // in place until the final blow. Restoring a save needs no animation history.
    const loose = kind === 'cracked-wall' || kind === 'root-barrier' || kind === 'bramble'
      ? [new CraftGeometry(), new CraftGeometry()] : [];
    if(kind === 'target-sigil') {
      c.add(new THREE.CylinderGeometry(.42,.48,.12,8),0x777f6a,[0,0,-.06],[1,1,1],[Math.PI/2,0,0]);
      c.ring([0,0,.03],.34,.045,0xb8a374,[0,0,0]);
      for(let i=0;i<4;i++) {
        const a=i*Math.PI/2;
        light.add(new THREE.BoxGeometry(.055,.21,.025),0xb9d392,[Math.sin(a)*.23,Math.cos(a)*.23,.105],
          [1,1,1],[0,0,-a]);
      }
      light.add(new THREE.OctahedronGeometry(.14),0xd5e9b4,[0,0,.11],[1,1,.3]);
    } else if(kind === 'purifier-vent') {
      c.box([0,.44,0],[.92,.88,.38],0x757d6c);
      c.box([0,.45,.21],[.73,.64,.07],0x35463c);
      for(let i=0;i<5;i++) c.box([0,.19+i*.13,.27],[.7,.045,.13],0x9a9e80,[.25,0,0]);
      c.ring([0,.91,.34],.25,.035,0xb5a571,[0,0,0]);
      c.box([0,.91,.35],[.48,.035,.06],0xa39d77);
      light.add(new THREE.BoxGeometry(.5,.045,.02),0xb4dbaa,[0,.78,.3]);
    } else if(kind === 'pressure-plate') {
      c.box([0,.045,0],[.98,.09,.98],0x535e4e);
      const top = new CraftGeometry();
      top.box([0,.15,0],[.78,.12,.78],0x9e9e7b);
      for(const s of [-1,1]) top.box([s*.3,.216,0],[.025,.012,.6],0xc0b483);
      top.finish(this.moving,'plate.moving-stone');
      light.add(new THREE.BoxGeometry(.28,.018,.045),0xbad99b,[0,.225,0]);
    } else if(kind === 'push-block') {
      c.box([0,.46,0],[.88,.92,.88],0x7c856d);
      for(const x of [-.35,.35]) for(const z of [-.35,.35]) c.box([x,.46,z],[.13,.97,.13],0xa4a080);
      for(const z of [-.447,.447]) {
        c.ring([0,.48,z],.23,.035,0xbba777,[0,0,0]);
        c.box([0,.48,z],[.05,.37,.018],0xbba777);
      }
    } else if(kind === 'cracked-wall') {
      for(let row=0;row<4;row++) for(let col=0;col<3;col++)
        (row === 3 && col === 0 ? loose[0]! : (row === 3 || (row === 2 && col === 2)) ? loose[1]! : c)
          .box([-.33+col*.33+(row%2? .035:0),.25+row*.5,0],[.31,.48,.22],(row+col)%3?0x7e866f:0x93977b);
      loose[1]!.tube([[.05,1.98,.13],[-.15,1.5,.14]],.025,0x343f35);
      c.tube([[-.15,1.5,.14],[.12,1.12,.14],[-.07,.76,.14],[.17,.18,.14]],.025,0x343f35);
      c.tube([[.12,1.12,.14],[.39,.9,.14],[.48,.55,.14]],.018,0x343f35);
    } else if(kind === 'root-barrier' || kind === 'bramble') {
      const bramble=kind==='bramble';
      for(let i=0;i<(bramble?9:5);i++) {
        const x=(i/(bramble?8:4)-.5)*.86;
        const stem = i === 0 || (bramble && i === 7) ? loose[0]!
          : i === (bramble ? 8 : 4) || (bramble && i === 1) ? loose[1]! : c;
        const bend = .14*Math.cos(i*3.7);
        const depth = .09*Math.sin(i*2);
        const spine = [[x,0,0],[x+bend,.58,depth],[x-bend,1.24,-depth],[x+.05,1.95,0]] as const;
        stem.tube(spine, bramble ? .035 : .078 + .014*Math.sin(i), bramble ? 0x596246 : i%2 ? 0x685338 : 0x483a29);
        if (!bramble) stem.tube([[x,0,.055],[x+bend,.58,depth+.07],[x-bend,1.24,.07-depth],[x+.05,1.95,.05]],.016,0x93805a);
        for(let j=0;j<3;j++) {
          const y=.35+j*.5;
          if(bramble) stem.add(new THREE.ConeGeometry(.04,.19,4),0xaca47a,[x+.1,y,.01],[1,1,1],[0,0,-1]);
          else {
            const t = (j+1)/4;
            const start = spine[j+1]!;
            const dir = i%2 ? -1 : 1;
            stem.tube([start,[x+dir*.15,start[1]-.2,t*.19],[x+dir*.22,start[1]-.44,.02]],.025,0x72704d);
          }
        }
      }
      for(let i=0;i<6;i++) flame.add(new THREE.ConeGeometry(.09,.5+i%3*.13,5),
        i%2?0xe7a54f:0xffdf94,[Math.sin(i*7)*.35,.3+i*.24,.05]);
    } else if(kind==='attunement-shrine') {
      c.add(new THREE.CylinderGeometry(.47,.49,.12,8),0x7e866f,[0,.06,0]);
      c.add(new THREE.CylinderGeometry(.27,.38,.7,6),0x969b7e,[0,.47,0]);
      c.ring([0,.84,0],.32,.045,0xb9a878);
      for(const s of [-1,1]) c.tube([[s*.33,.2,0],[s*.39,.65,0],[s*.27,1.06,0]],.055,0x777f62);
      light.add(new THREE.OctahedronGeometry(.24),0xc8ddb1,[0,1.13,0],[.7,1.4,.7]);
    } else if(kind==='mana-well') {
      c.add(new THREE.CylinderGeometry(.48,.5,.12,12),0x717f6a,[0,.06,0]);
      c.ring([0,.14,0],.4,.07,0xaaa382);
      c.add(new THREE.CylinderGeometry(.33,.35,.04,16),0x304e49,[0,.12,0]);
      light.add(new THREE.CylinderGeometry(.3,.3,.025,16),0x98d5c1,[0,.15,0]);
      for(let i=0;i<5;i++) light.add(new THREE.OctahedronGeometry(.035),0xc0e7ce,
        [Math.cos(i*7)*.22,.25+i*.11,Math.sin(i*7)*.22]);
    } else {
      // Fog volumes fit their supplied footprint; no global scene fog or hazard logic.
      for(let i=0;i<3;i++) light.ellipsoid([Math.sin(i*3)*.12,.18+i*.24,0],[.48,.22,.48],0x9cb28b);
    }
    c.finish(this.solid,kind);
    for (const batch of loose) {
      const group = new THREE.Group();
      batch.finish(group, kind + '.fragment');
      this.solid.add(group);
      this.breakaway.push(group);
    }
    const hasInlay=!['cracked-wall','root-barrier','bramble','push-block'].includes(kind);
    this.glow = hasInlay ? light.finish(this.moving,`${kind}.state-inlay`,.8,0x88ad72)
      : new THREE.Mesh(new THREE.BufferGeometry(),new THREE.MeshStandardMaterial());
    this.fire = kind==='root-barrier'||kind==='bramble' ? flame.finish(this.moving,`${kind}.burning`,.8,0xeaa158)
      : new THREE.Mesh(new THREE.BufferGeometry(),new THREE.MeshStandardMaterial());
    if(!hasInlay)this.moving.add(this.glow);
    if(kind!=='root-barrier'&&kind!=='bramble')this.moving.add(this.fire);
    this.fire.castShadow = this.glow.castShadow = false;
    if(kind==='temple-fog') {
      const material=this.glow.material as THREE.MeshStandardMaterial;
      material.transparent=true; material.opacity=.16; material.depthWrite=false;
      softenTempleHaze(material);
      material.emissiveIntensity=0; this.glow.receiveShadow=false;
    }
    this.setState({});
  }
  setState(state: EarthPartArtState): void {
    this.state=state;
    this.root.visible=!state.destroyed;
    this.fire.visible=!!state.burning;
    const on=!!state.active || !!state.pressed;
    const material=this.glow.material as THREE.MeshStandardMaterial;
    if(this.kind!=='temple-fog') {
      material.color.setHex(on?(this.kind==='mana-well'?0xbadcd1:0xc2dfa4):0x4e5e48);
      material.emissive.setHex(this.kind==='mana-well'?0x639c96:0x88ad72);material.emissiveIntensity=on?.8:0;
    } else this.root.visible=!!state.active && !state.destroyed;
    this.moving.position.y=state.pressed?-.07:0;
    // Gives timed sigils a readable shrinking inner diamond without owning a timer.
    if(this.kind==='target-sigil') this.glow.scale.setScalar(.55+.45*THREE.MathUtils.clamp(state.remainingFraction??1,0,1));
  }
  /** Direct adapter to Claude's saved state contract. Placement stays with the host. */
  setPartState(state:TemplePartState,tick:number,definition?:TemplePartDefinition):void {
    if(state.kind!==this.kind)return;
    if ('hitsLeft' in state && definition && 'hits' in definition) {
      const damage = 1 - state.hitsLeft / definition.hits;
      this.breakaway.forEach((group, index) => { group.visible = damage < (index + 1) / 3; });
    }
    switch(state.kind) {
      case 'target-sigil': this.setState({active:state.lit,remainingFraction:state.litUntilTick!==null
        && definition?.kind==='target-sigil' && definition.ticks
        ? (state.litUntilTick-tick)/definition.ticks : 1});break;
      case 'pressure-plate':this.setState({pressed:state.pressedBy!==null});break;
      case 'cracked-wall':this.setState({destroyed:state.broken});break;
      case 'root-barrier':this.setState({destroyed:state.cut});break;
      case 'bramble':this.setState({burning:state.phase==='burning',destroyed:state.phase==='gone'});break;
      case 'temple-fog':this.setState({active:state.active});break;
      case 'purifier-vent':this.setState({active:state.heldByPlate || (state.openUntilTick!==null&&state.openUntilTick>tick)});break;
      case 'attunement-shrine':this.setState({active:state.attuned});break;
      case 'mana-well':this.setState({active:true});break;
      case 'push-block':break; // The host uses saved tileX/tileY; this model never pushes itself.
    }
  }
  update(seconds: number, reducedMotion: boolean): void {
    const t=reducedMotion?0:seconds;
    if(this.state.burning) this.fire.scale.y=1+Math.sin(t*9)*.08;
    if(this.kind==='temple-fog') this.glow.position.y=Math.sin(t*.5)*.025;
  }
}

/** Extent arguments are the existing authored dimensions, in tile units. */
export function createEarthTempleSurface(kind:'wall'|'floor',width:number,heightOrDepth:number):THREE.Group {
  const root=new THREE.Group(); root.name=`earth-kit.${kind}`;
  const c=new CraftGeometry();
  if(kind==='floor') {
    c.box([0,-.08,0],[width,.16,heightOrDepth],0x68765f);
    for(let x=0;x<Math.ceil(width);x++) for(let z=0;z<Math.ceil(heightOrDepth);z++) {
      const w=Math.min(1,width-x),d=Math.min(1,heightOrDepth-z);
      c.box([-width/2+x+w/2,.007,-heightOrDepth/2+z+d/2],[w-.025,.015,d-.025],
        (x*7+z*3)%5?0x899079:0x9d9e80);
    }
  } else {
    c.box([0,heightOrDepth/2,0],[width,heightOrDepth,.2],0x4c5b49);
    for(let row=0;row<Math.ceil(heightOrDepth/.5);row++) for(let col=0;col<Math.ceil(width);col++) {
      const w=Math.min(1,width-col),h=Math.min(.5,heightOrDepth-row*.5);
      c.box([-width/2+col+w/2,row*.5+h/2,0],[w-.025,h-.022,.22],(col+row)%3?0x7c866e:0x94977b);
    }
    c.box([0,.12,.025],[width,.24,.28],0x9d9e80);
  }
  c.finish(root,kind); return root;
}
