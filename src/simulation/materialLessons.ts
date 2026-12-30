import { BAG_ITEM_LABELS } from '../config/balance';
import { MATERIAL_SETS, materialSet, type MaterialSet, type MaterialSetId } from '../content/blueprintGates';
import { claimBlueprintGrant } from './blueprintGrants';
import { knowsBlueprint, learnBlueprint } from './blueprintKnowledge';
import { canRegisterHere } from './carriedBlueprints';
import type { CommandResult } from './gameplayCommands';
import { reconcileResourceStacks } from './inventoryStacks';
import type { GameState } from './state';

/**
 * Workbench lessons (docs/building-materials-and-hollow-hunts.md): pay salvage
 * to learn the rest of a construction set before the level that grants it free.
 *
 * Nothing here is stored. Progress is read from the known ids, so a part found
 * on paper lowers the price and a finished set can never be charged for.
 */
export type LessonStatus =
  /** Every part is known. */
  | 'complete'
  /** The free reward is due. It costs nothing and needs no Workbench. */
  | 'claim'
  /** Below the lesson's level. */
  | 'level'
  /** Not enough salvage in the bag. */
  | 'short'
  /** Affordable, with no Workbench in reach. */
  | 'bench'
  | 'ready';

export interface LessonQuote {
  readonly set: MaterialSet;
  readonly status: LessonStatus;
  /** Parts still unknown, claimable ones included, in catalog order. */
  readonly missing: readonly string[];
  /** Salvage the lesson takes now. Zero when the set is complete or free to claim. */
  readonly price: number;
  readonly held: number;
}

/** Parts neither known nor already waiting as a free claim. */
function chargeableParts(state: GameState, set: MaterialSet): string[] {
  return set.parts.filter((id) => !knowsBlueprint(state, id) && !state.pendingBlueprintGrantIds.includes(id));
}

/** Price of teaching `missing` parts of a set: a share of the full price, rounded up. */
export function lessonPrice(set: MaterialSet, missing: number): number {
  return Math.ceil((set.lesson.amount * missing) / set.parts.length);
}

export function lessonQuote(state: GameState, id: MaterialSetId): LessonQuote {
  const set = materialSet(id);
  const missing = set.parts.filter((part) => !knowsBlueprint(state, part));
  const held = state.inventory[set.lesson.resource];
  const quote = (status: LessonStatus, price: number): LessonQuote => ({ set, status, missing, price, held });
  if (missing.length === 0) return quote('complete', 0);
  // From the free level on, and whenever a part already waits, the free reward
  // comes first: salvage is never taken for something the player has earned.
  const chargeable = chargeableParts(state, set);
  if (state.player.level >= set.freeLevel || chargeable.length < missing.length) return quote('claim', 0);
  const price = lessonPrice(set, chargeable.length);
  if (state.player.level < set.lesson.level) return quote('level', price);
  if (held < price) return quote('short', price);
  return quote(canRegisterHere(state) ? 'ready' : 'bench', price);
}

function partList(ids: readonly string[]): string {
  return ids.map((id) => id.split('-').slice(1).join(' ')).join(', ');
}

/**
 * Pay for a lesson and learn every missing part at once.
 *
 * `quotedPrice` is the price the player was shown. The quote is worked out
 * again here, so a stale card, a second tap, a walk away from the bench or
 * spent salvage changes nothing.
 */
export function learnMaterialLesson(state: GameState, id: MaterialSetId, quotedPrice: number): CommandResult {
  const quote = lessonQuote(state, id);
  const { set } = quote;
  const resource = set.lesson.resource;
  if (quote.status === 'complete') return { ok: false, message: `You already know ${set.label.toLowerCase()}` };
  if (quote.status === 'claim') return { ok: false, message: `${set.label} is free to claim` };
  if (quote.status === 'level') return { ok: false, message: `${set.label} lessons start at level ${set.lesson.level}` };
  if (quotedPrice !== quote.price) return { ok: false, message: `The lesson now costs ${quote.price} ${BAG_ITEM_LABELS[resource]}` };
  if (quote.status === 'short') {
    return { ok: false, message: `Need ${quote.price - quote.held} more ${BAG_ITEM_LABELS[resource]}` };
  }
  if (quote.status === 'bench') return { ok: false, message: 'Stand at a Workbench to learn this' };

  state.inventory[resource] -= quote.price;
  reconcileResourceStacks(state, resource);
  for (const part of quote.missing) learnBlueprint(state, part);
  return { ok: true, critical: true, message: `Learned ${set.label.toLowerCase()}: ${partList(quote.missing)}` };
}

/**
 * Take a set's free reward. Works anywhere, like every other earned blueprint,
 * and leaves unrelated claims waiting. Returns the parts it taught.
 */
export function claimMaterialSet(state: GameState, id: MaterialSetId): string[] {
  const quote = lessonQuote(state, id);
  if (quote.status !== 'claim') return [];
  const free = state.player.level >= quote.set.freeLevel;
  return quote.missing.filter((part) => claimBlueprintGrant(state, part) || (free && learnBlueprint(state, part)));
}

/** Claim free, as a command with its message. */
export function claimMaterialLesson(state: GameState, id: MaterialSetId): CommandResult {
  const { label } = materialSet(id);
  const taught = claimMaterialSet(state, id);
  return taught.length > 0
    ? { ok: true, critical: true, message: `Claimed ${label.toLowerCase()}: ${partList(taught)}` }
    : { ok: false, message: `${label} is not free yet` };
}

/**
 * The sets worth showing now: the next one to finish, plus any later one whose
 * lesson has opened or whose salvage is already in the bag.
 */
export function lessonQuotesToShow(state: GameState): LessonQuote[] {
  const open = MATERIAL_SETS.map((set) => lessonQuote(state, set.id)).filter((quote) => quote.status !== 'complete');
  return open.filter((quote, index) => index === 0 || quote.status !== 'level' || quote.held > 0);
}
