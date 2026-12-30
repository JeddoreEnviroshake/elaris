import { sculptLeg } from './playerLegwear';
import type { EquipmentDefinition } from '../content/equipment';
import * as THREE from 'three';
import { dyeCloak, residentHair, styles } from './characterFinish';
import { peopleLook, portraitSteps } from './residentFaces';
import type { PlayerRigPalette } from './characterRigs';
import { Sculpt, joint, sculptEyes, surface, type Point, type SculptDetail } from './characterSculpt';

/** Grow the face binding from the shell's open boundary, including the shared crown. */
function starterHood(detail: SculptDetail): THREE.BufferGeometry {
  const rows = detail === 'compact' ? 6 : 10, cols = detail === 'compact' ? 8 : 16;
  const vertices: number[] = [0,.358,-.035], uv: number[] = [0,0], indices: number[] = [];
  const boundary = [0];
  for (let row = 1; row <= rows; row++) {
    const theta = .78 * Math.PI * row / rows;
    const start = vertices.length / 3;
    for (let col = 0; col <= cols; col++) {
      const phi = Math.PI * col / cols;
      vertices.push(.285*Math.sin(theta)*Math.cos(phi), .028+.33*Math.cos(theta),
        -.035-.28*Math.sin(theta)*Math.sin(phi));
      uv.push(0,0);
      if (!col) continue;
      const k = start + col, above = k - cols - 1;
      if (row === 1) indices.push(0,k-1,k);
      else indices.push(above-1,k-1,above, above,k-1,k);
    }
    boundary.unshift(start+cols);
    boundary.push(start);
  }
  // Cross-section from the outer cloth over the rounded lip to the inner lining.
  const lip = [[.004,-.030],[.017,-.016],[.019,.009],[0,.028],[-.022,.015],[-.025,-.018]] as const;
  const profile = detail === 'compact' ? lip.slice(0,5) : lip;
  for (const [i, index] of boundary.entries()) {
    const theta = .78 * Math.PI * (i-rows) / rows;
    const x = Math.sin(theta), y = Math.cos(theta);
    const front = .074 - .038 * Math.max(0, -y);
    let last = index;
    for (const [step, [radius, z]] of profile.entries()) {
      const k = vertices.length / 3;
      vertices.push((.277+radius)*x, .028+(.32+radius)*y, front+z);
      uv.push(step,0);
      if (i) {
        const previous = step ? last-profile.length : boundary[i-1]!;
        indices.push(previous,k-profile.length,last, last,k-profile.length,k);
      }
      last = k;
    }
  }
  return surface(vertices,uv,indices);
}

