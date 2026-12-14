import * as THREE from 'three';
import type { TemplePlatform } from '../content/templeElevation';
import { platformTopAt } from '../content/templeElevation';
import { silverfallLakeDistance } from '../content/silverfall';

export function platformContour(p: TemplePlatform): readonly { x: number; y: number }[] {
  return p.outline ?? [{ x: p.x, y: p.y }, { x: p.x + p.w, y: p.y }, { x: p.x + p.w, y: p.y + p.h }, { x: p.x, y: p.y + p.h }];
}

/** A continuous grass cap, sharing the exact standable contour. */
export function silverfallCapGeometry(p: TemplePlatform): THREE.BufferGeometry {
  const points = platformContour(p), contour = points.map(v => new THREE.Vector2(v.x, v.y));
  const triangles = THREE.ShapeUtils.triangulateShape(contour, []);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points.flatMap(v => [v.x, platformTopAt(p, v.x, v.y) / 1000 + .012, v.y]), 3));
  if (p.surfacePlane) {
    const limestoneTurf = p.id.startsWith('highland-limestone-mesa-') && p.top >= 4300
      && Math.hypot(p.surfacePlane[0], p.surfacePlane[1]) < 100;
    const color = p.surfaceTrail ? [1.29, 1.25, 1.08] : limestoneTurf ? [.72, .82, .61] : [1, 1, 1];
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(points.flatMap(() => color), 3));
  }
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(points.flatMap(v => [v.x / 3, v.y / 3]), 2));
  geometry.setIndex(triangles.flatMap(t => [t[2]!, t[1]!, t[0]!])); geometry.computeVertexNormals(); return geometry;
}

/** Small shifts between strata break up sheer walls. The top edge remains
 * exact; the lower rock face varies by at most three source pixels. */
export function silverfallCliffGeometry(p: TemplePlatform): THREE.BufferGeometry {
  const contour = platformContour(p), positions: number[] = [], uv: number[] = [], colors: number[] = [];
  const levels = [0, .27, .68, 1], shifts = [0, .16, -.1, 0];
  const ring = (i: number, level: number) => {
    const v = contour[i % contour.length]!, previous = contour[(i + contour.length - 1) % contour.length]!, next = contour[(i + 1) % contour.length]!;
    const dx = next.x - previous.x, dz = next.y - previous.y, length = Math.hypot(dx, dz) || 1;
    const shift = p.id.includes(':') ? 0 : shifts[level]! * (.7 + .3 * Math.sin(i * 2.1));
    return [v.x + dz / length * shift, (p.bottom + (platformTopAt(p, v.x, v.y) - p.bottom) * levels[level]!) / 1000, v.y - dx / length * shift];
  };
  for (let band = 0; band < 3; band++) for (let i = 0; i < contour.length; i++) {
    const a = ring(i, band), b = ring(i + 1, band), c = ring(i, band + 1), d = ring(i + 1, band + 1);
    const shade = .78 + band * .065 + Math.sin(i * 2.37 + band) * .085;
    const edge = contour[(i + 1) % contour.length]!, start = contour[i]!;
    const alongX = Math.abs(edge.x - start.x) > Math.abs(edge.y - start.y);
    for (const v of [a, c, d, a, d, b]) {
      positions.push(...v); uv.push((alongX ? v[0]! : v[2]!) / 3, v[1]! / 2);
      colors.push(shade * 1.02, shade, shade * .94);
    }
  }
  const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals(); return geometry;
}

interface BankVertex { x: number; z: number; distance: number }
function clip(vertices: readonly BankVertex[], threshold: number, less: boolean): BankVertex[] {
  const output: BankVertex[] = [];
  for (let i = 0; i < vertices.length; i++) {
    const a = vertices[i]!, b = vertices[(i + 1) % vertices.length]!;
    const aIn = less ? a.distance <= threshold : a.distance >= threshold;
    const bIn = less ? b.distance <= threshold : b.distance >= threshold;
    if (aIn) output.push(a);
    if (aIn !== bIn) {
      const t = (threshold - a.distance) / (b.distance - a.distance);
      output.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, distance: threshold });
    }
  }
  return output;
}

/** Clip triangles at a continuous bank contour, rather than overlap tile
 * boxes. The narrow dry strip becomes sand/gravel; depth shades the water. */
export function silverfallLakeGeometry(clearings: readonly string[] = []): { water: THREE.BufferGeometry; bank: THREE.BufferGeometry } {
  const protectedTiles = new Set(clearings);
  const steps = naturalWaterGeometrySteps((x, z) => protectedTiles.has(`${Math.floor(x)},${Math.floor(z)}`) ? 3.5 : silverfallLakeDistance(x, z), { minX: 73, maxX: 149, minZ: 59, maxZ: 144 });
  let result = steps.next(); while (!result.done) result = steps.next(); return result.value;
}

