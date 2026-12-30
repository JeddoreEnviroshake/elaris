import * as THREE from 'three';
import type { TileRect } from '../content/templeParts';
import { SERPENT_BASIN, WATER_TEMPLE_LAYOUT } from '../content/waterTemple';

const porch = { floor: 0x657e82, wall: 0x405a62, trim: 0x819da1, inlay: 0xb5c7bb };
const cloister = { floor: 0x687f83, wall: 0x405f68, trim: 0x8eb0b2, inlay: 0xc3d6cb };
const tides = { floor: 0x727972, wall: 0x465c5a, trim: 0x9caa8b, inlay: 0xc0b58b };
const currents = { floor: 0x5f8489, wall: 0x365965, trim: 0x75a8af, inlay: 0x9dcfd0 };
const echoes = { floor: 0x747c8b, wall: 0x4b536b, trim: 0x9a9bb4, inlay: 0xbab9cf };
const nave = { floor: 0x6b8288, wall: 0x3c5964, trim: 0x81a3ac, inlay: 0xb3c9c9 };
const arena = { floor: 0x596e77, wall: 0x384e5d, trim: 0x73919b, inlay: 0xa7b7ac };
const sanctum = { floor: 0x778482, wall: 0x4b6369, trim: 0xa0ab94, inlay: 0xc9bc94 };
type Palette = typeof porch;
const palettes: Partial<Record<string, Palette>> = {
  vestibule: porch, narthex: porch, hub: cloister, 'tides-pools': tides, 'tides-float': tides,
  'currents-reach': currents, 'currents-eddies': currents, 'echoes-braziers': echoes, 'echoes-crypt': echoes,
  nave, serpent: arena, exit: sanctum,
};
const rooms = WATER_TEMPLE_LAYOUT.chambers.flatMap(chamber => {
  const palette = palettes[chamber.id];
  return palette ? chamber.rooms.map(rect => ({ rect, palette })) : [];
});
const banks = [...WATER_TEMPLE_LAYOUT.chasms, ...WATER_TEMPLE_LAYOUT.waterFloors!.map(floor => floor.rect)];
const fittings = WATER_TEMPLE_LAYOUT.parts.filter(part => part.kind === 'water-valve' || part.kind === 'target-sigil');

function distanceTo(x: number, z: number, rect: TileRect): number {
  return Math.max(0, rect.x - x, x - rect.x - rect.w + 1, rect.y - z, z - rect.y - rect.h + 1);
}

/** Pigment on the existing instanced stone. All tide marks sit on the authored grid. */
export function tintWaterTempleTile(color: THREE.Color, x: number, z: number, wall: boolean, base: THREE.Color): void {
  let palette = porch;
  let best = Infinity;
  for (const room of rooms) {
    const distance = distanceTo(x, z, room.rect);
    if (distance >= best) continue;
    palette = room.palette; best = distance;
    if (!best) break;
  }
  const wear = .89 + ((x * 19 + z * 43 + x * z * 3) % 17) * .014;
  const pigment = wall ? ((x + z) % 7 === 0 ? palette.trim : palette.wall) : floorPigment(x, z, palette);
  color.setHex(pigment);
  color.setRGB(color.r * wear / base.r, color.g * wear / base.g, color.b * wear / base.b);
}

function floorPigment(x: number, z: number, palette: Palette): number {
  if (fittings.some(part => part.x === x && part.y === z)) return palette.inlay;
  let wetBed = false;
  let lip = false;
  for (const bank of banks) {
    const distance = distanceTo(x, z, bank);
    wetBed ||= distance === 0;
    lip ||= distance === 1;
  }
  if (wetBed) return (x + z) % 5 === 0 ? palette.trim : 0x455f6e;
  if (lip) return palette.inlay;
  if (palette === cloister) {
    if (z === 108 && x < 77) return tides.inlay;
    if (z === 108 && x > 83) return currents.inlay;
    if (x === 71 && z < 108) return echoes.inlay;
    if (x === 80 || z === 115) return z % 4 === 0 ? palette.inlay : palette.trim;
  } else if (palette === arena && distanceTo(x, z, SERPENT_BASIN) === 2) {
    return palette.trim;
  } else if (palette === sanctum && z < 8 && Math.abs(x - 102) + Math.abs(z - 3) === 3) {
    return palette.inlay;
  } else if ((palette === tides && z === 108) || (palette === echoes && x === 67)
    || (palette === nave && x === 85) || (palette === porch && x === 80)
    || (palette === sanctum && (x === 51 || z === 95))) {
    return (x + z) % 4 === 0 ? palette.inlay : palette.trim;
  }
  return palette.floor;
}

type Pixel = (u: number, v: number, x: number, y: number, pixels: Uint8Array, offset: number) => void;

function surfaceMap(name: string, size: number, paint: Pixel, repeat = false): THREE.DataTexture {
  const pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const offset = (y * size + x) * 4;
    paint((x + .5) / size, (y + .5) / size, x, y, pixels, offset);
    pixels[offset + 3] = 255;
  }
  const map = new THREE.DataTexture(pixels, size, size);
  map.name = name; map.colorSpace = THREE.SRGBColorSpace;
  map.magFilter = THREE.LinearFilter; map.minFilter = THREE.LinearMipmapLinearFilter;
  if (repeat) map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.generateMipmaps = true; map.needsUpdate = true;
  return map;
}

/** Static, tileable reflections. Existing water geometry carries the level changes. */
export function createTempleWaterMap(): THREE.DataTexture {
  return surfaceMap('water-temple.ripples', 64, (u, v, _x, _y, pixels, i) => {
    const s = u * Math.PI * 2, t = v * Math.PI * 2;
    const waves = Math.sin(3 * t + s + .8 * Math.sin(3 * s - t)) + .56 * Math.sin(2 * s - 2 * t);
    const crest = THREE.MathUtils.smoothstep(waves, .63, 1.47);
    pixels[i] = 51 + 105 * crest;
    pixels[i + 1] = 116 + 102 * crest;
    pixels[i + 2] = 145 + 83 * crest;
  }, true);
}

/** The arrows are paint on the existing translucent current strip. +V is downstream. */
export function createTempleFlowMap(): THREE.DataTexture {
  return surfaceMap('water-temple.current', 32, (u, v, _x, _y, pixels, i) => {
    const across = Math.abs(u - .5);
    const chevron = .73 - across * 1.05;
    const arrow = across < .34 && Math.abs(v - chevron) < .06;
    const wake = Math.abs(v - chevron + .18) < .035 && across < .32;
    const value = arrow ? 250 : wake ? 173 : 106;
    pixels[i] = pixels[i + 1] = pixels[i + 2] = value;
  }, true);
}

/** Scales and silver edges on the serpent's existing segments. */
export function createTideSerpentScaleMap(): THREE.DataTexture {
  return surfaceMap('water-temple.serpent-scales', 64, (u, v, x, y, pixels, i) => {
    const row = Math.floor(v * 5);
    const across = Math.abs((u * 4 + (row % 2) * .5) % 1 - .5);
    const arc = .79 - across * across * 1.8;
    const edge = 1 - THREE.MathUtils.smoothstep(Math.abs(v * 5 % 1 - arc), .035, .16);
    const grain = ((x * 17 + y * 29 + x * y * 7) % 19) - 9;
    pixels[i] = 47 + 93 * edge + grain;
    pixels[i + 1] = 84 + 94 * edge + grain;
    pixels[i + 2] = 92 + 100 * edge + grain;
  });
}
