/** Original seamless surface atlas. No packages or runtime texture painting.
 * Regenerate with: node scripts/generate-route-surfaces.mjs
 * RGB = colour/normal, A = occlusion/roughness. Four tiles, four-pixel gutters.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const size = 512, tile = 256, gutter = 4, inner = tile - gutter * 2;
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const hash = (x, y, seed = 0) => {
  let n = Math.imul(x + seed * 11, 374761393) ^ Math.imul(y - seed * 7, 668265263);
  n = Math.imul(n ^ n >>> 13, 1274126177); return ((n ^ n >>> 16) >>> 0) / 4294967295;
};
const mod = (x, n) => (x % n + n) % n;
function noise(u, v, n, seed) {
  const x = u * n, y = v * n, ix = Math.floor(x), iy = Math.floor(y);
  const fx = smooth(0, 1, x - ix), fy = smooth(0, 1, y - iy);
  const at = (a, b) => hash(mod(a, n), mod(b, n), seed);
  return (at(ix, iy) * (1 - fx) + at(ix + 1, iy) * fx) * (1 - fy)
    + (at(ix, iy + 1) * (1 - fx) + at(ix + 1, iy + 1) * fx) * fy;
}
function cells(u, v, n, seed) {
  const x = u * n, y = v * n, ix = Math.floor(x), iy = Math.floor(y);
  let first = 10, second = 10, id = 0;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const a = ix + dx, b = iy + dy, key = hash(mod(a, n), mod(b, n), seed);
    const px = a + .18 + key * .64, py = b + .18 + hash(mod(a, n), mod(b, n), seed + 1) * .64;
    const d = Math.hypot((x - px) * 1.05, y - py);
    if (d < first) { second = first; first = d; id = key; } else second = Math.min(second, d);
  }
  return { first, edge: second - first, id };
}

const colour = Buffer.alloc(size * size * 4), surface = Buffer.alloc(size * size * 4);
for (let kind = 0; kind < 4; kind++) {
  const heights = new Float32Array(inner * inner), colours = new Float32Array(inner * inner * 4);
  for (let y = 0; y < inner; y++) for (let x = 0; x < inner; x++) {
    const u = x / inner, v = y / inner;
    const broad = noise(u, v, 4, 19), mid = noise(u, v, 16, 27), fine = noise(u, v, 64, 53);
    const grain = hash(x, y, 71), i = y * inner + x;
    let rgb, height, ao = 1;
    if (kind === 0) { // turf, short fibres and mineral soil underneath
      const bare = smooth(.58, .78, broad * .6 + mid * .4);
      const fibre = Math.pow(noise(u, v, 110, 7), 2) * .15;
      rgb = [82 + bare * 17, 105 - bare * 6, 67 + bare * 4];
      const shade = .84 + mid * .18 + grain * .12 + fibre;
      rgb = rgb.map(c => c * shade); height = mid * .15 + fine * .16 + fibre;
    } else if (kind === 1) { // compacted earth and scattered rounded gravel
      const pebble = cells(u, v, 26, 13), small = cells(u, v, 58, 23);
      const pebbleMask = (1 - smooth(.035, .07 + pebble.id * pebble.id * .28, pebble.first)) * smooth(.54, .8, pebble.id);
      const grit = (1 - smooth(.08, .23, small.first)) * .35;
      const shade = .8 + mid * .25 + grain * .15;
      rgb = [125, 118, 102].map((c, channel) => c * shade * (1 - pebbleMask) + (111 + pebble.id * 25 - channel * 3) * pebbleMask);
      height = mid * .08 + fine * .08 + pebbleMask * .55 + grit * .14; ao = .88 + .12 * smooth(0, .18, pebble.edge);
    } else if (kind === 2) { // weathered limestone: seams, fissures, mineral grain
      const rock = cells(u + .025 * Math.sin(v * Math.PI * 4), v, 6, 33);
      const layer = Math.abs(Math.sin(v * Math.PI * 8 + Math.sin(u * Math.PI * 2) * .58 + mid * .22));
      const crack = 1 - smooth(.013, .055, rock.edge), seam = 1 - smooth(.015, .095, layer);
      const mineral = smooth(.5, .8, noise(u, v, 22, 97));
      const shade = .77 + broad * .19 + fine * .15 + grain * .1 - crack * .10 - seam * .12;
      rgb = [133 + mineral * 12, 136 + mineral * 4, 128 - mineral * 5].map(c => c * shade);
      height = broad * .29 + mid * .25 + fine * .06 - crack * .10 - seam * .12;
      ao = 1 - crack * .12 - seam * .10;
    } else { // old paving, irregular joints and chipped aggregate
      const row = Math.floor(v * 4), dx = u * 4 + (row % 2) * .5;
      const edge = Math.min(mod(dx, 1), 1 - mod(dx, 1), mod(v * 4, 1), 1 - mod(v * 4, 1));
      const joint = 1 - smooth(.008, .065 + fine * .025, edge);
      const slab = hash(Math.floor(dx) % 4, row, 59);
      const shade = .81 + slab * .16 + mid * .13 + grain * .1 - joint * .3;
      rgb = [141, 141, 128].map(c => c * shade); height = mid * .1 + fine * .055 - joint * .24;
      ao = 1 - joint * .24;
    }
    heights[i] = height;
    colours.set([...rgb, ao], i * 4);
  }
  if (kind === 0) { // hundreds of fine bent blades, with subtle relief
    for (let blade = 0; blade < 3100; blade++) {
      const x = hash(blade, 1, 5) * inner, y = hash(blade, 2, 5) * inner;
      const angle = hash(blade, 3, 5) * Math.PI * 2, length = 2 + hash(blade, 4, 5) * 10;
      const light = hash(blade, 5, 5);
      for (let step = 0; step < length; step += .6) {
        const t = step / length, bend = t * t * 2;
        const px = mod(Math.round(x + Math.cos(angle) * step + bend), inner);
        const py = mod(Math.round(y + Math.sin(angle) * step), inner), i = py * inner + px;
        heights[i] += .08 * (1 - t);
        const pigment = light < .1 ? [136, 131, 91] : [85 + light * 20, 108 + light * 22, 60 + light * 14];
        for (let c = 0; c < 3; c++) colours[i * 4 + c] = colours[i * 4 + c] * .6 + pigment[c] * .4;
      }
    }
  }
  for (let y = 0; y < tile; y++) for (let x = 0; x < tile; x++) {
    const px = mod(x - gutter, inner), py = mod(y - gutter, inner), i = py * inner + px;
    const at = (a, b) => heights[mod(b, inner) * inner + mod(a, inner)];
    const nx = (at(px - 1, py) - at(px + 1, py)) * (kind === 0 ? 1.5 : 2.1);
    const ny = (at(px, py - 1) - at(px, py + 1)) * (kind === 0 ? 1.5 : 2.1), nz = 1;
    const length = Math.hypot(nx, ny, nz), target = ((Math.floor(kind / 2) * tile + y) * size + kind % 2 * tile + x) * 4;
    for (let c = 0; c < 3; c++) colour[target + c] = Math.round(clamp(colours[i * 4 + c], 0, 255));
    colour[target + 3] = Math.round(colours[i * 4 + 3] * 255);
    surface[target] = Math.round((nx / length * .5 + .5) * 255);
    surface[target + 1] = Math.round((ny / length * .5 + .5) * 255);
    surface[target + 2] = Math.round((nz / length * .5 + .5) * 255);
    surface[target + 3] = Math.round((kind === 0 ? .94 : kind === 1 ? .91 : .84) * 255 - heights[i] * 16);
  }
}

const crcTable = Array.from({ length: 256 }, (_, i) => {
  let c = i; for (let j = 0; j < 8; j++) c = c & 1 ? 0xedb88320 ^ c >>> 1 : c >>> 1; return c >>> 0;
});
function chunk(name, data) {
  const type = Buffer.from(name), all = Buffer.concat([type, data]);
  let crc = 0xffffffff; for (const byte of all) crc = crcTable[(crc ^ byte) & 255] ^ crc >>> 8;
  const header = Buffer.alloc(4), tail = Buffer.alloc(4); header.writeUInt32BE(data.length); tail.writeUInt32BE((crc ^ 0xffffffff) >>> 0);
  return Buffer.concat([header, all, tail]);
}
function png(data) {
  const header = Buffer.alloc(13); header.writeUInt32BE(size, 0); header.writeUInt32BE(size, 4); header[8] = 8; header[9] = 6;
  const rows = Buffer.alloc((size * 4 + 1) * size);
  const paeth = (a, b, c) => {
    const p = a + b - c, da = Math.abs(p - a), db = Math.abs(p - b), dc = Math.abs(p - c);
    return da <= db && da <= dc ? a : db <= dc ? b : c;
  };
  for (let y = 0; y < size; y++) {
    let best, bestScore = Infinity, bestFilter = 0;
    for (let filter = 0; filter < 5; filter++) {
      const line = Buffer.alloc(size * 4); let score = 0;
      for (let x = 0; x < size * 4; x++) {
        const i = y * size * 4 + x, a = x >= 4 ? data[i - 4] : 0, b = y ? data[i - size * 4] : 0;
        const c = y && x >= 4 ? data[i - size * 4 - 4] : 0;
        const prediction = filter === 1 ? a : filter === 2 ? b : filter === 3 ? Math.floor((a + b) / 2) : filter === 4 ? paeth(a, b, c) : 0;
        const v = (data[i] - prediction + 256) % 256; line[x] = v; score += Math.min(v, 256 - v);
      }
      if (score < bestScore) { best = line; bestScore = score; bestFilter = filter; }
    }
    rows[y * (size * 4 + 1)] = bestFilter; best.copy(rows, y * (size * 4 + 1) + 1);
  }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header), chunk('IDAT', zlib.deflateSync(rows, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
const out = path.join(root, 'src/three/assets'); fs.mkdirSync(out, { recursive: true });
for (const [name, data] of [['route-colour', colour], ['route-surface', surface]]) {
  const bytes = png(data); fs.writeFileSync(path.join(out, `${name}.png`), bytes); console.log(`${name}.png: ${bytes.length} bytes`);
}
