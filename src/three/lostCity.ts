import * as THREE from 'three';
import { CraftGeometry } from './craftGeometry';
import { buildCavern } from './kingdomCavern';

const basalt = 0x263944, slate = 0x546472, ash = 0x93918a, bone = 0xdec8a2;
const gilt = 0xd69a48, clay = 0xb7613e, green = 0x236365, dark = 0x101c28;
const fire = 0xffbb52, ice = 0x61f5ee, timber = 0x654337;

// A split sun stamped on lintels, floors and the lamps of the last shift.
function seal(c: CraftGeometry, x: number, y: number, z: number, r: number) {
  c.ring([x,y,z],r,.055,gilt,[0,0,0]);
  for (const side of [-1,1]) {
    c.box([x+side*r*.45,y,z],[.09,r*1.2,.1],gilt,[0,0,side*.55]);
    c.box([x+side*r*.77,y-r*.43,z],[r*.56,.08,.12],gilt);
  }
  c.add(new THREE.OctahedronGeometry(.32*r),bone,[x,y+r*.31,z]);
}

function urn(c: CraftGeometry, x: number, y: number, z: number, h: number, color: number) {
  c.add(new THREE.CylinderGeometry(.38*h,.24*h,.59*h,8),color,[x,y+h*.295,z]);
  c.add(new THREE.CylinderGeometry(.17*h,.38*h,.24*h,8),color,[x,y+h*.71,z]);
  c.add(new THREE.CylinderGeometry(.21*h,.16*h,.16*h,8),gilt,[x,y+h*.91,z]);
  c.add(new THREE.CylinderGeometry(.16*h,.16*h,.015,8),dark,[x,y+h,z]);
}

// Light pools are coplanar decals with a soft falloff. No per-window point lights.
function pools(parent: THREE.Group, sites: number[][]) {
  const data = new Uint8Array(64*64*4);
  for (let i=0;i<4096;i++) {
    const d = Math.hypot((i%64)-31.5,Math.floor(i/64)-31.5)/32;
    data.set([255,255,255,Math.round(255*Math.max(0,1-d)**2)],i*4);
  }
  const map = new THREE.DataTexture(data,64,64);
  map.magFilter = THREE.LinearFilter; map.needsUpdate = true;
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1),
    new THREE.MeshBasicMaterial({map, blending:THREE.AdditiveBlending, transparent:true, depthWrite:false, opacity:.67}),sites.length);
  sites.forEach((p,i)=>{
    const m = new THREE.Matrix4().makeRotationX(-Math.PI/2).scale(new THREE.Vector3(p[2],p[2],1));
    mesh.setMatrixAt(i,m.setPosition(p[0]!, .033, p[1]!));
    mesh.setColorAt(i,new THREE.Color(p[3]!));
  });
  mesh.name = 'kingdom.light-pools';
  parent.add(mesh);
  return map;
}

