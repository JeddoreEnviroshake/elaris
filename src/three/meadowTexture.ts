/**
 * Code-painted, seamlessly tiling meadow turf. Replaces the 2.5 MB
 * painted-meadow.png: the same quiet sage/olive grass seen from above, built
 * from a fixed seed so every client paints identical ground.
 *
 * meadowMaterial() samples this at 0.115 tiles per world unit and then mutes
 * it heavily (30% of its chroma, 68% pulled toward a fixed dark green), so the
 * texture mainly contributes a fine light/dark brushwork rhythm. Colours and
 * contrast are matched to the PNG it replaces (mean ~#637d30, luma spread ~0.05).
 */

/** Deterministic PRNG so the turf never differs between sessions or players. */
function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Periodic value noise: `period` lattice cells span the tile, so it wraps. */
function periodicNoise(random: () => number, period: number): (u: number, v: number) => number {
  const lattice = Float32Array.from({ length: period * period }, random);
  const at = (x: number, y: number) => lattice[((y % period + period) % period) * period + ((x % period + period) % period)]!;
  return (u, v) => {
    const x = u * period, y = v * period;
    const ix = Math.floor(x), iy = Math.floor(y);
    let fx = x - ix, fy = y - iy;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    const top = at(ix, iy) + (at(ix + 1, iy) - at(ix, iy)) * fx;
    const bottom = at(ix, iy + 1) + (at(ix + 1, iy + 1) - at(ix, iy + 1)) * fx;
    return top + (bottom - top) * fy;
  };
}

const rgb = (r: number, g: number, b: number, a = 1) => `rgba(${r | 0},${g | 0},${b | 0},${a})`;

/** Each scanline blends two horizontal lattice rows. Reuse their samples
 * until the next cell instead of looking up four corners per octave per
 * pixel. Keep double precision here so rounding into the canvas is unchanged. */
function noiseRows(random: () => number, period: number, size: number) {
  const noise = periodicNoise(random, period);
  let top = new Float64Array(size), bottom = new Float64Array(size), cell = -2;
  const result = new Float64Array(size);
  const fill = (row: Float64Array, index: number) => {
    for (let x = 0; x < size; x++) row[x] = noise(x / size, index / period);
  };
  return (y: number) => {
    const v = y / size * period, index = Math.floor(v);
    if (index !== cell) {
      if (index === cell + 1) [top, bottom] = [bottom, top];
      else fill(top, index);
      fill(bottom, index + 1);
      cell = index;
    }
    const f = v - index, weight = f * f * (3 - 2 * f);
    for (let x = 0; x < size; x++) result[x] = top[x]! + (bottom[x]! - top[x]!) * weight;
    return result;
  };
}

