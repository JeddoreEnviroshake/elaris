import { buildFountain, courtBench } from './fountainCourt';
import * as THREE from 'three';
import { ELARIS_LOTS, FOUNTAIN, type ElarisLot } from '../content/elarisLots';
import { townBuildingsInArea, type TownBuildingId } from '../content/townBuildings';
import { hasElarisFallen, isElarisCoreRebuilt, isTownBuildingStanding } from '../simulation/elarisFall';
import { lotAvailable } from '../simulation/elarisLots';
import type { GameState } from '../simulation/state';
import { Sculpt } from './characterSculpt';
import { STREET_SETS, streetModel, type StreetSetId } from './shopModels';
import { finishTownMesh, townArt } from './townFinishes';

const wood = 0x593729, oak = 0xa3673d, limestone = 0xc9b99c, slate = 0x59616b;
const brass = 0xd89a43, leaves = 0x477244;

/** The Blender homes, stalls and tables; returns the lots they fill. Without their file the plain ones below stand instead. */
function addStreetModels(root: THREE.Group, state: GameState, living: ReadonlySet<TownBuildingId>): ReadonlySet<ElarisLot> {
  const filled = new Set<ElarisLot>();
  for (const id of Object.keys(STREET_SETS) as StreetSetId[]) {
    const { district, lots } = STREET_SETS[id];
    const own = lots.map(({ x, z }) => ELARIS_LOTS.find(lot => lot.x === x && lot.z === z)!);
    const gone = own.flatMap((lot, i) => lotAvailable(state, lot) ? [] : [i]);
    const model = streetModel(id, !living.has(district), gone);
    if (!model) continue;
    if (gone.length < own.length) root.add(model);
    for (const lot of own) filled.add(lot);
  }
  return filled;
}

/** Merged street furniture and lanterns, without additional light sources or frame updates. */
export function addDistrictArt(root: THREE.Group, state: GameState): void {
  for (const _ of addDistrictArtSteps(root, state)) { /* run to the end */ }
}

