import {
  BOSS_DEFEATED, BOSS_WHOLE, BRAMBLE_BURN_TICKS, TEMPLE_FOG_TICKS_TO_DEATH, WATER_LEVELS,
  type PartCondition, type PlateHolder, type TemplePartDefinition, type TemplePartDefinitionOf,
  type TemplePartState, type TemplePartStateOf, type TempleWaterFloor, type TileRect, type WaterLevel,
} from '../content/templeParts';

/**
 * Small, pure state machines for the shared temple puzzle parts. Nothing here
 * knows about GameState: simulation/temples.ts feeds them ticks, hits and
 * occupants, and the placeholder renderers read the states they produce.
 */

export function partTiles(def: TemplePartDefinition): TileRect {
  return { x: def.x, y: def.y, w: def.w ?? 1, h: def.h ?? 1 };
}
export function rectContainsTile(rect: TileRect, tileX: number, tileY: number): boolean {
  return tileX >= rect.x && tileX < rect.x + rect.w && tileY >= rect.y && tileY < rect.y + rect.h;
}

/**
 * The state a part starts in. A part in a solved chamber starts in its
 * solution state so "solved chambers stay solved" through death and re-entry.
 */
export function initialPartState(def: TemplePartDefinition, solved: boolean, tick: number): TemplePartState {
  switch (def.kind) {
    case 'target-sigil': return { kind: def.kind, lit: solved && def.mode === 'latch', litUntilTick: null };
    case 'pressure-plate': return { kind: def.kind, pressedBy: null };
    case 'push-block': return { kind: def.kind, tileX: def.x, tileY: def.y, lastPushTick: 0 };
    // A decoy wall (one that floods fog) is not part of any solution.
    case 'cracked-wall': return solved && !def.floodsFog ? { kind: def.kind, hitsLeft: 0, broken: true } : { kind: def.kind, hitsLeft: def.hits, broken: false };
    case 'root-barrier': return solved ? { kind: def.kind, hitsLeft: 0, cut: true } : { kind: def.kind, hitsLeft: def.hits, cut: false };
    case 'bramble': return solved ? { kind: def.kind, hitsLeft: 0, phase: 'gone', burnsOutAtTick: null } : { kind: def.kind, hitsLeft: def.hits, phase: 'intact', burnsOutAtTick: null };
    case 'temple-fog': return { kind: def.kind, active: !def.activeWhen, clearUntilTick: null };
    case 'purifier-vent': return { kind: def.kind, openUntilTick: null, heldByPlate: false };
    case 'brazier': return { kind: def.kind, lit: solved };
    case 'conduit-crystal': return { kind: def.kind, chargedUntilTick: null };
    case 'seal-stone': return { kind: def.kind, broken: solved, lastDamage: 0 };
    case 'bridge': return { kind: def.kind, lowered: solved };
    case 'water-valve': return { kind: def.kind, level: solved && def.solvedLevel ? def.solvedLevel : def.initial, resetAtTick: null };
    case 'storm-ring': return { kind: def.kind, nextStrikeTick: tick + def.periodTicks, warning: false };
    case 'attunement-shrine': return { kind: def.kind, attuned: false };
    case 'shortcut-door': return { kind: def.kind, open: solved };
    case 'door': return { kind: def.kind, open: solved };
    case 'reward-altar': return { kind: def.kind, claimed: false };
    case 'secret-relic': return { kind: def.kind, claimed: false };
    case 'mana-well': case 'current': case 'wind-vent': case 'wind-wall': case 'temple-exit':
      return { kind: def.kind };
  }
}

/** "Active" is what conditions test: lit, pressed, broken, cut, burned, open. */
export function partActive(state: TemplePartState | undefined, tick: number): boolean {
  if (!state) return false;
  switch (state.kind) {
    case 'target-sigil': return state.lit;
    case 'pressure-plate': return state.pressedBy !== null;
    case 'cracked-wall': return state.broken;
    case 'root-barrier': return state.cut;
    case 'bramble': return state.phase === 'gone';
    case 'brazier': return state.lit;
    case 'conduit-crystal': return state.chargedUntilTick !== null && state.chargedUntilTick > tick;
    case 'seal-stone': return state.broken;
    case 'bridge': return state.lowered;
    case 'door': case 'shortcut-door': return state.open;
    case 'purifier-vent': return state.heldByPlate || (state.openUntilTick !== null && state.openUntilTick > tick);
    case 'attunement-shrine': return state.attuned;
    case 'reward-altar': case 'secret-relic': return state.claimed;
    default: return false;
  }
}

