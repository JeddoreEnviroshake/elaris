import type { MagicAbility } from '../simulation/magicStatus';
import type { TemplePartDefinition, TemplePartState, TileRect } from './templeParts';
import { EARTH_TEMPLE_LAYOUT } from './earthTemple';
import { EARTH_EXTERIOR } from './earthTempleExterior';
import type { TempleJumpGap, TemplePlatform } from './templeElevation';

/**
 * The four elemental temples (elemental-temples-plan.md). Earth → Fire → Water →
 * Air; each one's reward is the key to the next.
 *
 * State is deliberately split in two so co-op can come later without a rewrite:
 *   - TempleProgress (per player, durable): what this player has found, solved
 *     and earned. A shared instance would give each player their own.
 *   - TempleInstanceState (per instance): the puzzle parts, the boss and the
 *     clocks inside one running interior. Rebuilt from progress on entry.
 */
export const TEMPLE_IDS = ['earth', 'fire', 'water', 'air'] as const;
export type TempleId = typeof TEMPLE_IDS[number];

export interface TempleProgress {
  /** The player has seen the outside (walked near the door). */
  discovered: boolean;
  /** The player has been inside at least once. */
  entered: boolean;
  /** The outer gate is open for this player (Fire seal broken; others open on their own). */
  gateOpen: boolean;
  /** Chambers stay solved through death, leaving and reloading. */
  solvedChambers: string[];
  /** The last Attunement Shrine touched; the respawn point inside. */
  lastShrine: string | null;
  bossDefeated: boolean;
  rewardClaimed: boolean;
  /** The backtrack secret (needs a later spell). */
  secretClaimed: boolean;
}

export interface ElementalTempleState {
  /** One-time "The elemental magic has faded…" notice for saves that had all four spells. */
  fadeNoticePending: boolean;
  /** Index into LYRA_TEMPLE_STEPS; equal to its length when the current arc is finished. */
  lyraStep: number;
  temples: Record<TempleId, TempleProgress>;
  /**
   * Telegraphed storm-ring strikes on the Air approach, in pixels. Transient:
   * only non-empty while the player stands in the storm field.
   */
  airStormRings: Array<{ x: number; y: number; impactAtTick: number }>;
}

export function createTempleProgress(): TempleProgress {
  return { discovered: false, entered: false, gateOpen: false, solvedChambers: [], lastShrine: null,
    bossDefeated: false, rewardClaimed: false, secretClaimed: false };
}

export function createElementalTempleState(): ElementalTempleState {
  return {
    fadeNoticePending: false,
    lyraStep: 0,
    temples: { earth: createTempleProgress(), fire: createTempleProgress(), water: createTempleProgress(), air: createTempleProgress() },
    airStormRings: [],
  };
}

export type StoneWardenPhase = 'idle' | 'windup' | 'charge' | 'stunned' | 'recover' | 'defeated';

/** The Earth boss. Pixels and ticks; see simulation/stoneWarden.ts for the rules. */
export interface StoneWardenState {
  x: number;
  y: number;
  phase: StoneWardenPhase;
  phaseUntilTick: number;
  /** Charge direction in thousandths (integer unit vector). */
  dirX: number;
  dirY: number;
  /** Seams broken out of three. One per stun window. */
  seamsBroken: number;
  /** A seam already cracked during the current stun. */
  seamHitThisStun: boolean;
  nextSlamTick: number;
  /** Non-null while the slam is telegraphed (fog about to erupt). */
  slamAtTick: number | null;
  /** Fog vents in the arena are erupting until this tick. */
  fogUntilTick: number | null;
  /** True once the player has stepped into the arena. */
  awake: boolean;
}

export interface TempleInstanceState {
  templeId: TempleId;
  /** Where "Leave the temple" returns the player: the outside door. */
  returnAreaKey: string;
  returnX: number;
  returnY: number;
  parts: Record<string, TemplePartState>;
  /** Consecutive ticks breathing temple fog without a mask, and the damage dealt for them. */
  fogExposureTicks: number;
  fogDamageDealt: number;
  /** The plate the player's companion was told to stay on, if any. */
  companionPlateId: string | null;
  /** Which companion is holding that plate (absent on instances saved before v105's fix). */
  companionHolderId?: string | null;
  boss: StoneWardenState | null;
  /** Ids of boss adds (wild creatures) spawned so far, for unique ids. */
  addsSpawned: number;
}

export type TempleGate = 'open' | 'fire-seal' | 'water-lake' | 'air-storm';

export interface TempleChamber {
  readonly id: string;
  readonly name: string;
  /** The chamber is solved once this part is active (see partActive); omitted for rooms with nothing to solve. */
  readonly solvedBy?: string;
  /** Where the chamber is: its goal shows on the HUD while the player stands here. */
  readonly rooms: readonly TileRect[];
  /** One plain sentence: what the player is trying to do here. */
  readonly goal: string;
  /** Parts counted toward the goal ("2 / 3 sigils lit"). */
  readonly progress?: { readonly parts: readonly string[]; readonly label: string };
}

