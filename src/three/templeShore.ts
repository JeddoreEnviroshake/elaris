import * as THREE from 'three';
import { ELARIS_WATER_TEMPLE as lake, elarisAuthoredWaterAt } from '../content/elarisWaters';
import { artNoise } from './visualNoise';

/** All coordinates are local to the island. Keep the southern landing clear. */
export function templeShorePatches() {
  const patches: { x: number; z: number; size: number; rock: boolean }[] = [];
  for (const inner of [false, true]) {
    const count = inner ? 32 : 86;
    for (let i = 0; i < count; i++) {
      const angle = (i + .32 * artNoise(41,i,1)) * Math.PI * 2 / count;
      const offset = artNoise(72,i,2) * .65;
      const x = Math.sin(angle) * (inner ? lake.islandRadiusX + .82 + offset : lake.lakeRadiusX - .65 - offset);
      const z = Math.cos(angle) * (inner ? lake.islandRadiusY + .82 + offset : lake.lakeRadiusY - .65 - offset);
      if (z > 0 && Math.abs(x) < 2.4) continue;
      if (elarisAuthoredWaterAt(lake.tileX + Math.round(x), lake.tileY + Math.round(z)) !== 'shallow-water') continue;
      const cluster = artNoise(195, Math.floor(i / 4), inner ? 1 : 0);
      if (cluster < .28 && Math.abs(x) > 5) continue;
      patches.push({ x, z, size: .55 + artNoise(74,i,1) * .66, rock: i % 3 === 0 });
    }
  }
  return patches;
}

/** One static draw for both banks. Facet colours are baked at construction. */
export function templeShore(): THREE.Mesh {
  const positions: number[] = [], colors: number[] = [];
  const color = new THREE.Color();
  function point(x: number, y: number, z: number, tint: number) {
    positions.push(x,y,z);
    color.setHex(tint);
    colors.push(color.r,color.g,color.b);
  }
  for (const [i, patch] of templeShorePatches().entries()) {
    const { x, z, size } = patch;
    if (patch.rock) {
      for (let j = 0; j < 3; j++) {
        const r = size * [.68,.38,.23][j]!;
        const cx = x + j * .49 * size, cz = z + (j % 2) * .34;
        const h = r * (.55 + artNoise(82,i,j));
        const ring = (k: number, top: boolean, face: number) => {
          const a = k * Math.PI * .4 + i;
          const width = top ? .63 : 1;
          point(cx + r * (Math.cos(a)*width + (top ? .14 : 0)),
            top ? h * (.81 + .16*Math.sin(a)) : -.09, cz + Math.sin(a)*width*r*.82,
            top ? [0x909182,0x636f68,0x515f62,0x798682,0x999786][face]! : 0x364848);
        };
        for (let k = 0; k < 5; k++) {
          ring(k,false,k); ring(k,true,k); ring(k+1,false,k);
          ring(k+1,false,k); ring(k,true,k); ring(k+1,true,k);
          ring(k+1,true,k); ring(k,true,k); point(cx,h,cz, i % 2 ? 0x87945d : 0xb9b6a0);
        }
      }
    } else {
      for (let j = 0; j < 16; j++) {
        const a = j * 2.4 + i, dx = Math.cos(a), dz = Math.sin(a);
        const radius = size * artNoise(12,i,j) * .59;
        const bx = x + dx*radius, bz = z + dz*radius;
        const h = size * (.38 + .69 * artNoise(89,i,j));
        const w = size * .066;
        point(bx-dz*w,-.065,bz+dx*w,0x304839);
        point(bx+dz*w,-.065,bz-dx*w,0x476349);
        point(bx+dx*h*.38,h,bz+dz*h*.38,j%4 ? 0xb3bd63 : 0xe1bf68);
      }
      // Copper seed heads above the blades, crossed to read from either bank.
      for (const side of [-1,1]) {
        const bx = x + side*.14, h = size*(1.1+side*.11);
        for (const [dx,dz] of [[.035,0],[0,.035]] as const) {
          point(bx-dx*.4,-.04,z-dz*.4,0x485837);
          point(bx+dx*.4,-.04,z+dz*.4,0x485837);
          point(bx,h,z,0xaba94d);
          point(bx-dx,h*.83,z-dz,0x8c4c21);
          point(bx+dx,h*.83,z+dz,0x8c4c21);
          point(bx,h*1.05,z,0xf5c371);
        }
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors,3));
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  mesh.name = 'elaris.temple-shore';
  return mesh;
}
