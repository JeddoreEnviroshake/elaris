import * as THREE from 'three';
import { CraftGeometry } from './craftGeometry';

type Site = { x: number; z: number };
type Style = 'earth' | 'fire' | 'water' | 'cave' | 'vault' | 'crypt' | 'bastion';
const rock = { earth: 0x364338, fire: 0x483332, water: 0x263e48, cave: 0x293b40,
  vault: 0x433a36, crypt: 0x393448, bastion: 0x334856 };

/** Linear albedo worn at the edges, with mineral bands and chipped pits. */
export function weatherStone(mesh: THREE.Mesh): void {
  const size = 96;
  const data = new Uint8Array(size * size * 4);
  let seed = 311;
  const rand = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296);
  for (let y=0; y<size; y++) for (let x=0; x<size; x++) {
    const edge = Math.min(x, y, size-1-x, size-1-y);
    const vein = Math.sin(.32*y + .12*x + Math.sin(.15*x) + rand()*.6);
    const shade = 193 + 14*vein + 18*Math.sin(.14*x-.18*y) + rand()*37
      - (edge < 1 + rand()*3 ? 49 : 0) - (rand() < .025 ? 71 : 0);
    const i = (y*size+x)*4;
    data[i] = data[i+1] = data[i+2] = Math.min(255,shade);
    data[i+3] = 255;
  }
  const map = new THREE.DataTexture(data,size,size);
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  (mesh.material as THREE.MeshStandardMaterial).map = map;
}

/** A single inward-facing canopy and two instanced wall courses. No shadow maps. */
export function undergroundVault(style: Style, walls: Site[]): THREE.Group {
  const group = new THREE.Group();
  group.name = 'underground.vault';
  const stone = new THREE.Color(rock[style]);
  const roof = new THREE.PlaneGeometry(164, 164, 54, 54);
  roof.rotateX(Math.PI / 2);
  const v = roof.getAttribute('position');
  for (let i = 0; i < v.count; i++) {
    v.setY(i, 9 + Math.sin(i * 13.7) * .72 + Math.cos(i * .47) * .48);
  }
  const ceiling = new THREE.Mesh(roof, new THREE.MeshStandardMaterial({
    color: stone.clone().multiplyScalar(.6), flatShading: true, roughness: 1,
  }));
  ceiling.position.set(80, 0, 80);
  group.add(ceiling);
  const matrix = new THREE.Matrix4();
  for (const rubble of [false, true]) {
    const geometry = rubble ? new THREE.IcosahedronGeometry(1) : new THREE.BoxGeometry();
    const mesh = new THREE.InstancedMesh(geometry, new THREE.MeshStandardMaterial({
      color: stone, flatShading: true, roughness: 1,
    }), walls.length);
    walls.forEach(({x, z}, i) => {
      const noise = .5 + .5 * Math.sin(x * 36.7 + z * 78.2);
      const base = style === 'cave' ? 1.65 : ['earth','fire','water'].includes(style) ? 2.98 : 2.24;
      if (rubble) {
        const radius = .74 + noise * .46;
        matrix.makeRotationY(i).scale(new THREE.Vector3(radius, 1.5 + noise, radius));
        matrix.setPosition(x, style === 'cave' ? 3.14 : 6.6 + noise, z);
      } else matrix.makeScale(1, 11 - base, 1).setPosition(x, (11 + base) / 2, z);
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, new THREE.Color().setScalar(.78 + noise * .42));
    });
    group.add(mesh);
  }
  return group;
}

// Lamp pools and dark edges baked into the existing tile colours.
export function tintDeepStone(color: THREE.Color, x: number, z: number, wall: boolean): void {
  const moss = x < 74 && z < 65;
  const aisle = x === 80 && z >= 84;
  const pool = Math.pow(.5 + .5 * Math.cos((z - 4) * Math.PI / 4), 3);
  const patina = Math.sin(x * .83 + z * .37) * .08 + Math.cos(z * .61 - x * .28) * .07;
  color.multiplyScalar((wall ? .48 : aisle ? .95 : .72) + patina);
  color.r *= moss ? .66 : 1.04;
  color.b *= moss ? 1.08 : .94;
  if (z >= 100 && z < 140 && x >= 78 && x <= 82)
    { color.r += .62 * pool; color.g += .32 * pool; color.b += .09 * pool; }
}

