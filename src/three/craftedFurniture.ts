import * as THREE from 'three';
import { INTERIOR_PROP_FOOTPRINTS, type InteriorPropPrefab } from '../content/interiors';
import { CraftGeometry, CRAFT as C } from './craftGeometry';
import { Sculpt, surface, type Point } from './characterSculpt';

export interface FurnitureMotion { readonly object:THREE.Object3D; readonly kind:'float'|'rune'|'flame'|'banner'; readonly baseY:number; readonly phase:number }

/** Original furniture, built to the authoritative collider and merged per motion group. */
export function buildCraftedFurniture(root:THREE.Group,prefab:InteriorPropPrefab,colors:{accent:number;glow:number}, hearthLit = true, fixed?: CraftGeometry):FurnitureMotion[] {
  const s=fixed?.placed(root) ?? new CraftGeometry(),motions:FurnitureMotion[]=[],size=INTERIOR_PROP_FOOTPRINTS[prefab];
  const box=s.box.bind(s),iron=(at:Point,dimensions:Point,color=C.iron)=>s.box(at,dimensions,color,[0,0,0],true);
  const animate=(object:THREE.Object3D,kind:FurnitureMotion['kind'],phase=0):void=>{
    motions.push({object,kind,baseY:object.position.y,phase});
  };
  const glow=(at:Point,radius:number,color=colors.glow,kind:'flame'|'float'='flame'):void=>{
    const sculpt=new Sculpt('compact'),group=new THREE.Group();group.position.set(...at);root.add(group);
    sculpt.ellipsoid([0,0,0],[radius*.6,radius,radius*.6],color);
    const mesh=sculpt.finish(group,`${prefab}.warm-core`,.7,color);
    (mesh.material as THREE.MeshStandardMaterial).emissiveIntensity=1.2;mesh.castShadow=false;
    animate(group,kind,at[0]*4);
  };
  switch(prefab) {
    case 'forge':case 'hearth': {
      const width=size!.width,depth=size!.depth;
      // An actual recessed firebox, stone voussoirs and a copper smoke hood.
      box([0,.06,0],[width,.12,depth],C.stone);
      box([0,.39,-depth*.26],[width,.64,depth*.35],0x594b3b);
      for(const side of [-1,1])for(let course=0;course<4;course++)
        box([side*(width/2-.18),.20+course*.25,.12],[.34,.235,depth*.78],course%2?C.stone:0x737c6e);
      box([0,1.14,.12],[width,.23,depth*.80],C.stone);
      for(let i=0;i<7;i++)box([-width*.40+i*width*.133,.17,depth*.25],[.045,.07,depth*.50],C.iron);
      box([0,.25,.06],[width*.68,.06,depth*.53],0x3b3028);
      for(const x of [-.24,.16]) {
        s.add(new THREE.CylinderGeometry(.075,.09,.55,7),C.wood,[x,.28,.02],[1,1,1],[Math.PI/2,.35,0]);
        if (hearthLit) glow([x,.47,.10],.20,0xe9b66e);
      }
      s.add(new THREE.CylinderGeometry(width*.20,width*.42,.62,4).rotateY(Math.PI/4),0x8b7960,[0,1.58,-.09],[1,1,depth/width]);
      box([0,2.03,-.12],[width*.33,.43,depth*.48],C.dark);
      iron([0,1.25,depth*.39],[width,.06,.045],C.brass);
      for(const side of [-1,1])s.ring([side*width*.36,1.02,depth*.45],.055,.018,C.iron,[0,0,0]);
      break;
    }
    case 'anvil': {
      s.add(new THREE.CylinderGeometry(.25,.33,.57,8),C.wood,[0,.34,0]);
      s.ring([0,.16,0],.30,.025,C.iron);s.ring([0,.55,0],.25,.023,C.iron);
      iron([0,.77,0],[.65,.15,.44]);iron([.12,.91,0],[.70,.17,.44],0x929e99);
      s.add(new THREE.ConeGeometry(.20,.45,8),C.iron,[-.38,.94,0],[1,1,1],[0,0,Math.PI/2],true);
      iron([.48,.92,0],[.22,.10,.32]);box([.03,.08,0],[.70,.12,.60],C.stone);
      iron([.22,1.005,.08],[.07,.008,.07],C.dark);break;
    }
    case 'workbench':case 'counter':case 'ledger-desk': {
      const width=size!.width,depth=size!.depth;s.boards([0,.85,0],width,depth,4);s.feet(width*.81,depth*.66,.81);
      s.boards([0,.25,0],width*.90,depth*.80,3,C.dark,.06);
      for(const x of [-width*.28,width*.28]) {
        box([x,.66,depth*.43],[width*.36,.23,.06],C.light);
        iron([x,.68,depth*.475],[.17,.025,.027],C.brass);
      }
      if(prefab==='workbench') {
        box([-.50,.92,0],[.52,.07,.34],C.cream);box([.54,1.02,0],[.10,.20,.22],C.iron);
        box([.50,1.13,0],[.40,.06,.15],C.iron);s.tube([[.55,1.0,.19],[.55,1.0,.33]],.028,C.brass,true);
        box([-.25,.94,.12],[.04,.045,.34],C.wood);iron([-.25,.96,-.05],[.22,.09,.07]);
      } else if(prefab==='ledger-desk') {
        s.book([-.30,.96,0],0x7b5145,.42,.38,.10);
        s.add(new THREE.CylinderGeometry(.045,.055,.08,8),C.iron,[.45,.94,0],undefined,undefined,true);
        s.tube([[.45,.98,0],[.51,1.25,.04]],.01,C.cream);
        box([.25,.92,.10],[.25,.015,.28],C.cream);
      } else { s.mug([-.65,.91,.01]);s.book([.45,.97,0],colors.accent,.26,.35,.11); }
      break;
    }
    case 'tool-rack':case 'armour-rack':case 'bookcase':case 'shelf': {
      for(const x of [-.75,.75])box([x,1.0,0],[.13,2,.40],C.dark);
      box([0,1,-.20],[1.45,1.94,.035],0x5b5340);
      for(const y of [.16,.72,1.28,1.89])s.boards([0,y,0],1.65,.49,2,C.wood,.07);
      for(const x of [-.63,.63])iron([x,1.93,.22],[.13,.045,.025],C.brass);
      if(prefab==='bookcase')for(let row=0;row<3;row++)for(let i=0;i<5;i++) {
        const x=-.58+i*.27,y=.25+row*.57,h=.27+(i%3)*.07;
        box([x,y+h/2,.03],[.15,h,.31],[colors.accent,0x8d6758,0x6f8877][(row+i)%3]!);
        for(const band of [.08,h-.06])iron([x,y+band,.191],[.14,.018,.008],C.brass);
      } else if(prefab==='armour-rack') {
        for(const x of [-.43,.43]) {
          s.add(new THREE.CylinderGeometry(.18,.13,.38,8),0x9ba7a0,[x,1.49,.10],[1,1,.55],undefined,true);
          s.sphere([x,1.77,.10],[.14,.13,.13],C.iron,true);
          iron([x,1.77,.229],[.20,.025,.012],C.dark);
          s.ring([x,1.48,.225],.07,.018,C.brass,[0,0,0]);
        }
      } else if(prefab==='tool-rack')for(let i=0;i<4;i++) {
        const x=-.57+i*.38;box([x,1.25,.12],[.035,.72,.04],C.light);
        iron([x,1.56,.12],i%2?[.27,.08,.10]:[.20,.18,.07]);
        iron([x,1.03,.19],[.10,.04,.045],C.brass);
      } else for(let row=0;row<2;row++)for(let i=0;i<3;i++) {
        const x=-.48+i*.48,y=.83+row*.57;
        s.add(new THREE.CylinderGeometry(.10,.13,.24,10),i%2?C.teal:C.cream,[x,y,.04]);
        s.ring([x,y+.12,.04],.095,.013,C.brass);
      }
      break;
    }
    case 'barrel': {
      // Curved staves, separated by narrow grooves, and three forged hoops.
      for(let i=0;i<12;i++) {
        const angle=i*Math.PI/6;
        const stave=new THREE.CylinderGeometry(.37,.37,.83,12,4,false,angle+.012,Math.PI/6-.024),vertices=stave.getAttribute('position');
        for(let vertex=0;vertex<vertices.count;vertex++) {
          const radius=.90+.12*Math.cos(vertices.getY(vertex)/.415*Math.PI/2);
          vertices.setX(vertex,vertices.getX(vertex)*radius);vertices.setZ(vertex,vertices.getZ(vertex)*radius);
        }
        stave.computeVertexNormals();s.add(stave,i%3?C.wood:C.light,[0,.43,0]);
      }
      for(const y of [.14,.43,.73])s.ring([0,y,0],.38,.025,C.iron);
      s.boards([0,.85,0],.65,.56,4,C.wood,.025);s.ring([0,.85,0],.37,.023,C.iron);break;
    }
    case 'crate':case 'produce-crates': {
      const count=prefab==='crate'?1:3;
      for(let i=0;i<count;i++) {
        const x=(i-(count-1)/2)*.76;
        s.boards([x,.06,0],.71,.63,4,C.dark,.08);
        for(const side of [-1,1])for(let row=0;row<3;row++) {
          box([x,.14+row*.14,side*.31],[.71,.115,.04],row%2?C.light:C.wood);
          box([x+side*.34,.14+row*.14,0],[.04,.115,.63],C.wood);
        }
        if(prefab==='crate')for(const side of [-1,1])box([x,.29,side*.34],[.65,.055,.035],C.light,[0,0,.6]);
        else for(let fruit=0;fruit<6;fruit++)s.sphere([x-.21+(fruit%3)*.21,.48,Math.floor(fruit/3)*.24-.12],
          [.115,.115,.115],i%2?0xaabc74:0xc48259);
      }break;
    }
    case 'feed-sacks': {
      for(let i=0;i<4;i++) {
        const x=-.29+(i%2)*.57,z=Math.floor(i/2)*.18-.10,y=.26+Math.floor(i/2)*.27;
        s.sphere([x,y,z],[.265,.28,.29],i%2?0xad9a72:0xc4b186);
        s.add(new THREE.CylinderGeometry(.075,.10,.12,7),C.cream,[x,y+.28,z]);
        s.ring([x,y+.25,z],.085,.012,C.wood);
        s.tube([[x-.10,y-.05,z+.28],[x-.10,y+.17,z+.23]],.008,C.cream);
      }break;
    }
    case 'animal-pen': {
      for(const side of [-1,1])for(let i=0;i<5;i++) {
        const p=-1.18+i*.59;
        box([p,.48,side*1.21],[.08,.94,.10],C.wood);box([side*1.21,.48,p],[.10,.94,.08],C.wood);
      }
      for(const y of [.33,.69])for(const side of [-1,1]) {
        box([0,y,side*1.20],[2.5,.10,.09],C.light);box([side*1.20,y,0],[.09,.10,2.5],C.light);
      }
      for(let i=0;i<22;i++)box([Math.sin(i*2.4)*.90,.025,Math.cos(i*3.1)*.89],[.015,.012,.30],0xb4a476,[0,i*1.7,0]);
      box([.75,.18,.75],[.60,.23,.32],C.dark);box([.75,.30,.75],[.50,.015,.24],0x95a69a);break;
    }
    case 'market-stall': {
      s.boards([0,.77,0],2.46,.78,4);s.feet(2.18,.58,.73);
      for(const x of [-1.12,1.12])box([x,1.02,-.27],[.08,2.0,.08],C.dark);
      for(let panel=0;panel<8;panel++)box([-1.18+(panel+.5)*2.36/8,2.02,0],[2.36/8-.006,.045,.77],panel%2?C.cream:colors.accent,[.12,0,0]);
      for(let i=0;i<8;i++)s.sphere([-.99+i*.28,.88,.03],[.12,.11,.12],i%2?0xb8bd79:0xbb7d57);
      for(const x of [-.68,.68])box([x,.48,.35],[.90,.39,.045],C.light);break;
    }
    case 'merchant-scale': {
      s.add(new THREE.CylinderGeometry(.25,.35,.10,12),C.dark,[0,.06,0],[1,1,.55]);
      iron([0,.59,0],[.05,1.0,.06],C.brass);iron([0,1.08,0],[1.10,.05,.04],C.brass);
      for(const side of [-1,1]) {
        s.add(new THREE.CylinderGeometry(.24,.12,.06,12),C.brass,[side*.44,.67,0],undefined,undefined,true);
        for(const z of [-.16,.16])s.tube([[side*.44,1.08,0],[side*.44,.69,z]],.008,C.brass,true);
      }s.ring([0,1.15,0],.10,.022,C.brass,[0,0,0]);break;
    }
    case 'pew':case 'spectator-bench': {
      const width=size!.width;s.boards([0,.48,-.03],width,.46,3);s.feet(width*.82,.31,.43);
      for(const y of [.72,.94])box([0,y,.24],[width,.18,.065],C.wood);
      for(const side of [-1,1]) {
        box([side*(width/2-.07),.56,.08],[.10,.98,.39],C.dark);
        s.sphere([side*(width/2-.07),1.03,.09],[.09,.07,.17],C.light);
      }break;
    }
    case 'altar': {
      for(const x of [-.85,.85]) {
        s.add(new THREE.CylinderGeometry(.18,.23,.78,8),C.stone,[x,.44,0]);
        box([x,.10,0],[.48,.16,.65],C.stone);
      }
      box([0,.88,0],[2.35,.18,.85],0xb7b7a1);box([0,.985,0],[.80,.025,.88],colors.accent);
      box([0,.78,.44],[.80,.39,.025],colors.accent);
      s.ring([0,.80,.46],.12,.018,C.brass,[0,0,0]);s.book([.52,1.05,0],C.dark,.35,.33,.10);break;
    }
    case 'candle-stand': {
      s.add(new THREE.CylinderGeometry(.18,.33,.11,12),C.iron,[0,.06,0],undefined,undefined,true);
      s.tube([[0,.1,0],[0,.75,0]],.035,C.brass,true);
      for(const x of [-.45,0,.45]) {
        const y=x===0?1.0:.87;
        s.tube([[0,.55,0],[x,.65,0],[x,y-.12,0]],.025,C.brass,true);
        s.add(new THREE.CylinderGeometry(.12,.10,.045,10),C.brass,[x,y-.10,0],undefined,undefined,true);
        s.add(new THREE.CylinderGeometry(.05,.06,.25,8),C.cream,[x,y+.02,0]);glow([x,y+.19,0],.075,0xf2c985);
      }break;
    }
    case 'stained-window': {
      box([0,1.55,-.03],[1.55,1.43,.06],C.dark);
      for(let row=0;row<4;row++)for(let col=0;col<4;col++) {
        const x=-.55+col*.365,y=1.02+row*.35;
        box([x,y,.012],[.34,.32,.025],(row+col)%3?colors.glow:colors.accent);
      }
      for(const x of [-.77,.77])box([x,1.55,.03],[.10,1.6,.07],C.stone);
      for(const y of [.80,2.30])box([0,y,.03],[1.64,.10,.07],C.stone);
      s.ring([0,1.55,.05],.43,.035,C.brass,[0,0,0]);
      for(const side of [-1,1])s.tube([[side*.31,1.24,.055],[0,1.55,.055],[side*.31,1.86,.055]],.025,C.brass,true);
      // Restrained coloured pool rather than an opaque beam across the aisle.
      const pool=new THREE.Mesh(new THREE.PlaneGeometry(1.35,1.75),new THREE.MeshBasicMaterial({color:colors.glow,
        transparent:true,opacity:.11,depthWrite:false,blending:THREE.AdditiveBlending}));
      pool.rotation.x=-Math.PI/2;pool.position.set(0,.025,1.04);pool.name='interior.stained-light';root.add(pool);break;
    }
    case 'shield-display': {
      s.add(new THREE.CylinderGeometry(.48,.48,.09,12),colors.accent,[0,1.43,0],[1,1.18,1],[Math.PI/2,0,0]);
      s.ring([0,1.43,.06],.45,.035,C.brass,[0,0,0]);
      s.sphere([0,1.43,.10],[.12,.12,.08],C.iron,true);
      for(const side of [-1,1])box([side*.23,1.43,.06],[.04,.74,.025],C.brass,[0,0,side*.5]);break;
    }
    case 'practice-dummy': {
      box([0,.78,0],[.12,1.5,.13],C.wood);box([0,.08,0],[.58,.12,.48],C.dark);
      box([0,1.18,0],[.88,.10,.10],C.wood);
      s.sphere([0,1.17,0],[.27,.33,.16],0xbaaa7d);s.sphere([0,1.62,0],[.18,.18,.17],0xbaaa7d);
      for(const y of [1.06,1.25])s.ring([0,y,0],.23,.018,C.wood);
      for(const x of [-.055,.055])s.tube([[x,1.56,.16],[x,1.67,.16]],.007,C.dark);break;
    }
    case 'rune-circle': {
      const group=new THREE.Group(),rune=new CraftGeometry();root.add(group);
      for(const radius of [.65,1.05,1.40])rune.ring([0,.025,0],radius,.018,colors.glow);
      for(let i=0;i<12;i++) {
        const a=i*Math.PI/6,x=Math.cos(a)*1.23,z=Math.sin(a)*1.23;
        rune.box([x,.025,z],[.10,.025,.19],C.brass,[0,-a,0]);
      }
      for(const mesh of rune.finish(group,'rune-circle')) {
        const m=mesh.material as THREE.MeshStandardMaterial;m.emissive.setHex(colors.glow);m.emissiveIntensity=.35;mesh.castShadow=false;
      }animate(group,'rune');break;
    }
    case 'staff-display': {
      s.boards([0,.30,0],1.58,.70,4,C.dark,.14);s.feet(1.33,.47,.25);
      for(const side of [-1,1])s.tube([[side*.48,.36,0],[side*.40,1.80,0]],.03,C.wood);
      s.tube([[0,.43,.06],[.08,1.45,.06],[0,1.95,.06]],.028,C.wood);
      s.ring([0,1.94,.06],.15,.025,C.brass,[0,0,0]);glow([0,1.94,.06],.11,colors.glow,'float');break;
    }
    case 'floating-books': {
      for(let i=0;i<4;i++) {
        const group=new THREE.Group(),book=new CraftGeometry();root.add(group);
        book.book([0,0,0],i%2?colors.accent:0x8f6c75,.29,.39,.10);book.finish(group,'floating-book');
        group.position.set(-.74+i*.49,1.52+(i%2)*.25,Math.sin(i)*.35);group.rotation.set(.18,i*.8,.12);animate(group,'float',i*1.7);
      }break;
    }
    case 'tavern-table': {
      for(let plank=0;plank<7;plank++) {
        const z=(plank-3)*.285,length=Math.sqrt(1.05**2-z*z)*2;
        box([0,.78,z],[length,.10,.27],plank%2?C.wood:C.light);
      }
      s.add(new THREE.CylinderGeometry(.13,.23,.70,8),C.dark,[0,.38,0]);
      for(const a of [0,Math.PI/2])box([0,.11,0],[1.25,.12,.14],C.wood,[0,a,0]);
      s.mug([-.43,.84,-.18]);s.mug([.42,.84,.25],C.teal);
      s.add(new THREE.CylinderGeometry(.21,.19,.025,12),C.cream,[.02,.86,-.08]);
      s.sphere([.01,.91,-.08],[.15,.07,.11],0xc0a174);break;
    }
    case 'stool': {
      s.add(new THREE.CylinderGeometry(.35,.37,.12,12),C.wood,[0,.56,0]);
      for(let i=0;i<3;i++) {
        const a=i*Math.PI*2/3;
        s.tube([[Math.cos(a)*.20,.50,Math.sin(a)*.20],[Math.cos(a)*.28,.04,Math.sin(a)*.28]],.045,C.dark);
      }s.ring([0,.25,0],.25,.022,C.wood);break;
    }
    case 'notice-board': {
      box([0,1.43,-.14],[1.4,.96,.06],C.dark);
      for(const y of [.94,1.94])box([0,y,-.08],[1.52,.07,.08],C.light);
      for(const x of [-.72,.72])box([x,1.44,-.08],[.07,1.06,.08],C.wood);
      for(let i=0;i<3;i++) {
        const x=-.40+i*.38,y=1.32+(i%2)*.30;box([x,y,-.09],[.33,.38,.018],C.cream,[0,0,(i-1)*.08]);
        for(let row=0;row<4;row++)box([x,y-.10+row*.055,-.077],[.22-(row%2)*.06,.009,.004],0x8f876c);
        s.sphere([x,y+.15,-.07],[.022,.022,.012],C.brass,true);
      }break;
    }
    case 'training-post': {
      s.add(new THREE.CylinderGeometry(.15,.20,1.96,8),C.wood,[0,1.0,0]);
      box([0,.08,0],[.58,.12,.58],C.stone);
      for(let i=0;i<18;i++)s.ring([0,.43+i*.065,0],.17,.019,i%3?C.cream:colors.accent);
      s.sphere([0,2.0,0],[.16,.08,.16],C.light);break;
    }
    case 'banner': {
      s.tube([[0,0,0],[0,2.42,0]],.035,C.wood);iron([0,2.34,0],[1.15,.04,.04],C.brass);
      const cloth=new Sculpt('compact'),group=new THREE.Group();root.add(group);group.position.set(0,1.50,.04);
      const vertices:number[]=[],uv:number[]=[],indices:number[]=[];
      for(let row=0;row<7;row++)for(let col=0;col<5;col++) {
        const x=(col/4-.5)*1.0,y=(row/6-.5)*1.40;
        vertices.push(x,y,Math.sin(col*1.7+row*.2)*.035);uv.push(col/4,row/6);
        if(row<6&&col<4){const k=row*5+col;indices.push(k,k+1,k+5,k+1,k+6,k+5);}
      }
      cloth.add(surface(vertices,uv,indices),(_p,uv)=>uv.x<.07||uv.x>.93||uv.y<.05?C.brass:colors.accent);
      cloth.leaf([0,-.37,.04],[0,.42,.04],.12,C.cream,.015);cloth.finish(group,'banner.woven');animate(group,'banner',2);break;
    }
  }
  if (!fixed) s.finish(root,`furniture.${prefab}`);
  root.userData.visualStyle='woodland-crafted';root.userData.craftedPrefab=prefab;
  return motions;
}
