import { TILE_SIZE } from '../config/platform';
import type { MasterySpellId } from './spellPaths';
import { ELEMENT_MODIFIERS, SPELL_MODIFIER_IDS, isSpellModifierId, modifierDefinition, type CoreModifierId, type SpellModifierId } from './spellModifiers';

/**
 * Combos, their names, and the Masterworks (spell-modifiers-plan.md, Phase 6).
 *
 * A combo is a spell plus the modifiers acting on it, in any slot order. Its
 * key ("lightning:chain+storm") is what the Grimoire files it under and what
 * a cast carries until it lands. Names are always generated, never saved.
 *
 * A Masterwork is a hidden recipe: a spell holding all of its modifiers gets
 * a small bonus, whatever else sits in a spare slot. One spell is at most one
 * Masterwork: the larger recipe wins, then table order.
 */

export type ComboSpell = Extract<MasterySpellId, 'lightning' | 'fireball' | 'flame-nova' | 'meteor'>;
export const COMBO_SPELLS: readonly ComboSpell[] = ['lightning', 'fireball', 'flame-nova', 'meteor'];

export const MASTERWORK_IDS = [
  'tempest', 'volley', 'icicle', 'sunburst', 'skipping-stone', 'dragons-breath',
  'event-horizon', 'permafrost', 'aftershock', 'starfall', 'mountainfall', 'tidebreaker',
] as const;
export type MasterworkId = typeof MASTERWORK_IDS[number];

export interface MasterworkDefinition {
  readonly id: MasterworkId;
  readonly label: string;
  readonly spell: ComboSpell;
  readonly modifiers: readonly CoreModifierId[];
  /** Its own colour on every ring, arc and projectile. */
  readonly color: number;
  /** Shown on its Grimoire page until it is found. */
  readonly hint: string;
}

const work = (id: MasterworkId, label: string, spell: ComboSpell, modifiers: readonly CoreModifierId[], color: number, hint: string): MasterworkDefinition =>
  ({ id, label, spell, modifiers, color, hint });

export const MASTERWORKS: Readonly<Record<MasterworkId, MasterworkDefinition>> = {
  tempest: work('tempest', 'Tempest', 'lightning', ['chain', 'storm'], 0x8a7dff, 'A Bolt that jumps from enemy to enemy and shocks each one.'),
  volley: work('volley', 'Volley', 'lightning', ['fork', 'rapid'], 0xffe27a, 'Split a Bolt, then cast it faster than anyone should.'),
  icicle: work('icicle', 'Icicle', 'lightning', ['pierce', 'frost'], 0xbff4ff, 'A cold Bolt that does not stop at the first enemy.'),
  sunburst: work('sunburst', 'Sunburst', 'fireball', ['burst', 'fire'], 0xffc23d, 'Feed a Fireball more fire and let it explode.'),
  'skipping-stone': work('skipping-stone', 'Skipping Stone', 'fireball', ['ricochet', 'water'], 0x4fd0ff, 'Bounce a wet Fireball the way you skip a stone across a pond.'),
  'dragons-breath': work('dragons-breath', 'Dragon’s Breath', 'fireball', ['fork', 'linger'], 0xff5a36, 'Fan a Fireball wide and leave the ground burning.'),
  'event-horizon': work('event-horizon', 'Event Horizon', 'flame-nova', ['mine', 'linger'], 0x9b4dff, 'Bury a Nova as a trap. Let it stay where it goes off.'),
  permafrost: work('permafrost', 'Permafrost', 'flame-nova', ['frost', 'linger'], 0x7fd8ff, 'A cold Nova on ground that will not thaw.'),
  aftershock: work('aftershock', 'Aftershock', 'flame-nova', ['earth', 'echo'], 0xd8a25a, 'Shake the earth with a Nova. Then it shakes again.'),
  starfall: work('starfall', 'Starfall', 'meteor', ['cluster', 'storm'], 0xc8a8ff, 'A Meteor that breaks apart and crackles.'),
  mountainfall: work('mountainfall', 'Mountainfall', 'meteor', ['stun', 'earth'], 0xb98a5e, 'A Meteor of stone, heavy enough to stop anyone.'),
  tidebreaker: work('tidebreaker', 'Tidebreaker', 'meteor', ['water', 'knockback'], 0x2f7dff, 'A Meteor that lands like a wave and throws everyone back.'),
};

