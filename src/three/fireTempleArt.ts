import * as THREE from 'three';
import { FIRE_TEMPLE_LAYOUT, FORGE_HALL, FORGE_HALL_PIT } from '../content/fireTemple';
import type { TileRect } from '../content/templeParts';

function distanceFromRect(x: number, z: number, rect: TileRect): number {
  return Math.max(rect.x - x, x - (rect.x + rect.w - 1), rect.y - z, z - (rect.y + rect.h - 1), 0);
}

/** Paint the existing instances. The palette is expressed as a tint over the shell's vertex colours. */
function tintForgeHallTile(color: THREE.Color, x: number, z: number, wall: boolean, base: THREE.Color): boolean {
  const fromHall = distanceFromRect(x, z, FORGE_HALL);
  if (fromHall > (wall ? 2 : 1)) return false;

  const fromPit = distanceFromRect(x, z, FORGE_HALL_PIT);
  const wear = .88 + ((x * 19 + z * 43 + x * z * 3) % 17) * .016;
  let pigment: number;
  if (wall) {
    pigment = (x + z) % 5 === 0 ? 0x62504a : 0x4f4242;
  } else if (fromPit === 1) {
    pigment = 0x36282a; // Dark coping marks the last full tile before the drop.
  } else if (fromPit === 2) {
    pigment = (x + z) % 3 === 0 ? 0xad7652 : 0x8f5e43;
  } else if (z === 107 && x <= 72) {
    pigment = 0xb78559; // Braziers, west.
  } else if (z === 107 && x >= 88) {
    pigment = 0xc5a985; // Measure, east.
  } else if (x === 71 && z <= 106) {
    pigment = 0x789699; // Cooling, north-west.
  } else if (x === 80 && (z >= 113 || z <= 98)) {
    pigment = 0xa27a59; // Ash Walk and the Forge door.
  } else {
    pigment = (x * 7 + z * 3) % 5 === 0 ? 0x766158 : 0x675653;
  }
  const strength = fromHall === 2 ? .36 : fromHall === 1 && wall ? .85 : 1;
  tintTile(color, base, pigment, wear, strength);
  return true;
}

function tintTile(color: THREE.Color, base: THREE.Color, pigment: number, wear: number, strength = 1): void {
  const original = color.r;
  color.setHex(pigment);
  color.setRGB(color.r * wear / base.r, color.g * wear / base.g, color.b * wear / base.b);
  color.r = THREE.MathUtils.lerp(original, color.r, strength);
  color.g = THREE.MathUtils.lerp(original, color.g, strength);
  color.b = THREE.MathUtils.lerp(original, color.b, strength);
}

const ash = { floor: 0x625650, wall: 0x4d403c, trim: 0x917960, inlay: 0xb08c6a };
const braziers = { floor: 0x73584d, wall: 0x533b37, trim: 0x9c664a, inlay: 0xb78559 };
const measure = { floor: 0x75675b, wall: 0x564841, trim: 0x988269, inlay: 0xc5a985 };
const cooling = { floor: 0x5f6668, wall: 0x434e54, trim: 0x738e94, inlay: 0x9eafb1 };
const forge = { floor: 0x62524f, wall: 0x493c3b, trim: 0x9e6e53, inlay: 0xb78559 };
const arena = { floor: 0x5e5353, wall: 0x463b40, trim: 0x7d6d66, inlay: 0xa48b77 };
const sanctum = { floor: 0x76665c, wall: 0x554741, trim: 0x9e7b5d, inlay: 0xc1a37c };
type Palette = typeof ash;

const palettes: Partial<Record<string, Palette>> = {
  vestibule: ash,
  'b-slits': braziers, 'b-mural': braziers, 'b-chain': braziers,
  'm-window': measure, 'm-pair': measure,
  'c-channels': cooling, 'c-block': cooling,
  forge, colossus: arena, exit: sanctum,
};
const paintedRooms = FIRE_TEMPLE_LAYOUT.chambers.flatMap(chamber => {
  const palette = palettes[chamber.id];
  return palette ? chamber.rooms.map(rect => ({ rect, palette })) : [];
});

const controls = FIRE_TEMPLE_LAYOUT.parts.flatMap(part => {
  switch (part.kind) {
    case 'brazier':
      return [{ x: part.x, y: part.y, w: 1, h: 1, color: part.sequence?.index === 1 ? 0xb3a28d : 0xb78559 }];
    case 'seal-stone':
      return [{ x: part.x, y: part.y, w: part.w ?? 1, h: part.h ?? 1, color: measure.inlay }];
    case 'target-sigil':
    case 'pressure-plate':
      return [{ x: part.x, y: part.y, w: 1, h: 1, color: cooling.inlay }];
    case 'mana-well':
      return [{ ...part.rect, color: cooling.trim }];
    default:
      return [];
  }
});

/** The hall's lip and guide colors continue into each wing on the same tile batches. */
export function tintFireTempleTile(color: THREE.Color, x: number, z: number, wall: boolean, base: THREE.Color): void {
  if (tintForgeHallTile(color, x, z, wall, base)) return;

  let palette = ash;
  let distance = 9;
  for (const room of paintedRooms) {
    const fromRoom = distanceFromRect(x, z, room.rect);
    if (fromRoom >= distance) continue;
    palette = room.palette;
    distance = fromRoom;
  }
  const wear = .86 + ((x * 19 + z * 43 + x * z * 3) % 17) * .018;
  const pigment = wall ? ((x + z) % 7 === 0 ? palette.trim : palette.wall) : floorPigment(x, z, palette);
  tintTile(color, base, pigment, wear);
}

