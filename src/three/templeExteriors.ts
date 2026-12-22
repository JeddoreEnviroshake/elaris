import { buildStormGate, finishSkyStone } from './stormArchitecture';
import { buildCathedralGate, glazeStone } from './cathedralArchitecture';
import * as THREE from 'three';
import { CraftGeometry } from './craftGeometry';
import { Sculpt, type Point } from './characterSculpt';
import { styledWaterMaterial } from './quaterniusArt';
import { WATER_CAUSEWAY, WATER_ISLAND } from '../content/temples';
import { softenTempleHaze } from './templeHaze';
import { carveEarthGate, weatherEarthGate } from './earthTempleFacade';
import { buildFireGate, finishFireGate } from './forgeArchitecture';
import type { GameState } from '../simulation/state';
import { EARTH_EXTERIOR, EARTH_EXTERIOR_CLIFFS } from '../content/earthTempleExterior';

export type TempleElement = 'earth' | 'fire' | 'water' | 'air';
export type TempleSockets = Readonly<Record<TempleElement, boolean>>;
export const EMPTY_TEMPLE_SOCKETS: TempleSockets = { earth:false, fire:false, water:false, air:false };
export const TEMPLE_COLORS = { earth:0xa4bd76, fire:0xe8a457, water:0x79c6ca, air:0xc1b4e6 };
export const TEMPLE_CORNERS: Readonly<Record<string, TempleElement>> = {
  '3,3':'earth', '-3,-3':'fire', '-3,3':'water', '3,-3':'air',
};
/** Art anchors only; these do not define collision, gate checks or terrain. */
export const TEMPLE_ART_ANCHORS = {
  earth:{ x:EARTH_EXTERIOR.door.tileX, z:EARTH_EXTERIOR.door.tileY }, fire:{ x:80, z:132 }, water:{ x:80, z:112 }, air:{ x:80, z:132 },
} as const;

/** The same carved four-socket lintel is used on all exterior/interior doors. */
export class TempleDoorSockets {
  readonly root = new THREE.Group();
  private readonly gems: THREE.Mesh<THREE.OctahedronGeometry, THREE.MeshStandardMaterial>[] = [];
  constructor(layout:'lintel'|'jambs'='lintel') {
    this.root.name = 'temple.four-elemental-sockets';
    const trim = new CraftGeometry();
    (Object.keys(TEMPLE_COLORS) as TempleElement[]).forEach((element, index) => {
      const x = layout==='jambs' ? (index<2?-4.6:4.6) : (index - 1.5) * .86;
      const y = layout==='jambs' ? 2.5+(index%2)*1.8 : 0;
      trim.ring([x,y,0], .38, .07, 0xb7a375, [0,0,0]);
      trim.box([x,y,-.07],[.8,.8,.12],0x343e39,[0,0,Math.PI/4]);
      const material = new THREE.MeshStandardMaterial({ color:0x303c36, roughness:.6, emissive:0x000000 });
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(.32), material);
      gem.name = `socket.${element}`; gem.position.set(x,y,.06); this.gems.push(gem); this.root.add(gem);
    });
    trim.finish(this.root, 'socket.carved-brass');
  }
  setState(state: TempleSockets): void {
    (Object.keys(TEMPLE_COLORS) as TempleElement[]).forEach((element, index) => {
      const material = this.gems[index]!.material;
      material.color.setHex(state[element] ? TEMPLE_COLORS[element] : 0x303c36);
      material.emissive.setHex(state[element] ? TEMPLE_COLORS[element] : 0x000000);
      material.emissiveIntensity = state[element] ? .75 : 0;
      this.gems[index]!.userData.lit = state[element];
    });
  }
}

