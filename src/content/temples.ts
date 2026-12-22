import type { KeeperFight } from '../simulation/earthKeepers';
import type { MagicAbility } from '../simulation/magicStatus';
import type { TemplePartDefinition, TemplePartState, TempleWaterFloor, TileRect } from './templeParts';
import { EARTH_TEMPLE_LAYOUT } from './earthTemple';
import { FIRE_TEMPLE_LAYOUT } from './fireTemple';
import { WATER_TEMPLE_LAYOUT } from './waterTemple';
import { AIR_TEMPLE_LAYOUT } from './airTemple';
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
  /** Bit masks indexed by WARDEN_PILLARS. */
  fallen?: number;
  kindled?: number;
  rockfall?: { x: number; y: number; at: number };
  /** Two plates and one core. Older saves count broken seams here. */
  seamsBroken: number;
  /** Legacy fields retained for pre-overhaul saves. */
  seamHitThisStun: boolean;
  nextSlamTick: number;
  slamAtTick: number | null;
  fogUntilTick: number | null;
  /** True once the player has stepped into the arena. */
  awake: boolean;
}

export type CinderColossusPhase = 'armored' | 'overheated' | 'defeated';

/** The Fire boss. Pixels and ticks; see simulation/cinderColossus.ts for the rules. */
export interface CinderColossusState {
  kind: 'cinder-colossus';
  x: number;
  y: number;
  phase: CinderColossusPhase;
  /** While overheated: the shell closes again at this tick. */
  phaseUntilTick: number;
  /** Core cracks out of three. One per overheat. */
  cracks: number;
  awake: boolean;
  /** The next slag ring is telegraphed under the player at this tick. */
  nextSlagTick: number;
  /** Telegraphed slag rings, in pixels; each lands at impactAtTick. */
  slag: Array<{ x: number; y: number; impactAtTick: number }>;
  /** Touching the colossus burns again from this tick. */
  contactReadyTick: number;
}

export type TideSerpentPhase = 'submerged' | 'stranded' | 'defeated';

/** The Water boss. Pixels and ticks; see simulation/tideSerpent.ts for the rules. */
export interface TideSerpentState {
  kind: 'tide-serpent';
  x: number;
  y: number;
  phase: TideSerpentPhase;
  /** Wounds out of three. One per stranding. */
  wounds: number;
  /** An arrow has split the gill plate during this stranding: a Fireball can wound now. */
  gillOpen: boolean;
  awake: boolean;
  /** Distance travelled along its circuit under the water, in pixels. */
  circuitPx: number;
  /** The next water-jet is telegraphed under the player at this tick. */
  nextJetTick: number;
  /** Telegraphed water-jets, in pixels; each lands at impactAtTick. */
  jets: Array<{ x: number; y: number; impactAtTick: number }>;
  /** While stranded: the next thrash is telegraphed around its body at this tick. */
  nextThrashTick: number;
  /** Non-null while a thrash is telegraphed; it lands at this tick. */
  thrashAtTick: number | null;
}

export type StormSovereignPhase = 'storm' | 'islands' | 'fog' | 'stuck' | 'defeated';

/** The Air boss. Pixels and ticks; see simulation/stormSovereign.ts for the rules. */
export interface StormSovereignState {
  kind: 'storm-sovereign';
  x: number;
  y: number;
  phase: StormSovereignPhase;
  awake: boolean;
  /** Islands phase: which storm anchors Bolt has struck (one per outer island). */
  anchors: boolean[];
  /** While stuck: it breaks free (and the braziers die) at this tick. */
  stuckUntilTick: number;
  /** The next lightning strike is telegraphed under the player at this tick. */
  nextStrikeTick: number;
  /** Telegraphed strikes, in pixels; each lands at impactAtTick. */
  strikes: Array<{ x: number; y: number; impactAtTick: number }>;
}

export type TempleBossState = StoneWardenState | CinderColossusState | TideSerpentState | StormSovereignState;
export function isCinderColossus(boss: TempleBossState | null | undefined): boss is CinderColossusState {
  return !!boss && 'kind' in boss && boss.kind === 'cinder-colossus';
}
export function isTideSerpent(boss: TempleBossState | null | undefined): boss is TideSerpentState {
  return !!boss && 'kind' in boss && boss.kind === 'tide-serpent';
}
export function isStormSovereign(boss: TempleBossState | null | undefined): boss is StormSovereignState {
  return !!boss && 'kind' in boss && boss.kind === 'storm-sovereign';
}
export function isStoneWarden(boss: TempleBossState | null | undefined): boss is StoneWardenState {
  return !!boss && !('kind' in boss);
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
  boss: TempleBossState | null;
  /** Ids of boss adds (wild creatures) spawned so far, for unique ids. */
  addsSpawned: number;
  /** Only present during an active Earth encounter. */
  keeper?: KeeperFight;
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
  /**
   * A readable sign in the world (temple-signs-plan.md). At most one per temple,
   * for the one thing its visuals cannot show. See TempleLayout.wordless.
   */
  readonly signs?: readonly TempleSign[];
}