/** Original woodland warden, built around the established tool and riding pivots. */
export function* buildWardenSteps(palette: PlayerRigPalette, detail:SculptDetail='full') {
  const root=new THREE.Group();root.name='player-rig';root.userData.visualStyle='woodland-sculpt';
  const cloth=palette.cloth??0x397f79,leather=palette.leather??0x664b35;
  const boot=palette.boot??0x3c342e,cloakColor=palette.cloak??0x245b55;
  const linen=0xd8cba7,brass=palette.accent??0xd8ac59;
  const resident = palette.resident;
  const local = peopleLook && palette.townPortrait;
  const skin=(local && resident && ({'elowen-caretaker':0xd39a77,'bram-innkeeper':0xc68961,
    'lyra-apprentice':0xa87254,'garrick-armourer':0xb47950,'tavi-trader':0x996345} as Record<string,number>)[resident])
    || palette.skin || 0xd1a27d;
  if (local) root.userData.townPortrait=true;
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
    if(local) {
      const v:number[]=[],uv:number[]=[],idx:number[]=[];
      for(let j=0;j<=6;j++)for(let i=0;i<=14;i++){
        const t=j/6,x=i/7-1,k=j*15+i;
        v.push(x*(.181-t*.046),.014+t*.3+.006*x*x,
          .24-.031*x*x+.009*Math.cos(x*14+t)*(.9-.5*t));
        uv.push(i/14,t);
        if(j<6 && i<14)idx.push(k,k+1,k+15,k+1,k+16,k+15);
      }
      coat.add(surface(v,uv,idx),(_p,uv)=>uv.y===1?leather:apron);
      for(const side of [-1,1])coat.ellipsoid([side*.108,.273,.238],[.011,.011,.006],brass);
    } else coat.add(new THREE.BoxGeometry(.28,.295,.025),apron,[0,.164,.208]);
    for(const side of [-1,1]) coat.tube([[side*.126,.395,.141],[side*.11,.29,.23],[side*.11,.234,.23]],
      [.022,.019,.015],leather,5,4);
  }
  if (local) {
    // Pleated shoulder mantle and a bound, weighted edge over the old scarf.
    const wool=resident==='bram-innkeeper'?leather:cloth;
    const fall=(a:number)=>.062*Math.abs(Math.sin(a))**3;
    for (const hem of [false,true]) {
      const v:number[]=[],uv:number[]=[],indices:number[]=[];
      for (let j=0;j<=4;j++)for(let i=0;i<=44;i++) {
        const a=.28+(Math.PI*2-.56)*i/44, t=hem?.92+.08*j/4:j/4;
        const r=.162+t*.258+Math.sin(a*19)*t*.012+(hem?.005:0);
        v.push(r*Math.sin(a),.482-.137*t-fall(a)*t+.012*t*Math.cos(a*17),
          (.134+.111*t+(hem?.007:0)+t*.012*Math.sin(a*19))*Math.cos(a));
        uv.push(i/44,t);
        const k=j*45+i;
        if(j<4 && i<44)indices.push(k,k+45,k+1,k+1,k+45,k+46);
      }
      coat.add(surface(v,uv,indices),hem?brass:wool);
    }
    for (const side of [-1,1]) {
      coat.tube([[side*.189,.38,.142],[side*.155,.26,.201],[side*.091,.105,.212]],
        [.013,.011,.007],leather,9,5);
      for(let i=0;i<12;i++) coat.add(new THREE.BoxGeometry(.004,.011,.003),linen,
        [side*(.18-.0078*i),.35-i*.02,.19+.003*i],[1,1,1],[0,0,-side*.38]);
    }
    coat.loft([[-.29,.285,.205],[-.275,.283,.203]],brass);
    coat.loft([[-.257,.28,.199],[-.246,.278,.198]],leather);
  }
  coat.finish(torso,'warden.tailored-coat');
  yield;

  const head=joint(root,'head',[0,local?1.557:1.53,0]),face=new Sculpt(detail);
  if (local) {
    const hair=new Sculpt(detail), eyes=new Sculpt('compact');
    const [pigment,cut]=resident ? styles[resident] : [0x472e21,cloth===0x54796d?'crop':'bob'] as const;
    yield* portraitSteps(face,eyes,hair,skin,pigment,resident==='elowen-caretaker'?'silver':cut,detail==='compact');
    hair.finish(head,'resident.hair',.73);
    face.finish(head,'resident.skin',.84);
    eyes.finish(joint(head,'expressive-eyes',[0,0,0]),'resident.eyes',.35).castShadow=false;
  } else {
    originalFace(head,face,skin,detail,resident,brass,cloakColor);
  }

  function originalFace(head:THREE.Group,face:Sculpt,skin:number,detail:SculptDetail,resident:PlayerRigPalette['resident'],brass:number,cloakColor:number) {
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
    hood.add(starterHood(detail), (_, uv) => uv.x >= 1 && uv.x <= 4 ? 0xb8bd88 : cloakColor);
    hood.tube([[0,.16,-.21],[-.065,.235,-.31],[-.147,.192,-.38]], [.13,.08,.001],cloakColor,9,10);
    for (const side of [-1,1]) {
      hood.tube([[side*.257,.1,-.116],[side*.20,-.025,-.23],[side*.12,-.087,-.27],[0,-.145,-.269]],
        [.011,.010,.009,.008],brass,10,4);
    }
    hood.tube([[0,.32,.038],[0,.336,-.10],[-.025,.27,-.20],[-.065,.286,-.30],[-.147,.192,-.38]],
      [.009,.009,.009,.009,.005],brass,10,5);
  }
  hood.finish(head,'warden.default-hood');
  face.finish(head,'warden.hood-and-face');
  sculptEyes(head,1,.081,.019,.19,.036,0x6f8659,detail);
  }

  yield;
  const leftArm=arm(root,'left-arm',-.34,cloth,leather,skin,linen,detail,local);
  const rightArm=arm(root,'right-arm',.34,cloth,leather,skin,linen,detail,local);
  yield;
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
  yield;

  const cloak=new Sculpt(detail).add(cloakGeometry(detail),cloakColor).finish(root,'player.cloak',.94);
  cloak.userData.detail = detail;
  dyeCloak(cloak,cloakColor,brass);
  cloak.visible = !resident || ['lyra-apprentice','selene-arcanist','elowen-caretaker','vaela-lector','ondine-contemplative'].includes(resident);
  cloak.position.set(0,.94,-.16);cloak.rotation.x=.12;
  const clasp=new Sculpt(detail);
  clasp.ellipsoid([-.19,.43,.15],[.045,.045,.019],brass);
  if (resident === 'lyra-apprentice' || resident === 'selene-arcanist') {
    clasp.add(new THREE.OctahedronGeometry(.038),0xbae6ef,[-.19,.43,.176],[.72,1.35,.54]);
  } else clasp.leaf([-.21,.40,.172],[-.17,.47,.172],.017,0x678865,.004);
  clasp.finish(torso,'warden.leaf-brooch',.6);
  if (local) {
    root.scale.set(.78,1,.88);
    head.scale.set(1.22,1,1.09);
    for(const limb of [leftArm,rightArm]) {
      limb.position.x*=.92;
      limb.scale.set(.85,1,.86);
    }
  }
  return {root,torso,head,leftArm,rightArm,leftLeg,rightLeg,cloak};
}

