import * as THREE from 'three';
import type { TownBuildingDefinition } from '../content/townBuildings';
import { townBuildingShell } from '../content/interiors';
import { elarisEntranceFrame } from './elarisTownArt';
import { dressFrame, type FramePanel } from './timberFrame';
import { Sculpt, surface, type Point } from './characterSculpt';
import { townArt } from './townFinishes';

const WOOD=0x675039, DARK=0x3b3b30, STONE=0x92977f, BRASS=0xc4ac70, LINEN=0xd8cfaa;
const box=(s:Sculpt,at:Point,size:Point,color:number,rotation:Point=[0,0,0]):void=>{
  s.add(new THREE.BoxGeometry(...size),color,at,[1,1,1],rotation);
};

function awning(s:Sculpt,width:number,depth:number,height:number,a:number,b:number,x=0,scalloped=false):void {
  for(let panel=0;panel<8;panel++) {
    const vertices:number[]=[],uv:number[]=[],indices:number[]=[];
    for(let row=0;row<=4;row++)for(let side=0;side<2;side++) {
      const t=row/4;
      vertices.push(x-width/2+(panel+side)*width/8,height-t*.23+Math.sin(t*Math.PI)*.07,-.10+t*depth);
      uv.push(side,t);
      if(row<4&&side===0){const k=row*2;indices.push(k,k+2,k+1,k+1,k+2,k+3);}
    }
    s.add(surface(vertices,uv,indices),panel%2?a:b);
    const mid=x-width/2+(panel+.5)*width/8;
    if (!scalloped) box(s,[mid,height-.28,depth-.1],[width/8-.012,.13,.035],panel%2?a:b);
    else {
      const hem:number[]=[], tex:number[]=[], faces:number[]=[];
      for (let j=0;j<=8;j++) {
        const t=j/8, xx=mid+(t-.5)*width/8;
        const drop=.085+.112*Math.sin(t*Math.PI);
        hem.push(xx,height-.23,depth-.10,xx,height-.23-drop,depth-.086+.023*Math.sin(2*t*Math.PI));
        tex.push(t,1,t,0);
        const k=2*j;
        if(j<8) faces.push(k,k+1,k+2,k+2,k+1,k+3);
      }
      s.add(surface(hem,tex,faces),panel%2?a:b);
    }
  }
}

function rosette(s:Sculpt,x:number,y:number,z:number,radius:number,color:number):void {
  s.add(new THREE.TorusGeometry(radius,.055,5,24),BRASS,[x,y,z]);
  for(let petal=0;petal<8;petal++) {
    const angle=petal*Math.PI/4;
    s.leaf([x+Math.cos(angle)*.07,y+Math.sin(angle)*.07,z],
      [x+Math.cos(angle)*radius*.86,y+Math.sin(angle)*radius*.86,z],radius*.14,color,.015);
  }
  s.ellipsoid([x,y,z+.018],[radius*.18,radius*.18,.035],LINEN);
}

/** All ground-level trim stays against the existing shell; the doorway and
 * saved building footprint remain the gameplay authority. Roof work is merged
 * into at most six surfaces per service, including remote settlement copies. */