export function buildLostCity(root: THREE.Group, vault: THREE.Group) {
  const stone = new CraftGeometry(), rooms = new CraftGeometry(), lamps = new CraftGeometry();
  const windows = new CraftGeometry(), litWindows = new CraftGeometry();
  const powered = new CraftGeometry(), trim = new CraftGeometry();
  const glowSites = [[80.5,90.5,11,0x27bdbc],[41.5,91.5,11,0xff6118],[75.5,87.5,5,0x39da90],
    [57.5,79,7,0xff912b],[65.5,79,7,0xff912b],[98,88,9,0xe98838],[80.5,16,10,fire]];
  // Homes climb the cliff above the doors. Deep, dark reveals and projecting
  // galleries break up the rock face. Some shutters are still nailed shut.
  function terrace(x:number,z:number,base:number,count:number) {
    for(let i=0;i<count;i++) {
      const a=x+i*2.4, y=base+(i%3)*.12;
      const broken=(i+Math.round(x))%4===0;
      stone.box([a,y+1.3,z-.12],[2.37,2.72,.73],i%2?slate:basalt);
      stone.box([a,y+.06,z+.29],[2.39,.22,.84],ash);
      stone.box([a,y+.21,z+.52],[2.37,.075,.36],gilt);
      stone.box([a,y+1.3,z+.27],[1.48,1.92,.15],dark);
      for(const side of [-1,1]) {
        stone.box([a+side*.83,y+1.23,z+.39],[.2,2.1,.26],ash);
        stone.box([a+side*.44,y+2.2,z+.39],[1.15,.19,.27],bone,[0,0,-side*.53]);
        if(!broken) {
          const pane = i%3===1 ? windows : litWindows;
          // Light falls off into the smoke-darkened tops of the panes.
          const warm = i%3===1;
          pane.body.add(new THREE.BoxGeometry(.47,1.14,.035),
            p=>p.y>0 ? (warm?0x974024:0x147777) : (warm?0xffdc8a:0xa1fff2),
            [a+side*.28,y+1.29,z+.36]);
          stone.box([a+side*.58,y+1.29,z+.48],[.12,1.32,.29],basalt);
          stone.box([a+side*.28,y+1.74,z+.43],[.71,.049,.08],gilt,[0,0,-side*.66]);
        } else stone.box([a,y+1.32+side*.26,z+.45],[1.52,.19,.13],timber,[0,0,side*.32]);
      }
      if(!broken) {
          stone.box([a,y+.64,z+.52],[1.47,.11,.55],slate);
          for(const side of [-1,1]) {
            stone.box([a+side*.84,y-.13,z+.32],[.21,.46,.59],basalt,[.59,0,0]);
            stone.box([a+side*.84,y-.06,z+.41],[.25,.087,.62],ash);
          }
        for(const j of [-1,0,1]) stone.box([a+j*.36,y+1.23,z+.4],[.055,1.49,.08],basalt);
        stone.box([a,y+1.5,z+.4],[1.27,.08,.09],basalt);
        stone.box([a,y+.77,z+.71],[2.05,.09,.1],timber);
        for(const j of [-1,0,1]) stone.box([a+j*.94,y+.46,z+.71],[.09,.7,.1],timber);
      }
    }
  }
  terrace(55.3,86,3.36,6);
  terrace(55.3,85.93,6,6);
  terrace(71.3,84,2.98,2);
  terrace(39.4,83,3.3,4);
  terrace(63.6,26,3.2,5);
  terrace(87,26,3.2,5);
  terrace(94.3,86,4.6,4);
  // Stone corbels carry the gallery above the roll of names.
  for (const x of [94.3,101.5]) {
    for (const side of [-1,1]) {
      stone.box([x+side*.78,3.35,86.12],[.19,2.4,.33],slate);
      stone.box([x+side*.78,4.32,86.37],[.31,.46,.64],ash);
    }
    stone.box([x,3.53,86.1],[1.16,1.98,.22],0x822f32);
    seal(stone,x,3.57,86.24,.42);
  }
  // Lintels and hanging guild cloth. Keep the ground-level doorway open.
  function gate(x:number,z:number,colour:number) {
    for (const s of [-1,1]) {
      const a=x+s*1.8;
      stone.box([a,1.72,z],[.5,3.44,.62],slate);
      for (const y of [.23,.48,2.78,3.08]) stone.box([a,y,z],[.64,.16,.76],y===.48?gilt:ash);
      stone.box([a,2.04,z+.34],[.36,1.17,.12],dark);
      windows.box([a,2.04,z+.418],[.16,.73,.07],fire);
      stone.box([a+s*.79,2.02,z+.21],[.92,2.4,.12],colour);
      for (const edge of [-1,1]) stone.box([a+s*.79+.36*edge,2.02,z+.29],[.045,2.36,.05],gilt);
      stone.box([a+s*.79,2.14,z+.31],[.43,.43,.05],bone,[0,0,.785]);
      for(let j=0;j<5;j++) stone.box([a+s*.79+(j-2)*.18,.8,z+.21],[.17,.16+(j*3%5)*.19,.1],colour);
      glowSites.push([a,z+.64,4.2,0xff8b22]);
    }
    stone.box([x,3.29,z],[4.38,.59,.84],basalt);
    stone.box([x,3.56,z],[4.63,.11,.93],gilt);
    stone.box([x,3.32,z+.46],[.85,.85,.25],green,[0,0,Math.PI/4]);
    seal(stone,x,3.32,z+.61,.38);
  }
  gate(57.5,86,0x903c30);
  gate(65.5,86,green);
  gate(80.5,75,green);
  // A family table, bed and folded cloth. The wall behind
  // each solid prop replaces the automatic masonry at that occupied tile.
  for (const x of [57.5,65.5]) {
    rooms.box([x,4,76.79],[3.06,8,.47],slate);
    rooms.box([x,.85,77.5],[2.92,.18,.9],timber);
    for (const s of [-1,1]) {
      rooms.box([x+s*1.2,.45,77.5],[.19,.89,.7],timber);
      rooms.box([x+s*.91,2.3,77.16],[.16,2.42,.21],timber);
      urn(rooms,x+s*1.14,.95,77.49,.51,s===1?green:clay);
    }
    rooms.box([x,3.28,77.2],[2.71,.18,.4],timber);
    rooms.box([x,1.05,77.73],[.65,.045,.44],bone,[0,.17,0]);
    for(let i=0;i<4;i++) rooms.box([x,1.08,77.63+i*.065],[.46-i*.04,.012,.022],timber,[0,.17,0]);
    lamps.box([x,2.55,77.33],[.27,.52,.27],fire);
    for(const y of [2.25,2.85]) rooms.box([x,y,77.33],[.42,.1,.42],gilt);
  }
  rooms.box([53.76,4,80.5],[.5,8,3.05],slate);
  rooms.box([54.5,.26,80.5],[.99,.5,2.89],timber);
  rooms.box([54.5,.58,80.5],[.94,.19,2.81],bone);
  rooms.box([54.5,.71,80.91],[.96,.12,1.83],green);
  rooms.box([54.5,.77,79.53],[.78,.22,.61],ash,[0,.11,0]);
  for(const x of [56.87,58.08]) {
    rooms.add(new THREE.CylinderGeometry(.23,.13,.14,10),clay,[x,1.02,77.62]);
    rooms.add(new THREE.CylinderGeometry(.19,.19,.02,10),dark,[x,1.1,77.62]);
  }
  rooms.box([70.2,4,80],[.48,8,2.05],slate);
  rooms.add(new THREE.CylinderGeometry(.55,.99,2.26,10),clay,[69,1.13,80]);
  rooms.box([68.12,.66,80],[.15,.8,.82],dark);
  lamps.box([68.025,.49,80],[.02,.25,.66],0xff6419);
  for (let j=0;j<3;j++){
    rooms.box([65.5,1.36+j*.56,77.16],[2.6,.09,.33],timber);
    for(let i=0;i<6;i++) if(i!==2 && i!==3) urn(rooms,64.46+i*.41,1.41+j*.56,77.19,.37,clay);
  }
  // Forty paired name strokes and lamp recesses. The second set of lights
  // belongs to the restored lift, so a return visit remembers the change.
  rooms.box([98,4,86.38],[4,8,1.24],basalt);
  for (const s of [-1,1]) {
    rooms.box([98+s*1.88,2.18,87.025],[.17,4.19,.17],gilt);
    rooms.box([98,2.15+s*1.88,87.025],[3.83,.14,.17],gilt);
  }
  seal(rooms,98,3.45,87.12,.46);
  for(let i=0;i<40;i++){
    const x=96.53+(i%8)*.42,y=2.64-Math.floor(i/8)*.48;
    rooms.box([x,y,87.025],[.36,.41,.06],dark);
    // Five short strokes encode the shift number on each tablet.
    for(let j=0;j<5;j++){
      const high = (i+1) & (1<<j);
      rooms.box([x+(j-2)*.055,y+.065,87.07],[.019,high?.19:.09,.012],bone,[0,0,high?.19:-.22]);
    }
    rooms.box([x,y-.036,87.07],[.27,.014,.012],gilt);
    powered.box([x,y-.113,87.08],[.19,.052,.03],fire);
  }
  for(const [engraving,z] of [[rooms,87.063],[powered,87.088]] as const) {
    const c = engraving===rooms ? ash : fire;
    for(const s of [-1,1]) {
      engraving.box([99.47+s*.094,.58,z],[.023,.14,.02],c);
      engraving.box([99.47+s*.065,.69,z],[.18,.021,.02],c,[0,0,-s*.6]);
    }
    engraving.tube([[99.47,.52,z],[99.09,.42,z],[98.44,.55,z],[97.38,.43,z],[96.59,.52,z]],.012,c);
  }
  for(const x of [95.5,100.5]) for(const z of [90.5,95.5]) {
    rooms.add(new THREE.CylinderGeometry(.34,.47,5.5,8),slate,[x,2.75,z]);
    for(const y of [.21,.62,4.85,5.34]) rooms.box([x,y,z],[.98,.28,.98],ash);
    rooms.box([x,5.8,z],[1,1,1],basalt);
    for(const s of [-1,1]) powered.box([x+s*.37,2.66,z],[.05,3.4,.09],ice);
    stone.box([x,6.9,z],[1.1,3,1.1],slate);
  }
  // Hammered voussoirs, lapis and brass around the two spring basins.
  for(const [z,depth] of [[90.5,1.5],[47.5,2.5]] as const) {
    for(let i=0;i<32;i++) {
      const a=i*Math.PI/16, x=Math.sin(a), y=Math.cos(a);
      const yaw=Math.atan2(depth*x,2.5*y);
      const width=Math.hypot(2.5*y,depth*x)*.162;
      const atX=80.5+x*2.08, atZ=z+y*depth*.832;
      trim.box([atX,.154,atZ],[width,.123,.37],i%2?basalt:slate,[0,yaw,0]);
      trim.box([atX,.22,atZ],[width*.88,.018,.027],gilt,[0,yaw,0]);
      if(i%4===0) {
        trim.box([atX,.229,atZ],[.2,.019,.2],gilt,[0,yaw+.785,0]);
        lamps.box([atX,.242,atZ],[.123,.012,.123],ice,[0,yaw+.785,0]);
      }
    }
    for(let j=0;j<3;j++) {
      trim.add(new THREE.TorusGeometry(.54+j*.29,.008,4,48),0x8ef4ed,
        [80.5,.168,z],[1,depth/2.5,1],[Math.PI/2,0,0]);
    }
  }
  // Processional inlay and polished stone octagons around the civic wells.
  for(const [x,z,r] of [[80.5,90.5,3.1],[98,93,2.12],[41.5,91.5,2.38],[80.5,16.5,2.93],[80.5,47.5,3.1]] as const) {
    for (let i=0;i<24;i++){
      const a=i*Math.PI/12;
      trim.box([x+Math.sin(a)*r,.027,z+Math.cos(a)*r],[r*.24,.012,.66],i%2?green:basalt,[0,a,0]);
      trim.box([x+Math.sin(a)*r,.041,z+Math.cos(a)*r],[.21,.013,.21],i%3?ash:gilt,[0,a+.785,0]);
    }
    for(const radius of [r-.37,r+.37]) trim.add(new THREE.TorusGeometry(radius,.034,4,48),gilt,[x,.047,z],[1,1,1],[Math.PI/2,0,0]);
  }
  for(const [x,z] of [[57.5,81.35],[65.5,81.35],[98,89.6],[98,96.5]] as const) {
    trim.box([x,.026,z],[2.68,.012,3.1],0x763a37);
    for(const s of [-1,1]) {
      trim.box([x+s*1.23,.038,z],[.055,.01,3],gilt);
      trim.box([x,.038,z+s*1.38],[2.53,.01,.07],gilt);
    }
    trim.box([x,.038,z],[1.48,.012,1.48],gilt,[0,.785,0]);
    trim.box([x,.049,z],[1.29,.01,1.29],basalt,[0,.785,0]);
    trim.box([x,.06,z],[.78,.01,.78],green,[0,.785,0]);
  }
  // Reliefs, terrace foundations and hanging roots at the foot of the crown.
  for (const s of [-1,1]) {
    const x=80.5+s*4.7;
    stone.box([x,1.28,84.06],[3.54,2.56,.55],basalt);
    for(const y of [.28,.62,2.35]) stone.box([x,y,84.23],[3.57,.18,.43],ash);
    for(let j=-1;j<=1;j++) {
      const a=x+j*1.03;
      stone.box([a,1.47,84.44],[.87,1.37,.1],green);
      litWindows.box([a,1.47,84.51],[.32,.32,.06],ice,[0,0,.785]);
    }
    litWindows.box([x,4.58,84.73],[1.86,.09,.07],ice);
    for(let j=0;j<5;j++){
      const a=x+j*.42-.84;
      stone.tube([[a,8.55,84],[a+s*.42,7.68,85],[a-.45,6.1,85.16],[a,5.56-j*.39,85.32]],.055+j*.009,0x554233);
    }
  }
  for (const x of [77.64,83.36]) {
    stone.box([x,3,80.1],[1.22,6,.2],basalt);
    stone.box([x,5.78,80.15],[1.36,.59,.73],ash);
    stone.box([x,5.55,80.28],[1.14,.19,.55],dark);
    stone.box([x,5.96,80.28],[1.52,.085,.66],gilt);
    seal(stone,x,5.85,80.61,.23);
  }
  // A broken wheel and two abandoned ore skips at the ravine.
  for(const z of [86.5,96.4]) {
    const x=50.85;
    for (const side of [-1,1]) {
      stone.ring([x,1.99,z+side*.39],1.66,.17,timber,[0,0,0]);
      stone.ring([x,1.99,z+side*.39],1.48,.055,gilt,[0,0,0]);
    }
    stone.add(new THREE.CylinderGeometry(.25,.25,1.52,8),gilt,[x,1.99,z],[1,1,1],[Math.PI/2,0,0]);
    for(let i=0;i<11;i++){
      const a=i*Math.PI/6;
      stone.box([x+.83*Math.sin(a),1.99+.83*Math.cos(a),z],[.13,1.66,.24],timber,[0,0,-a]);
      stone.box([x+1.67*Math.sin(a),1.99+1.67*Math.cos(a),z],[.46,.14,1.03],ash,[0,0,-a]);
    }
    rooms.box([53,.46,z],[1.44,.84,1.15],timber,[0,0,.17]);
    for(const s of [-1,1]) rooms.box([53+s*.43,.47+s*.076,z],[.1,.91,1.22],basalt,[0,0,.17]);
    for(let i=0;i<6;i++) rooms.add(new THREE.IcosahedronGeometry(.34),i%2?slate:green,[52.52+i*.18,.89,z+.25*Math.cos(i*3)]);
  }
  // Half-buried urns, chipped stone, and mineral seams along the outer edges.
  for(const [x,z,n] of [[39,83,10],[54,86,2],[67,86,3],[70,84,5],[94,86,2],[100,86,3],[75,12,11],[63,26,12],[86,26,12]] as const) {
    for(let j=0;j<n*4;j++){
      const a=x+j*.24, seed=x*13+j*2.77;
      const h=.07+.18*(1+Math.sin(seed))**2;
      rooms.add(new THREE.DodecahedronGeometry(.35),j%4?slate:0x415c48,[a,h*.18,z+.085+.16*Math.cos(seed)],[.92,h*1.8,1.2],[seed,0,seed]);
      if(j%9===0) for(const side of [-1,1]) lamps.add(new THREE.OctahedronGeometry(1),ice,[a+side*.135,.36,z+.23],[.11,.39+h*.5,.15],[0,0,side*.33]);
    }
  }
  // Brass studs carry light from the lift along the Miners’ Road.
  for(let i=0;i<12;i++){
    const x=55.5+2*i;
    powered.box([x,.071,96.5],[.29,.03,.29],fire,[0,.785,0]);
  }
  for(const x of [55.1,59.7,63.1,68.1,72.1,89.8]) {
    const z=x<70?86:84;
    urn(rooms,x,.02,z+.31,.63,clay);
    urn(rooms,x+.4,.02,z+.32,.41,green);
  }
  for(const [c,parent,name] of [[stone,vault,'terraces'],[rooms,root,'households'],[trim,root,'inlay']] as const) {
    for(const mesh of c.finish(parent,'kingdom.'+name)) {
      mesh.castShadow=false;
    }
  }
  for(const [c,parent,name] of [[lamps,root,'hearths'],[powered,root,'rekindled'],
    [windows,vault,'windows'],[litWindows,vault,'lit-windows']] as const) {
    const mesh=c.finish(parent,'kingdom.'+name)[0]!;
    (mesh.material as THREE.Material).dispose();
    mesh.material = new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide});
    mesh.castShadow=false;
    mesh.visible=c===lamps || c===windows;
  }
  const softDisc = pools(root,glowSites);
  buildCavern(vault,softDisc);
  // Thin sheets of water fall from the lip of the ancient lift shaft.
  const fall = new CraftGeometry();
  for(const x of [77.64,83.36]) {
    for(let j=0;j<9;j++) {
      const top=5.58+.2*Math.sin(j);
      fall.box([x+(j-4)*.105,top/2,80.36+Math.sin(j)*.07],[.132,top,.11],j%3?0x327784:0x81e3df);
    }
  }
  const water=fall.finish(vault,'kingdom.spillways')[0]!;
  const material = water.material as THREE.MeshStandardMaterial;
  material.transparent=true; material.depthWrite=false; material.opacity=.75;
  material.emissive.setHex(0x165560);
  water.castShadow=false;
  const streaks = new Uint8Array(16*64*4);
  for(let i=0;i<1024;i++){
    const t = (i%16)*17 + Math.floor(i/16)*Math.PI/32;
    streaks.set([255,255,255,Math.round(166+57*Math.sin(3*t)+31*Math.cos(8*t))],i*4);
  }
  material.map=new THREE.DataTexture(streaks,16,64);
  material.map.wrapT=THREE.RepeatWrapping;
  material.map.magFilter=THREE.LinearFilter;
  material.map.needsUpdate=true;
  // Slow mineral dust in the open galleries. A single points batch moves
  // around its rest position, with no particle simulation or saved state.
  const dust = new THREE.BufferGeometry();
  const coords: number[] = [];
  for(let i=1;i<=580;i++) {
    coords.push(38+((i*179.41)%65),.55+((i*3.61)%6.8),77+((i*81.91)%24));
  }
  dust.setAttribute('position',new THREE.Float32BufferAttribute(coords,3));
  const motes = new THREE.Points(dust,new THREE.PointsMaterial({
    map:softDisc,color:0xffdf9c,size:.039,transparent:true,opacity:.47,depthWrite:false,blending:THREE.AdditiveBlending,
  }));
  motes.name='kingdom.dust';
  vault.add(motes);
}