/**
 * `boss` is either "the boss is defeated" or the full set of boss pseudo terms
 * that hold now (BOSS_DEFEATED, BOSS_WHOLE, BOSS_ISLANDS, BOSS_FOG).
 */
export type BossTerms = boolean | ReadonlySet<string>;
export function conditionMet(condition: PartCondition, parts: Readonly<Record<string, TemplePartState>>, tick: number, boss: BossTerms): boolean {
  return condition.all.every(id => conditionTermMet(id, parts, tick, boss));
}
/**
 * One term of a condition: a part id, a boss pseudo term, or a water test on a
 * valve (`valve=mid` exactly mid, `valve@mid` at least that high).
 */
export function conditionTermMet(term: string, parts: Readonly<Record<string, TemplePartState>>, tick: number, boss: BossTerms = false): boolean {
  if (term.startsWith('boss:')) return typeof boss === 'boolean' ? term === BOSS_DEFEATED ? boss : term === BOSS_WHOLE : boss.has(term);
  const water = parseWaterTerm(term);
  if (water) {
    const valve = parts[water.valve];
    if (valve?.kind !== 'water-valve') return false;
    return water.exact ? valve.level === water.level : waterAtLeast(valve.level, water.level);
  }
  return partActive(parts[term], tick);
}
export function parseWaterTerm(term: string): { valve: string; level: WaterLevel; exact: boolean } | null {
  const match = /^(.+)([=@])(high|mid|low)$/.exec(term);
  return match ? { valve: match[1]!, level: match[3] as WaterLevel, exact: match[2] === '=' } : null;
}

// ── Target Sigil ────────────────────────────────────────────────────────────

/** An arrow hit lights the sigil; a timed sigil restarts its clock. Returns true if anything changed. */
export function hitSigil(def: TemplePartDefinitionOf<'target-sigil'>, state: TemplePartStateOf<'target-sigil'>, tick: number): boolean {
  if (def.mode === 'latch') {
    if (state.lit) return false;
    state.lit = true; state.litUntilTick = null; return true;
  }
  state.lit = true; state.litUntilTick = tick + (def.ticks ?? 360); return true;
}
export function advanceSigil(state: TemplePartStateOf<'target-sigil'>, tick: number): boolean {
  if (!state.lit || state.litUntilTick === null || tick < state.litUntilTick) return false;
  state.lit = false; state.litUntilTick = null; return true;
}
/** Timed sigils feeding a latch door freeze lit once the door has opened. */
export function latchSigil(state: TemplePartStateOf<'target-sigil'>): void {
  state.litUntilTick = null;
}

// ── Pressure Plate ──────────────────────────────────────────────────────────

/** Priority is only for display: any holder presses the plate. */
export function resolvePlate(state: TemplePartStateOf<'pressure-plate'>, holders: { player: boolean; companion: boolean; block: boolean; weight: boolean }): boolean {
  const pressedBy: PlateHolder | null = holders.block ? 'block' : holders.weight ? 'weight' : holders.companion ? 'companion' : holders.player ? 'player' : null;
  if (pressedBy === state.pressedBy) return false;
  state.pressedBy = pressedBy; return true;
}

// ── Cracked Wall / Root Barrier / Bramble (tools) ───────────────────────────

export type BarrierStrike = { ok: true; done: boolean; hitsLeft: number } | { ok: false; reason: 'wrong-tool' | 'too-thick' | 'already-clear' };

