import * as THREE from 'three';
import { townBuildingShell, DOORWAY_HALF_WIDTH } from '../content/interiors';
import type { TownBuildingDefinition } from '../content/townBuildings';
import { CraftGeometry, CRAFT as C } from './craftGeometry';

/** Keep the borrowed stone/timber maps as quiet wear beneath the furnishings. */
export function finishInteriorFloor(floor:THREE.Mesh,building:TownBuildingDefinition):void {
  const material=floor.material as THREE.MeshStandardMaterial;
  const timber=['tavern','farm','market'].includes(building.id);
  material.color.setHex(timber?0x968268:building.id==='magic-shop'?0x788a83:0x929b8b);
  material.normalScale.setScalar(.16);material.roughness=1;
  const previous=material.onBeforeCompile.bind(material),previousKey=material.customProgramCacheKey();
  material.onBeforeCompile=(shader,renderer)=>{
    previous(shader,renderer);
    shader.fragmentShader=shader.fragmentShader.replace('diffuseColor *= sampledDiffuseColor;',
      'float floorWear=dot(sampledDiffuseColor.rgb,vec3(.2126,.7152,.0722)); diffuseColor.rgb*=.78+floorWear*.22; diffuseColor.a*=sampledDiffuseColor.a;');
  };
  material.customProgramCacheKey=()=>`crafted-floor-v1:${previousKey}`;material.needsUpdate=true;
}

/** Low, wall-bound joinery and floor inlays; never a new obstacle in a saved room. */
export function buildInteriorCraft(parent:THREE.Group,building:TownBuildingDefinition,ruined:boolean):void {
  const root=new THREE.Group();root.name=`interior-craft.${building.id}`;parent.add(root);
  if(ruined)return;
  const shell=townBuildingShell(building),s=new CraftGeometry(),box=s.box.bind(s);
  const {left,right,top,bottom}=shell,w=right-left,d=bottom-top,cx=(left+right)/2,cz=(top+bottom)/2;
  if(shell.kind==='ring') {
    // Insets stay at floor level, around the existing open training lane.
    for(let i=0;i<32;i++) {
      const a=i*Math.PI/16,x=cx+Math.cos(a)*w*.35,z=cz+Math.sin(a)*d*.34;
      box([x,.018,z],[.17,.015,.06],0xbeb48b,[0,-a,0]);
    }
  } else {
    const timber=['tavern','farm','market'].includes(building.id);
    const floorLight=timber?0x8d7c59:building.id==='magic-shop'?0x87978b:0xa4a68e;
    // A quiet narrow border, with the saved doorway left completely open.
    for(const side of ['north','south','west','east'] as const) {
      const horizontal=side==='north'||side==='south',low=horizontal?left:top,high=horizontal?right:bottom;
      const fixed=side==='north'?top+.19:side==='south'?bottom-.19:side==='west'?left+.19:right-.19;
      const pieces=shell.door.side===side?[[low,shell.door.along-DOORWAY_HALF_WIDTH-.04],
        [shell.door.along+DOORWAY_HALF_WIDTH+.04,high]]:[[low,high]];
      for(const [a,b] of pieces) {
        if(b!-a!<.05)continue;
        const center=(a!+b!)/2,length=b!-a!;
        box(horizontal?[center,.18,fixed]:[fixed,.18,center],horizontal?[length,.25,.075]:[.075,.25,length],C.dark);
        box(horizontal?[center,.34,fixed]:[fixed,.34,center],horizontal?[length,.055,.095]:[.095,.055,length],C.light);
        const count=Math.max(1,Math.floor(length/.60));
        for(let i=0;i<count;i++) {
          const along=a!+(i+.5)*length/count;
          box(horizontal?[along,.19,fixed]:[fixed,.19,along],horizontal?[.035,.25,.095]:[.095,.25,.035],C.wood);
        }
        const floorFixed=side==='north'?top+.32:side==='south'?bottom-.32:side==='west'?left+.32:right-.32;
        box(horizontal?[center,.036,floorFixed]:[floorFixed,.036,center],horizontal?[length,.006,.045]:[.045,.006,length],floorLight);
      }
    }
    if(timber) {
      // Long joined floorboards with varied end joints. One merged surface.
      for(let row=0;row<Math.floor((d-.65)/.24);row++) {
        const z=top+.37+row*.24;
        box([cx,.036,z],[w-.65,.005,.008],0x5e5841);
        for(let col=0;col<3;col++) {
          const x=left+.72+col*(w-.9)/3+(row%2)*.42;
          if(x<right-.34)box([x,.036,z+.12],[.008,.005,.23],0x5e5841);
        }
      }
    } else {
      for(let row=0;row<Math.floor(d/.72);row++)for(let col=0;col<Math.floor(w/.8);col++) {
        const x=left+.42+col*.80+(row%2)*.20,z=top+.38+row*.72;
        if(x<right-.3&&z<bottom-.3)box([x,.036,z],[.32,.005,.012],0x67776b);
      }
    }
    if(building.id==='church'||building.id==='magic-shop') {
      const radius=building.id==='church'?.60:.78;
      s.ring([cx,.044,cz],radius,.019,building.id==='church'?C.brass:0x9bb7ad);
      for(let i=0;i<8;i++) {
        const a=i*Math.PI/4;
        box([cx+Math.cos(a)*radius*.70,.044,cz+Math.sin(a)*radius*.70],[.11,.008,.045],floorLight,[0,-a,0]);
      }
    }
    // Hand-forged wall sconces sit within the existing wall clearance.
    for(const x of [left+.22,right-.22]) {
      box([x,.74,top+.20],[.09,.20,.12],C.dark);
      s.add(new THREE.CylinderGeometry(.075,.055,.13,8),C.brass,[x,.89,top+.20],undefined,undefined,true);
      s.sphere([x,.98,top+.20],[.035,.075,.035],0xe3c28a);
    }
  }
  for(const mesh of s.finish(root,`interior.${building.id}`))mesh.castShadow=false;
  root.userData.presentationOnly=true;
}
