import { TILE_SIZE } from '../config/platform';

/**
 * Reactions (spell-modifiers-plan.md, Phase 4): a status already on a body,
 * hit by a spell of the right element, sets something off. Statuses react no
 * matter whose spell put them there, so one player's Water and another's
 * Storm combine online, and a loadout becomes a combo plan.
 *
 * Every reaction reads what was on the body *before* the hit, so a spell never
 * reacts with the status it brings. Reaction damage is a plain hit and never
 * starts another reaction. Every number is an integer: ticks, whole pixels,
 * basis points of the hit that set it off.
 */

export type ReactionStatus = 'soak' | 'chill' | 'burn' | 'shock';
export type ReactionElement = 'storm' | 'frost' | 'earth' | 'air' | 'fire';

export const SPELL_REACTION_IDS = ['electrocute', 'freeze', 'shatter', 'steam', 'firestorm', 'drench', 'overload'] as const;
export type SpellReactionId = typeof SPELL_REACTION_IDS[number];

export interface SpellReactionDefinition {
  readonly id: SpellReactionId;
  readonly label: string;
  /** The status that must already be there. */
  readonly present: ReactionStatus;
  /** The element of the hit that sets it off. */
  readonly element: ReactionElement;
  /** One plain line for the Magic tab. */
  readonly summary: string;
  /** Burst colour. */
  readonly color: number;
}

/** Most bodies one reaction reaches besides the one hit, so a crowd never costs more frames. */
export const REACTION_MAX_BODIES = 6;

export const REACTION_NUMBERS = {
  electrocute: { radiusPx: TILE_SIZE * 3, damageBps: 5_000 },
  freeze: { stunTicks: 60 },
  shatter: { damageBps: 10_000 },
  steam: { ticks: 120, pulseTicks: 30, radiusPx: Math.round(TILE_SIZE * 1.5), blindTicks: 45 },
  firestorm: { radiusPx: TILE_SIZE * 2 },
  drench: { radiusPx: TILE_SIZE * 2 },
  overload: { radiusPx: TILE_SIZE, damageBps: 5_000, knockbackPx: TILE_SIZE },
} as const;

export const SPELL_REACTIONS: Readonly<Record<SpellReactionId, SpellReactionDefinition>> = {
  electrocute: { id: 'electrocute', label: 'Electrocute', present: 'soak', element: 'storm', color: 0x8fe9ff,
    summary: 'Soaked + Storm: the shock jumps to every soaked enemy within 3 tiles for half the hit' },
  freeze: { id: 'freeze', label: 'Freeze', present: 'soak', element: 'frost', color: 0xc8f1ff,
    summary: 'Soaked + Frost: frozen solid for 1 s (a stun)' },
  shatter: { id: 'shatter', label: 'Shatter', present: 'chill', element: 'earth', color: 0xe8d6b0,
    summary: 'Chilled + Earth: the chill breaks for double damage' },
  steam: { id: 'steam', label: 'Steam', present: 'burn', element: 'frost', color: 0xeef2f5,
    summary: 'Burning + Frost: a 2 s cloud; enemies inside lose their target and land nothing' },
  firestorm: { id: 'firestorm', label: 'Firestorm', present: 'burn', element: 'air', color: 0xff6a2b,
    summary: 'Burning + Air: the fire spreads to enemies within 2 tiles' },
  drench: { id: 'drench', label: 'Drench', present: 'soak', element: 'air', color: 0x4a9bff,
    summary: 'Soaked + Air: the water spreads to enemies within 2 tiles' },
  overload: { id: 'overload', label: 'Overload', present: 'shock', element: 'fire', color: 0xffd36b,
    summary: 'Shocked + Fire: a small blast throws nearby enemies back for half the hit' },
};

/** Which reactions a hit of this element sets off on a body carrying these statuses, in table order. */
export function reactionsFor(element: string, present: ReadonlySet<string>): SpellReactionId[] {
  return SPELL_REACTION_IDS.filter(id => SPELL_REACTIONS[id].element === element && present.has(SPELL_REACTIONS[id].present));
}
