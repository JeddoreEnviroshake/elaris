import * as THREE from 'three';
import { Sculpt, surface, type Point } from './characterSculpt';
import type { EquipmentDefinition } from '../content/equipment';
import type { ToolKind, ToolDefinition } from '../config/balance';

export type FirstPersonTool = ToolKind | 'hands';
export type FirstPersonToolTier = ToolDefinition['tier'];

export interface FirstPersonArm {
  readonly root: THREE.Group;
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
  sleeve.loft([[-.49, .103, .095, .19], [-.40, .100, .092, .15],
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
  sleeve.finish(root, 'first-person.sleeve-and-bracer');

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
  return { root, open: hand(true), grip: hand(false) };
}

export interface FirstPersonToolModel {
  readonly root: THREE.Group;
  readonly string?: THREE.Line;
  readonly arrow?: THREE.Group;
}

/** Painted tool silhouettes retain the same material tiers as the inventory. */
export function createFirstPersonTool(kind: Exclude<FirstPersonTool, 'hands'>, tier: FirstPersonToolTier): FirstPersonToolModel {
  const root = new THREE.Group();
  root.name = `first-person.tool-${kind}`;
  root.position.z = -.042;
  const wood = 0x795239, leather = 0x514032, brass = 0xc5a366;
  const edge = tier === 'wooden' ? 0xb08c56 : tier === 'stone' ? 0x858e88 : 0xb2bfbc;
  const core = tier === 'wooden' ? 0x79553a : tier === 'stone' ? 0x555f5c : 0x667b7c;
  const sculpt = new Sculpt();
  const haft = (bottom: number, top: number): void => {
    sculpt.loft([[bottom, 0, 0], [bottom + .015, .022, .023], [top, .018, .02], [top + .012, 0, 0]], wood);
    for (const y of [-.045, -.012, .021, .054]) sculpt.tube([[-.021, y, .004], [0, y, .025], [.021, y, .004]],
      [.005, .005, .005], leather, 5, 5);
  };
  if (kind === 'axe') {
    haft(-.20, .38);
    sculpt.ellipsoid([.035, .31, 0], [.075, .082, .045], core);
    sculpt.loft([[.20, .03, .023], [.22, .11, .027], [.31, .16, .025], [.40, .11, .025], [.42, .03, .02]],
      edge, [-.11, 0, 0], 'y', 8);
    sculpt.tube([[.045, .25, .03], [.05, .31, .041], [.045, .38, .03]], [.012, .014, .012], brass, 7, 6);
  } else if (kind === 'pick') {
    haft(-.22, .37);
    sculpt.tube([[-.30, .20, 0], [-.20, .31, 0], [0, .35, 0], [.20, .31, 0], [.30, .20, 0]],
      [.003, .025, .042, .025, .003], edge, 18, 8);
    sculpt.ellipsoid([0, .34, .012], [.045, .06, .044], core);
  } else if (kind === 'sickle') {
    haft(-.16, .20);
    sculpt.tube([[0, .18, 0], [-.14, .24, 0], [-.19, .36, 0], [-.12, .44, 0], [.02, .45, 0], [.12, .38, 0]],
      [.032, .038, .035, .028, .019, .001], edge, 23, 8);
  } else if (kind === 'sword') {
    haft(-.15, .13);
    sculpt.ellipsoid([0, -.17, 0], [.035, .036, .029], brass);
    sculpt.tube([[-.13, .12, .012], [0, .14, 0], [.13, .12, .012]], [.018, .022, .018], brass, 10, 7);
    sculpt.loft([[.15, .045, .018], [.20, .045, .018], [.52, .034, .012], [.64, 0, 0]], edge, [0, 0, 0], 'y', 4);
    sculpt.tube([[0, .18, .019], [0, .48, .013], [0, .56, .006]], [.007, .005, .001], core, 8, 5);
  } else if (kind === 'rod') {
    // Cork grip, a small reel, then a long pole tapering up and away.
    sculpt.tube([[0, -.16, 0], [0, .06, 0]], [.026, .024], 0xa77a4c, 6, 7);
    sculpt.add(new THREE.CylinderGeometry(.04, .04, .03, 10), 0x7d8584, [.035, .0, .0], [1, 1, 1], [0, 0, Math.PI / 2]);
    sculpt.tube([[0, .06, 0], [0, .40, -.10], [0, .78, -.28]], [.016, .010, .004], wood, 16, 6);
  } else if (kind === 'staff') {
    haft(-.35, .43);
    sculpt.tube([[0, .35, 0], [-.07, .44, 0], [-.06, .53, 0], [0, .57, 0], [.06, .53, 0], [.07, .44, 0], [0, .35, 0]],
      [.016, .016, .014, .012, .014, .016, .016], brass, 22, 7);
    sculpt.add(new THREE.OctahedronGeometry(.058), 0x9ec4c5, [0, .48, 0], [.7, 1.15, .7]);
  } else if (kind === 'bow') {
    sculpt.tube([[0, -.37, -.10], [-.035, -.24, -.08], [0, 0, 0], [-.035, .24, -.08], [0, .37, -.10]],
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
    const shaft = new Sculpt();
    shaft.tube([[0, 0, 0], [0, 0, -.55]], [.004, .004], 0xb7a278, 3, 6);
    shaft.add(new THREE.ConeGeometry(.014, .05, 4), 0xaebbb7, [0, 0, -.57], [1, 1, 1], [-Math.PI / 2, 0, 0]);
    for (const side of [-1, 1]) shaft.leaf([0, 0, -.035], [side * .024, 0, -.10], .012, 0xe0d6b8, .002);
    shaft.finish(arrow, 'first-person.arrow-shaft-and-feathers');
    root.add(arrow);
    return { root, string, arrow };
  }
  sculpt.finish(root, `first-person.${kind}-surface`);
  return { root };
}
