import { comboName, masterworkFor } from '../content/masterworks';
import { CORE_MODIFIER_IDS, ELEMENT_MODIFIERS, modifierDefinition } from '../content/spellModifiers';
import { MAX_WANDS, WAND_SPELLS, wandModifiers, type SpellWand, type WandSpell } from '../content/wands';
import { OLD_MODIFIERS_ENABLED } from '../content/runes';
import { coordinateHash } from './biomes';
import { advanceBlueprintProgress, foldedRoll } from './blueprintFinds';
import { addGroundDrop, tryAddResource } from './gameplayCommands';
import { knowsMasterwork } from './grimoire';
import { knowsModifier } from './spellModifierSlots';
import type { CastResult } from './spellPacket';
import type { GameState } from './state';

/**
 * Wands (spell-modifiers-plan.md, Phase 6): found in strongboxes, storm caches
 * and on raiders. Each holds a spell with two modifiers and a few charges, so
 * a player can try modifiers before owning them: no spell, level or modifier
 * needs to be known. A cast costs the spell's own MP. They hang on a belt of MAX_WANDS, outside the Bag, and survive a
 * defeat.
 */

/** The raider counter, kept beside the blueprint ones. */
export const WAND_PROGRESS_KEY = 'wand:raider';

export function wandCharges(state: GameState, spell: WandSpell): number {
  const wands = state.gameBalance.wands;
  return spell === 'lightning' ? wands.lightningCharges : spell === 'flame-nova' ? wands.novaCharges : wands.meteorCharges;
}

const events = new WeakMap<GameState, string[]>();
/** Wand news since the last read (a raider's drop, one crumbling). Presentation only. */
export function takeWandEvents(state: GameState): string[] {
  const lines = events.get(state) ?? [];
  events.delete(state);
  return lines;
}
function tell(state: GameState, line: string): void {
  const lines = events.get(state) ?? [];
  events.set(state, lines);
  lines.push(line);
}

/** A wand's name; a Masterwork inside it stays a secret until it is cast. */
export function wandName(state: GameState, wand: Pick<SpellWand, 'spell' | 'modifiers'>): string {
  const found = masterworkFor(wand.spell, wand.modifiers);
  return comboName(wand.spell, wand.modifiers, found === null || knowsMasterwork(state, found));
}

/**
 * What the next wand holds. Decided by the world seed and how many wands were
 * found before it, so a replay always finds the same one. Its first modifier
 * is one the player has not learned, for as long as there are any.
 */
export function nextWand(state: GameState): SpellWand {
  const index = state.wandsFound;
  const pick = <T>(list: readonly T[], draw: number): T =>
    list[Math.min(list.length - 1, Math.floor(foldedRoll(coordinateHash((state.seed ^ 0x5741_4e44) >>> 0, index, draw)) * list.length))]!;
  const unknown = (spell: WandSpell) => wandModifiers(spell).filter(id => !knowsModifier(state, id));
  const teaching = WAND_SPELLS.filter(spell => unknown(spell).length > 0);
  const spell = pick(teaching.length ? teaching : WAND_SPELLS, 0);
  const fresh = unknown(spell);
  const first = pick(fresh.length ? fresh : wandModifiers(spell), 1);
  // One element per spell, as in the editor.
  const second = pick(wandModifiers(spell).filter(id => id !== first && !(ELEMENT_MODIFIERS.has(first) && ELEMENT_MODIFIERS.has(id))), 2);
  return { id: `wand-${index + 1}`, spell, modifiers: CORE_MODIFIER_IDS.filter(id => id === first || id === second), charges: wandCharges(state, spell) };
}

/** Hand over the next wand, or Arcane Dust when the belt is full. Returns what to say was found. */
export function grantWand(state: GameState): string {
  const wand = nextWand(state);
  state.wandsFound += 1;
  if (state.wands.length < MAX_WANDS) {
    state.wands.push(wand);
    return `a wand (${wandName(state, wand)}, ${wand.charges} charges)`;
  }
  giveDust(state);
  return `a wand (belt full, broken for ${state.gameBalance.wands.dust} Arcane Dust)`;
}

function giveDust(state: GameState): void {
  const dust = state.gameBalance.wands.dust;
  if (dust > 0 && !tryAddResource(state, 'arcane-dust', dust)) addGroundDrop(state, 'arcane-dust', dust, state.player.x, state.player.y);
}

/** Wands are switched off with the old modifiers (content/runes.ts). Otherwise they wait for the player's first spell: before that there is no MP to learn with. */
export function wandsTurnUp(state: GameState): boolean {
  return OLD_MODIFIERS_ENABLED && state.unlockedMagic.length > 0;
}

/** Count one defeated raider; about every 25th drops a wand. */
export function rollRaiderWand(state: GameState): void {
  if (!wandsTurnUp(state) || !advanceBlueprintProgress(state, WAND_PROGRESS_KEY, state.gameBalance.wands.raiderTarget)) return;
  tell(state, `The raider dropped ${grantWand(state)}`);
}

/** Take a wand in hand: the magic button casts it until it is put away. */
export function drawWand(state: GameState, id: string): CastResult {
  if (state.pendingRespawn) return { ok: false, message: 'Cannot draw a wand while defeated' };
  const wand = state.wands.find(entry => entry.id === id);
  if (!wand) return { ok: false, message: 'That wand is gone' };
  state.drawnWandId = id;
  return { ok: true, message: `${wandName(state, wand)} wand drawn · ${wand.charges} charge${wand.charges === 1 ? '' : 's'}` };
}

export function putAwayWand(state: GameState): CastResult {
  state.drawnWandId = null;
  return { ok: true, message: 'Wand put away' };
}

/** The wand rune and X: the next wand on the belt, then back to the player's own spells. */
export function cycleWand(state: GameState): CastResult {
  if (!state.wands.length) return { ok: false, message: 'No wands · look in strongboxes and glitter drifts, and on raiders' };
  const next = state.wands[state.wands.findIndex(wand => wand.id === state.drawnWandId) + 1];
  return next ? drawWand(state, next.id) : putAwayWand(state);
}

export function breakWand(state: GameState, id: string): CastResult {
  if (!state.wands.some(entry => entry.id === id)) return { ok: false, message: 'That wand is gone' };
  removeWand(state, id);
  giveDust(state);
  return { ok: true, message: `Wand broken · +${state.gameBalance.wands.dust} Arcane Dust` };
}

function removeWand(state: GameState, id: string): void {
  state.wands = state.wands.filter(wand => wand.id !== id);
  if (state.drawnWandId === id) state.drawnWandId = null;
}

/** One charge spent on a cast that went off. The last one breaks the wand. */
export function spendWandCharge(state: GameState, wand: SpellWand): void {
  wand.charges -= 1;
  if (wand.charges > 0) return;
  removeWand(state, wand.id);
  tell(state, `The wand crumbled · it held ${wand.modifiers.map(id => modifierDefinition(id).label).join(' and ')}`);
}