/** Thresholds sit in the wall returns. The gallery and central aisle stay clear. */
export function dressChokingDeep(vault: THREE.Group): void {
  const stone = new CraftGeometry(), glow = new CraftGeometry();
  const jade = 0x79ffca, gold = 0xcda259, bark = 0x57422e;
  const gates: [number, number][] = [[80.5,140],[80.5,132],[80.5,124],[80.5,116],[80.5,108],[80.5,100],
    [80.5,84],[71.5,84],[51.5,52],[35.5,84],[80.5,54],[80.5,26],[88.5,84]];
  for (const [x,z] of gates) {
    const grand = z <= 100 || z === 140;
    const h = grand ? 4.8 : 3.65;
    for (const sign of [-1,1]) {
      const a = x + sign * 1.97;
      stone.add(new THREE.CylinderGeometry(.46,.54,h,8),0x586451,[a,h/2,z]);
      for (const y of [.22,.6,h-.43,h-.12]) {
        stone.box([a,y,z],[1.14,.21,1.14],0x8a896a);
        stone.box([a,y+.13,z],[1.05,.045,1.05],gold);
      }
      stone.box([x+sign*1.35,h-.28,z],[1.62,.36,.78],0x72775e,[0,0,-sign*.7]);
      stone.box([a-sign*.48,2.08,z],[.27,.7,.42],0x303e35);
      glow.add(new THREE.OctahedronGeometry(1),z > 100 ? 0xffbc54 : jade,
        [a-sign*.67,2.13,z],[.15,.39,.17]);
      if (grand) {
        stone.tube([[a+sign*.9,8.5,z],[a,6,z+.6],[a-sign*.83,5.6,z+.55],[a-sign*.4,4.2,z+.64]],.14,bark);
        for(let i=0;i<4;i++) {
          const b = a - sign * i * .24;
          stone.tube([[b,5.78,z+.55],[b+.08,5,z+.64],[b,4.7-.47*Math.sin(i+z),z+.6]],.038,0x476440);
        }
      }
    }
    stone.box([x,h,z],[5.2,.58,1.06],0x69745c);
    stone.box([x,h+.36,z],[5.55,.19,1.28],0xaca382);
    stone.box([x,h,z],[.96,.96,1.23],0x354738,[0,0,Math.PI/4]);
    for (const s of [-1,1]) {
      stone.ring([x,h,z+s*.63],.39,.044,gold,[0,0,0]);
      glow.add(new THREE.OctahedronGeometry(1),jade,[x,h,z+s*.65],[.16,.31,.09]);
    }
  }

  // Paired basalt guardian reliefs flank the shaft and the Warden's sanctum.
  for (const z of [84,26]) for (const s of [-1,1]) {
    const x = 80.5 + s * 4.7;
    stone.box([x,3.8,z-.36],[3.5,7.6,1.1],0x38463f);
    stone.box([x,4.4,z+.22],[2.45,3.6,.65],0x747b63);
    for(const side of [-1,1]) {
      stone.box([x+side*.62,4.95,z+.65],[1.32,.46,.5],0xaca27a,[0,0,side*.28]);
      glow.box([x+side*.63,4.58,z+.59],[.68,.115,.12],jade,[0,0,side*.17]);
      stone.box([x+side*1.36,3.4,z+.25],[.33,3.5,.61],gold);
    }
    stone.box([x,4.14,z+.66],[.39,1.42,.72],0x939578);
    for(let i=-2;i<=2;i++) stone.box([x+i*.38,2.92,z+.56],[.31,1.68-Math.abs(i)*.32,.38],0x566454);
    stone.box([x,6.25,z+.24],[3.54,.44,1.4],gold);
    glow.add(new THREE.OctahedronGeometry(.52),jade,[x,6.28,z+1]);
  }
  // The root room is being pulled apart by a buried tree.
  for(let i=0;i<13;i++) {
    const x=47+i*1.95, z=53+(i*7)%10;
    stone.tube([[x+3,9.3,z+1],[x+1,6.8,z],[x-1,6,z+1],[x-2,4.8,z]],.24,bark);
    for(let j=0;j<3;j++) {
      const y=3.2+Math.sin(i+j)*.86;
      stone.tube([[x-1,6,z+1],[x-2,4.8,z],[x-2+j*.43,y,z+j*.28]],.055,0x536939);
      glow.add(new THREE.OctahedronGeometry(.075),jade,[x-2+j*.43,y,z+j*.28]);
    }
  }
  for(const r of [2.9,3.12,4.16]) stone.ring([80.5,.036,91.5],r,.033,gold);
  for(let i=0;i<16;i++) {
    const a=i*Math.PI/8;
    stone.box([80.5+Math.sin(a)*3.63,.034,91.5+Math.cos(a)*3.63],[.38,.025,.38],gold,[0,a+Math.PI/4,0]);
  }
  // Scree and moss hug the foot of the masonry outside the walking line.
  for (const [left,right,start,end] of [[79,82,100,140],[70,91,84,100],[46,73,52,64],[50,53,30,52]] as const) {
    for (const x of [left,right]) for (let z=start;z<end;z++) {
      if ((x===82 && z>=118 && z<122) || (z>=86 && z<97) || Math.cos(z*13+x)<-.24) continue;
      for(let j=0;j<4;j++) {
        const radius=.07+.055*(1+Math.sin(z*32+j*x));
        stone.add(new THREE.IcosahedronGeometry(1), j===1 ? 0x526338 : 0x62614d,
          [x+(x===left?1:-1)*j*.06,.025,z+j*.23],[radius,radius*.86,radius*1.35],[0,z+j,.14]);
      }
    }
  }
  const surfaces=stone.finish(vault,'deep.carvings');
  weatherStone(surfaces[0]!);
  for(const mesh of glow.finish(vault,'deep.lanterns')) {
    const mat=mesh.material as THREE.MeshStandardMaterial;
    mat.emissive.setHex(0xffefce); mat.emissiveIntensity=.32;
    surfaces.push(mesh);
  }
  for(const mesh of surfaces) mesh.castShadow=false;
}