export function barrierTool(def: TemplePartDefinition): 'pick' | 'axe' | 'sickle' | null {
  return def.kind === 'cracked-wall' ? 'pick' : def.kind === 'root-barrier' ? 'axe' : def.kind === 'bramble' ? 'sickle' : null;
}
export function barrierClear(state: TemplePartState): boolean {
  return state.kind === 'cracked-wall' ? state.broken : state.kind === 'root-barrier' ? state.cut
    : state.kind === 'bramble' ? state.phase === 'gone' : true;
}
/** One swing with `tool` (the equipped tool's kind, or null for bare hands). */
export function strikeBarrier(def: TemplePartDefinition, state: TemplePartState, tool: string | null): BarrierStrike {
  if (barrierClear(state)) return { ok: false, reason: 'already-clear' };
  if (def.kind === 'bramble' && def.thick) return { ok: false, reason: 'too-thick' };
  if (tool !== barrierTool(def)) return { ok: false, reason: 'wrong-tool' };
  if (state.kind === 'cracked-wall') {
    state.hitsLeft = Math.max(0, state.hitsLeft - 1); state.broken = state.hitsLeft === 0;
    return { ok: true, done: state.broken, hitsLeft: state.hitsLeft };
  }
  if (state.kind === 'root-barrier') {
    state.hitsLeft = Math.max(0, state.hitsLeft - 1); state.cut = state.hitsLeft === 0;
    return { ok: true, done: state.cut, hitsLeft: state.hitsLeft };
  }
  if (state.kind === 'bramble' && state.phase === 'intact') {
    state.hitsLeft = Math.max(0, state.hitsLeft - 1);
    if (state.hitsLeft === 0) state.phase = 'gone';
    return { ok: true, done: state.phase === 'gone', hitsLeft: state.hitsLeft };
  }
  return { ok: false, reason: 'already-clear' };
}

/** Fire burns any bramble, thick or not. It burns out after BRAMBLE_BURN_TICKS. */
export function igniteBramble(state: TemplePartStateOf<'bramble'>, tick: number): boolean {
  if (state.phase !== 'intact') return false;
  state.phase = 'burning'; state.burnsOutAtTick = tick + BRAMBLE_BURN_TICKS; return true;
}
/**
 * Burning brambles finish and light every intact bramble touching them
 * (4-neighbour, any of their tiles). Returns true if anything changed.
 */
export function advanceBrambles(
  defs: readonly TemplePartDefinitionOf<'bramble'>[],
  states: Readonly<Record<string, TemplePartState>>,
  tick: number,
): boolean {
  let changed = false;
  const burningOut = defs.filter(def => {
    const state = states[def.id] as TemplePartStateOf<'bramble'>;
    return state.phase === 'burning' && state.burnsOutAtTick !== null && tick >= state.burnsOutAtTick;
  });
  for (const def of burningOut) {
    const state = states[def.id] as TemplePartStateOf<'bramble'>;
    state.phase = 'gone'; state.burnsOutAtTick = null; state.hitsLeft = 0; changed = true;
    for (const other of defs) {
      if (other.id === def.id) continue;
      if (touching(partTiles(def), partTiles(other))) changed = igniteBramble(states[other.id] as TemplePartStateOf<'bramble'>, tick) || changed;
    }
  }
  return changed;
}
export function touching(a: TileRect, b: TileRect): boolean {
  const gapX = Math.max(a.x - (b.x + b.w), b.x - (a.x + a.w));
  const gapY = Math.max(a.y - (b.y + b.h), b.y - (a.y + a.h));
  return (gapX === 0 && gapY < 0) || (gapY === 0 && gapX < 0);
}

// ── Temple Fog ──────────────────────────────────────────────────────────────

/**
 * Cumulative damage after `exposureTicks` of unmasked breathing: no grace
 * period, a quadratic ramp that is lethal from full health at
 * TEMPLE_FOG_TICKS_TO_DEATH (3 seconds). Returns this tick's damage.
 */
export function templeFogDamage(maxHp: number, exposureTicks: number, dealtSoFar: number): number {
  const ramp = Math.min(exposureTicks, TEMPLE_FOG_TICKS_TO_DEATH);
  const target = Math.floor(maxHp * ramp * ramp / (TEMPLE_FOG_TICKS_TO_DEATH * TEMPLE_FOG_TICKS_TO_DEATH));
  const overtime = exposureTicks > TEMPLE_FOG_TICKS_TO_DEATH ? maxHp : 0;
  return Math.max(0, target + overtime - dealtSoFar);
}
export function fogCovers(def: TemplePartDefinitionOf<'temple-fog'>, tileX: number, tileY: number): boolean {
  return def.rects.some(rect => rectContainsTile(rect, tileX, tileY));
}
/** Fog is present unless its activeWhen is unmet or a vent has cleared it. */
export function resolveFog(state: TemplePartStateOf<'temple-fog'>, released: boolean, clearedByVent: boolean): boolean {
  const active = released && !clearedByVent;
  if (active === state.active) return false;
  state.active = active; return true;
}

