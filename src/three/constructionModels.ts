import * as THREE from 'three';
import { buildableById, isPillar, type BuildingMaterialId } from '../content/buildingParts';
import type { BuildingDefinitionId } from '../simulation/state';
import { CraftGeometry, CRAFT as C } from './craftGeometry';
import { surface, type Point } from './characterSculpt';
import { DOOR_HEIGHT } from '../simulation/wallStacking';
import { STAIR_LENGTH_TILES, STAIR_STEPS, STAIR_STEP_HEIGHT } from '../simulation/verticalMovement';

const TIERS:Record<BuildingMaterialId,{base:number;light:number;dark:number}>={
  thatch:{base:0xa79b72,light:0xc7b88a,dark:0x716d4e},wood:{base:C.wood,light:C.light,dark:C.dark},
  stone:{base:0x899486,light:0xb1b6a0,dark:0x606f67},metal:{base:0x617b78,light:0x9aaca0,dark:0x354b49},
};

/** Canonical local geometry only: positions, rotations, contents and production
 * continue to come from the saved building. Two surfaces for most facilities. */
export function createConstructionModel(id:BuildingDefinitionId,active=false,span?:number):THREE.Group {
  const definition=buildableById(id),root=new THREE.Group(),s=new CraftGeometry();
  root.name=`construction.${id}`;root.userData.visualStyle='woodland-crafted';
  const tier=TIERS[definition.material??'wood'],box=s.box.bind(s);
  const signal=(geometry:THREE.BufferGeometry,at:Point,color:number,intensity=.65):void=>{
    const mesh=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({color,emissive:color,emissiveIntensity:intensity,roughness:.65}));
    mesh.position.set(...at);mesh.name=`construction.${id}.signal`;root.add(mesh);
  };
  const cx=(definition.tilesWide-1)/2,cz=(definition.tilesHigh-1)/2;
  if(definition.surfaceKind || definition.layer==='ceiling') {
    const ground=definition.surfaceKind==='ground';
    box([0,-.035,0],[.994,.06,.994],tier.dark);
    if(definition.material==='wood') {
      s.boards([0,.004,0],.984,.984,5,tier.base,.034);
      for(const x of [-.39,.39])for(const z of [-.39,.39])box([x,.024,z],[.022,.007,.022],C.iron);
    } else if(definition.material==='stone') {
      for(let row=0;row<3;row++)for(let col=0;col<2;col++)
        box([-.247+col*.494,.003,-.329+row*.329],[.48,.035,.314],(row+col)%3?tier.base:tier.light);
    } else if(definition.material==='metal') {
      box([0,.002,0],[.968,.037,.968],tier.base);
      for(let i=0;i<5;i++)for(const side of [-1,1])box([-.32+i*.16,.024,side*.20],[.10,.012,.018],tier.light,[0,side*.55,0]);
      for(const x of [-.43,.43])for(const z of [-.43,.43])box([x,.024,z],[.025,.008,.025],tier.dark);
    } else {
      for(let i=0;i<12;i++)box([-.45+i*.082,.002,0],[.067,.033,.98],i%3?tier.base:tier.light);
      for(const z of [-.34,.34])box([0,.024,z],[.98,.012,.018],tier.dark);
    }
    if(definition.layer==='ceiling') {
      for(const x of [-.43,.43]) box([x,-.087,0],[.096,.065,.99],tier.dark);
      box([0,-.087,0],[.77,.07,.07],tier.base);
    }
    if(ground) {
      // Floor and Ground of one material were identical, so a stray Floor tile
      // inside a fenced yard could not be found. Ground wears a soil rim.
      const soil=0x5b4630,w=.07,h=.05,y=.02;
      box([0,y,-.462],[.994,h,w],soil);box([0,y,.462],[.994,h,w],soil);
      box([-.462,y,0],[w,h,.854],soil);box([.462,y,0],[w,h,.854],soil);
      root.userData.groundCover=true;
    }
  } else if(definition.boundaryClass==='wall') {
    if(definition.material==='stone') {
      box([0,.55,0],[.99,1.1,.12],tier.dark);
      for(let row=0;row<4;row++)for(let col=0;col<4;col++) {
        const offset=row%2?-.16:0,x=-.5+col*.333+offset;
        const left=Math.max(-.495,x),right=Math.min(.495,x+.323);
        if(right>left)box([(left+right)/2,.14+row*.26,0],[right-left,.245,.18],(row+col)%3?tier.base:tier.light);
      }
      for(const x of [-.25,.25])box([x,1.071,0],[.491,.056,.21],tier.light);
      for(const side of [-1,1])for(let row=0;row<4;row++){
        const x=row%2?.324:-.324;
        box([x,.14+row*.26,side*.094],[.27,.19,.016],row%2?0x778174:0x959786,[0,0,.014]);
      }
    } else if(definition.material==='metal') {
      box([0,.56,0],[.99,1.10,.12],tier.base);
      for(const x of [-.44,.44])box([x,.55,0],[.08,1.1,.18],tier.dark);
      for(const y of [.065,1.035])box([0,y,0],[.97,.085,.16],tier.light);
      for(const x of [-.21,.21])box([x,.55,0],[.38,.84,.132],x>0?0x516b71:0x617878);
      for(const side of [-1,1]) {
        box([0,.57,side*.078],[.07,1.22,.025],tier.light,[0,0,.61]);
        for(const x of [-.43,.43])for(const y of [.13,1.0])s.sphere([x,y,side*.105],[.025,.025,.013],C.brass);
      }
    } else {
      for(let i=0;i<8;i++)box([-.43+i*.123,.56,0],[.115,1.10,.13],i%3?tier.base:tier.light);
      for(const y of [.16,.97])box([0,y,0],[.99,.10,.19],tier.dark);
      for(const side of [-1,1])box([0,.56,side*.105],[.075,1.05,.04],tier.dark,[0,0,-.64]);
      if(definition.material==='thatch') {
        for(let j=0;j<25;j++){
          const h=.98+.108*Math.abs(Math.sin(j*13));
          box([-.47+j*.039,h*.5,0],[.027,h,.156],j%3?0xb18a4b:0xe1bb72,[0,0,.009*Math.sin(j)]);
        }
        for(const y of [.35,.63,.81])box([0,y,0],[.99,.024,.17],tier.dark);
      } else {
        for(const x of [-.445,.445]) {
          box([x,.55,0],[.09,1.1,.18],0x704429);
          for(const y of [.16,.97]) {
            box([x,y,0],[.1,.115,.206],C.iron);
            box([x,y,0],[.033,.033,.224],C.brass);
          }
        }
      }
    }
  } else if(definition.boundaryClass==='fence') {
    // A short fence (span 1) keeps full-size posts and parts; only the run halves.
    const k=span===1?.5:1;
    for(const x of [-.90*k,.90*k]) {
      box([x,.41,0],[.16,.82,.17],tier.dark);s.sphere([x,.84,0],[.11,.055,.11],tier.light);
    }
    if(definition.material==='stone') {
      const cols=k<1?3:6;
      for(let row=0;row<2;row++)for(let col=0;col<cols;col++)box([-.75+col*.30+(k<1?.45:0),.15+row*.24,0],[.288,.225,.18],(col+row)%2?tier.base:tier.light);
      box([0,.53,0],[1.76*k,.07,.22],tier.light);
    } else if(definition.material==='metal') {
      const pickets=k<1?4:9;
      for(let i=0;i<pickets;i++) {
        const x=-.72+i*.18+(k<1?.45:0);box([x,.45,0],[.025,.69,.035],tier.base);
        s.add(new THREE.ConeGeometry(.045,.10,4),C.brass,[x,.83,0]);
      }
      for(const y of [.18,.64])box([0,y,0],[1.85*k,.045,.05],tier.light);
    } else {
      for(const y of [.31,.63])box([0,y,0],[1.82*k,.11,.09],tier.base);
      for(const side of [-1,1])box([side*.43*k,.47,0],[.065,.84*(k<1?.6:1),.05],tier.light,[0,0,side*.97]);
      const straws=k<1?8:16;
      if(definition.material==='thatch')for(let i=0;i<straws;i++)box([-.76*k+i*.10,.43,0],[.028,.64,.03],i%2?tier.base:tier.light);
    }
  } else if(id==='wood-bridge'||id==='stone-bridge') {
    if(id==='wood-bridge') {
      for(const z of [-.31,.31])box([0,.08,z],[1.96,.12,.12],C.dark);
      s.boards([0,.18,0],1.96,.86,6,C.wood,.08);
      for(let i=0;i<7;i++)box([-.85+i*.28,.23,0],[.025,.01,.82],C.dark);
    } else {
      box([0,.09,0],[1.98,.18,.91],TIERS.stone.dark);
      for(let i=0;i<6;i++)box([-.82+i*.328,.20,0],[.312,.075,.89],i%2?TIERS.stone.base:TIERS.stone.light);
      for(const z of [-.43,.43])box([0,.22,z],[1.98,.07,.06],C.stone);
    }
  } else if(id==='wood-stairs') {
    // Centred on the 1 × 4 footprint and climbing toward +z; placeConstruction turns it to its saved facing.
    const steps=STAIR_STEPS,depth=STAIR_LENGTH_TILES/steps;
    for(let i=0;i<steps;i++) {
      const h=(i+1)*STAIR_STEP_HEIGHT/1000,z=-STAIR_LENGTH_TILES/2+(i+.5)*depth;
      box([0,h/2,z],[.9,h,depth],i%2?C.wood:C.light);
      s.boards([0,h+.012,z],.92,depth*.94,3,C.wood,.024);
    }
    for(const x of [-.47,.47])for(let i=0;i<steps;i++) {
      const h=(i+1)*STAIR_STEP_HEIGHT/1000;box([x,h/2,-STAIR_LENGTH_TILES/2+(i+.5)*depth],[.06,h,depth],C.dark);
    }
  } else if(isPillar(id)) {
    // Reaches the ceiling plane it holds up (DOOR_HEIGHT = two wall blocks).
    const H=DOOR_HEIGHT;
    if(definition.material==='stone') {
      box([0,.07,0],[.56,.14,.56],tier.dark);box([0,.18,0],[.48,.08,.48],tier.light);
      const top=H-.24,rows=5,h=(top-.22)/rows;
      for(let i=0;i<rows;i++)box([0,.22+h*(i+.5),0],[.40-(i%2)*.018,h-.014,.40-(i%2)*.018],i%2?tier.light:tier.base,[0,(i%2?.03:-.02),0]);
      box([0,(top+.22)/2,0],[.35,top-.22,.35],tier.dark);
      box([0,H-.19,0],[.47,.10,.47],tier.base);box([0,H-.07,0],[.56,.14,.56],tier.light);
    } else {
      // A squared post on a heavy foot, strapped with iron and braced at the head.
      box([0,.07,0],[.50,.14,.50],tier.dark);
      box([0,H/2,0],[.29,H-.2,.29],tier.base);
      for(const s of [-1,1]) {
        box([s*.146,H/2,0],[.024,H-.46,.17],tier.light);box([0,H/2,s*.146],[.17,H-.46,.024],tier.light);
        box([s*.190,H-.235,0],[.06,.29,.09],tier.dark,[0,0,-s*.5]);box([0,H-.235,s*.190],[.09,.29,.06],tier.dark,[s*.5,0,0]);
      }
      for(const y of [.32,H-.60])box([0,y,0],[.335,.065,.335],C.iron);
      box([0,H-.06,0],[.56,.12,.56],tier.dark);
    }
  } else if(id==='water') {
    const mesh=new THREE.Mesh(new THREE.PlaneGeometry(.995,.995),new THREE.MeshStandardMaterial({color:0x668f80,
      roughness:.32,metalness:.12,transparent:true,opacity:.92}));mesh.rotation.x=-Math.PI/2;mesh.position.y=.035;root.add(mesh);
  } else if(id==='field-cache') {
    s.boards([0,.28,0],.78,.61,4,C.wood,.48);
    box([0,.55,0],[.80,.10,.65],C.light);
    for(const x of [-.27,.27]) {
      box([x,.55,0],[.045,.13,.68],C.iron);box([x,.28,.32],[.045,.44,.025],C.iron);
    }
    for(let i=0;i<6;i++) {
      box([-.324+i*.13,.285,.31],[.121,.417,.023],i%3?0x965d31:0xb37b46);
      box([0,.606,-.263+i*.105],[.79,.025,.097],i%2?C.light:C.wood);
    }
    for(const x of [-.27,.27]){
      box([x,.603,0],[.052,.05,.68],C.iron);
      box([x,.307,.335],[.052,.562,.026],C.iron);
      for(const y of [.083,.44,.56]) box([x,y,.355],[.022,.022,.018],C.brass);
    }
    box([0,.39,.345],[.15,.19,.035],C.brass);
    box([0,.394,.37],[.025,.074,.016],C.dark);
    s.ring([0,.37,.38],.055,.015,C.brass,[0,0,0]);
    for(const side of [-1,1])s.ring([side*.42,.35,0],.055,.014,C.iron,[0,Math.PI/2,0]);
  } else if(id==='barn'||id==='warehouse') {
    const barn=id==='barn',w=2.92,d=1.90,h=barn?1.62:1.85,center:Point=[cx,0,cz];
    box([cx,h/2,cz],[w,h,d],barn?0x806052:0x8b9583);
    for(let i=0;i<12;i++)box([cx-w/2+(i+.5)*w/12,h/2,cz+d/2+.008],[.012,h,.012],barn?C.dark:0x747d6c);
    for(const side of [-1,1]) {
      box([cx+side*w*.46,h/2,cz+d/2+.026],[.10,h,.08],C.dark);
      box([cx,h*.78,cz+side*d/2],[w,.09,.06],C.dark);
      box([cx,h/2,cz+side*d/2+.03],[.075,h*1.08,.06],C.dark,[0,0,side*.9]);
    }
    for(const side of [-1,1]) {
      box([cx+side*.24,.68,cz+d/2+.06],[.46,1.34,.055],C.dark);
      for(const y of [.38,.99])box([cx+side*.24,y,cz+d/2+.10],[.42,.05,.025],C.iron);
      s.ring([cx+side*.09,.68,cz+d/2+.175],.034,.012,C.brass,[0,0,0]);
    }
    // Framed front bays, shuttered side windows and the loft truss.
    const front=cz+d/2;
    for(const side of [-1,1]) {
      const px=cx+side*.965;
      for(const x of [cx+side*.54,cx+side*1.38]){
        box([x,h/2,front+.068],[.098,h,.13],0x52331e);
        box([x,.17,front+.07],[.15,.26,.155],C.stone);
        for(const y of [.34,h-.17])box([x,y,front+.07],[.123,.072,.16],C.iron);
      }
      for(let i=0;i<5;i++)box([cx+side*(.055+i*.09),.69,front+.096],[.083,1.28,.035],barn?(i%2?0x794024:0x915637):(i%2?0x264958:0x335460));
      for(const y of [.25,1.09]){
        box([cx+side*.265,y,front+.13],[.409,.065,.035],C.iron);
        for(const x of [.13,.39])box([cx+side*x,y,front+.155],[.029,.03,.018],C.brass);
      }
      if(barn)box([cx+side*.25,.68,front+.125],[.053,.86,.04],C.light,[0,0,side*.44]);
      else {
        for(const y of [.47,.86])box([cx+side*.258,y,front+.132],[.4,.038,.04],C.brass);
        box([px,1.603,front+.113],[.681,.324,.053],0x244753);
        for(const j of [-1,0,1])box([px+j*.115,1.603,front+.153],[.054,.163,.027],C.brass,[0,0,-.28]);
      }
      for(const edge of [-1,1]) {
        box([cx+side*1.44,h/2,cz+edge*.84],[.10,h,.10],C.dark);
        box([cx+side*1.45,h*.55,cz+edge*.43],[.08,h*.77,.09],C.dark,[edge*.7,0,0]);
      }
      box([px,.99,front+.094],[.59,.69,.058],0x392519);
      for(const j of [-1,1]) {
        box([px,.99+j*.34,front+.14],[.71,.078,.17],C.light);
        box([px+j*.287,.99,front+.133],[.062,.68,.067],C.dark);
      }
      for(const j of [-1,0,1])box([px+j*.169,.99,front+.13],[.024,.62,.045],C.dark);
      box([px,.98,front+.14],[.56,.027,.04],C.dark);
      box([cx+side*w*.246,h+.30,front+.067],[w*.548,.091,.119],C.dark,[0,0,-side*.418]);
      for(const j of [-1,1])box([px+j*.087,1,front+.13],[.018,.61,.07],C.brass);
    }
    for(const y of [h-.018,1.426])box([cx,y,front+.08],[w,.105,.15],C.dark);
    box([cx,h+.32,front+.064],[.088,.58,.118],C.dark);
    for(let i=0;i<10;i++)box([cx-1.30+i*.289,.109,front+.04],[.278,.194,.132],i%3?0x84816d:0xaba088);
    for(const y of [1.353,1.587])box([cx,y,front+.21],[.213,.045,.205],C.iron);
    for(const x of [-.071,.071])box([cx+x,1.47,front+.281],[.015,.225,.015],C.iron);
    const panes=new CraftGeometry();
    panes.box([cx,1.47,front+.207],[.148,.214,.137],0xffc464);
    for(const side of [-1,1])panes.box([cx+side*.965,.99,front+.124],[.525,.59,.006],0xffad4a);
    const glazing=panes.finish(root,'hearth.windows')[0]!;
    const glass=glazing.material as THREE.MeshStandardMaterial;
    glass.emissive.setHex(0xff8c23);glass.emissiveIntensity=.62;
    roof(s,center,w+.04,d+.04,h,barn?0x657e6c:0x607473);
    box([cx,.06,cz],[w,.12,d],C.stone);
    if(barn) {
      s.ring([cx,h+.25,cz+d/2+.03],.18,.035,C.brass,[0,0,0]);
      box([cx,2.47,cz],[.50,.25,.38],C.dark);roof(s,[cx,0,cz],.65,.53,2.60,0x8a9374);
    } else {
      for(const side of [-1,1]) {
        box([cx+side*.364,h+.157,front+.121],[.862,.064,.058],C.dark,[0,0,side*.32]);
        box([cx+side*.47,.681,front+.143],[.045,1.32,.064],C.iron);
      }
      box([cx,h+.23,front+.144],[.31,.31,.102],C.brass,[0,0,.785]);
      box([cx,h+.23,front+.199],[.206,.206,.026],0x204854,[0,0,.785]);
    }
  } else if(id==='workbench'||id==='farm-counter'||id==='war-table') {
    s.boards([cx,.82,0],1.86,.76,5);for(const x of [-.27,1.27])for(const z of [-.28,.28])box([x,.40,z],[.11,.80,.11],C.dark);
    s.boards([cx,.23,0],1.72,.68,3,C.dark,.07);
    if(id==='workbench') {
      for(const x of [-.27,1.27]) {
        box([x,1.12,-.328],[.073,.66,.073],C.dark);
        box([x,.67,.285],[.135,.085,.135],C.iron);
        box([x,.445,0],[.075,.077,.79],C.wood);
      }
      for(const y of [1.12,1.32])box([.5,y,-.33],[1.64,.15,.06],0x90592d);
      for(let i=0;i<5;i++){
        const x=.165+.142*i;
        box([x,1.187,-.266],[.026,.282,.031],C.iron);
        box([x,1.319,-.266],[.055,.132,.06],i%2?C.light:0x8e4327);
        box([x,1.019,-.266],[i%2?.064:.03,.071,.024],0xa8b7ac);
      }
      for(let i=0;i<3;i++)box([.245,.316+i*.069,.04],[.89-i*.085,.062,.28],i%2?C.light:C.wood);
      s.mug([.898,.874,-.08],0x8a5036);
      box([-.03,.94,0],[.45,.12,.36],C.stone);box([-.03,1.04,0],[.54,.10,.29],C.iron);
      box([1.10,.97,0],[.10,.25,.20],C.iron);s.tube([[1.1,.96,.1],[1.1,.96,.33]],.025,C.brass,true);
      box([.53,.91,-.1],[.035,.04,.38],C.wood);box([.53,.95,.08],[.24,.08,.10],C.iron);
    } else if(id==='farm-counter') {
      for(let i=0;i<7;i++)s.sphere([-.22+i*.24,.96,0],[.12,.12,.11],i%2?0xb5b576:0xba7954);
      box([cx,.62,.36],[1.75,.28,.035],C.light);
      for(const x of [-.33,1.33])box([x,1.10,-.25],[.05,.58,.05],C.dark);
      box([cx,1.40,-.25],[1.7,.05,.05],C.dark);
    } else {
      box([cx,.885,0],[1.64,.018,.62],C.cream);
      for(let i=0;i<8;i++)s.tube([[-.19+i*.20,.898,-.24],[.02+i*.15,.898,.0],[-.1+i*.21,.898,.22]],.008,0x869476);
      for(const [x,z,color] of [[.02,-.14,0xb77e69],[.86,.16,0xb77e69],[.5,-.02,0x709c87]] as const) {
        s.add(new THREE.CylinderGeometry(.035,.055,.12,6),color,[x,.96,z]);s.sphere([x,1.035,z],[.045,.045,.045],color);
      }
    }
  } else if(id==='small-pen') {
    for(const side of [-1,1])for(const horizontal of [false,true]) {
      const fixed=.5+side*.91;
      for(const y of [.32,.65])box(horizontal?[.5,y,fixed]:[fixed,y,.5],horizontal?[1.84,.10,.08]:[.08,.10,1.84],C.wood);
      for(const end of [-.4,1.4])box(horizontal?[end,.43,fixed]:[fixed,.43,end],[.12,.86,.12],C.dark);
    }
    for(let i=0;i<20;i++)box([.5+Math.sin(i*2.4)*.65,.025,.5+Math.cos(i*3.1)*.65],[.015,.012,.34],0xb7a97b,[0,i*1.7,0]);
    box([1.12,.19,1.04],[.50,.28,.35],C.wood);box([1.12,.34,1.04],[.42,.012,.27],0x91a69a);
    if(active)signal(new THREE.SphereGeometry(.055,6,4),[1.12,.43,1.04],0xd1bd80);
  } else if(id==='stone-yard') {
    for(const z of [-.40,1.40])box([.5,.10,z],[1.90,.16,.10],C.wood);
    for(const x of [-.40,1.40])box([x,.10,.5],[.10,.16,1.90],C.wood);
    for(let i=0;i<7;i++)s.add(new THREE.DodecahedronGeometry(.22+i%2*.05),i%2?0x9ca38e:0x778575,
      [i%3*.47,.24+Math.floor(i/3)*.23,.12+i%2*.48],[1,.8,1],[i*.4,i*.7,0]);
    box([1.04,.45,1.1],[.55,.08,.40],C.wood);box([1.04,.36,1.1],[.08,.67,.08],C.dark);
    box([1.04,.56,1.10],[.08,.12,.40],C.iron);
  } else if(id==='cart-dock') {
    s.boards([.5,.47,.5],1.72,1.19,5);for(const x of [-.28,1.28])for(const z of [.09,.91]) {
      s.add(new THREE.CylinderGeometry(.30,.30,.10,12),C.dark,[x,.30,z],[1,1,1],[0,0,Math.PI/2]);
      s.ring([x+(x<0?-.06:.06),.30,z],.265,.025,C.iron,[0,Math.PI/2,0]);
      for(let spoke=0;spoke<4;spoke++)box([x,.30,z],[.12,.48,.03],C.light,[spoke*Math.PI/4,0,0]);
    }
    for(const side of [-1,1])for(const y of [.66,.90])box([.5,y,.5+side*.58],[1.72,.08,.05],C.wood);
    for(const x of [-.15,1.15])box([x,.46,-.27],[.07,.07,.66],C.dark);
    box([.50,.68,.5],[.55,.39,.50],0x9b8864);
  } else if(id==='furnace') {
    s.add(new THREE.CylinderGeometry(.62,.78,1.15,12),0x7e8878,[.5,.62,0]);
    // Running bond around a tapered firebox. Reserve the front for the grate.
    for(let row=0;row<6;row++)for(let i=0;i<14;i++) {
      const a=(i+(row%2)*.5)*Math.PI/7,y=.137+.187*row,r=.765-.026*row;
      if(row>0 && row<5 && Math.cos(a)>.837)continue;
      box([.5+Math.sin(a)*r,y,Math.cos(a)*r],[r*.424,.17,.086],
        [0x985438,0xb6764e,0x754234,0x874f39][(row*3+i*7)%4]!,[0,a,0]);
    }
    for(const y of [1.51,1.92,2.036])s.add(new THREE.CylinderGeometry(.198,.2,.059,12),C.iron,[.5,y,0]);
    s.add(new THREE.CylinderGeometry(.146,.146,.012,12),0x1a1412,[.5,2.074,0]);
    for(let j=0;j<9;j++){
      const a=(j-4)*.354;
      box([.5+Math.sin(a)*.365,.647+Math.cos(a)*.328,.68],[.121,.146,.162],j%3?C.stone:0xa59775,[0,0,-a]);
    }
    for(const x of [.15,.85])for(const y of [.36,.54,.72])box([x,y,.696],[.138,.167,.134],C.stone);
    for(const y of [.23,.98])s.ring([.5,y,0],y>.5?.63:.74,.04,C.iron);
    s.add(new THREE.CylinderGeometry(.27,.40,.32,8),C.iron,[.5,1.33,0]);
    s.add(new THREE.CylinderGeometry(.14,.19,.58,8),C.dark,[.5,1.76,0]);
    box([.5,.58,.69],[.57,.54,.06],0x1d130f);
    for(let i=0;i<5;i++)box([.29+i*.105,.58,.764],[.025,.47,.035],C.iron);
    if(active){
      signal(new THREE.BoxGeometry(.51,.438,.019),[.5,.56,.742],0xff5211,1.25);
      const coals=new CraftGeometry();
      for(let i=0;i<11;i++)coals.add(new THREE.IcosahedronGeometry(.046),i%2?0xffbe37:0xff6522,
        [.254+i*.049,.341+.036*Math.sin(i*4),.756],[1,.82,1],[i,.4,0]);
      const bed=coals.finish(root,'furnace.coals')[0]!;
      (bed.material as THREE.MeshStandardMaterial).emissive.setHex(0xff6508);
    }
    else box([.5,.58,.742],[.48,.36,.015],0x655647);
    box([.5,.26,.80],[.74,.10,.29],C.stone);s.ring([.5,1.0,.57],.06,.015,C.brass,[0,0,0]);
  } else if(id==='garden-bed'||id==='woodlot-planter') {
    const depth=id==='garden-bed'?.89:1.88,centerZ=id==='garden-bed'?0:.5;
    box([.5,.025,centerZ],[1.88,.06,depth],C.soil);
    for(const z of [centerZ-depth/2,centerZ+depth/2])box([.5,.10,z],[1.94,.20,.075],C.wood);
    for(const x of [-.43,1.43])box([x,.10,centerZ],[.075,.20,depth],C.wood);
    for(const x of [-.42,1.42])for(const z of [centerZ-depth/2,centerZ+depth/2])box([x,.14,z],[.10,.30,.10],C.dark);
    for(let i=0;i<6;i++)box([-.25+i*.30,.061,centerZ],[.06,.025,depth*.83],0x5c533c);
  } else if(id==='bed') {
    for(const x of [-.33,1.23])for(const z of [-.33,.33])box([x,.24,z],[.10,.47,.10],C.dark);
    box([.45,.26,0],[1.78,.12,.80],C.wood);s.sphere([.45,.36,0],[.86,.14,.37],0xc3b58c);
    box([1.14,.43,0],[.12,.71,.80],C.wood);box([-.29,.36,0],[.10,.52,.78],C.wood);
    s.sphere([.99,.53,0],[.18,.075,.28],C.cream);
    box([.21,.493,0],[1.12,.025,.74],C.teal);
    for(const x of [-.21,-.11])box([x,.51,0],[.025,.012,.74],C.cream);
    for(let i=0;i<10;i++)box([-.36,.48,-.33+i*.073],[.10,.025,.015],C.cream);
  } else if(id==='air-purifier'||id==='logistics-hub') {
    const hub=id==='logistics-hub',x=hub?.5:0,z=hub?.5:0;
    s.add(new THREE.CylinderGeometry(hub?.67:.34,hub?.81:.42,.18,8),C.stone,[x,.10,z]);
    s.add(new THREE.CylinderGeometry(.20,.28,hub?1.30:.82,8),C.dark,[x,hub?.83:.60,z]);
    for(let i=0;i<5;i++)s.ring([x,.32+i*.14,z],.29,.035,C.brass);
    signal(new THREE.OctahedronGeometry(hub?.25:.18),[x,hub?1.58:1.17,z],0x8fbca5,hub?.65:.35);
    for(const side of [-1,1])s.tube([[x+side*.31,.70,z],[x+side*.40,1.1,z],[x+side*.18,hub?1.72:1.28,z]],.026,C.brass,true);
    if(hub)for(const side of [-1,1])for(const end of [-1,1]) {
      box([x+side*.67,.32,z+end*.67],[.15,.43,.15],C.wood);s.sphere([x+side*.67,.56,z+end*.67],[.08,.08,.08],0x94b6a0);
    }
  } else if(id==='practice-dummy') {
    // A straw-wrapped post on a stone foot, with a crossbar for arms and a sack head.
    box([0,.06,0],[.62,.12,.62],0x899486);
    s.add(new THREE.CylinderGeometry(.07,.09,1.70,8),C.wood,[0,.92,0]);
    s.add(new THREE.CylinderGeometry(.23,.20,.78,10),0xc9b273,[0,1.06,0]);
    for(let i=0;i<4;i++)s.ring([0,.74+i*.2,0],.235,.018,i%2?0x8b5a3c:C.cream);
    box([0,1.34,0],[.92,.08,.08],C.wood);
    s.sphere([0,1.66,0],[.2,.21,.19],0xd8c79a);
    box([0,1.68,.18],[.16,.03,.02],0x5a4632);
  } else if(id==='turret') {
    s.boards([0,.14,0],.82,.82,4,C.wood,.20);
    s.add(new THREE.CylinderGeometry(.27,.35,.24,10),C.stone,[0,.35,0]);
    box([0,.57,0],[.36,.25,.37],C.dark);box([.15,.75,0],[.68,.09,.18],C.iron);
    s.tube([[.45,.74,-.35],[.27,.78,0],[.45,.74,.35]],.035,C.wood);
    s.tube([[.45,.74,-.35],[.04,.76,0],[.45,.74,.35]],.008,C.cream);
    box([.44,.80,0],[.58,.018,.025],C.light);
    s.add(new THREE.ConeGeometry(.035,.12,4),C.iron,[.77,.80,0],[1,1,1],[0,0,-Math.PI/2]);
    box([-.10,.79,0],[.16,.06,.17],active?0x8fb79b:0xa07a66);
  }
  s.finish(root,`construction.${id}`);return root;
}

