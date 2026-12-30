import { COMBO_SPELLS, type MasterworkId } from '../content/masterworks';
import type { GameState } from './state';

/**
 * The Grimoire (spell-modifiers-plan.md, Phase 6): every combo the player has
 * cast, with how often and the biggest single hit it has landed. Written by
 * the cast itself (spellTriggers.ts) and by each hit (spellAreas.ts,
 * playerArrows.ts); read by the Grimoire tab.
 *
 * About 4,900 combos are possible, so the book keeps GRIMOIRE_MAX_COMBOS and
 * drops the least-cast one for a new one. Masterworks found are kept apart
 * and never drop out.
 */
export interface GrimoireState {
  /** By combo key (content/masterworks.ts): [times cast, best single hit]. */
  combos: Record<string, [casts: number, best: number]>;
  /** Found Masterworks, in the order they were found. */
  masterworks: MasterworkId[];
}

export const GRIMOIRE_MAX_COMBOS = 300;
export const GRIMOIRE_MAX_COUNT = 999_999;

const discoveries = new WeakMap<GameState, MasterworkId[]>();
/** Masterworks found since the last read, for the toast. Presentation only. */
export function takeMasterworkDiscoveries(state: GameState): MasterworkId[] {
  const found = discoveries.get(state) ?? [];
  discoveries.delete(state);
  return found;
}

export function knowsMasterwork(state: GameState, id: MasterworkId): boolean {
  return state.grimoire.masterworks.includes(id);
}

/**
 * Run a cast and file it if it went off. The page is opened first, so a spell
 * that strikes at once (Nova) has somewhere to write its hits.
 */
export function castIntoGrimoire<T extends { ok: boolean }>(state: GameState, key: string, masterwork: MasterworkId | null, launch: () => T): T {
  // Chain Lightning is retired as a spell, so it has no page.
  if (!COMBO_SPELLS.some(spell => key === spell || key.startsWith(`${spell}:`))) return launch();
  const { combos } = state.grimoire;
  const fresh = !combos[key];
  const page = combos[key] ??= [0, 0];
  const result = launch();
  if (!result.ok) {
    if (fresh) delete combos[key];
    return result;
  }
  page[0] = Math.min(GRIMOIRE_MAX_COUNT, page[0] + 1);
  if (fresh) dropLeastCast(state, key);
  if (masterwork && !knowsMasterwork(state, masterwork)) {
    state.grimoire.masterworks.push(masterwork);
    const found = discoveries.get(state) ?? [];
    discoveries.set(state, found);
    found.push(masterwork);
  }
  return result;
}

/** Over the cap: the least-cast page goes (ties by key, so a reload picks the same one), never the new one. */
function dropLeastCast(state: GameState, keep: string): void {
  const pages = Object.entries(state.grimoire.combos);
  if (pages.length <= GRIMOIRE_MAX_COMBOS) return;
  let least: string | null = null, fewest = Infinity;
  for (const [key, [casts]] of pages) {
    if (key === keep || casts > fewest || (casts === fewest && key > least!)) continue;
    least = key; fewest = casts;
  }
  if (least !== null) delete state.grimoire.combos[least];
}

/** A hit that landed, on an enemy or a practice dummy. One that lands after its page dropped out writes nothing. */
export function noteComboHit(state: GameState, key: string, damage: number): void {
  const page = state.grimoire.combos[key];
  if (page && damage > page[1]) page[1] = Math.min(GRIMOIRE_MAX_COUNT, Math.floor(damage));
}