// ── Purifier Vent ───────────────────────────────────────────────────────────

export function openVent(def: TemplePartDefinitionOf<'purifier-vent'>, state: TemplePartStateOf<'purifier-vent'>, tick: number): boolean {
  state.openUntilTick = tick + def.ticks; return true;
}
export function advanceVent(state: TemplePartStateOf<'purifier-vent'>, plateHeld: boolean, tick: number): boolean {
  let changed = false;
  if (state.openUntilTick !== null && tick >= state.openUntilTick) { state.openUntilTick = null; changed = true; }
  if (state.heldByPlate !== plateHeld) { state.heldByPlate = plateHeld; changed = true; }
  return changed;
}

// ── Brazier / Conduit Crystal / Seal Stone ──────────────────────────────────

export function lightBrazier(state: TemplePartStateOf<'brazier'>, projectile: 'arrow' | 'lightning' | 'fireball'): boolean {
  if (state.lit || projectile === 'arrow') return false;
  state.lit = true; return true;
}
/** Lightning charges a crystal and relays down `next`, each link for its own ticks. */
export function chargeConduit(
  defs: readonly TemplePartDefinitionOf<'conduit-crystal'>[],
  states: Readonly<Record<string, TemplePartState>>,
  firstId: string,
  tick: number,
): string[] {
  const charged: string[] = [];
  let current = defs.find(def => def.id === firstId);
  while (current && !charged.includes(current.id)) {
    (states[current.id] as TemplePartStateOf<'conduit-crystal'>).chargedUntilTick = tick + current.ticks;
    charged.push(current.id);
    current = current.next ? defs.find(def => def.id === current!.next) : undefined;
  }
  return charged;
}
export function advanceConduit(state: TemplePartStateOf<'conduit-crystal'>, tick: number): boolean {
  if (state.chargedUntilTick === null || tick < state.chargedUntilTick) return false;
  state.chargedUntilTick = null; return true;
}

export type SealResult = 'broken' | 'too-weak' | 'too-strong' | 'already-broken';
/**
 * One hit. Below the minimum nothing happens; above a maximum the mechanism
 * cracks and resets (the plan's "≥ 40 and ≤ 50" windows in the Fire temple).
 */
export function hitSeal(def: TemplePartDefinitionOf<'seal-stone'>, state: TemplePartStateOf<'seal-stone'>, damage: number): SealResult {
  if (state.broken) return 'already-broken';
  state.lastDamage = Math.max(0, Math.floor(damage));
  if (state.lastDamage < def.minDamage) return 'too-weak';
  if (def.maxDamage !== undefined && state.lastDamage > def.maxDamage) return 'too-strong';
  state.broken = true; return 'broken';
}

// ── Mana Well ───────────────────────────────────────────────────────────────

/** Whole MP gained on this tick for standing in the well (integer, evenly spread over a second). */
export function manaWellGain(def: TemplePartDefinitionOf<'mana-well'>, tick: number): number {
  return Math.floor((tick + 1) * def.manaPerSecond / 60) - Math.floor(tick * def.manaPerSecond / 60);
}

// ── Water Level Valve ───────────────────────────────────────────────────────

/**
 * Each shot moves the water one level: high → mid → low → high. A valve with
 * `resetTicks` that now stands off its initial level flows back after that long
 * (every shot restarts the clock).
 */
