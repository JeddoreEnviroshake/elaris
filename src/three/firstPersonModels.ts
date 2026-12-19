import * as THREE from 'three';
import { ToolSculpt, type HeldFinish, type ToolFinish } from './firstPersonFinishes';
import { blendKnuckles, finger, handBody } from './handAnatomy';
import { HandSculpt } from './handSurfaces';
import { surface, type Point } from './characterSculpt';
import type { EquipmentDefinition } from '../content/equipment';
import type { ToolKind, ToolDefinition } from '../config/balance';

export type FirstPersonTool = ToolKind | 'hands';
export type FirstPersonToolTier = ToolDefinition['tier'];

export interface FirstPersonArm {
  readonly root: THREE.Group;
  readonly sleeve: THREE.Mesh;
  readonly open: THREE.Mesh;
  readonly grip: THREE.Mesh;
}

interface ArmPalette {
  cloth?: number;
  woven?: boolean;
  leather?: number;
  skin?: number;
  edge?: number;
  style?: EquipmentDefinition['style'];
}

// Curved strips follow the back of the glove from the wrist to the knuckles.
// Each cross-section has a turned edge and a raised centre, merged into the hand.
function gloveBack(sculpt: HandSculpt, style: EquipmentDefinition['style'], side: number, color: number, open: boolean): void {
  const tint = (value: number) => new THREE.Color(color).multiplyScalar(value).getHex();
  const shade = tint(.42), highlight = tint(1.32);
  const depth = (x: number, y: number) => .040 - .23 * y - 5.7 * x * x;
  function band(y: number, width: number, height: number, slope: number, peak: number,
    lift: number, trim: number, face: number): void {
    const vertices: number[] = [], uv: number[] = [], indices: number[] = [];
    for (const [row, v] of [0, .14, .84, 1].entries()) {
      for (let i = 0; i <= 6; i++) {
        const u = i / 3 - 1, x = u * width;
        const h = y + v * height + slope * u + peak * (1 - Math.abs(u));
        const bevel = row === 0 || row === 3 || Math.abs(u) === 1;
        vertices.push(x, h, depth(x, h) + lift + (bevel ? 0 : .003));
        uv.push(u, v);
        if (row && i) {
          const k = row * 7 + i;
          indices.push(k - 8, k - 7, k, k - 8, k, k - 1);
        }
      }
    }
    sculpt.add(surface(vertices, uv, indices), (_, t) =>
      t.y === 0 ? shade : t.y === 1 ? trim : Math.abs(t.x) === 1 ? shade : face);
  }
  if (style === 'armour') {
    for (let i = 0; i < 3; i++) {
      band(-.060 + .026 * i, .036 + i * .003, .026, 0, .012, .002 + i * .001,
        0xffd88b, i === 2 ? highlight : color);
    }
    // Scalloped knuckle guards rotate onto the outer edge of a closed fist.
    for (let i=0;i<4;i++) {
      const x=open ? (i-1.5)*.0264 : side*(i===3 ? .039 : .045);
      const y=open ? .028-side*x*.085 : .032-i*.026;
      const vertices:number[]=[], uv:number[]=[], indices:number[]=[];
      for (const [r,v] of [0,.12,.54,.88,1].entries()) {
        for(let j=0;j<=5;j++) {
          const u=j*.4-1;
          const dome=(1-u*u)*Math.sin(v*Math.PI);
          const depth=(open ? .033-.011*v : .038-.023*v*v)
            +.007*dome-.009*u*u-(i===3 && !open ? .004 : 0);
          const along=(v-.5)*(open ? .041 : .038);
          vertices.push(x+(open ? u*.013 : side*along),y+(open ? along : .013*u),depth);
          uv.push(u,v);
          const k=r*6+j;
          if(j && r) indices.push(k-7,k-6,k,k-7,k,k-1);
        }
      }
      // Return the lip into the leather so the plate has thickness in profile.
      for (let j=0;j<=5;j++) {
        const k=24+j;
        vertices.push(vertices[k*3]!-(open ? 0 : side*.006),vertices[k*3+1]!,vertices[k*3+2]!-.009);
        uv.push(j*.4-1,0);
        if (j) indices.push(k-1,k,k+6,k-1,k+6,k+5);
      }
      sculpt.add(surface(vertices,uv,indices),(_,t)=>t.y>.95 ? 0xe5bd7a :
        Math.abs(t.x)>.95 || t.y<.08 ? shade : highlight);
    }
    if (!open) band(.010,.038,.025,0,.006,.003,0xffd88b,color);
    sculpt.finishId='brass';
    for (const x of [-.032, .032]) {
      for (const y of [-.046,-.019,.008]) {
        sculpt.add(new THREE.IcosahedronGeometry(.0031), 0xeac077, [x,y,depth(x,y)+.006]);
      }
    }
  } else if (style === 'arcane') {
    for (const sign of [-1, 1]) {
      band(-.032, .042, .024, side * sign * .029, 0, sign > 0 ? .005 : .001, 0xffe7be, highlight);
    }
    sculpt.add(new THREE.OctahedronGeometry(1), 0xffdb8b, [0, -.019, .054], [.019, .027, .009]);
    sculpt.add(new THREE.OctahedronGeometry(1), 0x71f3df, [0, -.019, .059], [.013, .020, .010]);
  } else {
    band(-.048, .034, .062, 0, .009, .001, 0xf1c580, tint(.54));
    for (const x of [-.024, .024]) {
      for (const y of [-.031, -.014, .003]) {
        sculpt.add(new THREE.BoxGeometry(.003, .009, .002), 0xffd597,
          [x, y, depth(x, y) + .005], [1, 1, 1], [.22, 0, side * .35]);
      }
    }
  }
}

