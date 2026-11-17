import * as THREE from 'three';
import { Sculpt, type Point } from './characterSculpt';

/** Original broad-canopied oaks for the starter grove: branching silhouettes,
 * scalloped masses and small leaf sprays, in two merged surface draws. */
export function createGroveTree(variant: number): THREE.Group {
  const root = new THREE.Group(); root.name = 'grove.sculpted-oak';
  const bark = new Sculpt(), leaves = new Sculpt();
  bark.loft([[0, .38, .31], [.16, .29, .27], [.55, .22, .21, .03], [1.4, .17, .17, .08],
    [2.3, .14, .14, .02], [3.25, .085, .09, -.1], [4.1, .025, .025, -.14]],
    p => p.x > .05 ? 0x7c6445 : 0x514b36, [0, 0, 0], 'y', 10);
  const boughs: Point[] = [[-1.05, 3.3, .15], [.95, 3.55, -.15], [-.2, 4.65, -.2],
    [-.6, 4.05, -.85], [.6, 4.3, .8], [-.6, 3.85, .9], [.75, 3.9, -.95]];
  boughs.forEach(([x, y, z], index) => {
    bark.tube([[.02, 1.55 + index * .10, 0], [x * .45, 2.9, z * .5], [x, y, z]], [.14, .09, .018], 0x64553b, 9, 6);
    const geometry = new THREE.IcosahedronGeometry(1, 2), positions = geometry.getAttribute('position');
    for (let i = 0; i < positions.count; i++) {
      const px = positions.getX(i), py = positions.getY(i), pz = positions.getZ(i);
      const shape = 1 + Math.sin(px * 11 + index) * Math.sin(py * 9 + pz * 8) * .10;
      positions.setXYZ(i, px * shape, py * shape, pz * shape);
    }
    // Keep the source's smooth radial normals after the small silhouette warp.
    leaves.add(geometry, p => {
      const light = p.y + p.x * -.25 + Math.sin(p.x * 12 + p.z * 9) * .1;
      return light > .45 ? index % 2 ? 0x8da67b : 0x84a879 : light < -.25 ? 0x587c59 : index % 2 ? 0x6b8c64 : 0x62895f;
    }, [x, y, z], [1.1 + (index % 3) * .12, .94 + (index % 2) * .23, 1.04], [0, index * 1.6, .08]);
    for (let spray = 0; spray < 7; spray++) {
      const angle = spray * 2.4 + index, px = x + Math.cos(angle) * 1.05, pz = z + Math.sin(angle) * 1.05;
      const py = y + Math.sin(angle * 1.4) * .55;
      leaves.leaf([px, py, pz], [px + Math.cos(angle) * .35, py + .19, pz + Math.sin(angle) * .35], .09,
        spray % 2 ? 0x839b5c : 0x587e4c, .04);
    }
  });
  for (const side of [-1, 1]) bark.tube([[side * .12, .4, .04], [side * .38, .1, .25], [side * .69, -.025, .35]],
    [.13, .10, .005], 0x5d533b, 7, 6);
  bark.finish(root, 'grove.oak-bark', .98);
  const crown = leaves.finish(root, 'grove.oak-crown', .96);
  (crown.material as THREE.MeshStandardMaterial).emissive.setHex(0x536d41);
  (crown.material as THREE.MeshStandardMaterial).emissiveIntensity = .14;
  root.rotation.y = variant * Math.PI * 2;
  root.scale.setScalar(.87 + variant * .2);
  return root;
}
