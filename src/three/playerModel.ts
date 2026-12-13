import * as THREE from 'three';
import { dyeCloak, residentHair } from './characterFinish';
import type { PlayerRigPalette } from './characterRigs';
import { Sculpt, joint, sculptEyes, surface, type Point, type SculptDetail } from './characterSculpt';

/** Original woodland warden, built around the established tool and riding pivots. */
export function buildWarden(palette: PlayerRigPalette, detail:SculptDetail='full') {
  const root=new THREE.Group();root.name='player-rig';root.userData.visualStyle='woodland-sculpt';
  const cloth=palette.cloth??0x397f79,leather=palette.leather??0x664b35;
  const skin=palette.skin??0xd1a27d,boot=palette.boot??0x3c342e,cloakColor=palette.cloak??0x245b55;
  const linen=0xd8cba7,brass=palette.accent??0xd8ac59;
  const resident = palette.resident;
  const torso=joint(root,'torso',[0,.88,0]);
  const coat=new Sculpt(detail);
  coat.loft([[-.30,0,0],[-.29,.28,.20],[-.13,.255,.17],[.02,.21,.155],[.27,.265,.175],
    [.39,.29,.17],[.48,.16,.12],[.51,0,0]],cloth);
  // A shaped leather vest, piped edges and a diagonal baldric.
  coat.loft([[-.04,0,0],[-.035,.225,.165],[.12,.23,.177],[.31,.275,.18],[.38,.255,.17],[.4,0,0]],leather);
  coat.tube([[-.22,.36,.12],[-.12,.20,.188],[.02,.03,.18],[.2,-.12,.16]], [.033,.032,.028,.024],0x3e352b,10);
  for(const side of [-1,1])coat.tube([[side*.14,.38,.165],[side*.16,.23,.19],[side*.12,.04,.17]], [.009,.009,.007],brass,8,5);
  for(const y of [.08,.19,.30])coat.ellipsoid([.035,y,.191],[.016,.016,.012],brass);
  // Broad lapels and folded linen read at gameplay distance; fine embroidery
  // lives on the same joint surface rather than adding individual draws.
  for (const side of [-1, 1]) {
    coat.leaf([side*.21,.35,.18],[side*.07,.05,.207],.075,cloth,.028);
    coat.tube([[side*.20,.34,.201],[side*.13,.19,.226],[side*.08,.06,.218]], [.008,.009,.006],brass,7,4);
  }
  coat.ellipsoid([.13,.24,.205],[.054,.07,.015],0xbba87c);
  coat.leaf([.12,.21,.224],[.15,.28,.224],.018,cloakColor,.003);
  // Folded scarf and its short asymmetric end.
  coat.tube([[-.15,.43,.02],[-.10,.43,.14],[.08,.43,.15],[.16,.45,.03],[.05,.46,-.12],[-.15,.43,.02]],
    [.06,.06,.052,.05,.045,.06],linen,18,8);
  coat.leaf([-.11,.4,.17],[-.19,.13,.215],.062,0xb5ad85,.035);
  if (!resident) {
    // Rolled canvas with tied ends, stitched pocket and a brass clasp.
    coat.loft([[-.105,.148,.066,-.253],[-.06,.187,.094,-.253],[.19,.189,.102,-.253],
      [.252,.153,.075,-.25],[.26,0,0,-.25]],p=>p.y<0?0x58432b:0x805336);
    coat.add(new THREE.CylinderGeometry(.078,.078,.45,10),p=>p.y>.03?0xc3ae77:0x99875e,
      [0,.29,-.30],[1,1,1],[0,0,Math.PI/2]);
    for(const x of [-.14,.14])coat.tube([[x,.34,-.235],[x,.37,-.318],[x,.29,-.38],[x,.073,-.33]],
      [.017,.018,.018,.014],0x493124,8,5);
    coat.add(new THREE.BoxGeometry(.238,.111,.043),0x9d6940,[0,.119,-.352]);
    coat.add(new THREE.BoxGeometry(.038,.13,.021),0x4b3022,[0,.122,-.38]);
    coat.add(new THREE.OctahedronGeometry(.036),brass,[0,.106,-.399],[1,.89,.35]);
  } else if (resident==='mara-smith'||resident==='bram-innkeeper'||resident==='dorran-forgemaster') {
    const apron = resident==='bram-innkeeper' ? 0xd1bd94 : cloth;
    coat.loft([[-.33,.292,.215],[-.16,.27,.207],[-.03,.238,.183]],apron);
    coat.add(new THREE.BoxGeometry(.28,.295,.025),apron,[0,.164,.208]);
    for(const side of [-1,1]) coat.tube([[side*.126,.395,.141],[side*.11,.29,.23],[side*.11,.234,.23]],
      [.022,.019,.015],leather,5,4);
  }
  coat.finish(torso,'warden.tailored-coat');

  const head=joint(root,'head',[0,1.53,0]),face=new Sculpt(detail);
  face.loft([[-.225,0,0],[-.205,.105,.115],[-.14,.18,.165],[-.025,.224,.205],[.12,.218,.194],
    [.22,.15,.14],[.265,0,0]],skin);
  face.ellipsoid([0,-.02,.215],[.030,.052,.042],skin);
  face.ellipsoid([0,-.058,.249],[.035,.024,.024],skin);
  for(const side of [-1,1]) {
    face.ellipsoid([side*.218,-.025,0],[.046,.078,.032],skin,[0,0,side*-.12]);
    face.ellipsoid([side*.235,-.025,.022],[.017,.046,.014],0xb78267);
    face.tube([[side*.04,.09,.19],[side*.075,.103,.197],[side*.115,.087,.177]], [.013,.014,.009],0x604335,5,5);
  }
  face.tube([[-.052,-.125,.172],[0,-.136,.188],[.052,-.125,.172]], [.006,.006,.004],0x895d4d,7,5);
  if (!resident) {
    face.add(new THREE.SphereGeometry(1,detail==='compact'?8:14,detail==='compact'?6:8,0,Math.PI*2,0,Math.PI*.45),0x684835,[0,.06,-.012],[.228,.245,.218]);
    for(const [x,y,z] of [[-.13,.15,.12],[-.055,.18,.172],[.04,.17,.174],[.15,.13,.10]] as Point[]) {
      face.ellipsoid([x,y,z],[.075,.10,.039],0x72503a,[0,0,-x*2]);
    }
  }
  const hood = new Sculpt(detail);
  if (resident) residentHair(resident,hood,brass);
  else {
    // A deep open hood, with a swept tip and an embroidered face opening.
    hood.add(new THREE.SphereGeometry(1,detail==='compact'?8:16,detail==='compact'?6:10,Math.PI,Math.PI,0,Math.PI*.78),cloakColor,
      [0,.028,-.035],[.285,.33,.28]);
    hood.tube([[0,.16,-.21],[-.065,.235,-.31],[-.147,.192,-.38]], [.13,.08,.001],cloakColor,9,10);
    hood.tube([[-.245,-.12,.035],[-.27,.09,.06],[-.19,.27,.075],[0,.35,.065],[.19,.27,.075],[.27,.09,.06],[.245,-.12,.035]],
      [.028,.028,.031,.031,.031,.028,.028],0xb8bd88,24,6);
    for (const side of [-1,1]) {
      hood.tube([[side*.257,.1,-.116],[side*.20,-.025,-.23],[side*.12,-.087,-.27],[0,-.145,-.269]],
        [.011,.010,.009,.008],brass,10,4);
    }
    hood.tube([[0,.32,.038],[0,.34,-.10],[-.055,.30,-.28],[-.147,.192,-.38]], [.009,.009,.009,.005],brass,10,5);
  }
  hood.finish(head,'warden.default-hood');
  face.finish(head,'warden.hood-and-face');
  sculptEyes(head,1,.081,.019,.19,.036,0x6f8659,detail);

  const leftArm=arm(root,'left-arm',-.34,cloth,leather,skin,linen,detail);
  const rightArm=arm(root,'right-arm',.34,cloth,leather,skin,linen,detail);
  const leftLeg=leg(root,'left-leg',-.14,boot,leather,detail),rightLeg=leg(root,'right-leg',.14,boot,leather,detail);
  const belt=new Sculpt(detail);
  if (resident === 'kael-arena-master' || resident === 'tavi-trader') {
    belt.loft([[.78,.257,.202],[.855,.248,.195],[.87,.233,.19]],resident==='tavi-trader'?brass:cloth);
  }
  belt.loft([[.75,0,0],[.755,.255,.19],[.84,.252,.187],[.845,0,0]],0x493b2f);
  belt.ellipsoid([0,.8,.192],[.055,.039,.018],brass);
  belt.ellipsoid([0,.8,.207],[.032,.019,.006],0x493b2f);
  belt.ellipsoid([-.26,.70,.13],[.11,.13,.075],leather,[0,0,-.12]);
  belt.ellipsoid([-.26,.76,.185],[.105,.058,.025],0x947152);
  belt.ellipsoid([-.26,.738,.212],[.015,.015,.007],brass);
  belt.tube([[.25,.79,-.015],[.29,.64,.01],[.27,.51,.06]], [.023,.023,.017],0x393b31,7,6);
  belt.finish(root,'warden.belt-and-satchel');

  const cloak=new Sculpt(detail).add(cloakGeometry(detail),cloakColor).finish(root,'player.cloak',.94);
  dyeCloak(cloak,cloakColor,brass);
  cloak.visible = !resident || ['lyra-apprentice','selene-arcanist','elowen-caretaker','vaela-lector','ondine-contemplative'].includes(resident);
  cloak.position.set(0,.94,-.16);cloak.rotation.x=.12;
  const clasp=new Sculpt(detail);
  clasp.ellipsoid([-.19,.43,.15],[.045,.045,.019],brass);
  if (resident === 'lyra-apprentice' || resident === 'selene-arcanist') {
    clasp.add(new THREE.OctahedronGeometry(.038),0xbae6ef,[-.19,.43,.176],[.72,1.35,.54]);
  } else clasp.leaf([-.21,.40,.172],[-.17,.47,.172],.017,0x678865,.004);
  clasp.finish(torso,'warden.leaf-brooch',.6);
  return {root,torso,head,leftArm,rightArm,leftLeg,rightLeg,cloak};
}

