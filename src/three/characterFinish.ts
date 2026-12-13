import * as THREE from 'three';
import type { PlayerRigPalette } from './characterRigs';
import type { NpcId, NpcDefinition } from '../content/npcs';
import type { Sculpt } from './characterSculpt';

const styles: Record<NpcId, [number, 'bun'|'bob'|'braid'|'beard'|'crop'|'hat']> = {
  'mara-smith': [0x823820,'bun'], 'orin-stockkeeper': [0x594836,'beard'],
  'tavi-trader': [0x382529,'bob'], 'elowen-caretaker': [0xded8c9,'bun'],
  'garrick-armourer': [0x493931,'beard'], 'lyra-apprentice': [0x4b3245,'braid'],
  'selene-arcanist': [0x242536,'bob'], 'bram-innkeeper': [0x9d613b,'beard'],
  'kael-arena-master': [0x33282a,'crop'], 'dorran-forgemaster': [0xaaa698,'beard'],
  'hesta-drillmaster': [0x4d3026,'braid'], 'brannoc-armourer': [0x393631,'beard'],
  'sefa-quartermaster': [0x27252b,'bun'], 'maelis-infirmarian': [0xb89c75,'braid'],
  'ondine-contemplative': [0x302d27,'crop'], 'ithren-alchemist': [0xc0bcad,'bob'],
  'vaela-lector': [0x4c2f53,'bun'], 'corvin-champion': [0x393435,'crop'],
  'isolde-fencer': [0x8c512c,'braid'], 'wren-guildmistress': [0x57392f,'bun'],
  'pell-cartographer': [0xbbb29d,'beard'], 'juno-outfitter': [0x633533,'bob'],
  'marek-caravan-master': [0x584130,'hat'], 'hollis-drover': [0xb18b52,'crop'],
  'tamsin-trapper': [0x483426,'braid'],
};

export function residentPalette(npc: NpcDefinition): PlayerRigPalette {
  const cloth = new THREE.Color(npc.appearance.primaryColor).getHex();
  const accent = new THREE.Color(npc.appearance.accentColor).getHex();
  return { resident: npc.id, accent, cloth, leather: 0x654230, skin: 0xb97c52, boot: 0x302323, cloak: cloth };
}

export function residentHair(id: NpcId, hair: Sculpt, accent: number): void {
  const [base, cut] = styles[id];
  const shine = new THREE.Color(base).lerp(new THREE.Color(0xe9b573),.13).getHex();
  hair.ellipsoid([0,.113,-.047],[.243,.207,.199],p=>p.y>.62?shine:base);
  const length = cut === 'bob' ? .21 : .115;
  for (const side of [-1,1]) {
    hair.ellipsoid([side*.192,.047,-.042],[.066,length,.157],base,[0,0,side*.10]);
    hair.tube([[side*.02,.265,.08],[side*.118,.208,.17],[side*.207,.077,.107]],
      [.065,.074,.016],side<0 ? shine : base,6,5);
  }
  if (id === 'ithren-alchemist') {
    hair.add(new THREE.TorusGeometry(.054,.007,4,14),accent,[.079,.02,.216]);
  }
  if (cut === 'hat') {
    hair.add(new THREE.CylinderGeometry(.34,.35,.023,14),base,[0,.20,0]);
    hair.add(new THREE.CylinderGeometry(.18,.25,.15,12),base,[0,.28,0]);
    hair.add(new THREE.CylinderGeometry(.242,.25,.035,12),accent,[0,.233,0]);
  } else if (cut === 'bun') {
    hair.ellipsoid([0,.237,-.162],[.134,.128,.13],base);
    hair.tube([[-.229,.14,.02],[0,.29,.10],[.229,.14,.02]],[.022,.025,.022],accent,10,5);
  } else if (cut === 'braid') {
    for (let i=0;i<5;i++) hair.add(new THREE.IcosahedronGeometry(1,0),i===4?accent:i%2?base:shine,
      [.194+.022*(i%2),-.033-i*.074,.011+i*.038],[.062,.083,.068]);
  } else if (cut === 'beard') {
    hair.loft([[-.275,0,0,.09],[-.213,.119,.083,.084],[-.148,.18,.122,.065],
      [-.052,.207,.127,.025]], p=>p.y<-.20?shine:base);
  }
}

/** Each triangle owns its colours, allowing a sharp woven border on the same
 * flexible cloth. Apply on creation and equipment changes only. */
export function dyeCloak(mesh: THREE.Mesh, dye: number, border: number, arcane=false): void {
  const uv = mesh.geometry.getAttribute('uv'), color = mesh.geometry.getAttribute('color');
  const cloth = new THREE.Color(dye), trim = new THREE.Color(border);
  const weave = cloth.clone().lerp(trim,.32);
  for(let i=0;i<uv.count;i+=3) {
    const x = Math.abs((uv.getX(i)+uv.getX(i+1)+uv.getX(i+2))/3-.5);
    const y = (uv.getY(i)+uv.getY(i+1)+uv.getY(i+2))/3;
    const edge = x>.46 || y>.96;
    const motif = arcane
      ? (x < .07 && y > .63 && y < .86) || (x < .14 && y>.71 && y<.79)
      : x < .32 && Math.abs(y+x*8/7-12/14)<.055;
    const pigment = edge || motif ? trim : x>.38 || y>.86 ? weave : cloth;
    for (let j=i;j<i+3;j++) {
      const t = uv.getY(j), fold = Math.cos((uv.getX(j)-.5)*Math.PI*6);
      const light = .68 + t*.38 - fold*.25*t;
      color.setXYZ(j,pigment.r*light,pigment.g*light,pigment.b*light);
    }
  }
  color.needsUpdate=true;
}