/**
 * How much each Masterwork adds. Every one is a single whole number on top of
 * what its modifiers already do (0 switches the bonus off), and all of them
 * are tunable in `gameBalance.masterworks` (Admin → Global Values).
 */
export type MasterworkBalance = Record<MasterworkId, number>;
export function createDefaultMasterworkBalance(): MasterworkBalance {
  return {
    tempest: 1, volley: 1_000, icicle: 2, sunburst: TILE_SIZE / 2, 'skipping-stone': 1, 'dragons-breath': 60,
    'event-horizon': TILE_SIZE, permafrost: 60, aftershock: 60, starfall: 2, mountainfall: 15, tidebreaker: TILE_SIZE,
  };
}
/** What each number counts, and its Admin label. */
export const MASTERWORK_FIELDS: Readonly<Record<MasterworkId, { readonly unit: 'count' | 'bps' | 'px' | 'ticks'; readonly label: string }>> = {
  tempest: { unit: 'count', label: 'Extra jumps' }, volley: { unit: 'bps', label: 'Extra damage per dart' },
  icicle: { unit: 'count', label: 'Extra enemies passed through' }, sunburst: { unit: 'px', label: 'Extra blast radius' },
  'skipping-stone': { unit: 'count', label: 'Extra ricochets' }, 'dragons-breath': { unit: 'ticks', label: 'Zone lasts longer' },
  'event-horizon': { unit: 'px', label: 'Pull per hit' }, permafrost: { unit: 'ticks', label: 'Extra chill' },
  aftershock: { unit: 'ticks', label: 'Extra stagger' }, starfall: { unit: 'count', label: 'Extra blasts' },
  mountainfall: { unit: 'ticks', label: 'Extra stun' }, tidebreaker: { unit: 'px', label: 'Extra throw' },
};

const tiles = (px: number): string => `${+(px / TILE_SIZE).toFixed(2)} tile${px === TILE_SIZE ? '' : 's'}`;
const secs = (ticks: number): string => `${+(ticks / 60).toFixed(2)} s`;
/** A Masterwork's bonus at these numbers, in one line. */
export function masterworkSummary(balance: MasterworkBalance, id: MasterworkId): string {
  const n = balance[id];
  switch (id) {
    case 'tempest': return `Jumps ${n} more time${n === 1 ? '' : 's'}`;
    case 'volley': return `Each dart deals ${n / 100}% more of the full hit`;
    case 'icicle': return `Passes through ${n} more enem${n === 1 ? 'y' : 'ies'}`;
    case 'sunburst': return `The blast reaches ${tiles(n)} farther`;
    case 'skipping-stone': return `Ricochets ${n} more time${n === 1 ? '' : 's'}`;
    case 'dragons-breath': return `The burning ground lasts ${secs(n)} longer`;
    case 'event-horizon': return `Every hit drags enemies ${tiles(n)} toward the middle`;
    case 'permafrost': return `The chill lasts ${secs(n)} longer`;
    case 'aftershock': return `The stagger lasts ${secs(n)} longer`;
    case 'starfall': return `Scatters ${n} more blast${n === 1 ? '' : 's'}`;
    case 'mountainfall': return `The stun lasts ${secs(n)} longer`;
    case 'tidebreaker': return `Throws enemies ${tiles(n)} farther`;
  }
}

export function isMasterworkId(id: unknown): id is MasterworkId {
  return typeof id === 'string' && (MASTERWORK_IDS as readonly string[]).includes(id);
}