export interface TempleLayout {
  /** Walkable floor; everything else in the instance area is wall. */
  readonly floors: readonly TileRect[];
  /** Walls carved back out of the floors (maze spines and pillars). */
  readonly walls: readonly TileRect[];
  /** Pit tiles (chasm terrain). Crossed by a bridge part or Levitation. */
  readonly chasms: readonly TileRect[];
  readonly platforms?: readonly TemplePlatform[];
  /** Short, explicitly jumpable breaks; other chasms still require their puzzle solution. */
  readonly jumpGaps?: readonly TempleJumpGap[];
  readonly spawn: { readonly x: number; readonly y: number };
  readonly chambers: readonly TempleChamber[];
  readonly parts: readonly TemplePartDefinition[];
  readonly boss?: {
    readonly kind: 'stone-warden';
    readonly arena: TileRect;
    readonly start: { readonly x: number; readonly y: number };
    /** Clean-air circles that stay clear when the slam erupts the arena's fog. */
    readonly cleanRings: readonly { readonly x: number; readonly y: number; readonly r: number }[];
  };
}

export interface TempleDefinition {
  readonly id: TempleId;
  readonly name: string;
  readonly title: string;
  /** The overworld corner area and the door's tile there. */
  readonly areaKey: string;
  readonly door: { readonly tileX: number; readonly tileY: number; readonly outsideDy?: -1|1 };
  /** Off-map coordinates of the interior instance area (never reachable on foot). */
  readonly instance: { readonly x: number; readonly y: number };
  readonly gate: TempleGate;
  /** The spell you need before the gate lets you in, if any. */
  readonly requires: MagicAbility | null;
  /** Null for Air until Gale exists (build order step 8). */
  readonly reward: MagicAbility | null;
  readonly rewardLabel: string;
  readonly sigil: string;
  readonly suggestedLevel: number;
  /** Null until that temple's grey version is built (build order steps 6–8). */
  readonly layout: TempleLayout | null;
}

/**
 * Door tiles match ChatGPT's TEMPLE_ART_ANCHORS in src/three/templeExteriors.ts
 * (Earth faces north at 80,28; Fire/Air face south at 80,132; Water at 80,112).
 */
export const TEMPLES: readonly TempleDefinition[] = [
  { id: 'earth', name: 'Earth Temple', title: 'The Choking Deep', areaKey: '3,3', door: EARTH_EXTERIOR.door,
    instance: { x: 64, y: 64 }, gate: 'open', requires: null, reward: 'fireball', rewardLabel: 'Fireball', sigil: 'Root Sigil',
    suggestedLevel: 10, layout: EARTH_TEMPLE_LAYOUT },
  { id: 'fire', name: 'Fire Temple', title: 'The Unbanked Forge', areaKey: '-3,-3', door: { tileX: 80, tileY: 132 },
    instance: { x: 66, y: 64 }, gate: 'fire-seal', requires: 'fireball', reward: 'levitation', rewardLabel: 'Levitation', sigil: 'Ember Sigil',
    suggestedLevel: 14, layout: null },
  { id: 'water', name: 'Water Temple', title: 'The Drowned Choir', areaKey: '-3,3', door: { tileX: 80, tileY: 112 },
    instance: { x: 68, y: 64 }, gate: 'water-lake', requires: 'levitation', reward: 'shield', rewardLabel: 'Shield', sigil: 'Tide Sigil',
    suggestedLevel: 18, layout: null },
  { id: 'air', name: 'Air Temple', title: 'The Storm Crown', areaKey: '3,-3', door: { tileX: 80, tileY: 132 },
    instance: { x: 70, y: 64 }, gate: 'air-storm', requires: 'shield', reward: null, rewardLabel: 'Gale', sigil: 'Crown Sigil',
    suggestedLevel: 22, layout: null },
];

export function templeDefinition(id: TempleId): TempleDefinition {
  return TEMPLES.find(temple => temple.id === id)!;
}
export function templeForOverworldArea(areaKey: string): TempleDefinition | null {
  return TEMPLES.find(temple => temple.areaKey === areaKey) ?? null;
}
export function templeForInstanceArea(x: number, y: number): TempleDefinition | null {
  return TEMPLES.find(temple => temple.instance.x === x && temple.instance.y === y) ?? null;
}
export function templeForInstanceKey(key: string): TempleDefinition | null {
  return TEMPLES.find(temple => `${temple.instance.x},${temple.instance.y}` === key) ?? null;
}

/** Cold-Iron Seal on the Fire gate: one hit of at least this much (in practice, a Fireball). */
export const FIRE_SEAL_MIN_DAMAGE = 30;
/** Deep water ring around the Water door; the art's lake (radius 65 around 80,80). */
export const WATER_LAKE = { centerX: 80, centerY: 80, radius: 65 } as const;
/** The dry causeway that stops about 8 tiles short of the threshold island. */
export const WATER_CAUSEWAY: TileRect = { x: 78, y: 125, w: 5, h: 22 };
export const WATER_ISLAND: TileRect = { x: 73, y: 108, w: 15, h: 9 };
/** Air approach: inside this radius of the door, storm rings fall without pause. */
export const AIR_STORM_FIELD = { radiusTiles: 14, periodTicks: 30, warningTicks: 45, ringRadiusTiles: 1.6, damage: 34 } as const;
/** Discovery: walking this close to a temple door marks it on the map. */
export const TEMPLE_DISCOVERY_RADIUS_TILES = 24;
/** A dry plaza in front of each door, kept clear of generated lakes and ridges so the door is reachable. */
export const TEMPLE_EXTERIOR_CLEAR: TileRect = { x: 64, y: 116, w: 33, h: 30 };
