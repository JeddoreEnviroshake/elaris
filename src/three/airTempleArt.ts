import * as THREE from 'three';
import { AIR_TEMPLE_LAYOUT, SOVEREIGN_ARENA } from '../content/airTemple';
import type { TileRect } from '../content/templeParts';

const slate = { floor: 0x748293, wall: 0x4d5b70, trim: 0x8b99aa, inlay: 0xc1c8cf };
const wind = { floor: 0x687d91, wall: 0x425c74, trim: 0x849fb7, inlay: 0xb4d4df };
const threshold = { floor: 0x81788b, wall: 0x5c4f6b, trim: 0x9385a3, inlay: 0xc9b99a };
const earth = { floor: 0x82846f, wall: 0x586653, trim: 0x96a080, inlay: 0xbec49a };
const fire = { floor: 0x796769, wall: 0x59484e, trim: 0x9e746b, inlay: 0xc39072 };
const water = { floor: 0x64848c, wall: 0x405f69, trim: 0x75a3ad, inlay: 0xa8d1d2 };
const crown = { floor: 0x878495, wall: 0x5c5871, trim: 0xa29bb3, inlay: 0xe0d2b2 };
type Palette = typeof slate;

const palettes: Partial<Record<string, Palette>> = {
  'winds-gust': wind, 'winds-chime': wind, 'thresholds-gap': threshold, 'thresholds-seal': threshold,
  'four-earth': earth, 'four-fire': fire, 'four-water': water, 'four-air': wind, exit: crown,
};
const rooms = AIR_TEMPLE_LAYOUT.chambers.flatMap(chamber =>
  chamber.rooms.map(rect => ({ rect, chamber: chamber.id, palette: palettes[chamber.id] ?? slate })));
const sockets = rooms.filter(room => room.chamber.startsWith('four-'));
const fittings = AIR_TEMPLE_LAYOUT.parts.filter(part => part.kind === 'conduit-crystal' || part.kind === 'target-sigil' || part.kind === 'water-valve');

function distanceTo(x: number, z: number, rect: TileRect): number {
  return Math.max(0, rect.x - x, x - rect.x - rect.w + 1, rect.y - z, z - rect.y - rect.h + 1);
}

/** Stone and inlays painted into the existing instanced masonry. */
export function tintAirTempleTile(color: THREE.Color, x: number, z: number, wall: boolean, base: THREE.Color): void {
  let nearest = rooms[0]!;
  let best = Infinity;
  for (const room of rooms) {
    const distance = distanceTo(x, z, room.rect);
    if (distance >= best) continue;
    nearest = room;
    best = distance;
    if (distance === 0) break;
  }
  const { palette, chamber, rect } = nearest;
  const wear = .9 + ((x * 19 + z * 43 + x * z * 3) % 17) * .014;
  const pigment = wall ? ((x + z) % 7 === 0 ? palette.trim : palette.wall) : floorPigment(x, z, chamber, rect, palette);
  color.setHex(pigment);
  color.setRGB(color.r * wear / base.r, color.g * wear / base.g, color.b * wear / base.b);
}

function floorPigment(x: number, z: number, chamber: string, room: TileRect, palette: Palette): number {
  if (fittings.some(part => part.x === x && part.y === z)) return palette.inlay;
  if (AIR_TEMPLE_LAYOUT.chasms.some(gap => distanceTo(x, z, gap) === 1)) {
    // A muted edge inside the arena also borders the intact phase-one decks.
    return distanceTo(x, z, SOVEREIGN_ARENA) === 0 ? 0x97a8ba : 0xc1cfdb;
  }
  if (chamber === 'four' && z <= 80) {
    const socket = sockets.find(({ rect }) => x === rect.x + Math.floor(rect.w / 2));
    if (socket) return socket.palette.inlay;
  }
  if (chamber === 'hub' && z === 106) return x < 78 ? wind.inlay : x > 82 ? threshold.inlay : palette.trim;
  if (chamber === 'exit' && z < 12 && x < 89 && Math.abs(x - 80) + Math.abs(z - 4) === 3) return crown.inlay;
  const center = room.x + Math.floor(room.w / 2);
  if (x === center || (chamber === 'exit' && z === 5)) return (x + z) % 4 === 0 ? palette.inlay : palette.trim;
  return palette.floor;
}

type Pixel = (u: number, v: number) => readonly [number, number, number, number];

function surfaceMap(name: string, size: number, paint: Pixel, repeat = false): THREE.DataTexture {
  const pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    pixels.set(paint((x + .5) / size, (y + .5) / size), (y * size + x) * 4);
  }
  const map = new THREE.DataTexture(pixels, size, size);
  map.name = name; map.colorSpace = THREE.SRGBColorSpace;
  map.magFilter = THREE.LinearFilter; map.minFilter = THREE.LinearMipmapLinearFilter;
  if (repeat) map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.generateMipmaps = true; map.needsUpdate = true;
  return map;
}

/** Painted cloud banks sit on the old chasm planes, below the wind and footing. */
export function createAirCloudMap(): THREE.DataTexture {
  return surfaceMap('air-temple.cloud-banks', 64, (u, v) => {
    const x = u * Math.PI * 2, z = v * Math.PI * 2;
    const banks = Math.sin(x + .6 * Math.cos(z * 2)) + Math.cos(z - x * 2) * .48 + Math.sin(x * 3 + z * 2) * .24;
    const light = THREE.MathUtils.smoothstep(banks, -.55, 1.35);
    return [54 + 63 * light, 66 + 65 * light, 96 + 71 * light, 255];
  }, true);
}

/** The tips point toward +V; UV projection aligns +V with the authored push. */
export function createGustMap(): THREE.DataTexture {
  return surfaceMap('air-temple.gust', 32, (u, v) => {
    const across = Math.abs(u - .5);
    const tip = .79 - across * 1.18;
    const arrow = across < .37 && Math.abs(v - tip) < .055;
    const tail = across < .08 && v > .19 && v < .72;
    return [201, 233, 249, arrow || tail ? 255 : 37];
  }, true);
}

export function createWindWallMap(): THREE.DataTexture {
  return surfaceMap('air-temple.wind-wall', 64, (u, v) => {
    const ripple = Math.sin((5 * v + .35 * Math.sin(u * Math.PI * 4 + v * Math.PI * 2)) * Math.PI * 2);
    const band = THREE.MathUtils.smoothstep(ripple, .10, .9);
    return [129 + 93 * band, 181 + 60 * band, 232 + 23 * band, 135 + 120 * band];
  });
}

export function createSovereignCoreMap(): THREE.DataTexture {
  return surfaceMap('air-temple.sovereign-metal', 64, (u, v) => {
    const x = Math.abs(u - .5), y = Math.abs(v - .5);
    const diamond = x + y;
    const filigree = Math.abs(diamond - .29) < .027 || Math.abs(Math.max(x, y) - .41) < .022;
    const facet = (u > v ? 11 : -9) + Math.sin(u * 130 + v * 97) * 5;
    const base = filigree ? 208 : diamond < .28 ? 146 : 116;
    return [base + facet, base + facet + 8, base + facet + 18, 255];
  });
}