export function cycleWaterValve(def: TemplePartDefinitionOf<'water-valve'>, state: TemplePartStateOf<'water-valve'>, tick: number): void {
  state.level = WATER_LEVELS[(WATER_LEVELS.indexOf(state.level) + 1) % WATER_LEVELS.length]!;
  state.resetAtTick = def.resetTicks && state.level !== def.initial ? tick + def.resetTicks : null;
}
/** A self-refilling valve returns to its initial level on time. Returns true when it did. */
export function advanceWaterValve(def: TemplePartDefinitionOf<'water-valve'>, state: TemplePartStateOf<'water-valve'>, tick: number): boolean {
  if (state.resetAtTick === null || tick < state.resetAtTick) return false;
  state.level = def.initial; state.resetAtTick = null; return true;
}
/** The water stands at least as high as `level` (high ≥ mid ≥ low). */
export function waterAtLeast(level: WaterLevel, than: WaterLevel): boolean {
  return WATER_LEVELS.indexOf(level) <= WATER_LEVELS.indexOf(than);
}
/**
 * What a water floor is right now (TempleWaterFloor): 'dry' footing, 'flooded'
 * (a passage: solid; a pool: deep water), 'afloat' (a pontoon you can walk on)
 * or 'sunk' (a pontoon at the bottom of its shaft: a pit).
 */
export function waterFloorState(floor: TempleWaterFloor, level: WaterLevel): 'dry' | 'flooded' | 'afloat' | 'sunk' {
  if (floor.kind === 'pontoon') return waterAtLeast(level, floor.floor) ? 'afloat' : 'sunk';
  return waterLevelDry(level, floor.floor) ? 'dry' : 'flooded';
}
/**
 * A floor built at `floorLevel` is dry (walkable) when the water stands at or
 * below it: high water leaves only high floors dry, low water drains them all.
 */
export function waterLevelDry(level: TemplePartStateOf<'water-valve'>['level'], floorLevel: TemplePartStateOf<'water-valve'>['level']): boolean {
  return WATER_LEVELS.indexOf(level) >= WATER_LEVELS.indexOf(floorLevel);
}

// ── Current / Wind Vent ─────────────────────────────────────────────────────

/**
 * Whole pixels a current or wind vent pushes on this tick. Levitating doubles
 * the push (the Water temple's "ride the current"). Integer and evenly spread.
 */
export function flowPush(def: TemplePartDefinitionOf<'current'> | TemplePartDefinitionOf<'wind-vent'>, tick: number, levitating: boolean): { x: number; y: number } {
  const rate = def.pxPerSecond * (levitating ? 2 : 1);
  const pixels = Math.floor((tick + 1) * rate / 60) - Math.floor(tick * rate / 60);
  return { x: def.dx * pixels, y: def.dy * pixels };
}

// ── Storm Ring ──────────────────────────────────────────────────────────────

/** Telegraph for warningTicks, then strike, then wait out the period. */
export function advanceStormRing(def: TemplePartDefinitionOf<'storm-ring'>, state: TemplePartStateOf<'storm-ring'>, tick: number): { changed: boolean; strike: boolean } {
  if (tick >= state.nextStrikeTick) {
    state.nextStrikeTick = tick + def.periodTicks; state.warning = false;
    return { changed: true, strike: true };
  }
  const warning = tick >= state.nextStrikeTick - def.warningTicks;
  if (warning === state.warning) return { changed: false, strike: false };
  state.warning = warning; return { changed: true, strike: false };
}

// ── Doors ───────────────────────────────────────────────────────────────────

export function resolveDoor(def: TemplePartDefinitionOf<'door'>, state: TemplePartStateOf<'door'>, conditionHolds: boolean): boolean {
  const open = def.latch ? state.open || conditionHolds : conditionHolds;
  if (open === state.open) return false;
  state.open = open; return true;
}
/** A shortcut opens only for a player standing on its inside. */
export function openShortcut(def: TemplePartDefinitionOf<'shortcut-door'>, state: TemplePartStateOf<'shortcut-door'>, playerTileX: number, playerTileY: number): 'opened' | 'already-open' | 'wrong-side' {
  if (state.open) return 'already-open';
  const rect = partTiles(def);
  const insideX = def.insideDx === 0 || (def.insideDx < 0 ? playerTileX < rect.x : playerTileX >= rect.x + rect.w);
  const insideY = def.insideDy === 0 || (def.insideDy < 0 ? playerTileY < rect.y : playerTileY >= rect.y + rect.h);
  if (!insideX || !insideY) return 'wrong-side';
  state.open = true; return 'opened';
}