function floorPigment(x: number, z: number, palette: Palette): number {
  // Bright lava and a dark, solid coping give every channel a consistent edge cue.
  let nearLava = false;
  for (const rect of FIRE_TEMPLE_LAYOUT.chasms) {
    const distance = distanceFromRect(x, z, rect);
    if (distance === 1) return 0x36282a;
    if (distance === 2) nearLava = true;
  }
  const control = controls.find(rect => distanceFromRect(x, z, rect) === 0);
  if (control) return control.color;
  if (nearLava) return palette.trim;

  if (palette === arena && z <= 44) {
    // The combat floor has muted iron bands. Slag keeps the brightest orange.
    const spine = Math.abs(x - 89);
    if (spine === 12 || z === 23 || z === 39) return palette.trim;
    if (spine === 0 && z % 3 === 0) return palette.inlay;
  } else if (palette === sanctum) {
    if (x <= 96 && z <= 16 && Math.abs(x - 89) + Math.abs(z - 9) === 3) return palette.inlay;
    if (x === 122 || z === 11 || z === 138) return (x + z) % 8 === 0 ? palette.inlay : palette.trim;
  } else if (palette === cooling || palette === forge) {
    const route = palette === forge ? 85 : z >= 69 ? 68 : z >= 56 ? 74 : 64;
    if (x === route && z % 3 !== 0) return palette.inlay;
  } else if (palette === measure) {
    if (x === 111 || (z === 107 && x >= 93)) return (x + z) % 4 === 0 ? palette.inlay : palette.trim;
  } else if (palette === braziers) {
    if (z === 107 || (x === 47 && z >= 84)) return palette.trim;
  } else if (x === 80 && z >= 120) {
    return z % 6 === 0 ? palette.inlay : palette.trim;
  }
  return palette.floor;
}

/** Bake a dark clinker crust and branching molten seams into one opaque surface map. */
export function createFireTempleLavaMap(channel = false): THREE.DataTexture {
  const width = 128, height = channel ? 32 : 128;
  const cellsX = channel ? 12 : 7, cellsZ = channel ? 2 : 5;
  const pixels = new Uint8Array(width * height * 4);
  const sites = Array.from({ length: cellsX * cellsZ }, (_, index) => ({
    x: index % cellsX + .23 + ((index * 37) % 13) * .045,
    z: Math.floor(index / cellsX) + .18 + ((index * 17) % 11) * .057,
  }));
  for (let row = 0; row < height; row++) for (let column = 0; column < width; column++) {
    const u = (column + .5) / width, v = (row + .5) / height;
    const x = u * cellsX + .11 * Math.sin(v * 27 + u * 11) + .05 * Math.sin(u * 53 - v * 41);
    const z = v * cellsZ + .10 * Math.sin(u * 19 - v * 14) + .06 * Math.sin(v * 46 + u * 31);
    let nearest = Infinity, second = Infinity;
    for (const site of sites) {
      const distance = (x - site.x) ** 2 + (z - site.z) ** 2;
      if (distance < nearest) {
        second = nearest;
        nearest = distance;
      } else if (distance < second) {
        second = distance;
      }
    }
    const heat = 1 - THREE.MathUtils.smoothstep(second - nearest, .015, .20);
    const fromEdge = Math.min(u, 1 - u, v, 1 - v);
    const rim = 1 - THREE.MathUtils.smoothstep(fromEdge, .01, .052);
    const glow = Math.max(heat, rim * .85);
    const grain = Math.sin(91 * u + 121 * v) * Math.cos(137 * u - 88 * v);
    const clinker = THREE.MathUtils.smoothstep(nearest, .06, .55);
    const offset = (row * width + column) * 4;
    pixels[offset] = THREE.MathUtils.lerp(102 + 41 * clinker + 10 * grain, 255, glow);
    pixels[offset + 1] = THREE.MathUtils.lerp(32 + 13 * clinker + 6 * grain, 188, glow ** 1.5);
    pixels[offset + 2] = THREE.MathUtils.lerp(23 + 5 * grain, 47, glow ** 2);
    pixels[offset + 3] = 255;
  }
  return surfaceMap(pixels, width, height, channel ? 'fire-temple.lava-channel' : 'fire-temple.lava-pool');
}

/** Riveted iron with a bronze inlay, baked onto each face of the existing shell box. */
export function createColossusArmorMap(): THREE.DataTexture {
  const size = 64;
  const pixels = new Uint8Array(size * size * 4);
  for (let row = 0; row < size; row++) for (let column = 0; column < size; column++) {
    const x = (column + .5) / size - .5;
    const y = (row + .5) / size - .5;
    const u = Math.abs(x), v = Math.abs(y);
    const edge = .5 - Math.max(u, v);
    const rivet = Math.hypot(u - .365, v - .365);
    const diamond = Math.abs(u + v * .8 - .255);
    const brass = (edge > .075 && edge < .108) || diamond < .022 || rivet < .04;
    const grain = ((column * 19 + row * 31 + column * row * 7) % 23) - 11;
    const shade = grain + y * 26 + (edge < .047 ? -20 : 0) + (rivet < .022 ? 32 : 0);
    const offset = (row * size + column) * 4;
    pixels[offset] = (brass ? 176 : 94) + shade;
    pixels[offset + 1] = (brass ? 125 : 80) + shade;
    pixels[offset + 2] = (brass ? 82 : 75) + shade;
    pixels[offset + 3] = 255;
  }
  return surfaceMap(pixels, size, size, 'fire-temple.colossus-armor');
}

function surfaceMap(pixels: Uint8Array<ArrayBuffer>, width: number, height: number, name: string): THREE.DataTexture {
  const map = new THREE.DataTexture(pixels, width, height);
  map.name = name;
  map.colorSpace = THREE.SRGBColorSpace;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}