/** Shapes, not letters, on a sign's face: what the room is about at a glance. */
export type TempleSignPictogram = 'pillar';

export interface TempleSign {
  /** Unique within the temple. */
  readonly id: string;
  /** Tile the sign stands on: walkable floor inside its chamber. It never blocks. */
  readonly x: number;
  readonly y: number;
  /** The way its face points, toward the player walking in. */
  readonly facing: 'north' | 'south' | 'east' | 'west';
  readonly pictogram: TempleSignPictogram;
  /** Up to three hint steps: landmark, then ability, then solution. "Read closer" reveals the next. */
  readonly lines: readonly string[];
}

export interface TempleLayout {
  /** The rooms show what to do (route beacon, gauges, sockets), so no goal panel. Its `goal` texts feed only ?templeText=1. */
  readonly wordless?: boolean;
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
  /** Which chasms are lava: the same pits for every rule, drawn molten instead of dark. */
  readonly lava?: readonly TileRect[];
  /** Tiles whose footing follows a water valve (the Water temple). Passages and pools sit on floors; pontoons on chasms. */
  readonly waterFloors?: readonly TempleWaterFloor[];
  readonly boss?: StoneWardenBoss | CinderColossusBoss | TideSerpentBoss | StormSovereignBoss;
}

export interface StoneWardenBoss {
  readonly kind: 'stone-warden';
  readonly arena: TileRect;
  readonly start: { readonly x: number; readonly y: number };
  /** Clean-air circles that stay clear when the slam erupts the arena's fog. */
  readonly cleanRings: readonly { readonly x: number; readonly y: number; readonly r: number }[];
}
export interface CinderColossusBoss {
  readonly kind: 'cinder-colossus';
  readonly arena: TileRect;
  readonly start: { readonly x: number; readonly y: number };
  /** The arena braziers: all lit at once overheat the colossus and open its shell. */
  readonly braziers: readonly string[];
}

export interface TideSerpentBoss {
  readonly kind: 'tide-serpent';
  readonly arena: TileRect;
  /** The pool it circles in; drained, it lies stranded. */
  readonly basin: string;
  /** The sluice valve that drains the basin; a wound floods it again. */
  readonly sluice: string;
  /** The rectangle (tiles) it swims around while submerged. */
  readonly circuit: TileRect;
}

export interface StormSovereignBoss {
  readonly kind: 'storm-sovereign';
  readonly arena: TileRect;
  /** Where it hovers (tile), over the central island. */
  readonly center: { readonly x: number; readonly y: number };
  /** Phase 1: conduit crystals that, all charged at once, ground its storm. */
  readonly pylons: readonly string[];
  /** Phase 2: storm anchors (tiles), one on each outer island; Bolt strikes each. */
  readonly anchors: readonly { readonly x: number; readonly y: number }[];
  /** Phase 3: braziers that, all lit, burn off its fog and leave it stuck. */
  readonly braziers: readonly string[];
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
  { id: 'earth', name: 'Earth Temple', title: 'The Buried Kingdom', areaKey: '3,3', door: EARTH_EXTERIOR.door,
    instance: { x: 64, y: 64 }, gate: 'open', requires: null, reward: 'fireball', rewardLabel: 'Heart', sigil: 'Root Sigil',
    suggestedLevel: 10, layout: EARTH_TEMPLE_LAYOUT },
  { id: 'fire', name: 'Fire Temple', title: 'The Unbanked Forge', areaKey: '-3,-3', door: { tileX: 80, tileY: 132 },
    instance: { x: 66, y: 64 }, gate: 'fire-seal', requires: 'fireball', reward: 'levitation', rewardLabel: 'Levitation', sigil: 'Ember Sigil',
    suggestedLevel: 14, layout: FIRE_TEMPLE_LAYOUT },
  { id: 'water', name: 'Water Temple', title: 'The Drowned Choir', areaKey: '-3,3', door: { tileX: 80, tileY: 112 },
    instance: { x: 68, y: 64 }, gate: 'water-lake', requires: 'levitation', reward: 'shield', rewardLabel: 'Shield', sigil: 'Tide Sigil',
    suggestedLevel: 18, layout: WATER_TEMPLE_LAYOUT },
  { id: 'air', name: 'Air Temple', title: 'The Storm Crown', areaKey: '3,-3', door: { tileX: 80, tileY: 132 },
    instance: { x: 70, y: 64 }, gate: 'air-storm', requires: 'shield', reward: 'gale', rewardLabel: 'Gale', sigil: 'Crown Sigil',
    suggestedLevel: 22, layout: AIR_TEMPLE_LAYOUT },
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