/** Each pose, including its differently finished surfaces, stays one draw call. */
export function createFirstPersonArm(side: -1 | 1, palette: ArmPalette = {}): FirstPersonArm {
  const root = new THREE.Group();
  root.name = side < 0 ? 'first-person.left-hand' : 'first-person.right-hand';
  const cloth = palette.cloth ?? 0x355f59, leather = palette.leather ?? 0x73503b, edge = palette.edge ?? 0x996f4a;
  const skin = palette.skin ?? 0xc89377, thread = 0xc8ac7c;
  // More silhouette resolution than world characters: these live beside the camera.
  const oval = (sculpt: HandSculpt, position: readonly [number, number, number],
    radii: readonly [number, number, number], color: number): void => {
    sculpt.add(new THREE.SphereGeometry(1, 10, 6), color, position, radii);
  };
  const glove = !palette.style ? 'bare' : palette.style === 'armour' ? 'steel'
    : palette.style === 'arcane' ? 'silk' : palette.woven ? 'cloth' : 'leather';
  const sleeve = new HandSculpt();
  sleeve.finishId='cloth';
  sleeve.loft([[-.86, .115, .112, .34], [-.40, .100, .092, .15],
    [-.29, .084, .079, .095], [-.20, .069, .064, .05],
    [-.14, .060, .055, .028], [-.12, .059, .053, .024]], cloth, [0, 0, 0], 'y', 20);
  // Tailored folds follow the forearm rather than forming a stack of bracelets.
  for (const x of [-1, 1]) sleeve.tube([[x * .067, -.34, .171],
    [x * .057, -.27, .151], [x * .048, -.21, .111]], [.003, .005, .002], 0x48766a, 8, 6);
  sleeve.finishId = glove==='bare' ? 'leather' : glove;
  sleeve.loft([[-.205, .071, .066, .052], [-.19, .071, .065, .047],
    [-.12, .060, .055, .024], [-.095, .057, .050, .020],
    [-.071, .053, .046, .017],[-.068,.052,.045,.017],[-.069,.041,.031,.015]],
    (_point, uv) => uv.y < .1 || uv.y > .79 ? edge : leather, [0, 0, 0], 'y', 20);
  for (const [y, width, z] of [[-.185, .067, .047], [-.087, .054, .018]] as const) {
    sleeve.tube([[-width, y, z], [-width * .72, y, z + width * .7],
      [0, y, z + width * .93], [width * .72, y, z + width * .7], [width, y, z]],
    [.003, .003, .003, .003, .003], edge, 12, 5);
  }
  sleeve.finishId='leather';
  // Small stitched strap and a muted brass clasp on the outside of each wrist.
  sleeve.tube([[-.058, -.137, .052], [0, -.137, .087], [.058, -.137, .052]],
    [.009, .009, .009], 0x503b2e, 12, 6);
  sleeve.finishId='brass';
  oval(sleeve, [side * .042, -.137, .079], [.016, .013, .004], 0xb29258);
  oval(sleeve, [side * .042, -.137, .083], [.009, .007, .002], 0x503b2e);
  for (const x of [-.035, -.021, -.007, .007, .021]) {
    sleeve.tube([[x, -.169, .100], [x + .003, -.161, .098]], [.0016, .0016], thread, 2, 5);
  }
  const forearm = sleeve.finish(root, 'first-person.sleeve-and-bracer');

  const hand = (open: boolean): THREE.Mesh => {
    const sculpt = new HandSculpt();
    if (glove==='bare') {
      handBody(sculpt,side,open,skin);
      oval(sculpt, [-side*.033,-.025,-.006], [.025,.043,.028],skin);
    } else {
      sculpt.finishId = glove==='steel' ? 'leather' : glove;
      // Continuous tapered wrist, heel and broad knuckle line, with no dark palm disc.
      const backing=glove==='steel' ? 0x523928 : leather;
      sculpt.loft([[-.095, .050, .043, .016], [-.06, .052, .037, .013],
        [-.025, .060, .033, .009], [.012, .060, .030, .005],
        [.037, .050, .025, .001], [.046, .037, .018, -.002],
        // Close the knuckle line seen from above on portrait screens.
        [.050, 0, 0, -.004]], backing, [0, 0, 0], 'y', 20);
      oval(sculpt, [-side * .037, -.021, -.006], [.027, .043, .029], backing);
      sculpt.finishId = glove;
      if (palette.style) gloveBack(sculpt, palette.style, side, leather,open);
      sculpt.finishId=glove==='steel' ? 'brass' : glove;
      // Edge piping follows the back of the glove without obscuring its volume.
      for (const sign of [-1, 1]) {
        if (!open && sign===side && glove==='steel') continue;
        sculpt.tube([[sign * .035, -.060, .042], [sign * .046, -.021, .037],
          [sign * .039, .022, .030]], [.002, .002, .0015], edge, 8, 5);
      }
    }
    for (let i = 0; i < 4; i++) {
      if (open) {
        // A gentle fan, unequal finger lengths and a relaxed bend at each joint.
        const rank = side>0 ? i : 3-i;
        const x = (i-1.5)*.0264;
        const length = [.081,.092,.085,.066][rank]!;
        const fan = [1.13,1.05,1.16,1.19][rank]!;
        const bend = [.024,.033,.046,.053][rank]!;
        const y = .033+(1-rank)*.003;
        finger(sculpt, [[x,.014,.006],[x,y,.005],[x*1.06,y+length*.36,.002-bend*.12],
          [x*fan,y+length*.72,-bend*.52],[x*fan,y+length*.91,-bend*.81],
          [x*fan,y+length*.98,-bend*.95],[x*fan,y+length,-bend]],
          [.016,.015,.013,.0119,.0104,.0065,0],glove,skin,side,false,[1,1,.95,.83][rank]!);
        if (glove!=='bare') {
          sculpt.finishId=glove;
          sculpt.tube([[x,.016,.009],[x,.032,.01],[x*1.03,.046,.004]],
            [.017,.018,.014],leather,5,9);
        }
      } else {
        const y=.032-i*.026;
        const reach=[1,1.06,1,.91][i]!;
        finger(sculpt, [[side*.018,y,.006],[side*.046*reach,y,.015],
          [side*.064*reach,y,-.019],[side*.053*reach,y,-.059],
          [side*.024,y,-.074],[side*.004,y,-.074],[-side*.004,y,-.072]],
          [.017,.016,.015,.013,.012,.009,0],glove,skin,side,true,i===3 ? .93 : 1);
      }
    }
    if (open) {
      finger(sculpt,[[-side*.028,-.041,.001],[-side*.049,-.018,.005],
        [-side*.072,.006,-.007],[-side*.084,.027,-.016],[-side*.086,.038,-.019],
        [-side*.086,.043,-.021]], [.024,.023,.017,.014,.010,0],glove,skin,side);
    } else {
      finger(sculpt,[[-side*.023,-.044,.003],[-side*.040,-.023,.009],
        [-side*.048,.006,.001],[-side*.039,.028,-.011],[-side*.024,.041,-.031],
        [-side*.017,.04,-.042]], [.022,.021,.018,.016,.012,0],glove,skin,side);
    }
    const mesh=sculpt.finish(root, open ? 'first-person.open-palm' : 'first-person.tool-grip', .76);
    if (glove==='bare') blendKnuckles(mesh.geometry,side,open);
    if (!open) turnGrip(mesh.geometry,side);
    return mesh;
  };
  return { root, sleeve: forearm, open: hand(true), grip: hand(false) };
}

