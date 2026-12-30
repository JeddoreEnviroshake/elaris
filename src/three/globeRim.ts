import type { GameState } from '../simulation/state';
import { WORLD_TILES } from '../config/platform';
import * as THREE from 'three';
import { GlobeBase } from './globeBase';
import {
  GLOBE_CORNER_RADIUS_TILES, globeCentreInAreaTiles, globeGroundRadiusTiles, worldHalfSpanTiles,
} from '../content/snowGlobe';

/**
 * The edge of the snow globe's world (snow-globe-plan.md Phase 2), with a
 * wind-carved snowbank (`GLOBE-ART-HANDOFF.md`, "Globe rim").
 *
 * Snow meshes and the recessed wooden base share a world-centred frame:
 *
 * - `globe-rim.floor`: the pale drift floor between the world's rounded
 *   outline and the foot of the glass, `GLOBE_RIM_DROP_TILES` below the land.
 * - `globe-rim.lip`: the wall that drops from the land's edge to that floor,
 *   following the same rounded outline.
 *
 * The visible stretch follows the player in fixed world coordinates.
 * The corner tips past the curve are rim rock in `terrainAt`, so
 * movement already stops there; this is scenery only.
 */

/** How far the drift floor lies below the land. */
export const GLOBE_RIM_DROP_TILES = 6;
/** Segments per rounded corner and around the glass foot. */
const CORNER_SEGMENTS = 12;
const FOOT_SEGMENTS = 96;

/** The world's rounded outline in the world-centred frame (x east, y south), clockwise. */
export function globeOutlinePoints(): THREE.Vector2[] {
  const half = worldHalfSpanTiles();
  const radius = GLOBE_CORNER_RADIUS_TILES;
  const inner = half - radius;
  const points: THREE.Vector2[] = [];
  // Corner centres in order: south-east, south-west, north-west, north-east.
  const corners: Array<[number, number, number]> = [[inner, inner, 0], [-inner, inner, Math.PI / 2], [-inner, -inner, Math.PI], [inner, -inner, Math.PI * 1.5]];
  for (const [cx, cy, start] of corners) {
    for (let step = 0; step <= CORNER_SEGMENTS; step += 1) {
      const angle = start + step / CORNER_SEGMENTS * Math.PI / 2;
      points.push(new THREE.Vector2(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius));
    }
  }
  return points;
}

// Tiling wind ripples, powder grain and scattered bright inclusions. Bake once
// into a small linear map so both meshes use a single ordinary texture read.
function driftMap() {
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  let seed = 317;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x * 2 * Math.PI / size, v = y * 2 * Math.PI / size;
    const wave = Math.sin(u + 3*v + 1.4*Math.sin(u)) + .42*Math.sin(2*u + 7*v + Math.sin(3*u));
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    const grain = seed / 4294967296;
    const light = grain > .99 ? 255 : 194 + wave*24 + grain*17;
    const i = (y*size+x)*4;
    data[i] = light;
    data[i+1] = Math.min(255,light+5);
    data[i+2] = Math.min(255,light+10);
    data[i+3] = 255;
  }
  const map = new THREE.DataTexture(data,size,size);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

// Older saves that retained a whole corner as land need the crest moved
// to the outer square there, so the snow cannot bury an existing building.
function savedCorners(state?: GameState) {
  const corners = new Set<string>();
  if (!state) return corners;
  const last = Math.floor(worldHalfSpanTiles()/WORLD_TILES);
  for (const sx of [-1,1]) for (const sz of [-1,1]) {
    const key = [sx*last,sz*last].join(',');
    const area = state.currentArea.key === key ? state.currentArea : state.visitedAreas[key];
    if (area?.landClearingTiles?.includes([sx>0 ? WORLD_TILES-1 : 0,sz>0 ? WORLD_TILES-1 : 0].join(','))) {
      corners.add([sx,sz].join(','));
    }
  }
  return corners;
}