function arm(root: THREE.Group,name:string,x:number,cloth:number,leather:number,skin:number,linen:number,detail:SculptDetail,local=false): THREE.Group {
  const group=joint(root,name,[x,1.26,0]),s=new Sculpt(detail);
  s.loft([[-.38,0,0],[-.37,.083,.079],[-.24,.087,.085],[-.10,.113,.108],[.025,.11,.105],[.075,0,0]],cloth);
  if(local) {
    s.loft([[-.184,.12,.115],[-.125,.116,.121],[-.042,.138,.132],[.014,.124,.11],[.057,.071,.07],[.065,0,0]],cloth);
    s.loft([[-.188,.121,.116],[-.167,.122,.119]],linen);
  } else {
    s.ellipsoid([Math.sign(x)*.015,-.02,-.015],[.136,.095,.135],p=>p.y<-.23?linen:cloth);
    s.leaf([Math.sign(x)*.07,.05,-.10],[Math.sign(x)*.13,-.19,.12],.13,cloth,.04);
  }
  s.tube([[-.10,-.12,.07],[0,-.14,.135],[.10,-.12,.07]], [.014,.014,.009],linen,7,5);
  s.loft([[-.59,0,0],[-.585,.067,.068],[-.50,.076,.078],[-.37,.086,.085],[-.32,.087,.086],[-.31,0,0]],leather);
  for(const y of [-.48,-.43])s.tube([[-.074,y,.025],[0,y,.082],[.074,y,.025]], [.009,.009,.009],linen,6,5);
  s.ellipsoid([0,-.64,.008],[.075,.086,.065],skin);
  s.ellipsoid([-Math.sign(x)*.065,-.62,.04],[.032,.046,.032],skin,[0,0,Math.sign(x)*-.3]);
  s.ellipsoid([0,-.62,-.025],[.075,.075,.044],0x4c4133);
  s.finish(group,`${name}.tailored-sleeve`);return group;
}

function leg(root:THREE.Group,name:string,x:number,boot:number,leather:number,detail:SculptDetail):THREE.Group {
  const group=joint(root,name,[x,.68,0]);
  const palette={boot,leather,detail,side:Math.sign(x)};
  group.userData.legPalette=palette;
  const s=sculptLeg(palette);
  s.finish(group,`${name}.boot-and-trousers`);return group;
}

/** Folded cloth widens toward a scalloped hem; every vertex stays behind the legs. */
export function cloakGeometry(detail:SculptDetail, style?: EquipmentDefinition['style']): THREE.BufferGeometry {
  const vertices:number[]=[],uv:number[]=[],indices:number[]=[],rows=detail==='compact'?6:14,columns=detail==='compact'?8:16;
  for(let r=0;r<=rows;r++)for(let c=0;c<=columns;c++) {
    const t = r===rows-1 ? .96 : r/rows;
    const u = c===1 ? -.92 : c===columns-1 ? .92 : c/columns*2-1;
    // Shape each silver star with the existing eight triangles around its
    // centre. Keep UVs on the original grid for painting and outfit changes.
    let clothU = u, clothT = t;
    const star = style === 'arcane' && detail === 'full';
    const dx = Math.abs(c - columns/2) - 4, dy = r - 10;
    if (star && Math.abs(dx) <= 1 && Math.abs(dy) <= 1) {
      const radius = dx && dy ? .53 : 1.42;
      clothU += Math.sign(u) * dx * (radius - 1) * 2 / columns;
      clothT += dy * (radius - 1) / rows;
    }
    const width=.16+clothT*.31;
    const hem = style === 'scout' ? .12 * u * u
      : style === 'armour' ? .11 * Math.abs(u)
      : style === 'arcane' ? .10 * Math.sin(u * Math.PI * 1.5) ** 2 : 0;
    vertices.push(clothU*width,.43-clothT*.91+hem*clothT**4+(clothT>.8?Math.cos(clothU*Math.PI*3)*.018:0),
      -.025-clothT*.135+Math.cos(clothU*Math.PI*3)*.043*clothT);
    uv.push((u+1)*.5,t);
    if (r<rows && c<columns) {
      const k=r*(columns+1)+c, b=k+columns+1;
      const starColumn = c - (c < columns/2 ? 4 : 12);
      const onStar = star && (starColumn === -1 || starColumn === 0) && (dy === -1 || dy === 0);
      if (onStar ? starColumn === dy : c<columns/2) indices.push(k,k+1,b+1,k,b+1,b);
      else indices.push(k,k+1,b,k+1,b+1,b);
    }
  }
  return surface(vertices,uv,indices);
}