function roof(s:CraftGeometry,center:Point,width:number,depth:number,base:number,color:number):void {
  const rise=Math.min(.65,width*.42),w=width/2,d=depth/2;
  const vertices=[-w,base,-d,w,base,-d,0,base+rise,-d,-w,base,d,w,base,d,0,base+rise,d];
  const indices=[0,2,1,3,4,5,0,3,5,0,5,2,2,5,4,2,4,1];
  s.add(surface(vertices,new Array(12).fill(0),indices),color,center);
  const rows=width>1?7:3, cols=width>1?8:3;
  for(let row=0;row<rows;row++)for(const side of [-1,1]) {
    const t=(row+.5)/rows,x=side*w*t,y=base+rise*(1-t)+.024;
    for(let col=0;col<=cols;col++){
      const start=Math.max(0,col-(row%2)*.5), end=Math.min(cols,col+1-(row%2)*.5);
      if(end<=start)continue;
      s.box([center[0]+x,y,center[2]-d+(start+end)*depth/(2*cols)],
        [Math.hypot(w,rise)/rows+.036,.052,depth*(end-start)/cols-.009],
        [color,0x486261,0x384f52,0x607773][(col*7+row*3)%4]!,[0,0,-side*(Math.atan2(rise,w)+.095)]);
    }
  }
  s.box([center[0],base+rise+.035,center[2]],[.13,.09,depth+.04],C.dark);
}

