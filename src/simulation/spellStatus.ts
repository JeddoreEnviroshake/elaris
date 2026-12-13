import type { GameState } from './state';
import type { AreaSpellId } from '../content/spells';

/**
 * Lingering spell state for the current area: burns, stuns and ground spells
 * still in their telegraph. Kept off RaiderState / WildCreatureState so a
 * status never has to be migrated onto every enemy record, and small enough to
 * read from raids.ts and creatureCombat.ts without an import cycle.
 */
export type SpellTargetKind = 'raider' | 'creature';

export interface SpellStatusEffect {
  target: SpellTargetKind;
  id: string;
  kind: 'burn' | 'stun';
  untilTick: number;
  /** Burns: next pulse tick. Stuns: 0. */
  nextTick: number;
  /** Burns: HP per pulse. Stuns: 0. */
  damage: number;
}

export interface PendingSpellImpact {
  id: number;
  spell: AreaSpellId;
  x: number;
  y: number;
  castAtTick: number;
  landsAtTick: number;
  radiusPx: number;
  damage: number;
}

export interface SpellFieldState {
  area: string;
  nextId: number;
  effects: SpellStatusEffect[];
  impacts: PendingSpellImpact[];
}

/** The field for the area the player is in; anything left behind in another area is gone. */
export function currentSpellField(state: GameState): SpellFieldState | null {
  const field = state.spellField;
  return field && field.area === state.currentArea.key ? field : null;
}

export function isSpellStunned(state: GameState, target: SpellTargetKind, id: string): boolean {
  const field = currentSpellField(state);
  return !!field && field.effects.some(effect => effect.kind === 'stun' && effect.target === target
    && effect.id === id && effect.untilTick > state.tick);
}

export function isSpellBurning(state: GameState, target: SpellTargetKind, id: string): boolean {
  const field = currentSpellField(state);
  return !!field && field.effects.some(effect => effect.kind === 'burn' && effect.target === target
    && effect.id === id && effect.untilTick > state.tick);
}

/** Ground spells still counting down, for the telegraph ring. */
export function pendingSpellImpacts(state: GameState): readonly PendingSpellImpact[] {
  return currentSpellField(state)?.impacts ?? [];
}
