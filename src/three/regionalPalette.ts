import type { AreaThemeId } from '../simulation/state';

export const REGIONAL_SCENE_PALETTE = {
  forest: { sky: 0x8db39a, ground: 0x31533d, patch: 0x234631, accent: 0x648d52 },
  mountain: { sky: 0xbac8c3, ground: 0x526154, patch: 0x465048, accent: 0x7d8b7e },
  meadow: { sky: 0xb7d9c3, ground: 0x66834c, patch: 0x547642, accent: 0x9aaa5c },
  thicket: { sky: 0x91b59e, ground: 0x3b6045, patch: 0x2c4f38, accent: 0x71955b },
  marsh: { sky: 0x9aada2, ground: 0x4c6253, patch: 0x3e554a, accent: 0x778865 },
  elaris: { sky: 0xa8d2bc, ground: 0x507345, patch: 0x33583e, accent: 0x78965a },
} satisfies Record<AreaThemeId, { sky: number; ground: number; patch: number; accent: number }>;

export interface RegionalArtPalette {
  readonly tree: 'oak' | 'silverwood' | 'fir' | 'thorn' | 'willow';
  readonly bark: readonly [number, number];
  readonly foliage: readonly [number, number, number];
  readonly ground: readonly [number, number];
  readonly soil: number;
  readonly grass: readonly [number, number];
  readonly water: { readonly shallow: number; readonly deep: number; readonly foam: number };
  readonly fogScale: number;
  readonly coverDensity: number;
}

/** Presentation pigments only; world themes, resource weights and saves remain
 * authoritative. Generated and authored areas use the same regional language. */
export const REGIONAL_ART: Readonly<Record<AreaThemeId, RegionalArtPalette>> = {
  elaris: { tree: 'oak', bark: [0x514b36,0x7c6445], foliage: [0x587c59,0x6b8c64,0x8da67b],
    ground: [0x526c49,0x869464], soil: 0x6b6045, grass: [0x344b35,0x9eaf6e],
    water: { shallow:0x6f9884,deep:0x285666,foam:0xb4bc98 }, fogScale:1, coverDensity:105 },
  meadow: { tree: 'oak', bark: [0x68543c,0x97815a], foliage: [0x627b42,0x94a861,0xc1be7d],
    ground: [0x637344,0xa8ad6d], soil: 0x897653, grass: [0x566438,0xc2bd7d],
    water: { shallow:0x89ad93,deep:0x426f72,foam:0xd0cfac }, fogScale:1.06, coverDensity:120 },
  forest: { tree: 'silverwood', bark: [0x6a786f,0xc2c4a1], foliage: [0x375e52,0x568276,0x84ab8d],
    ground: [0x314e3d,0x6a8053], soil: 0x645443, grass: [0x2f5446,0x8da66f],
    water: { shallow:0x659895,deep:0x294e64,foam:0xb3c7ac }, fogScale:.87, coverDensity:110 },
  mountain: { tree: 'fir', bark: [0x4c5149,0x82836a], foliage: [0x3d5f59,0x63817a,0x91a596],
    ground: [0x606765,0xa0a28b], soil: 0x6e6252, grass: [0x69755f,0xb0b191],
    water: { shallow:0x89aaaa,deep:0x3e6577,foam:0xd2d6c4 }, fogScale:1.10, coverDensity:36 },
  thicket: { tree: 'thorn', bark: [0x524337,0x887051], foliage: [0x4a6550,0x78845d,0xb69775],
    ground: [0x4c5f42,0x8b8c61], soil: 0x81634e, grass: [0x4e6040,0xabb078],
    water: { shallow:0x889b80,deep:0x455d60,foam:0xc4be97 }, fogScale:.92, coverDensity:100 },
  marsh: { tree: 'willow', bark: [0x47594e,0x8a947b], foliage: [0x42675e,0x6d9485,0xa0b49a],
    ground: [0x3c5c51,0x7d9273], soil: 0x4a5140, grass: [0x405e4f,0xb0b48a],
    water: { shallow:0x7d9c83,deep:0x355a5b,foam:0xc3c5a1 }, fogScale:.82, coverDensity:115 },
};