export function buildSettlementCraft(parent:THREE.Group,building:TownBuildingDefinition,ruined:boolean, panels?: readonly FramePanel[]):THREE.Material[] {
  const root=new THREE.Group();root.name=`settlement-craft.${building.id}`;
  root.userData.performanceDetail = true; root.userData.performanceBatch = true;
  parent.add(root);
  if(ruined){root.userData.ruined=true;return [];}
  const shell=townBuildingShell(building),width=shell.right-shell.left,depth=shell.bottom-shell.top;
  const frame=elarisEntranceFrame(building),front=new THREE.Group();
  // A door may be off-centre. Centre gable ornaments on the shell instead.
  const fitted = panels && building.areaKey === '0,0';
  const centre = fitted ? -frame.x * Math.cos(frame.rotation) + frame.z * Math.sin(frame.rotation) : 0;
  front.userData.performanceBatch = true;
  front.position.set(frame.x,0,frame.z);front.rotation.y=frame.rotation;root.add(front);
  const masonry=new Sculpt('compact'),timber=new Sculpt('compact'),detail=new Sculpt('compact');
  const roofStone=new Sculpt('compact'),roofWood=new Sculpt('compact'),roofDetail=new Sculpt('compact');
  let hasStone=false,hasWood=false,hasDetail=false,hasRoofStone=false,hasRoofWood=false,hasRoofDetail=false;
  switch(building.id) {
    case 'church': {
      for(const side of [-1,1]) {
        for(let course=0;course<6;course++)box(masonry,[side*2.12,.19+course*.32,-.12],
          [.48-course*.025,.30,.54-course*.025],course%2?0x858e7d:0xaaa995);
        box(masonry,[side*2.12,2.16,-.12],[.61,.18,.57],STONE);
      }
      masonry.tube([[-1.02,.05,.10],[-1.02,1.75,.10],[-.78,2.25,.10],[0,2.55,.10],[.78,2.25,.10],[1.02,1.75,.10],[1.02,.05,.10]],
        [.09,.09,.09,.11,.09,.09,.09],0xb7b79d,18,6);
      const roseY = fitted ? 3.51 : 3.24;
      detail.add(new THREE.CircleGeometry(.46,24),0x456d6c,[centre,roseY,.44]);
      rosette(detail,centre,roseY,.47,.47,0x9dbca3);
      for(const side of [-1,1]) {
        box(roofStone,[side*.69,5.37,.20],[.16,1.4,.18],STONE);
        roofStone.tube([[side*.69,5.85,.20],[side*.52,6.19,.20],[0,6.32,.20]], [.07,.07,.07],STONE,8,5);
      }
      roofDetail.add(new THREE.TorusGeometry(.23,.055,5,16),BRASS,[0,5.65,.20]);
      roofDetail.add(new THREE.CylinderGeometry(.14,.25,.34,12),BRASS,[0,5.43,.20]);
      roofDetail.ellipsoid([0,5.17,.20],[.055,.055,.055],0x6a6447);
      hasStone=hasDetail=hasRoofStone=hasRoofDetail=true;break;
    }
    case 'tavern': {
      awning(detail,5.5,1.03,2.39,0x53695a,LINEN,0,!!fitted && townArt);
      for(const side of [-1,1]) {
        timber.tube([[side*2.62,1.55,-.09],[side*2.62,2.05,.18],[side*2.62,2.32,.78]], [.085,.085,.06],WOOD,7,5);
        box(timber,[side*2.62,2.33,.42],[.11,.1,1.05],DARK);
      }
      if (!fitted) for(const side of [-1,1])box(timber,[side*.62,3.17,.46],[.10,1.50,.09],WOOD,[0,0,side*-.73]);
      rosette(detail,centre,fitted ? 3.64 : 3.37,.51,.22,0xb8a570);
      for(let row=0;row<4;row++)box(roofStone,[width*.27,4.6+row*.25,-depth*.2],[.92,.23,.90],row%2?0x72796c:0x979781);
      box(roofStone,[width*.27,5.52,-depth*.2],[1.12,.15,1.10],STONE);
      hasWood=hasDetail=hasRoofStone=true;break;
    }
    case 'market': {
      awning(detail,1.7,.95,2.24,0x697f5b,LINEN,-2.15,!!fitted && townArt);
      awning(detail,1.7,.95,2.24,0x9b6553,LINEN,2.15,!!fitted && townArt);
      for(const side of [-1,1]) {
        box(timber,[side*2.15,2.23,.33],[1.87,.1,.11],WOOD);
        for(const x of [-.63,.63])timber.tube([[side*2.15+x,1.66,-.08],[side*2.15+x,2.14,.73]], [.07,.05],WOOD,4,5);
      }
      // A long slatted roof lantern gives the exchange its own skyline.
      box(roofWood,[0,4.05,0],[3.7,.42,.68],DARK);
      for(let i=0;i<10;i++)for(const side of [-1,1])box(roofWood,[-1.58+i*.35,4.08,side*.36],[.11,.36,.055],LINEN);
      box(roofWood,[0,4.35,0],[4.0,.15,.94],0x7e8058);
      roofDetail.tube([[0,4.4,0],[0,5.4,0]], [.035,.025],BRASS,4,5);
      roofDetail.add(new THREE.TorusGeometry(.22,.035,4,16),BRASS,[0,5.18,0]);
      hasWood=hasDetail=hasRoofWood=hasRoofDetail=true;break;
    }
    case 'armoury': {
      for(const side of [-1,1]) {
        box(masonry,[side*2.2,.45,-.13],[.55,.9,.48],0x7d8982);
        box(masonry,[side*2.2,.96,-.13],[.67,.14,.55],STONE);
        const x=side*width*.30,z=-depth*.23;
        roofStone.add(new THREE.CylinderGeometry(.47,.53,1.65,10),0x78867f,[x,3.35,z]);
        roofStone.add(new THREE.CylinderGeometry(.64,.49,.25,10),STONE,[x,4.24,z]);
        for(let merlon=0;merlon<6;merlon++) {
          const a=merlon*Math.PI/3;
          box(roofStone,[x+Math.cos(a)*.49,4.5,z+Math.sin(a)*.49],[.25,.35,.22],STONE,[0,-a,0]);
        }
        roofDetail.tube([[x,4.4,z],[x,5.25,z]], [.026,.018],BRASS,4,5);
        roofDetail.add(new THREE.PlaneGeometry(.45,.57),0x526f75,[x+.23,4.96,z]);
      }
      hasStone=hasRoofStone=hasRoofDetail=true;break;
    }
    case 'farm': {
      // Hooped hayloft window, timber braces and a ventilated ridge cupola.
      detail.add(new THREE.CircleGeometry(.39,20),0x433f2e,[0,2.88,.44]);
      detail.add(new THREE.TorusGeometry(.41,.065,5,20),0xa58e5a,[0,2.88,.47]);
      for(const side of [-1,1])box(timber,[side*.44,2.88,.49],[.075,1.1,.07],WOOD,[0,0,side*.68]);
      box(roofWood,[0,4.0,0],[1.25,.85,1.1],0x67593b);
      for(let i=0;i<5;i++)for(const side of [-1,1])box(roofWood,[-.48+i*.24,4.0,side*.57],[.10,.65,.06],0xb4a775);
      roofWood.add(new THREE.ConeGeometry(1.05,.65,4),0x9d9368,[0,4.72,0],[1,1,1],[0,Math.PI/4,0]);
      roofDetail.tube([[0,5.0,0],[0,5.55,0]], [.025,.02],BRASS,4,5);
      roofDetail.leaf([-.2,5.37,0],[.28,5.45,0],.13,BRASS,.01);
      hasWood=hasDetail=hasRoofWood=hasRoofDetail=true;break;
    }
    case 'magic-shop': {
      for(const side of [-1,1]) {
        box(timber,[side*1.55,1.18,.13],[.40,.75,.20],DARK);
        detail.add(new THREE.OctahedronGeometry(.23),0xa7d4c4,[side*1.55,1.28,.30],[.7,1.3,.5]);
        detail.add(new THREE.TorusGeometry(.27,.025,4,20),BRASS,[side*1.55,1.28,.33]);
      }
      for(const [radius,y] of [[.73,6.64],[.52,7.22]] as const) {
        roofDetail.add(new THREE.TorusGeometry(radius,.035,5,32),BRASS,[0,y,0],[1,1,1],[Math.PI/2,.18,0]);
        for(let i=0;i<6;i++) {
          const angle=i*Math.PI/3;
          roofDetail.add(new THREE.OctahedronGeometry(.10),0x9fcac4,[Math.cos(angle)*radius,y-.16,Math.sin(angle)*radius],[.6,1.5,.6]);
        }
      }
      rosette(detail,centre,fitted ? 3.64 : 2.91,.46,.33,0x9abbb5);
      hasWood=hasDetail=hasRoofDetail=true;break;
    }
    case 'arena': {
      for(const side of [-1,1]) {
        box(timber,[side*1.35,1.45,-.08],[.17,2.9,.18],WOOD);
        box(timber,[side*1.35,2.48,-.08],[.28,.13,.30],BRASS);
        box(detail,[side*2.0,2.25,-.08],[.72,1.18,.035],side<0?0x597d6c:0x946557);
        detail.leaf([side*2.0,1.68,-.04],[side*2.0,2.70,-.04],.12,LINEN,.018);
      }
      box(timber,[0,2.95,-.08],[3.0,.22,.32],DARK);
      rosette(detail,0,2.97,.12,.25,0x9ab494);
      hasWood=hasDetail=true;break;
    }
    default: return [];
  }
  if (panels && building.areaKey === '0,0' && building.id !== 'arena') {
    dressFrame(hasWood ? timber : masonry, panels, width, depth, frame, building.id);
  }
  const materials:THREE.Material[]=[];
  for(const [sculpt,active,parent,name,roughness] of [
    [masonry,hasStone,front,'masonry',.95],[timber,hasWood,front,'joinery',.9],[detail,hasDetail,front,'cloth-and-emblems',.8],
    [roofStone,hasRoofStone,root,'roof-masonry',.95],[roofWood,hasRoofWood,root,'roof-joinery',.9],[roofDetail,hasRoofDetail,root,'roof-metalwork',.55],
  ] as const)if(active) {
    const mesh=sculpt.finish(parent,`${building.id}.${name}`,roughness);
    materials.push(mesh.material as THREE.Material);
  }
  root.userData.craftReady=true;
  return materials;
}