function arm(root: THREE.Group,name:string,x:number,cloth:number,leather:number,skin:number,linen:number,detail:SculptDetail): THREE.Group {
  const group=joint(root,name,[x,1.26,0]),s=new Sculpt(detail);
  s.loft([[-.38,0,0],[-.37,.083,.079],[-.24,.087,.085],[-.10,.113,.108],[.025,.11,.105],[.075,0,0]],cloth);
  s.ellipsoid([Math.sign(x)*.015,-.02,-.015],[.136,.095,.135],p=>p.y<-.23?linen:cloth);
  s.leaf([Math.sign(x)*.07,.05,-.10],[Math.sign(x)*.13,-.19,.12],.13,cloth,.04);
  s.tube([[-.10,-.12,.07],[0,-.14,.135],[.10,-.12,.07]], [.014,.014,.009],linen,7,5);
  s.loft([[-.59,0,0],[-.585,.067,.068],[-.50,.076,.078],[-.37,.086,.085],[-.32,.087,.086],[-.31,0,0]],leather);
  for(const y of [-.48,-.43])s.tube([[-.074,y,.025],[0,y,.082],[.074,y,.025]], [.009,.009,.009],linen,6,5);
  s.ellipsoid([0,-.64,.008],[.075,.086,.065],skin);
  s.ellipsoid([-Math.sign(x)*.065,-.62,.04],[.032,.046,.032],skin,[0,0,Math.sign(x)*-.3]);
  s.ellipsoid([0,-.62,-.025],[.075,.075,.044],0x4c4133);
  s.finish(group,`${name}.tailored-sleeve`);return group;
}