/** Region-sized surfaces build in row bands so neighbour preparation can yield. */
export function* naturalWaterGeometrySteps(distanceAt: (x: number, z: number) => number,
  bounds = { minX: 0, maxX: 160, minZ: 0, maxZ: 160 }): Generator<void, { water: THREE.BufferGeometry; bank: THREE.BufferGeometry }> {
  const vertex = (x: number, z: number): BankVertex => ({ x, z, distance: distanceAt(x, z) });
  const water: BankVertex[] = [], bank: BankVertex[] = [];
  const add = (polygon: BankVertex[], target: BankVertex[]) => {
    for (let i = 1; i + 1 < polygon.length; i++) target.push(polygon[0]!, polygon[i]!, polygon[i + 1]!);
  };
  const width = bounds.maxX - bounds.minX + 1;
  let row = Array.from({ length: width }, (_, i) => vertex(bounds.minX + i, bounds.minZ));
  for (let z = bounds.minZ; z < bounds.maxZ; z++) {
    if ((z - bounds.minZ) % 8 === 7) yield;
    const next = Array.from({ length: width }, (_, i) => vertex(bounds.minX + i, z + 1));
    for (let x = bounds.minX; x < bounds.maxX; x++) {
    const i = x - bounds.minX, a = row[i]!, b = next[i]!, c = next[i + 1]!, d = row[i + 1]!;
    // Most cells are entirely dry or submerged. Clip only shoreline cells.
    if (Math.min(a.distance, b.distance, c.distance, d.distance) > 3) continue;
    if (Math.max(a.distance, b.distance, c.distance, d.distance) < 0) { water.push(a, b, c, a, c, d); continue; }
    for (const triangle of [[a, b, c], [a, c, d]]) {
      add(clip(triangle, 0, true), water);
      add(clip(clip(triangle, 0, false), 3, true), bank);
    }
    }
    row = next;
  }
  const geometry = (vertices: BankVertex[]) => {
    const result = new THREE.BufferGeometry();
    result.setAttribute('position', new THREE.Float32BufferAttribute(vertices.flatMap(v => [v.x, 0, v.z]), 3));
    result.setAttribute('uv', new THREE.Float32BufferAttribute(vertices.flatMap(v => [v.x / 8, v.z / 8]), 2));
    result.setAttribute('bankDistance', new THREE.Float32BufferAttribute(vertices.map(v => v.distance), 1));
    result.computeVertexNormals(); return result;
  };
  return { water: geometry(water), bank: geometry(bank) };
}


/** March between tile centres. A centre sample resolves diagonal saddles
 * without favouring either diagonal. Keep every gameplay tile centre intact. */
export function* tiledWaterSteps(mask: Uint8Array, size: number): Generator<void, THREE.BufferGeometry> {
  const positions: number[] = [], margins: number[] = [];
  const vertex = (i: number, j: number): BankVertex => {
    const x = Math.max(0, Math.min(size, i + .5)), z = Math.max(0, Math.min(size, j + .5));
    const index = Math.min(size-1, Math.floor(z))*size + Math.min(size-1, Math.floor(x));
    const variation = .10*Math.sin(x*1.37 + z*.69) + .06*Math.sin(z*2.13 - x*.83);
    return { x, z, distance: (mask[index] ? -.5 : .5) + variation };
  };
  const emit = (v: BankVertex) => {
    positions.push(v.x, 0, v.z);
    margins.push(-v.distance);
  };
  let row = Array.from({length:size+2}, (_, i) => vertex(i-1,-1));
  for (let j = 0; j <= size; j++) {
    if (j % 16 === 15) yield;
    const next = Array.from({length:size+2}, (_, i) => vertex(i-1,j));
    for (let i = 0; i <= size; i++) {
      const a=row[i]!, b=next[i]!, c=next[i+1]!, d=row[i+1]!;
      if (Math.min(a.distance,b.distance,c.distance,d.distance)>0) continue;
      if (Math.max(a.distance,b.distance,c.distance,d.distance)<0) {
        emit(a); emit(b); emit(c); emit(a); emit(c); emit(d);
        continue;
      }
      const centre = {x:(a.x+c.x)/2, z:(a.z+c.z)/2, distance:(a.distance+b.distance+c.distance+d.distance)/4};
      const corners = [a,b,c,d,a];
      for (let k=0;k<4;k++) {
        const polygon = clip([corners[k]!,corners[k+1]!,centre],0,true);
        for (let t=2;t<polygon.length;t++) {
          emit(polygon[0]!); emit(polygon[t-1]!); emit(polygon[t]!);
        }
      }
    }
    row = next;
  }
  const result = new THREE.BufferGeometry();
  result.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  result.setAttribute('shoreInset',new THREE.Float32BufferAttribute(margins,1));
  result.computeVertexNormals();
  return result;
}