/** The Masterwork a spell with these modifiers is, or null. Extra modifiers never spoil one. */
export function masterworkFor(spell: string, modifiers: readonly SpellModifierId[]): MasterworkId | null {
  let found: MasterworkDefinition | null = null;
  for (const id of MASTERWORK_IDS) {
    const entry: MasterworkDefinition = MASTERWORKS[id];
    if (entry.spell !== spell || (found && entry.modifiers.length <= found.modifiers.length)) continue;
    if (entry.modifiers.every(modifier => modifiers.includes(modifier))) found = entry;
  }
  return found ? found.id : null;
}

/* -------------------------------------------------------------------------- */
/* Keys                                                                        */
/* -------------------------------------------------------------------------- */

/** One combo, one key, whatever order the slots were filled in. A bare spell's key is its id. */
export function comboKey(spell: string, modifiers: readonly SpellModifierId[]): string {
  return modifiers.length ? `${spell}:${SPELL_MODIFIER_IDS.filter(id => modifiers.includes(id)).join('+')}` : spell;
}

/** Read a key back, or null when it is not one `comboKey` would write. */
export function parseCombo(key: string): { spell: ComboSpell; modifiers: SpellModifierId[] } | null {
  const [name, list, extra] = key.split(':');
  const spell = COMBO_SPELLS.find(id => id === name);
  if (!spell || extra !== undefined) return null;
  const modifiers = list === undefined ? [] : list.split('+');
  if (modifiers.length > 3 || !modifiers.every(isSpellModifierId)) return null;
  const known = modifiers as SpellModifierId[];
  if (known.filter(id => ELEMENT_MODIFIERS.has(id)).length > 1 || known.some(id => !modifierDefinition(id).fits.includes(spell))) return null;
  return comboKey(spell, known) === key ? { spell, modifiers: known } : null;
}

/* -------------------------------------------------------------------------- */
/* Names                                                                       */
/* -------------------------------------------------------------------------- */

/** Words in the order they are read: "Rapid Stunning Frost Chain Bolt". Mine goes last, as "Trap". */
const NAME_WORDS: ReadonlyArray<readonly [SpellModifierId, string]> = [
  ['rapid', 'Rapid'], ['reach', 'Far'], ['quiet', 'Quiet'], ['blood', 'Blood'], ['ward', 'Warding'], ['siphon', 'Siphoning'],
  ['stun', 'Stunning'], ['knockback', 'Crushing'],
  ['echo', 'Echoing'], ['linger', 'Lingering'], ['burst', 'Bursting'], ['cluster', 'Scattering'], ['carry', 'Carrying'],
  ['fire', 'Burning'], ['frost', 'Frost'], ['storm', 'Storm'], ['earth', 'Stone'], ['water', 'Tidal'], ['air', 'Wind'],
  ['pierce', 'Piercing'], ['ricochet', 'Ricochet'], ['fork', 'Forked'], ['chain', 'Chain'],
];
const CORE_NAMES: Readonly<Record<ComboSpell, string>> = { lightning: 'Bolt', fireball: 'Fireball', 'flame-nova': 'Flame Nova', meteor: 'Meteor' };

/**
 * The Grimoire's name for a combo. A Masterwork replaces the words of its own
 * recipe, so Tempest with Stun is a "Stunning Tempest". Pass `masterwork:
 * false` while it is still a secret.
 */
export function comboName(spell: ComboSpell, modifiers: readonly SpellModifierId[], masterwork = true): string {
  const found = masterwork ? masterworkFor(spell, modifiers) : null;
  const recipe: readonly SpellModifierId[] = found ? MASTERWORKS[found].modifiers : [];
  const left = modifiers.filter(id => !recipe.includes(id));
  const words = NAME_WORDS.filter(([id]) => left.includes(id)).map(([, word]) => word);
  // An element replaces Nova's own fire, and its name.
  const core = found ? MASTERWORKS[found].label
    : spell === 'flame-nova' && modifiers.some(id => ELEMENT_MODIFIERS.has(id)) ? 'Nova' : CORE_NAMES[spell];
  return [...words, core, ...(left.includes('mine') ? ['Trap'] : [])].join(' ');
}