function snowbank(outline: THREE.Vector2[], retained: Set<string>) {
  const half = worldHalfSpanTiles(), inner = half - GLOBE_CORNER_RADIUS_TILES;
  const positions: number[] = [], colors: number[] = [], uv: number[] = [], indices: number[] = [];
  const tint = new THREE.Color();
  const width = 8;
  const stations: number[] = [];
  outline.forEach((start,i) => {
    const end = outline[(i+1)%outline.length]!;
    const steps = Math.ceil(start.distanceTo(end)/3);
    for (let j=0;j<steps;j++) {
      const p = start.clone().lerp(end,j/steps);
      const normal = p.clone().sub(p.clone().clampScalar(-inner,inner)).normalize();
      // Saved tips keep the original square terrain and need an offset.
      const beyond = Math.min(
        normal.x ? (half-Math.abs(p.x))/Math.abs(normal.x) : Infinity,
        normal.y ? (half-Math.abs(p.y))/Math.abs(normal.y) : Infinity,
      );
      const saved = Math.min(Math.abs(p.x),Math.abs(p.y)) >= inner &&
        retained.has([Math.sign(p.x),Math.sign(p.y)].join(','));
      const offset = saved ? beyond + .8 : 0;
      const ripple = Math.sin(p.x*.57 + p.y*.49);
      const h = .36 + .065*ripple + .11*Math.sin((p.x+p.y)*.24);
      const toe = saved ? 0 : .4*Math.sin(p.x*.36-p.y*.41) + .14*ripple;
      const shoulder = 1.5;
      const seat = offset+shoulder;
      stations.push(p.x+normal.x*seat,p.y+normal.y*seat,normal.x,normal.y);
      const row = (distance: number, y: number, color: number) => {
        const x = p.x + normal.x*(offset+distance), z = p.y + normal.y*(offset+distance);
        positions.push(x,y,z);
        tint.setHex(color);
        colors.push(tint.r,tint.g,tint.b);
        uv.push((x+.45*y)/7,(z+.65*y)/7);
      };
      row(-1.24+toe,-.21,0x7c96aa);
      row(-.54+toe*.76,h*.26,0xb2c8da);
      row(.04+toe*.24,h*.84,0xe6f3fc);
      row(.38+toe*.18,h,0xffffff);
      row(shoulder*.68,h*.6,0xdceaf2);
      row(shoulder,-.12,0xf0f6f9);
      row(shoulder+.24,-1.32,0x90adc3);
      row(shoulder+.46,-GLOBE_RIM_DROP_TILES-.1,0x6d91ad);
    }
  });
  const count = positions.length/3;
  for (let i=0;i<count;i+=width) for (let j=0;j<width-1;j++) {
    const a = i+j, b = (i+width)%count+j;
    indices.push(a,b,a+1,a+1,b,b+1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(indices);
  g.computeVertexNormals();

  // Repeat just enough indices to span the join in one contiguous draw.
  // Pick the nearest stretch on area changes, never on camera movement.
  const stride = (width-1)*6;
  const rows = count/width;
  const span = Math.ceil(rows/5);
  g.setIndex(indices.concat(indices.slice(0,span*stride)));
  function select(x: number,z: number) {
    let nearest = 0, best = Infinity;
    for (let i=0;i<rows;i++) {
      const base = i*width*3;
      const dx = positions[base]! - x, dz = positions[base+2]! - z;
      const distance = dx*dx + dz*dz;
      if (distance < best) {
        nearest = i;
        best = distance;
      }
    }
    const start = (nearest + rows - Math.floor(span/2)) % rows;
    g.setDrawRange(start*stride,span*stride);
  }
  return { geometry: g, select, stations: new Float32Array(stations) };
}

export class GlobeRim {
  readonly group = new THREE.Group();
  private readonly map = driftMap();
  private readonly floorMaterial = new THREE.MeshStandardMaterial({ color: 0xc1d7e9, roughness: 1, map: this.map });
  private readonly lipMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, map: this.map });
  private lastX = NaN;
  private lastY = NaN;
  private readonly selectBank: (x: number,z: number) => void;
  private readonly base: GlobeBase;

  constructor(state?: GameState) {
    this.group.name = 'globe-rim';
    this.group.visible = false;
    const outline = globeOutlinePoints();
    const foot = new THREE.Shape();
    foot.absarc(0,0,globeGroundRadiusTiles(),0,Math.PI*2,false);
    foot.holes.push(new THREE.Path(outline.map(p => new THREE.Vector2(p.x,-p.y))));
    const geometry = new THREE.ShapeGeometry(foot,FOOT_SEGMENTS/2);
    geometry.rotateX(-Math.PI/2);
    const uv = geometry.getAttribute('uv');
    const position = geometry.getAttribute('position');
    const footRadius = globeGroundRadiusTiles();
    for (let i=0;i<uv.count;i++) {
      uv.setXY(i,uv.getX(i)/7,-uv.getY(i)/7);
      // The drift piles up against the glass at its actual ground line.
      if (Math.hypot(position.getX(i),position.getZ(i)) > footRadius-1) {
        position.setY(i,GLOBE_RIM_DROP_TILES);
      }
    }
    geometry.computeVertexNormals();
    const floor = new THREE.Mesh(geometry,this.floorMaterial);
    floor.name = 'globe-rim.floor';
    floor.position.y = -GLOBE_RIM_DROP_TILES;
    floor.receiveShadow = true;

    const bank = snowbank(outline,savedCorners(state));
    this.selectBank = bank.select;
    const lip = new THREE.Mesh(bank.geometry,this.lipMaterial);
    lip.name = 'globe-rim.lip';
    for (const mesh of [floor,lip]) {
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      this.group.add(mesh);
    }
    this.base = new GlobeBase(bank.stations,this.group);
  }

  update(visible: boolean, areaX: number, areaY: number, target?: THREE.Vector3, performance = false): void {
    // Even the farthest visible terrain is inside one neighbouring area.
    this.group.visible = visible && (Math.max(Math.abs(areaX),Math.abs(areaY))+1.5)*WORLD_TILES >= worldHalfSpanTiles();
    if (!this.group.visible) return;
    if (areaX !== this.lastX || areaY !== this.lastY) {
      const centre = globeCentreInAreaTiles(areaX,areaY);
      this.group.position.set(centre.x,0,centre.y);
      this.selectBank(areaX*WORLD_TILES,areaY*WORLD_TILES);
      this.lastX = areaX;
      this.lastY = areaY;
    }
    const x = (target?.x ?? WORLD_TILES/2)-this.group.position.x;
    const z = (target?.z ?? WORLD_TILES/2)-this.group.position.z;
    this.base.update(x,z,Math.max(Math.abs(x),Math.abs(z)) > worldHalfSpanTiles()-48,performance);
  }

  dispose(): void {
    this.base.dispose();
    for (const child of this.group.children) (child as THREE.Mesh).geometry.dispose();
    this.floorMaterial.dispose();
    this.lipMaterial.dispose();
    this.map.dispose();
  }
}