/** `addDistrictArt`, yielding between lots, lamps and planters: ~100 ms of sculpting at phone speed, built ahead in frame slices. */
export function* addDistrictArtSteps(root: THREE.Group, state: GameState): Generator<void, void> {
  const art = new Sculpt('compact'), glow = new Sculpt('compact');
  const living = new Set(townBuildingsInArea('0,0').filter(b => isTownBuildingStanding(state,b)).map(b => b.id));
  const renewed = !hasElarisFallen(state) || isElarisCoreRebuilt(state);
  let lit = false;
  function box(x:number, y:number, z:number, w:number, h:number, d:number, color:number, pitch=0) {
    art.add(new THREE.BoxGeometry(w,h,d),color,[x,y,z],[1,1,1],[pitch,0,0]);
  }
  function pot(x:number, y:number, z:number, top:number, base:number, h:number, color:number) {
    art.add(new THREE.CylinderGeometry(top,base,h,12),color,[x,y,z]);
  }
  function lamp(x:number,z:number, district:TownBuildingId) {
    pot(x,.16,z,.19,.25,.32,slate);
    if (!living.has(district)) return;
    box(x,1.13,z,.13,2,.13,wood);
    pot(x,2.1,z,.28,.15,.16,brass);
    glow.add(new THREE.CylinderGeometry(.19,.16,.42,6),0xffda82,[x,2.38,z]);
    lit = true;
    pot(x,2.7,z,.06,.32,.24,slate);
    pot(x,2.87,z,.04,.08,.14,brass);
    if (townArt) {
      pot(x,.37,z,.113,.19,.12,0x423f36);
      for (const y of [.47,1.85,1.94]) pot(x,y,z,.107,.107,.043,brass);
      for (const y of [2.177,2.59]) pot(x,y,z,.214,.214,.038,0x302d29);
      for (let i=0;i<6;i++) {
        const angle=i*Math.PI/3;
        box(x+.182*Math.sin(angle),2.38,z+.182*Math.cos(angle),.032,.43,.032,0x362e26);
      }
      pot(x,2.98,z,.006,.052,.126,brass);
    }
  }
  function flowers(x:number,z:number,color:number) {
    box(x,.17,z,1.7,.34,.52,oak);
    box(x,.35,z,1.8,.09,.6,wood);
    if (townArt) {
      box(x,.4,z,1.67,.034,.49,0x372716);
      for(const end of [-1,1]) {
        for(const side of [-1,1]) {
          box(x+end*.69,.18,z+side*.265,.059,.34,.022,0x423931);
          for(const y of [.08,.26]) box(x+end*.69,y,z+side*.282,.027,.027,.015,brass);
        }
        box(x,.115,z+end*.261,1.7,.014,.006,wood);
      }
      // Folded leaves and small flower clusters in the district draw.
      for(let i=0;i<32;i++) {
        const a=i*2.4, dx=x+(i%11-5)*.142, dz=z+.13*Math.sin(a);
        const h=.62+.12*Math.cos(i*7.4);
        for (const side of [-1,1]) {
          const leaf=new THREE.PlaneGeometry(.153,.36,1,2);
          const p=leaf.getAttribute('position');
          for (const j of [0,1,4,5]) p.setX(j,p.getX(j)*.09);
          p.setZ(0,.09); p.setZ(1,.09); leaf.computeVertexNormals();
          art.add(leaf,i%3?leaves:0x738e42,[dx,.508,dz],[1,1,1],[Math.sin(a)*.54,a,side*.64]);
        }
        for (let j=0;j<5;j++) {
          const b=j*1.257;
          art.add(new THREE.CircleGeometry(.036,5),i%3?color:0xffe5a1,
            [dx+.033*Math.sin(b),h,dz+.033*Math.cos(b)],[1,1,1],[-1.18,b,0]);
        }
        art.add(new THREE.OctahedronGeometry(.025),brass,[dx,h+.009,dz]);
      }
      return;
    }
    for (let i=0;i<5;i++) {
      const dx=x+(i-2)*.32;
      art.ellipsoid([dx,.47,z],[.26,.24,.29],leaves);
      art.ellipsoid([dx,.68+(i%2)*.08,z-.07],[.125,.11,.125],i%2 ? color : 0xffe5a1);
    }
  }
  function stall(x:number,z:number,cloth:number) {
    box(x,.19,z,2.97,.38,1.95,slate);
    if (!living.has('market')) {
      box(x,.49,z,2.8,.2,.36,wood,.22);
      return;
    }
    for (const side of [-1,1]) for (const row of [-1,1])
      box(x+side*1.33,1.26+row*.07,z+row*.78,.12,2.52+row*.14,.12,wood);
    box(x,.66,z,2.85,.8,1.86,oak);
    box(x,1.06,z+.47,2.96,.1,.92,wood);
    for (const offset of [-1.15,0,1.15]) box(x+offset,.69,z+.94,.1,.66,.08,wood);
    box(x,1.06,z-.47,2.96,.1,.92,wood);
    for (let i=-3;i<=3;i++) {
      const color=i%2 ? cloth : 0xffe3aa;
      box(x+i*.45,2.61,z,.451,.09,2.41,color,-.18);
      box(x+i*.45,2.25,z-1.16,.45,.31,.08,color);
      for (const row of [-.64,-.3,.3,.64]) art.ellipsoid([x+i*.36,1.23,z+row],
        [.17,.16,.17],i<0 ? 0xb43c29 : i>1 ? 0x93af43 : 0xf0a431);
    }
  }
  function cottage(x:number,z:number,roof:number) {
    box(x,.32,z,4,.64,4,slate);
    if (!living.has('tavern')) {
      box(x,.93,z+1.68,3.9,.75,.52,slate);
      box(x-1.45,.83,z,.28,.35,3.8,wood);
      return;
    }
    box(x,1.68,z,3.92,2.25,3.92,0xf2d19d);
    for (const side of [-1,1]) {
      box(x+side*1.91,1.64,z,.18,2.49,4.06,wood);
      box(x+side*1.19,1.65,z-2,.94,1.19,.13,wood);
      for (const pane of [-1,1]) {
        glow.add(new THREE.BoxGeometry(.31,.88,.08),0xffca76,[x+side*1.19+pane*.19,1.67,z-2.08]);
        lit=true;
      }
      box(x+side*1.19,1.05,z-2.08,1.1,.12,.3,oak);
      // Stepped overlapping courses on both pitches.
      for (let i=0;i<5;i++) box(x,4.28-i*.37,z+side*(.23+i*.46),4.62,.16,.72,
        i%2 ? roof : new THREE.Color(roof).multiplyScalar(.85).getHex(),side*.68);
    }
    const gable = new THREE.Shape();
    gable.moveTo(-2,0); gable.lineTo(0,1.73); gable.lineTo(2,0); gable.closePath();
    art.add(new THREE.ExtrudeGeometry(gable,{depth:3.92,bevelEnabled:false}),0xc09a71,
      [x-1.96,2.75,z],[1,1,1],[0,Math.PI/2,0]);
    box(x,2.71,z,4.2,.21,4.2,wood);
    box(x,4.5,z,4.72,.18,.22,wood);
    box(x-1.28,3.92,z+.7,.58,1.87,.61,slate);
    box(x-1.28,4.9,z+.7,.74,.2,.74,limestone);
    box(x,1.16,z-2.03,1.12,2.27,.16,wood);
    box(x,.99,z-2.13,.85,1.92,.08,oak);
    art.ellipsoid([x+.27,1,z-2.2],[.07,.07,.07],brass);
  }
  function terrace(x:number,z:number) {
    pot(x,.4,z,.11,.17,.8,wood);
    pot(x,.86,z,.78,.78,.13,oak);
    for (const side of [-1,1]) {
      box(x+side*.96,.44,z,.39,.13,1.26,oak);
      for (const end of [-1,1]) box(x+side*.96,.21,z+end*.45,.21,.43,.18,wood);
      pot(x+side*.41,.95,z,.2,.18,.044,limestone);
      pot(x+side*.27,1.04,z+.32,.09,.08,.21,brass);
    }
    pot(x,1.05,z,.09,.14,.26,slate);
    art.ellipsoid([x,1.2,z],[.16,.14,.16],0xe39a49);
  }
  const modelled = addStreetModels(root, state, living);
  for (const lot of ELARIS_LOTS) {
    if (modelled.has(lot) || !lotAvailable(state,lot)) continue;
    const {x,z} = lot;
    if (lot.kind === 'terrace') {
      if (living.has(lot.district)) terrace(x,z);
      else {
        box(x,.21,z,2.7,.42,1.35,slate);
        box(x-.4,.48,z,.32,.22,1.65,wood,.22);
      }
    } else if (lot.kind === 'fountain') buildFountain(root,x,z,renewed);
    else if (lot.kind === 'bench') {
      const side = x < FOUNTAIN.x ? -1 : 1;
      courtBench(art,x,z,side,renewed);
      lamp(x-side*.22,z-1.16,side<0?'weaponsmith':'armoury');
    }
    else if (lot.kind === 'stall') stall(x,z,x<93 ? 0xa53738 : 0x247a7e);
    else cottage(x,z,x<86 ? 0x915039 : 0x486478);
    yield;
  }
  for (const [x,z,district] of [[74,82,'weaponsmith'],[75,88,'tavern'],[88,88,'market'],
    [101,82,'magic-shop'],[69,96,'arena'],[68.5,78,'church'],[86,101,'tavern']] as const) {
    lamp(x,z,district);
    yield;
  }
  if (living.has('church')) for (const z of [76,78,80]) { flowers(63.6,z,0xa37cb9); yield; }
  if (living.has('tavern')) {
    flowers(70.9,87.55,0xe25e3d);
    yield;
    flowers(85.8,103,0xe25e3d);
    yield;
  }
  if (living.has('magic-shop')) for (const i of [-1,0,1]) {
    art.add(new THREE.OctahedronGeometry(.47),0xab87df,[96.5+i*.43,.56,81],
      [.58,i===0 ? 2.35 : 1.36,.58],[0,0,-i*.34]);
  }
  yield;
  finishTownMesh(art.finish(root,'elaris.districts'),'street');
  if (lit) glow.finish(root,'elaris.lanterns',.55,0xffac42).castShadow=false;
}