export class TempleExterior {
  readonly root = new THREE.Group();
  readonly sockets = new TempleDoorSockets('jambs');
  private readonly ambient = new Sculpt('compact');
  private readonly inlays = new Sculpt('compact');
  private readonly fog: THREE.Mesh;
  private readonly seal = new THREE.Group();
  private rotor?: THREE.Mesh;
  private fireState = -1;
  constructor(readonly element: TempleElement) {
    this.root.name = `temple.exterior.${element}`;
    this.root.position.set(80,0,80);
    if(element==='earth')this.root.rotation.y=EARTH_EXTERIOR.rotation;
    const craft = new CraftGeometry();
    if (element === 'earth') this.earth(craft);
    if (element === 'fire') this.fire(craft);
    if (element === 'water') this.water(craft);
    if (element === 'air') this.air(craft);
    this.portal(craft);
    const meshes = craft.finish(this.root, `temple.${element}`);
    if (element === 'earth') weatherEarthGate(meshes[0]!);
    if (element === 'fire') finishFireGate(this.root);
    if (element === 'water') glazeStone(meshes[0]!);
    if (element === 'air') finishSkyStone(meshes[0]!);
    const inlay=this.inlays.finish(this.root,'temple.elemental-inlays',.8,TEMPLE_COLORS[element]);
    inlay.castShadow=false;
    const crystal = inlay.material as THREE.MeshStandardMaterial;
    crystal.emissive.setHex(0xffffff);
    crystal.emissiveIntensity = element === 'earth' ? .83 : 1.6;
    crystal.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>',
        'totalEmissiveRadiance *= vColor.rgb;');
    };
    // Large shells should not consume the sun's shadow atlas.
    for (const mesh of meshes) mesh.castShadow = false;
    this.fog = this.ambient.finish(this.root, 'temple.bounded-haze', 1);
    const material = this.fog.material as THREE.MeshStandardMaterial;
    material.transparent = true; material.opacity = element === 'earth' ? .055 : .09;
    material.depthWrite = false; material.side = THREE.DoubleSide;
    softenTempleHaze(material);
    this.fog.castShadow = false; this.fog.receiveShadow = false;
    this.sockets.setState(EMPTY_TEMPLE_SOCKETS);
  }
  /** Driven by saved completion supplied by the caller, never inferred here. */
  setState(sockets: TempleSockets, coldIronSealed = true): void {
    this.sockets.setState(sockets); this.seal.visible = this.element === 'fire' && coldIronSealed;
  }
  syncFireGate({earth,fire,water,air}:GameState['elementalTemples']['temples']):void {
    const key = (earth.rewardClaimed ? 1 : 0) | (fire.rewardClaimed ? 2 : 0)
      | (water.rewardClaimed ? 4 : 0) | (air.rewardClaimed ? 8 : 0) | (fire.gateOpen ? 16 : 0);
    if (this.fireState === key) return;
    this.fireState = key;
    this.setState({earth:earth.rewardClaimed,fire:fire.rewardClaimed,water:water.rewardClaimed,
      air:air.rewardClaimed},!fire.gateOpen);
  }
  update(seconds: number, reducedMotion: boolean): void {
    const t = reducedMotion ? 0 : seconds;
    if (this.rotor) this.rotor.rotation.z = t*.36;
    this.fog.position.y = Math.sin(t * .38) * .12;
  }
  private portal(c: CraftGeometry): void {
    const z = this.element==='earth'?80-TEMPLE_ART_ANCHORS.earth.z:TEMPLE_ART_ANCHORS[this.element].z-80;
    const stone = this.element === 'fire' ? 0x424743 : this.element === 'water' ? 0x7b9690 : 0x808575;
    for (const side of [-1,1]) {
      for(let row=0;row<6;row++) c.box([side*4.6,row*1.5+.75,z],[2.8,1.44,3.5],row%2 ? stone : 0x697469);
      c.box([side*4.6,9.3,z],[3.7,.7,4.3],0xb4b097);
      c.box([side*6.8,3.5,z-2],[1.4,7,5],stone);
    }
    c.box([0,10.1,z],[12.8,1.1,4],stone);
    c.box([0,10.8,z],[14,.35,4.6],0xaaa58b);
    // The opening remains 6.4 tiles wide and at least 9 tiles high.
    this.sockets.root.position.set(0,0,z+2.08); this.root.add(this.sockets.root);
    for(const side of [-1,1]) {
      c.box([side*4.6,6.8,z+1.8],[1.5,2.7,.2],0x515f50);
      c.ring([side*4.6,6.8,z+1.94],.55,.07,0xa9a17c,[0,0,0]);
      c.tube([[side*4.6,5.7,z+2],[side*4.6,6.5,z+2],[side*4.6-.5,7.6,z+2]],.055,0x9ca37d);
      c.tube([[side*4.6,6.5,z+2],[side*4.6+.5,7.6,z+2]],.055,0x9ca37d);
    }
    if(this.element==='earth') carveEarthGate(c,this.inlays,z);
    else if(this.element==='fire') buildFireGate(c,this.inlays,z);
    else if(this.element==='water') buildCathedralGate(c,this.inlays,z);
    else this.rotor=buildStormGate(this.root,c,this.inlays,z);
    for(let i=0;i<(this.element==='water'?2:7);i++) c.box([0,.025,z+2+i*1.3],[6.2,.05,1.23],i%2?0x8b907a:0x777e6c);
    if(this.element==='fire') {
      this.seal.name='temple.cold-iron-seal'; this.seal.position.set(0,0,z+.5);
      const iron = new CraftGeometry();
      for(let i=-3;i<=3;i++) iron.box([i*.83,4.3,0],[.19,8.6,.32],0x2b3334);
      for(const y of [1.2,4.1,7.3]) iron.box([0,y,.08],[5.6,.28,.25],0x525953);
      iron.ring([0,4.5,.32],1.15,.16,0x999c8c,[0,0,0]);
      iron.box([0,4.5,.24],[1.3,1.3,.32],0x35413e,[0,0,Math.PI/4]);
      // Carved 30, geometry rather than a canvas texture; no gameplay threshold here.
      for(const y of [4.96,4.5,4.04]) iron.box([-.38,y,.47],[.45,.08,.05],0xccc3a4);
      iron.box([-.16,4.5,.47],[.08,.98,.05],0xccc3a4);
      for(const x of [.2,.65]) iron.box([x,4.5,.47],[.08,.98,.05],0xccc3a4);
      for(const y of [4.96,4.04]) iron.box([.43,y,.47],[.45,.08,.05],0xccc3a4);
      iron.finish(this.seal,'cold-iron'); this.root.add(this.seal);
    }
  }
  private earth(c: CraftGeometry): void {
    // Broken escarpments ring a 132 × 132-tile stepped silhouette.
    for(let tier=0;tier<6;tier++) {
      const width=130-tier*16,depth=104-tier*13,y=tier*4.8;
      c.box([0,y+2.4,-12],[width,4.8,depth],tier%2?0x69755d:0x7d856d);
      c.box([0,y+4.75,-12],[width+1,.35,depth+1],0x9ba183);
      for(let side=-1;side<=1;side+=2) for(let i=0;i<8-tier;i++) {
        const x=side*(9+i*6.5);
        if(Math.abs(x)<width/2-1) c.box([x,y+2.5,-12+depth/2+.08],[.14,4.2,.12],0x47584a);
      }
      for(let i=0;i<10-tier;i++) c.box([Math.sin(i*3.8+tier)*width*.43,y+5,-12+Math.cos(i*2.1)*depth*.43],
        [5+ i%3,.3,3],0x526c49);
      // Cut masonry courses and irregular moss cushions break up the large terraces.
      for(let course=1;course<3;course++) c.box([0,y+course*1.6,-12+depth/2+.04],[width,.035,.05],0x58654e);
      for(let i=0;i<20-tier*2;i++) {
        const x=Math.sin(i*5.73+tier)*width*.46,z=-12+Math.cos(i*3.11+tier)*depth*.46;
        c.add(new THREE.IcosahedronGeometry(),i%3?0x4e704d:0x78905b,
          [x,y+4.95,z],[2+i%3,.67,1.3+i%2],[0,i,.08]);
      }
    }
    // A ground-level vestibule, no staircase/collider assumptions.
    for(const side of [-1,1]) {
      c.box([side*11,5.5,44],[12,11,17],0x6c795f);
      for(let i=0;i<9;i++) c.tube([[side*(10+i*4),24-i,0],[side*(13+i*3),16-i,15],
        [side*(12+i*3.5),8,31],[side*(17+i*3),.2,50]],.32+i%3*.12,0x4d5140);
      for(let i=0;i<14;i++) {
        const x=side*(18+i*2.7),y=4.94,z=40.39;
        c.add(new THREE.IcosahedronGeometry(),i%2?0x436545:0x648151,[x,y,z],[1.45,.48,.82]);
        c.body.tube([[x,y,z],[x+side*.7,y-1.5,z+.2],[x+side*.3,.3+i%3,z+.1]],
          [.16,.09,.015],0x49643f,8,4);
      }
    }
    for(const cliff of EARTH_EXTERIOR_CLIFFS)c.add(new THREE.DodecahedronGeometry(1,0),0x5d6b59,
      [cliff.x,cliff.y,cliff.z],[cliff.scaleX,cliff.scaleY,cliff.scaleZ]);
    // A roof sanctuary and its four chipped pillars make the skyline recognizable.
    for(const x of [-10,10])for(const z of [-20,-4]) {
      c.box([x,34,z],[2.5,10,2.5],0x747e65);
      c.box([x,39,z],[3.6,.6,3.6],0xa0a385);
    }
    c.box([0,40,-12],[25,1.4,23],0x8c9476);
    c.box([0,41,-12],[19,.6,18],0x647c53);
    for(const side of [-1,1]) for(let i=0;i<6;i++)
      this.ambient.ellipsoid([side*(16+i*7),.73+i%3,46+Math.cos(i*2.7)*4],[7,1,3],0xa2b995);
  }
  private fire(c: CraftGeometry): void {
    for(let i=0;i<30;i++) {
      const a=i/30*Math.PI*2,r=54+Math.sin(i*2.4)*5;
      if(Math.abs(Math.cos(a)*r)<11 && Math.sin(a)>0)continue;
      c.add(new THREE.DodecahedronGeometry(1,0),i%3?0x474a43:0x5b584b,
        [Math.cos(a)*r,5+Math.sin(i*1.7)*3,-8+Math.sin(a)*r],[10,14+i%5*2,11],[0,a,0]);
      c.tube([[Math.cos(a)*r,13,-8+Math.sin(a)*r],[Math.cos(a)*(r-3),7,-8+Math.sin(a)*(r-3)],
        [Math.cos(a)*(r-8),.15,-8+Math.sin(a)*(r-8)]],.13,0xb37b45);
      this.inlays.tube([[Math.cos(a)*(r-4),10,-8+Math.sin(a)*(r-4)],
        [Math.cos(a)*(r-7),5,-8+Math.sin(a)*(r-7)],[Math.cos(a)*(r-12),.14,-8+Math.sin(a)*(r-12)]],
        [.12,.18,.3],0xe3a05a,8,4);
    }
    c.add(new THREE.CylinderGeometry(43,44,.1,48),0x393b34,[0,.015,-8]);
    this.inlays.add(new THREE.TorusGeometry(33,.65,4,48,Math.PI*1.65),0xea9c4d,[0,.16,-8],[1,1,1],[Math.PI/2,0,.2]);
    for(let i=0;i<12;i++) {
      const a=i*Math.PI/6;
      c.add(new THREE.CylinderGeometry(.8,1.4,8+i%3*3,6),0x393f3d,[Math.cos(a)*29,4,-8+Math.sin(a)*29]);
      this.ambient.ellipsoid([Math.cos(a)*35,4,-8+Math.sin(a)*35],[5,2,4],0xa99c80);
    }
    c.box([0,6,-14],[30,12,22],0x363f3b);
    c.box([0,12,-14],[34,.7,25],0x7f7b63);
    for(const side of [-1,1]) {
      c.box([side*11,13,-14],[3,10,6],0x363c3b);
      c.add(new THREE.ConeGeometry(4.2,4,4),0x575c51,[side*11,20,-14],[1,1,1],[0,Math.PI/4,0]);
      for(let i=0;i<7;i++) c.box([side*11,8+i*1.4,-10.9],[3.2,.16,.2],0x7c7560);
    }
    for(const side of [-1,1]) c.box([side*5,5,35],[2,10,28],0x424b45);
  }
  private water(c: CraftGeometry): void {
    // A decorative water surface only. Claude supplies the matching deep-water mask.
    const depth=new Uint8Array(160*160);
    for(let z=0;z<160;z++)for(let x=0;x<160;x++)
      depth[z*160+x]=Math.round(255*THREE.MathUtils.clamp((65-Math.hypot(x-80,z-80))/18,0,1));
    const material=styledWaterMaterial(0x335b5b,1,depth,{shallow:0x517a70,deep:0x173e48,foam:0x9eb8a0});
    material.transparent=false;
    const lake=new THREE.Mesh(new THREE.CircleGeometry(65,64),material);
    lake.name='temple.decorative-lake';lake.rotation.x=-Math.PI/2;lake.position.y=.05;this.root.add(lake);
    for(let i=0;i<23;i++) {
      const a=i/23*Math.PI*2;
      c.add(new THREE.DodecahedronGeometry(1,0),0x697b70,[Math.cos(a)*65,.3,Math.sin(a)*65],[4,1.8,4]);
    }
    for(const side of [-1,1]) {
      for(let i=0;i<5;i++) {
        const x=side*(17+i*7),z=10-i*11;
        c.box([x,5+i%3,z],[3,10+i%3*2,4],0x718d83);
        c.add(new THREE.ConeGeometry(3.3,6,4),0x426c66,[x,13+i%3,z],[1,1,1],[0,Math.PI/4,0]);
        c.tube([[x,1,z+3],[x,7,z+2],[x-side*4,9,z-3]],.22,0xa7b6a0);
      }
      c.box([side*11,6,-3],[4,12,57],0x7b9689);
      c.box([side*11,12,-3],[6,.5,59],0xb2bca3);
    }
    for(let i=0;i<4;i++) {
      const z=17-i*12;
      c.tube([[-11,10,z],[-9,15,z],[-4,19,z],[0,21,z],[4,19,z],[9,15,z],[11,10,z]],.48,0x9dad98);
      for(const side of [-1,1]) c.tube([[side*14,0,z],[side*17,4,z],[side*15,10,z],[side*11,13,z]],.48,0x8c9e8a);
    }
    c.box([0,3,-29],[22,6,12],0x6d8a80);
    c.add(new THREE.TorusGeometry(6,.7,6,32),0xb3bba0,[0,13,-24],[1,1,1],[0,0,0]);
    // Narrow threshold island: no bridge is drawn over the lake approach.
    c.box([WATER_ISLAND.x+WATER_ISLAND.w/2-80,.12,WATER_ISLAND.y+WATER_ISLAND.h/2-80],
      [WATER_ISLAND.w,.24,WATER_ISLAND.h],0x91a48e);
    c.box([WATER_CAUSEWAY.x+WATER_CAUSEWAY.w/2-80,.08,WATER_CAUSEWAY.y+WATER_CAUSEWAY.h/2-80],
      [WATER_CAUSEWAY.w,.16,WATER_CAUSEWAY.h],0x8d9d87);
    for(let i=0;i<8;i++) this.ambient.add(new THREE.TorusGeometry(13+i*6,.045,3,48,Math.PI*.6),
      0xa0bdb0,[0,.12,0],[1,1,1],[Math.PI/2,0,i]);
  }
  private air(c: CraftGeometry): void {
    c.add(new THREE.CylinderGeometry(54,56,.05,32),0x707c78,[0,.01,0]);
    for(let i=0;i<26;i++) {
      const a=i/26*Math.PI*2,r=53+Math.sin(i*3)*4;
      if(Math.abs(Math.cos(a)*r)<12 && Math.sin(a)>0)continue;
      c.add(new THREE.CylinderGeometry(6,9,8+i%4*2,5),0x666e72,[Math.cos(a)*r,1,Math.sin(a)*r],
        [1,1,1],[0,a,0]);
    }
    for(let i=0;i<9;i++) {
      const a=i/9*Math.PI*2,x=Math.cos(a)*35,z=-10+Math.sin(a)*30,h=22+i%3*8;
      c.add(new THREE.CylinderGeometry(2.7,5,h,8),0x8c9690,[x,h/2,z]);
      c.add(new THREE.ConeGeometry(4,10,8),0x536a70,[x,h+5,z]);
      for(const y of [h*.35,h*.7,h]) c.add(new THREE.TorusGeometry(3.2,.24,4,16),0xb4b69f,[x,y,z],
        [1,1,1],[Math.PI/2,0,0]);
      c.tube([[x,h+2,z],[x+2,h+5,z],[x-1,h+7,z]],.08,0xc7c6df);
      for(let flute=0;flute<6;flute++) {
        const f=flute*Math.PI/3;
        c.box([x+Math.cos(f)*2.8,h*.65,z+Math.sin(f)*2.8],[.16,h*.56,.16],0xb1b6a2);
      }
      this.inlays.tube([[x,h+4,z],[x+1,h+6,z],[x-1,h+8,z],[x+.5,h+10,z]],
        [.05,.08,.06,.01],0xc9c6eb,6,3);
    }
    c.add(new THREE.CylinderGeometry(8,12,38,10),0x8c9992,[0,19,-10]);
    c.add(new THREE.ConeGeometry(10,13,10),0x5d7376,[0,44.5,-10]);
    for(const y of [24,33,40]) c.add(new THREE.TorusGeometry(14,.32,4,40),0xb6b4a0,[0,y,-10],
      [1,1,1],[Math.PI/2,.12,0]);
    for(let i=0;i<8;i++) this.ambient.add(new THREE.TorusGeometry(30+i*3,.11,3,48,Math.PI*1.3),
      0xc0c6d1,[0,7+i*3,-10],[1,1,1],[Math.PI/2,.1,i]);
    for(const side of [-1,1]) for(let i=0;i<8;i++) {
      const p:Point=[side*8,.05,45-i*5];
      c.box(p,[1.5,.1,3.5],0xa4aa99);
    }
  }
}
