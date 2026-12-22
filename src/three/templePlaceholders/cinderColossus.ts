import { Sculpt } from '../characterSculpt';
import * as THREE from 'three';
import type { CinderColossusState, TempleLayout } from '../../content/temples';
import { TILE_SIZE } from '../../config/platform';
import { COLOSSUS } from '../../simulation/cinderColossus';
import { createColossusArmorMap } from '../fireTempleArt';
import { box, setColor } from './shared';
import { stormRingMesh } from './stormRing';

/**
 * Cinder Colossus presentation. Reads only the saved
 * state contract: x, y (pixels), phase armored / overheated / defeated,
 * cracks 0–3, slag rings (pixels, impactAtTick).
 */
export function createCinderColossusPlaceholder(layout: TempleLayout): THREE.Group {
  const root = new THREE.Group(); root.name = 'temple.boss.cinder-colossus';
  const body = new THREE.Group(); body.name = 'body'; root.add(body);
  const casting = new Sculpt('compact'), vents = new Sculpt('compact');
  const iron=0x48434a, dark=0x24232b, brass=0xc07a44;
  const plate = (x:number,y:number,z:number,w:number,h:number,d:number,color:number,angle=0) =>
    casting.add(new THREE.BoxGeometry(w,h,d),color,[x,y,z],[1,1,1],[0,0,angle]);
  const band = (x:number,y:number,r:number,color:number) =>
    casting.add(new THREE.CylinderGeometry(r,r,.092,10),color,[x,y,0]);
  casting.add(new THREE.CylinderGeometry(.91,.64,1.43,10),iron,[0,1.51,0]);
  band(0,.85,.72,brass); band(0,2.21,.93,brass);
  casting.add(new THREE.CylinderGeometry(.51,.43,.72,8),dark,[0,2.59,0]);
  band(0,2.93,.55,brass);
  for(const s of [-1,1]){
    const x=s*.44;
    plate(x,.45,0,.57,.79,.62,iron);
    plate(x,.17,.13,.76,.34,.95,dark);
    band(x,.54,.36,brass);
    plate(s*1.04,1.68,0,.52,1.18,.68,dark,s*.11);
    casting.add(new THREE.DodecahedronGeometry(),iron,[s*.97,2.04,0],[.62,.54,.81]);
    for(let i=0;i<3;i++) {
      plate(s*(.94+i*.095),2.25-i*.18,.49,.63,.19,.34,i===0?brass:iron,-s*.35);
      plate(s*(1.02+i*.14),.91,.39,.124,.38,.26,brass);
    }
    casting.add(new THREE.CylinderGeometry(.37,.41,.86,8),iron,[s*1.17,1.14,0]);
    for(const y of [.78,1.42]) band(s*1.17,y,.43,brass);
    casting.tube([[s*.33,2.79,0],[s*.68,2.86,.03],[s*.86,3.27,.12]],
      [.17,.12,.008],brass,10,6);
    plate(s*.23,2.78,.43,.57,.13,.22,brass,s*.29);
    vents.add(new THREE.BoxGeometry(.31,.072,.08),0xffad29,[s*.21,2.64,.482],[1,1,1],[0,0,s*.17]);
    for(const d of [-1,1]) {
      casting.add(new THREE.TorusGeometry(.55,.095,5,16),brass,[0,1.55,d*.79]);
      for(let i=0;i<3;i++) vents.add(new THREE.BoxGeometry(.07,.24,.09),0xff5718,
        [s*(.05+i*.094),2.44,d*.44]);
    }
  }
  casting.finish(body,'colossus.cast.carved',.68);
  vents.finish(body,'colossus.embers',.6,0xff620d);
  // The face tracks the player. Split the chest shutters during overheat.
  const shell = new THREE.Group(); shell.name='shell'; body.add(shell);
  const armor = new THREE.MeshStandardMaterial({map:createColossusArmorMap(),roughness:.64,metalness:.28});
  const shutter = new THREE.BoxGeometry(.48,.86,.14);
  for(const side of [-1,1]){
    const leaf=new THREE.Mesh(shutter,armor);
    leaf.position.set(side*.247,1.55,.94);
    shell.add(leaf);
  }
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(.42,1),
    new THREE.MeshStandardMaterial({color:0xffcd66,emissive:0xff7519}));
  core.name='core';core.position.set(0,1.55,.86);body.add(core);
  for (let index = 0; index < COLOSSUS.cracks; index++) {
    const crack = box(.063,.25,.075,0xffb347,1,0xff7a1a); crack.name = 'crack-'+index;
    crack.position.set((index-1)*.21,1.54,1.036);crack.rotation.z=index%2?.31:-.29;
    crack.visible=false;body.add(crack);
  }
  const slag = new THREE.Group(); slag.name = 'slag'; root.add(slag);
  root.userData.arenaY = layout.boss?.arena.y ?? 0;
  return root;
}

export function updateCinderColossusPlaceholder(root: THREE.Group, state: CinderColossusState | null, tick: number, reducedMotion = false, player?: { x:number; y:number }): void {
  const body = root.getObjectByName('body')!;
  const slag = root.getObjectByName('slag') as THREE.Group;
  if (!state) { body.visible = false; slag.visible = false; return; }
  body.visible = true; slag.visible = true;
  body.position.set(state.x / TILE_SIZE, 0, state.y / TILE_SIZE);
  const hot = state.phase === 'overheated';
  const fallen = state.phase === 'defeated';
  if (player && !fallen) body.rotation.y=Math.atan2(player.x-state.x,player.y-state.y);
  body.scale.y=fallen ? .32 : 1;
  body.getObjectByName('colossus.embers')!.visible=!fallen;
  const shell=body.getObjectByName('shell')!;
  for(const leaf of shell.children) leaf.position.x=Math.sign(leaf.position.x)*(hot ? .73 : .247);
  const core=body.getObjectByName('core') as THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>;
  core.visible=hot;
  core.scale.setScalar(reducedMotion?1.08:1.08+Math.sin(tick*.2)*.035);
  for (let index = 0; index < COLOSSUS.cracks; index++) {
    const crack = body.getObjectByName(`crack-${index}`);
    if (crack) {
      crack.visible = !fallen && index < state.cracks;
      crack.position.z = hot ? 1.32 : 1.036;
    }
  }
  while (slag.children.length < state.slag.length) {
    const ring = stormRingMesh(COLOSSUS.slagRadiusTiles);
    setColor(ring, 0xff6a2a, 0xff4a10, .55); slag.add(ring);
  }
  slag.children.forEach((ring, index) => {
    const entry = state.slag[index];
    ring.visible = !!entry;
    if (entry) ring.position.set(entry.x / TILE_SIZE, .06, entry.y / TILE_SIZE);
  });
}