function leg(root:THREE.Group,name:string,x:number,boot:number,leather:number,detail:SculptDetail):THREE.Group {
  const group=joint(root,name,[x,.68,0]),s=new Sculpt(detail);
  s.loft([[-.54,0,0],[-.53,.068,.073],[-.32,.08,.09],[-.13,.11,.115],[.04,.12,.12],[.065,0,0]],0x4e5645);
  s.loft([[-.61,0,0],[-.60,.085,.09,.015],[-.43,.09,.088],[-.30,.103,.095],[-.285,0,0]],leather);
  s.ellipsoid([0,-.605,.075],[.095,.066,.174],boot);
  s.ellipsoid([0,-.645,.076],[.1,.025,.18],0x252d27);
  s.tube([[-.08,-.33,.06],[0,-.33,.097],[.08,-.33,.06]], [.014,.014,.014],0x987451,6,5);
  for(const y of [-.44,-.48])s.tube([[-.04,y,.085],[.04,y-.02,.09]], [.006,.006],0xb4a37a,3,4);
  s.finish(group,`${name}.boot-and-trousers`);return group;
}

/** Folded cloth widens toward a scalloped hem; every vertex stays behind the legs. */
function cloakGeometry(detail:SculptDetail): THREE.BufferGeometry {
  const vertices:number[]=[],uv:number[]=[],indices:number[]=[],rows=detail==='compact'?6:14,columns=detail==='compact'?8:16;
  for(let r=0;r<=rows;r++)for(let c=0;c<=columns;c++) {
    const t = r===rows-1 ? .96 : r/rows;
    const u = c===1 ? -.92 : c===columns-1 ? .92 : c/columns*2-1;
    const width=.16+t*.31;
    vertices.push(u*width,.43-t*.91+(t>.8?Math.cos(u*Math.PI*3)*.018:0),
      -.025-t*.135+Math.cos(u*Math.PI*3)*.043*t);
    uv.push((u+1)*.5,t);
    if (r<rows && c<columns) {
      const k=r*(columns+1)+c, b=k+columns+1;
      if (c<columns/2) indices.push(k,k+1,b+1,k,b+1,b);
      else indices.push(k,k+1,b,k+1,b+1,b);
    }
  }
  return surface(vertices,uv,indices);
}