// Pronate around the real handle axis. The turn fades out under the cuff so
// the sleeve still meets the wrist during two-handed swings.
function turnGrip(geometry: THREE.BufferGeometry,side:number) {
  const p=geometry.getAttribute('position'), n=geometry.getAttribute('normal');
  const point=new THREE.Vector3(), normal=new THREE.Vector3();
  for(let i=0;i<p.count;i++) {
    const angle=-side*.32*THREE.MathUtils.smoothstep(p.getY(i),-.083,-.023);
    const c=Math.cos(angle), s=Math.sin(angle);
    point.fromBufferAttribute(p,i);
    normal.fromBufferAttribute(n,i);
    p.setXYZ(i,c*point.x+s*(point.z+.042),point.y,c*(point.z+.042)-s*point.x-.042);
    n.setXYZ(i,c*normal.x+s*normal.z,normal.y,c*normal.z-s*normal.x);
  }
  geometry.computeBoundingSphere();
}

export interface FirstPersonToolModel {
  readonly root: THREE.Group;
  readonly finish: HeldFinish;
  readonly string?: THREE.Line;
  readonly arrow?: THREE.Group;
}

/** Painted tool silhouettes retain the same material tiers as the inventory. */
export function createFirstPersonTool(kind: Exclude<FirstPersonTool, 'hands'>, tier: FirstPersonToolTier): FirstPersonToolModel {
  const root = new THREE.Group();
  root.name = `first-person.tool-${kind}`;
  root.position.z = -.042;
  const wood = 0x995932, leather = 0x513329, brass = 0xe1ad58;
  const sculpt = new ToolSculpt(kind);
  const iron = tier === 'iron', stone = tier === 'stone';
  const headFinish: ToolFinish = iron ? 'iron' : stone ? 'stone' : 'wood';
  const trimFinish: ToolFinish = iron ? 'brass' : 'matte';
  const trim = iron ? brass : stone ? 0x996047 : 0xe3b977;
  const core = iron ? 0x49617b : stone ? 0x494558 : 0x844127;
  const face = iron ? 0x91adc2 : stone ? 0x79768a : 0xbc7540;
  const edge = iron ? 0xeffaff : stone ? 0xb2acb5 : 0xf1bd72;
  const band = (y: number, radius: number, height: number, color: number) => {
    sculpt.coat(color === brass ? 'brass' : color === core ? headFinish : 'matte').loft([[y - height, radius * .77, radius * .77], [y - height * .65, radius, radius],
      [y + height * .65, radius, radius], [y + height, radius * .77, radius * .77]],
    (_, uv) => uv.y === 0 ? leather : color, [0, 0, 0], 'y', 12);
  };
  const haft = (bottom: number, top: number): void => {
    sculpt.coat('wood').loft([[bottom, 0, 0], [bottom + .015, .025, .025], [.06, .021, .021],
      [top, .025, .024], [top + .008, 0, 0]], (_, uv) => uv.x * 12 % 3 < 1 ? 0x704128 : wood,
    [0, 0, 0], 'y', 12);
    for (const x of [-.011, .005, .013]) {
      sculpt.tube([[x, .065, .017], [x - .003, top * .62, .021], [x, top, .020]],
        [.001, .002, .0005], 0xc78b4c, 8, 4);
    }
    for (let i = 0; i < 8; i++) band(-.076 + i * .019, .025, .010, i % 2 ? leather : 0x754636);
    for (const y of [-.096, .076]) band(y, .027, .008, trim);
  };
  // Each section spans the two edges in the XY plane. Split the bevels
  // into flat facets, with a contrasting ridge running along the centre.
  type Section = readonly [number, number, number, number, number];
  function facets(rows: Section[]): void {
    const vertices: number[] = [], uv: number[] = [];
    for (const side of [1, -1]) {
      const sections = rows.map(([ax, ay, bx, by, depth], row) => {
        const bevel = iron ? .14 : stone ? .23 + .07 * (row % 2) : .18;
        return [0, bevel, .5, 1 - bevel, 1].map((u, i): Point =>
          [ax + u * (bx - ax), ay + u * (by - ay), side * depth * [0, .72, 1, .72, 0][i]!]);
      });
      for (let r = 1; r < sections.length; r++) {
        const a = sections[r - 1]!, b = sections[r]!;
        for (let j = 0; j < 4; j++) {
          const quad = [a[j]!, a[j + 1]!, b[j + 1]!, b[j]!];
          for (const k of side > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) {
            vertices.push(...quad[k]!);
            uv.push(j, k);
          }
        }
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    sculpt.coat(headFinish).add(geometry, (_, t) => t.x === 0 || t.x === 3 ? edge : t.x === 1 ? face : core);
  }
  function socket(y: number): void {
    band(y, .038, .061, core);
    for (const sign of [-1, 1]) {
      band(y + sign * .051, .040, .009, trim);
      if (!iron) sculpt.tube([[-.036, y + sign * .036, .022], [0, y, .041],
        [.036, y - sign * .036, .022]], [.007, .007, .007], trim, 8, 6);
    }
    sculpt.coat(trimFinish).add(new THREE.OctahedronGeometry(.016), iron ? brass : leather, [0, y, .041]);
  }
  if (kind === 'axe') {
    haft(-.20, .385);
    facets(iron ? [
      [-.222,.17,-.222,.17,0], [-.247,.225,-.156,.237,.015], [-.261,.312,-.062,.278,.029],
      [-.241,.386,.093,.288,.035], [-.204,.427,.093,.365,0],
    ] : stone ? [
      [-.18,.207,-.18,.207,0], [-.235,.263,.053,.265,.035], [-.216,.334,.092,.31,.052],
      [-.185,.397,.06,.386,.032], [-.132,.424,.03,.4,0],
    ] : [
      [-.196,.23,.058,.278,0], [-.218,.264,.075,.298,.026],
      [-.209,.36,.075,.351,.026], [-.186,.386,.058,.37,0],
    ]);
    socket(.323);
    if (iron) {
      sculpt.coat('brass').tube([[-.18,.371,.024],[-.128,.342,.034],[-.055,.333,.037]], [.002,.005,.002], brass, 8, 5);
      sculpt.coat('brass').add(new THREE.OctahedronGeometry(.018), brass, [-.126,.343,.035], [1,.7,.38]);
    }
  } else if (kind === 'pick') {
    haft(-.26, .397);
    const span = iron ? .283 : stone ? .235 : .25;
    const drop = iron ? .202 : stone ? .246 : .278;
    const depth = stone ? .047 : .03;
    facets([[-span,drop,-span,drop,0], [-.176,.316,-.159,stone ? .232 : .266,depth * .62],
      [-.087,.362,-.078,.292,depth], [0,.375,0,.30,depth],
      [.102,.358,.086,.285,depth], [.183,.318,.158,.262,depth * .7],
      [span,drop + (iron ? .059 : .028),span,drop,0]]);
    socket(.335);
  } else if (kind === 'sickle') {
    haft(-.16, .215);
    const w = stone ? .094 : iron ? .062 : .072;
    facets([[.026,.135,.023,.21,0],[-.117,.172,-.071,.238,.024],
      [-.19,.245,-.19+w,.28,.027],[-.206,.348,-.206+w,.332,.023],
      [-.153,.438,-.106,.438-w,.019],[-.048,.48,-.043,.48-w,.016],
      [.057,.46,.042,.412,.012],[iron ? .144 : .103,.365,.103,.365,0]]);
    socket(.178);
  } else if (kind === 'sword') {
    haft(-.15, .14);
    const w = stone ? .069 : iron ? .048 : .053;
    facets([[-w,.118,w,.118,0],[-w,.17,w,.17,.021],[-w*.83,.218,w*.83,.218,.018],
      [-w*.72,.48,w*.72,.48,.014],[-w*.62,.525,w*.62,.525,.012],
      [0,iron ? .648 : stone ? .579 : .55,0,iron ? .648 : stone ? .579 : .55,0]]);
    sculpt.coat(trimFinish).tube([[0,.16,.022],[0,.33,.018],[0,.50,.014]], [.007,.004,.001], iron ? brass : core, 8, 5);
    const reach = iron ? .144 : .113, lift = iron ? .157 : stone ? .087 : .116;
    sculpt.coat(trimFinish).tube([[-reach,lift,0],[-.078,.112,0],[0,.126,0],[.078,.112,0],[reach,lift,0]],
      [.012,.019,.029,.019,.012], trim, 16, 8);
    sculpt.coat(trimFinish).add(new THREE.OctahedronGeometry(.042), trim, [0,-.15,0]);
    sculpt.coat(trimFinish).add(new THREE.OctahedronGeometry(.046), trim, [0,.127,0], [1,1.25,.78]);
    sculpt.coat(iron ? 'crystal' : headFinish).add(new THREE.OctahedronGeometry(.024), iron ? 0x38e1ce : core, [0,.127,.029], [.8,1.3,.65]);
  } else if (kind === 'rod') {
    // Cork grip, a small reel, then a long pole tapering up and away.
    sculpt.tube([[0, -.16, 0], [0, .06, 0]], [.026, .024], 0xa77a4c, 6, 7);
    band(.069,.03,.009,brass);
    sculpt.tube([[0,.092,0],[-.062,.104,0]], [.01,.012], leather, 3, 6);
    sculpt.add(new THREE.CylinderGeometry(.043,.043,.024,16), leather, [-.075,.104,0], [1,1,1], [Math.PI/2,0,0]);
    sculpt.coat('brass').add(new THREE.TorusGeometry(.035,.005,6,20), brass, [-.075,.104,.014]);
    sculpt.coat('brass').ellipsoid([-.075,.104,.016],[.013,.013,.009],brass);
    sculpt.tube([[-.075,.145,0],[-.016,.4,-.10],[0,.78,-.28]], [.0015,.0015,.001],0xedd7ad,16,4);
    sculpt.coat('wood').tube([[0, .06, 0], [0, .40, -.10], [0, .78, -.28]], [.016, .010, .004], wood, 16, 6);
  } else if (kind === 'staff') {
    haft(-.35, .43);
    sculpt.coat('brass').tube([[0, .35, 0], [-.07, .44, 0], [-.06, .53, 0], [0, .57, 0], [.06, .53, 0], [.07, .44, 0], [0, .35, 0]],
      [.016, .016, .014, .012, .014, .016, .016], brass, 22, 7);
    for (const y of [.26,.31,.35]) band(y,.032,.011,brass);
    for (const side of [-1,1]) {
      sculpt.coat('iron').tube([[0,.29,0],[side*.055,.375,.004],[side*.10,.458,0],[side*.092,.55,0]],
        [.016,.018,.013,.001],core,14,7);
    }
    sculpt.coat('crystal').add(new THREE.OctahedronGeometry(.058), p => p.y > 0 ? 0xbafffa : p.x < 0 ? 0x38dfce : 0x2575bb,
      [0, .48, 0], [.7, 1.15, .7]);
    sculpt.coat('brass').add(new THREE.OctahedronGeometry(.026),brass,[0,.565,0],[.75,1.6,.75]);
  } else if (kind === 'bow') {
    for (const side of [-1,1]) {
      sculpt.coat('wood').tube([[0,side*.075,-.018],[-.022,side*.18,-.042],[-.027,side*.25,-.063],[0,side*.37,-.10]],
        [.008,.009,.007,.002],0xe5ae63,16,6);
      sculpt.coat('brass').add(new THREE.OctahedronGeometry(.018),brass,[0,side*.365,-.10],[.8,1.45,.8]);
      band(side*.068,.026,.008,brass);
    }
    sculpt.coat('wood').tube([[0, -.37, -.10], [-.035, -.24, -.08], [0, 0, 0], [-.035, .24, -.08], [0, .37, -.10]],
      [.009, .018, .025, .018, .009], wood, 26, 8);
    for (const y of [-.055, -.025, .005, .035, .065]) sculpt.tube([[-.023, y, 0], [0, y, .025], [.023, y, 0]],
      [.004, .004, .004], leather, 5, 5);
    sculpt.finish(root, 'first-person.bow-limbs');
    const string = new THREE.Line(new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, -.37, -.10), new THREE.Vector3(0, 0, -.10), new THREE.Vector3(0, .37, -.10),
    ]), new THREE.LineBasicMaterial({ color: 0xded0a5 }));
    string.name = 'first-person.bowstring';
    root.add(string);
    const arrow = new THREE.Group(); arrow.name = 'first-person.nocked-arrow';
    const shaft = new ToolSculpt();
    shaft.tube([[0, 0, 0], [0, 0, -.55]], [.004, .004], 0xb7a278, 3, 6);
    shaft.coat('iron').add(new THREE.ConeGeometry(.014, .05, 4), 0xaebbb7, [0, 0, -.57], [1, 1, 1], [-Math.PI / 2, 0, 0]);
    for (const side of [-1, 1]) shaft.leaf([0, 0, -.035], [side * .024, 0, -.10], .012, 0xe0d6b8, .002);
    shaft.finish(arrow, 'first-person.arrow-shaft-and-feathers');
    root.add(arrow);
    return { root, finish: sculpt.finishState, string, arrow };
  }
  sculpt.finish(root, `first-person.${kind}-surface`);
  return { root, finish: sculpt.finishState };
}