/** Original leaves retain the old hinge and clearance, including two-tile gates. */
export function createConstructionLeaf(material:BuildingMaterialId,gate:boolean):THREE.Group {
  const root=new THREE.Group(),s=new CraftGeometry(),tier=TIERS[material];
  const width=gate?1:.71,height=gate?.86:DOOR_HEIGHT-.18;
  if(gate)for(const x of [.006,width-.006])s.box([x,height/2+.02,0],[.012,height,.075],tier.dark);
  for(let i=0;i<(gate?6:5);i++) {
    const count=gate?6:5,x=(i+.5)*width/count;
    s.box([x,height/2+.02,0],[width/count-.012,height,.075],i%3?tier.base:tier.light);
  }
  for(const y of [height*.24,height*.78])s.box([width/2,y+.02,0],[width-.035,.07,.11],tier.dark);
  const braceHeight=gate?height:height*.8;
  const braceLength=gate?height*1.10:Math.hypot(width*.75,braceHeight);
  s.box([width/2,height/2,0],[.06,braceLength,.095],tier.dark,[0,0,-Math.atan2(width*.75,braceHeight)]);
  for(const side of [-1,1])for(const y of [height*.24,height*.78])for(const x of [.07,width-.07])
    s.sphere([x,y+.02,side*.067],[.018,.018,.008],C.brass);
  for(const side of [-1,1])for(const y of [height*.24,height*.78]){
    s.box([width*.245,y+.02,side*.058],[width*.45,.063,.012],C.iron);
    s.box([.036,y+.02,side*.057],[.044,.151,.029],C.brass);
    s.box([width*.46,y+.02,side*.062],[.052,.052,.012],C.iron,[0,0,.785]);
  }
  if(!gate)s.ring([width-.09,height/2+.02,.065],.043,.012,C.brass,[0,0,0]);
  // Keep gate panels as one surface each, matching their long-standing hinge contract.
  const parts=s.finish(root,gate?'gate':'door.leaf');
  if(gate)for(const mesh of parts)mesh.name='gate';
  // Hardware stays shallow enough to retain the original >1.9-tile open gap.
  if(gate)root.scale.z=.60;
  root.name=gate?'construction.gate-leaf':'construction.door-leaf';return root;
}
