import type { TemplePlatform } from './templeElevation';
import { splitbackPlatforms } from './splitbackRidge';
import { paleTablePlatforms } from './paleTable';
import { emberTeethPlatforms } from './emberTeeth';

/** Ironwatch art trial. Dimensions and heights are authoritative for both art
 * and traversal; other regions retain their existing seeded bluffs. */
export const HIGHLAND_TRIAL_AREA = '0,-3';
export type HighlandFormationKind = 'slate-ridge' | 'limestone-mesa' | 'rust-crags';
export interface HighlandFormationProfile {
  readonly kind: HighlandFormationKind;
  readonly name: string;
  readonly w: number;
  readonly h: number;
  /** Nominal shelf ranges; each profile now builds its own continuous surface. */
  readonly layers: readonly { x: number; y: number; w: number; h: number; top: number }[];
}
export const HIGHLAND_FORMATIONS: readonly HighlandFormationProfile[] = [
  { kind: 'slate-ridge', name: 'The Splitback', w: 42, h: 25, layers: [
    { x: 0, y: 0, w: 42, h: 25, top: 2200 },
    { x: 3, y: 2, w: 36, h: 17, top: 4400 },
    { x: 6, y: 4, w: 30, h: 9, top: 6600 },
  ] },
  { kind: 'limestone-mesa', name: 'Pale Table', w: 31, h: 34, layers: [
    { x: 0, y: 0, w: 31, h: 34, top: 2200 },
    { x: 2, y: 1, w: 27, h: 27, top: 4400 },
  ] },
  { kind: 'rust-crags', name: 'The Ember Teeth', w: 29, h: 32, layers: [
    { x: 0, y: 0, w: 29, h: 32, top: 2200 },
    { x: 4, y: 3, w: 21, h: 23, top: 4400 },
    { x: 9, y: 6, w: 11, h: 14, top: 6600 },
    { x: 11, y: 7, w: 7, h: 7, top: 8800 },
  ] },
];

export function highlandKind(id: string): HighlandFormationKind | undefined {
  return HIGHLAND_FORMATIONS.find(p => id.startsWith(`highland-${p.kind}-`))?.kind;
}

export function highlandPlatforms(profile: HighlandFormationProfile, x: number, y: number): TemplePlatform[] {
  switch (profile.kind) {
    case 'slate-ridge': return splitbackPlatforms(x, y);
    case 'limestone-mesa': return paleTablePlatforms(x, y);
    case 'rust-crags': return emberTeethPlatforms(x, y);
  }
}