/** Paint the turf onto a square canvas of `size` pixels (power of two). */
export function paintMeadow(canvas: HTMLCanvasElement, size = 1024, seed = 0x4d454144): void {
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d');
  if (!context) return;
  const random = mulberry32(seed);
  const unit = size / 1024;

  // 1. Ground: mottled sage-olive from three octaves of wrapping noise.
  const broad = noiseRows(random, 6, size), mid = noiseRows(random, 18, size), fine = noiseRows(random, 64, size);
  const image = context.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    const a = broad(y), b = mid(y), c = fine(y);
    for (let x = 0; x < size; x++) {
      const n = a[x]! * 0.5 + b[x]! * 0.32 + c[x]! * 0.18;
      const shade = 0.88 + n * 0.3;
      const i = (y * size + x) * 4;
      image.data[i] = 94 * shade; image.data[i + 1] = 120 * shade; image.data[i + 2] = 45 * shade; image.data[i + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);

  // Every mark is drawn again one tile over when it crosses an edge, so the
  // brushwork continues seamlessly across the repeat.
  const wrapped = (x: number, y: number, reach: number, draw: (x: number, y: number) => void) => {
    for (const dx of [-size, 0, size]) {
      for (const dy of [-size, 0, size]) {
        const px = x + dx, py = y + dy;
        if (px + reach < 0 || px - reach > size || py + reach < 0 || py - reach > size) continue;
        draw(px, py);
      }
    }
  };

  // 2. Low leafy clumps (the clover-like patches in the painted original).
  const clumps = periodicNoise(random, 10);
  for (let i = 0; i < 260; i++) {
    const x = random() * size, y = random() * size;
    if (clumps(x / size, y / size) < 0.5) continue;
    const radius = (14 + random() * 26) * unit;
    const tone = 0.92 + random() * 0.2;
    wrapped(x, y, radius * 1.4, (cx, cy) => {
      for (let leaf = 0; leaf < 34; leaf++) {
        const angle = random() * Math.PI * 2, distance = Math.sqrt(random()) * radius;
        context.fillStyle = rgb(118 * tone, 150 * tone, 46 * tone, 0.42);
        context.beginPath();
        context.arc(cx + Math.cos(angle) * distance, cy + Math.sin(angle) * distance, (1.6 + random() * 2.6) * unit, 0, Math.PI * 2);
        context.fill();
      }
    });
  }

  // 3. Grass tufts: long, thin blades fanning out of one root and sweeping
  // over at the tip, a soft shadow stroke under each lit blade.
  const tufts = periodicNoise(random, 14);
  /** Tapered blade whose direction turns by `curl` radians from root to tip. */
  const blade = (x: number, y: number, length: number, angle: number, curl: number, width: number, colour: string) => {
    const bendX = x + Math.sin(angle) * length * 0.55, bendY = y - Math.cos(angle) * length * 0.55;
    const tipX = bendX + Math.sin(angle + curl) * length * 0.5, tipY = bendY - Math.cos(angle + curl) * length * 0.5;
    const nx = Math.cos(angle) * width, ny = Math.sin(angle) * width;
    context.fillStyle = colour;
    context.beginPath();
    context.moveTo(x - nx, y - ny);
    context.quadraticCurveTo(bendX - nx * 0.55, bendY - ny * 0.55, tipX, tipY);
    context.quadraticCurveTo(bendX + nx * 0.55, bendY + ny * 0.55, x + nx, y + ny);
    context.closePath();
    context.fill();
  };
  for (let i = 0; i < 4200; i++) {
    const x = random() * size, y = random() * size;
    if (random() > 0.45 + tufts(x / size, y / size) * 0.7) continue;
    const blades = 5 + Math.floor(random() * 9);
    const lean = -0.35 + (random() - 0.5) * 0.9;
    const sweep = (random() < 0.5 ? -1 : 1) * (0.5 + random() * 0.7);
    const tuftLength = (30 + random() * 34) * unit;
    wrapped(x, y, tuftLength * 1.2, (px, py) => {
      const local = mulberry32((x * 7919 + y * 104729) | 0);
      for (let b = 0; b < blades; b++) {
        const angle = lean + (local() - 0.5) * 1.5;
        const length = tuftLength * (0.55 + local() * 0.5);
        const curl = sweep * (0.6 + local() * 0.6);
        const width = (0.9 + local() * 1.1) * unit;
        const rootX = px + (local() - 0.5) * 6 * unit, rootY = py + (local() - 0.5) * 4 * unit;
        const light = local() < 0.6;
        const tone = light ? 1.12 + local() * 0.32 : 0.78 + local() * 0.12;
        blade(rootX + unit * 1.5, rootY + unit, length, angle, curl, width * 1.3, rgb(72, 94, 34, 0.16));
        blade(rootX, rootY, length, angle, curl, width, rgb(98 * tone, 126 * tone, 46 * tone, light ? 0.62 : 0.45));
      }
    });
  }

  // 4. A few dry straw blades for warmth.
  for (let i = 0; i < 14; i++) {
    const x = random() * size, y = random() * size;
    const length = (24 + random() * 22) * unit, lean = (random() - 0.5) * 2.2;
    wrapped(x, y, length + 4, (px, py) => blade(px, py, length, lean, 0.4, 0.9 * unit, rgb(176, 160, 96, 0.75)));
  }
}
