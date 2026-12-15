import * as THREE from 'three';
import { ToolSculpt, type HeldFinish, type ToolFinish } from './firstPersonFinishes';
import { Sculpt, surface, type Point } from './characterSculpt';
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
  leather?: number;
  skin?: number;
  edge?: number;
  style?: EquipmentDefinition['style'];
}

// Curved strips follow the back of the glove from the wrist to the knuckles.
// Each cross-section has a turned edge and a raised centre, merged into the hand.
function gloveBack(sculpt: Sculpt, style: EquipmentDefinition['style'], side: number, color: number): void {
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
    for (const x of [-.031, .031]) {
      sculpt.add(new THREE.OctahedronGeometry(1), 0xeac077, [x, .010, .041], [.005, .005, .004]);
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

/** Close-up, vertex-painted leather gloves; each pose stays a single draw call. */
export function createFirstPersonArm(side: -1 | 1, palette: ArmPalette = {}): FirstPersonArm {
  const root = new THREE.Group();
  root.name = side < 0 ? 'first-person.left-hand' : 'first-person.right-hand';
  const cloth = palette.cloth ?? 0x355f59, leather = palette.leather ?? 0x73503b, edge = palette.edge ?? 0x996f4a;
  const skin = palette.skin ?? 0xd2a07c, thread = 0xc8ac7c;
  // More silhouette resolution than world characters: these live beside the camera.
  const oval = (sculpt: Sculpt, position: readonly [number, number, number],
    radii: readonly [number, number, number], color: number): void => {
    sculpt.add(new THREE.SphereGeometry(1, 12, 8), color, position, radii);
  };
  // Match radius changes to the curve's control points, so the short rounded
  // fingertip does not taper across the entire final phalanx.
  const finger = (sculpt: Sculpt, points: readonly Point[], radii: readonly number[]): void => {
    const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
    // Spend two longitudinal rings per covered finger on the glove detailing.
    const segments = palette.style ? 22 : 24, sides = 10;
    const geometry = new THREE.TubeGeometry(curve, segments, 1, sides, false);
    const positions = geometry.getAttribute('position') as THREE.BufferAttribute;
    const vertex = new THREE.Vector3();
    for (let i = 0; i <= segments; i++) {
      const u = i / segments, center = curve.getPointAt(u);
      const r = curve.getUtoTmapping(u, 0) * (radii.length - 1), index = Math.floor(r);
      const radius = THREE.MathUtils.lerp(radii[index]!, radii[Math.min(index + 1, radii.length - 1)]!, r - index);
      for (let j = 0; j <= sides; j++) {
        const k = i * (sides + 1) + j;
        vertex.fromBufferAttribute(positions, k).sub(center).multiplyScalar(radius).add(center);
        positions.setXYZ(k, vertex.x, vertex.y, vertex.z);
      }
    }
    geometry.computeVertexNormals();
    // A narrow shadow where the finger emerges from the glove.
    const shade = new THREE.Color(skin).multiplyScalar(.61).getHex();
    const joint = new THREE.Color(skin).multiplyScalar(.36).getHex();
    sculpt.add(geometry, (_point, uv) => {
      const ring = Math.round(uv.x * segments);
      if (palette.style === 'armour' && (ring === 9 || ring === 15)) return joint;
      if (palette.style === 'arcane' && ring === 9) return edge;
      return uv.x < .22 ? shade : skin;
    });
  };
  const sleeve = new Sculpt();
  sleeve.loft([[-.86, .115, .112, .34], [-.40, .100, .092, .15],
    [-.29, .084, .079, .095], [-.20, .069, .064, .05],
    [-.14, .060, .055, .028], [-.12, .059, .053, .024]], cloth, [0, 0, 0], 'y', 20);
  // Tailored folds follow the forearm rather than forming a stack of bracelets.
  for (const x of [-1, 1]) sleeve.tube([[x * .067, -.34, .171],
    [x * .057, -.27, .151], [x * .048, -.21, .111]], [.003, .005, .002], 0x48766a, 8, 6);
  sleeve.loft([[-.205, .071, .066, .052], [-.19, .071, .065, .047],
    [-.12, .060, .055, .024], [-.095, .057, .050, .020],
    [-.071, .053, .046, .017]], (_point, uv) => uv.y < .1 || uv.y > .95 ? edge : leather, [0, 0, 0], 'y', 20);
  for (const [y, width, z] of [[-.185, .067, .047], [-.087, .054, .018]] as const) {
    sleeve.tube([[-width, y, z], [-width * .72, y, z + width * .7],
      [0, y, z + width * .93], [width * .72, y, z + width * .7], [width, y, z]],
    [.003, .003, .003, .003, .003], edge, 16, 6);
  }
  // Small stitched strap and a muted brass clasp on the outside of each wrist.
  sleeve.tube([[-.058, -.137, .052], [0, -.137, .087], [.058, -.137, .052]],
    [.009, .009, .009], 0x503b2e, 12, 6);
  oval(sleeve, [side * .042, -.137, .079], [.016, .013, .004], 0xb29258);
  oval(sleeve, [side * .042, -.137, .083], [.009, .007, .002], 0x503b2e);
  for (const x of [-.035, -.021, -.007, .007, .021]) {
    sleeve.tube([[x, -.169, .100], [x + .003, -.161, .098]], [.0016, .0016], thread, 2, 5);
  }
  const forearm = sleeve.finish(root, 'first-person.sleeve-and-bracer');

  const hand = (open: boolean): THREE.Mesh => {
    const sculpt = new Sculpt();
    // Continuous tapered wrist, heel and broad knuckle line, with no dark palm disc.
    sculpt.loft([[-.095, .050, .043, .016], [-.06, .052, .037, .013],
      [-.025, .060, .033, .009], [.012, .060, .030, .005],
      [.037, .050, .025, .001], [.046, .037, .018, -.002],
      // Close the knuckle line seen from above on portrait screens.
      [.050, 0, 0, -.004]], leather, [0, 0, 0], 'y', 20);
    oval(sculpt, [-side * .037, -.021, -.006], [.027, .043, .029], leather);
    if (palette.style) gloveBack(sculpt, palette.style, side, leather);
    // Edge piping follows the back of the glove without obscuring its volume.
    for (const sign of [-1, 1]) {
      sculpt.tube([[sign * .035, -.060, .042], [sign * .046, -.021, .037],
        [sign * .039, .022, .030]], [.002, .002, .0015], edge, 8, 5);
    }
    for (let i = 0; i < 4; i++) {
      if (open) {
        // A gentle fan, unequal finger lengths and a relaxed bend at each joint.
        const x = (i - 1.5) * .028;
        const length = [.075, .093, .087, .065][side > 0 ? i : 3 - i]!;
        const tipX = x * 1.20;
        finger(sculpt, [[x, .025, .001], [x * 1.07, .055, -.003],
          [tipX, .034 + length * .72, -.020], [tipX, .030 + length, -.033],
          [tipX, .036 + length, -.037], [tipX, .039 + length, -.039]],
        [.016, .0145, .0125, .010, .006, 0]);
        sculpt.tube([[x, .022, .002], [x * 1.03, .043, -.001], [x * 1.05, .048, -.002]],
          [.0175, .0165, .014], leather, 8, 10);
      } else {
        // Fingers wrap around the actual haft at z=-.042, leaving its centre free.
        const y = .031 - i * .027;
        const reach = [1, 1.06, 1, .86][i]!;
        finger(sculpt, [[side * .037, y, .014], [side * .067 * reach, y, -.014],
          [side * .052 * reach, y, -.060], [side * .009, y, -.074],
          [-side * .003, y, -.074]],
        [.017, .016, .014, .0115, 0]);
        sculpt.tube([[side * .037, y, .015], [side * .054, y, .001], [side * .059, y, -.007]],
          [.018, .0175, .014], leather, 8, 10);
      }
    }
    if (open) {
      finger(sculpt, [[-side * .043, -.022, .003], [-side * .074, .003, -.009],
        [-side * .086, .028, -.027], [-side * .088, .038, -.032],
        [-side * .088, .041, -.034]],
      [.024, .019, .013, .008, 0]);
      sculpt.tube([[-side * .043, -.025, .008], [-side * .063, -.006, .001]],
        [.025, .021], leather, 6, 8);
    } else {
      // Opposed thumb crosses the index finger, instead of floating beside the fist.
      finger(sculpt, [[-side * .039, -.025, .015], [-side * .058, .005, .020],
        [-side * .042, .028, .014], [-side * .012, .023, -.006], [side * .001, .020, -.014]],
      [.021, .019, .015, .012, 0]);
      sculpt.tube([[-side * .039, -.025, .017], [-side * .060, .003, .009]],
        [.025, .023], leather, 6, 8);
    }
    return sculpt.finish(root, open ? 'first-person.open-palm' : 'first-person.tool-grip', .76);
  };
  return { root, sleeve: forearm, open: hand(true), grip: hand(false) };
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
