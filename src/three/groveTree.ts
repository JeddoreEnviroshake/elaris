import * as THREE from 'three';
import { dressOak, forestLook, oakSprays } from './forest';
import { Sculpt, surface, type Point } from './characterSculpt';

/** A broken crown made of shallow leaf fans. Each fan has a shaded lower
 * skirt, a sunlit crest and folded sprays sharing the same opaque material. */
export function oakFan(crown: Sculpt, center: Point, phase: number, size: number, detailed: boolean): void {
  const [x, y, z] = center;
  if (forestLook) return oakSprays(crown,center,phase,size,detailed);
  const geometry = new THREE.IcosahedronGeometry(1, 1);
  const pos = geometry.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const a = pos.getX(i), b = pos.getY(i), c = pos.getZ(i);
    const lip = Math.sin(a * 7 + phase) * Math.cos(c * 6 - phase);
    pos.setXYZ(i, a * (1 + lip * .17), b * .56 + lip * .16 + a * .11, c * (1 + lip * .16));
  }
  crown.add(geometry, p => {
    const light = p.y + (y - 3.85) * .24 + p.z * .09;
    return light > .45 ? 0xb4c85d : light > .19 ? 0x83ad47 : light > -.09 ? 0x538640 :
      light > -.35 ? 0x32683e : 0x214c39;
  }, center, [size, size, size * .88], [0, phase, .08]);

  const vertices: number[] = [], uv: number[] = [], indices: number[] = [];
  for (let j = 0; j < (detailed ? 12 : 7); j++) {
    const angle = phase + j * 2.4, dx = Math.cos(angle), dz = Math.sin(angle);
    const height = Math.sin(j * 4 + phase) * .24;
    const reach = .91 + .11 * Math.cos(j * 5 + phase);
    const k = vertices.length / 3;
    for (const [r, w, h] of [[.56,0,.09],[.91,-.14,0],[.97,0,.10],[.91,.14,0],[1.22,0,-.12]] as const) {
      vertices.push(r * reach * dx - w * dz, height + h, r * reach * dz + w * dx);
      uv.push(w, r);
    }
    indices.push(k,k+2,k+1, k,k+3,k+2, k+1,k+2,k+4, k+2,k+3,k+4);
  }
  crown.add(surface(vertices, uv, indices), p => p.y > .12 ? 0x7ba846 : p.y > -.1 ? 0x477d38 : 0x2d603b,
    [x,y,z], [size,size,size * .88], [0,phase,0]);
}

export function createGroveTree(variant: number): THREE.Group {
  const root = new THREE.Group(); root.name = 'grove.sculpted-oak';
  const bark = new Sculpt(), leaves = new Sculpt();
  const bend = (variant - .5) * .54;
  bark.loft([[0,.42,.36],[.16,.31,.29],[.55,.22,.21,.03],[1.4,.18,.17,bend],
    [2.3,.15,.14,bend*.6],[3.25,.09,.09,-.1],[4.1,.025,.025,-.14]],
    p => p.y < .2 ? 0x463d2e : p.x > .05 ? 0x846444 : 0x514231, [0,0,0], 'y', 10);
  for (let i = 0; i < 7; i++) {
    const phase = i * 2.4 + variant * 3;
    const radius = i === 6 ? .16 : 1.22 - i * .075 + .17 * Math.sin(i + variant * 6);
    const x = radius * Math.cos(phase), z = radius * Math.sin(phase);
    const y = 2.98 + i * .29 + .19 * Math.cos(i * 3 + variant * 4);
    bark.tube([[0,1.38+i*.19,bend*(1-i/6)],[x*.56,y-.79,z*.4],[x,y,z]],
      [.135,.08,.02], i%2 ? 0x62462e : 0x725538, 8, 6);
    oakFan(leaves, [x,y,z], phase, 1.18, true);
    for (const side of [-1,1]) {
      const bx = x + Math.cos(phase + side * 1.1) * .78;
      const bz = z + Math.sin(phase + side * 1.1) * .78;
      if (forestLook) bark.tube([[x*.75,y-.36,z*.72],[x,y,z],[bx,y-.32+side*.16,bz]],
        [.057,.041,.009],0x66513d,4,4);
      oakFan(leaves, [bx,y-.32+side*.16,bz], phase+side, .68, true);
    }
  }
  for (let i=0; i<5; i++) {
    const a = i * Math.PI * .4, x = Math.cos(a), z = Math.sin(a);
    bark.tube([[x*.12,.47,z*.12],[x*.38,.12,z*.38],[x*.79,-.02,z*.79]],
      [.13,.085,.005], 0x55422e, 5, 5);
  }
  const trunk = bark.finish(root, 'grove.oak-bark', .98);
  const crown = leaves.finish(root, 'grove.oak-crown', .96);
  (crown.material as THREE.MeshStandardMaterial).emissive.setHex(0x486737);
  (crown.material as THREE.MeshStandardMaterial).emissiveIntensity = .12;
  if (forestLook) dressOak(trunk,crown);
  root.rotation.y = variant * Math.PI * 2;
  root.scale.set(.86+variant*.21, .96+Math.sin(variant*7)*.13, .86+variant*.21);
  return root;
}
