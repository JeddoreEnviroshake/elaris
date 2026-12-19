import { TILE_SIZE } from '../config/platform';
import { GLYPHS, type GlyphId } from './glyphs';
import type { MasterySpellId } from './spellPaths';

/**
 * Spell modifiers (spell-modifiers-plan.md, Phase 3).
 *
 * A modifier is learned once and then fits every spell it suits. A spell's
 * level opens its slots: one to start, a second at level 3, a third at level 6.
 * Slots can be changed anywhere, even mid-fight; a change applies from the
 * next cast and never resets a recovery.
 *
 * A modifier never changes a spell's MP: slots are what it costs, and the
 * strongest (Echo, Linger, Cluster, Carry) also lengthen the recovery or weaken
 * what they add.
 *
 * The five glyphs (Siphon, Ward, Blood, Quiet, Reach) are modifiers too: what
 * they do still lives in spellMastery.ts, and their fits come from GLYPHS.
 * Every number here is an integer: ticks, whole pixels, basis points.
 */
import { CORE_MODIFIER_IDS, type CoreModifierId } from './modifierPages';

export { CORE_MODIFIER_IDS, MODIFIER_PAGE_IDS, isModifierPageId, modifierForPage, type CoreModifierId, type ModifierPageId } from './modifierPages';
export type SpellModifierId = CoreModifierId | GlyphId;
export type ModifierGroup = 'delivery' | 'effect' | 'payload' | 'trigger' | 'element' | 'tempo' | 'glyph';

export interface SpellModifierDefinition {
  readonly id: SpellModifierId;
  readonly label: string;
  readonly group: ModifierGroup;
  /** One line: what it does · what it costs. */
  readonly summary: string;
  /** Spells it does something for; the editor offers it only there. */
  readonly fits: readonly MasterySpellId[];
}

const PROJECTILES: readonly MasterySpellId[] = ['lightning', 'fireball'];
const DAMAGE: readonly MasterySpellId[] = ['lightning', 'fireball', 'flame-nova', 'meteor'];

/** The numbers each core modifier plays at. */
export const MODIFIER_NUMBERS = {
  chain: { hops: 3, radiusPx: TILE_SIZE * 3, falloffBps: 7_500 },
  fork: { count: 3, spreadDegrees: 20, damageBps: 5_000 },
  pierce: { through: 3 },
  ricochet: { bounces: 2, seekPx: TILE_SIZE * 6 },
  stun: { ticks: 30 },
  knockback: { px: TILE_SIZE * 2 },
  burst: { radiusPx: Math.round(TILE_SIZE * 1.5), damageBps: 7_000 },
  linger: { ticks: 180, pulseTicks: 60, radiusPx: Math.round(TILE_SIZE * 1.5), damageBps: 2_500, cooldownBps: 12_500 },
  fire: { burnDamage: 2, burnPulses: 4 },
  frost: { chillTicks: 120 },
  storm: { shockTicks: 120, arcRadiusPx: TILE_SIZE * 2, arcDamageBps: 3_000 },
  earth: { staggerTicks: 120 },
  water: { soakTicks: 240 },
  air: { gustPx: TILE_SIZE },
  rapid: { cooldownBps: 6_000, damageBps: 7_000 },
  // Phase 5 triggers.
  cluster: { count: 4, radiusPx: TILE_SIZE, spreadPx: Math.round(TILE_SIZE * 1.5), damageBps: 3_000, delayTicks: 12, cooldownBps: 13_000 },
  echo: { delayTicks: 30, cooldownBps: 15_000 },
  mine: { triggerPx: TILE_SIZE, armTicks: 30, lifeTicks: 3_600 },
  /** The carried spell's share of its own damage; it is cast for no MP. */
  carry: { damageBps: 4_000 },
} as const;

/**
 * Live numbers for every core modifier. Shipped as MODIFIER_NUMBERS; Admin →
 * Global Values retunes them in `gameBalance.modifiers`.
 */
export type ModifierBalance = {
  [K in CoreModifierId]: { -readonly [P in keyof (typeof MODIFIER_NUMBERS)[K]]: number };
};

export function createDefaultModifierBalance(): ModifierBalance {
  const balance = {} as Record<CoreModifierId, Record<string, number>>;
  for (const id of CORE_MODIFIER_IDS) balance[id] = { ...MODIFIER_NUMBERS[id] };
  return balance as ModifierBalance;
}

/** Which numbers must stay above zero for a modifier to do anything; the rest may be 0. */
export const MODIFIER_POSITIVE_KEYS: Readonly<Record<CoreModifierId, readonly string[]>> = {
  chain: ['hops', 'radiusPx'], fork: ['count'], pierce: ['through'], ricochet: ['bounces', 'seekPx'],
  stun: ['ticks'], knockback: ['px'], burst: ['radiusPx'], linger: ['ticks', 'pulseTicks', 'radiusPx', 'cooldownBps'],
  fire: ['burnPulses'], frost: ['chillTicks'], storm: ['shockTicks'], rapid: ['cooldownBps'],
  earth: ['staggerTicks'], water: ['soakTicks'], air: ['gustPx'],
  cluster: ['count', 'radiusPx', 'cooldownBps'], echo: ['cooldownBps'], mine: ['triggerPx', 'lifeTicks'], carry: [],
};

/** Most lingering zones one player keeps at once; a new one replaces the oldest. */
export const MAX_LINGER_ZONES = 3;
/** Most mines one player keeps waiting at once; a new one replaces the oldest. */
export const MAX_SPELL_MINES = 3;
/** Most bodies one Cluster bomblet can hit. */
export const CLUSTER_MAX_TARGETS = 3;

const core = (id: CoreModifierId, label: string, group: ModifierGroup, summary: string,
  fits: readonly MasterySpellId[]): SpellModifierDefinition => ({ id, label, group, summary, fits });

export const CORE_MODIFIERS: Readonly<Record<CoreModifierId, SpellModifierDefinition>> = {
  chain: core('chain', 'Chain', 'delivery', 'On hit, jumps to the nearest enemy within 3 tiles, 3 times · each jump 25% weaker', ['lightning', 'meteor']),
  fork: core('fork', 'Fork', 'delivery', 'Splits into 3 in a 20° spread · half damage each', PROJECTILES),
  pierce: core('pierce', 'Pierce', 'delivery', 'Passes through up to 3 enemies', PROJECTILES),
  ricochet: core('ricochet', 'Ricochet', 'delivery', 'After a hit, flies on to the next enemy within 6 tiles · twice', PROJECTILES),
  stun: core('stun', 'Stun', 'effect', 'Stuns every enemy it hits for half a second · not the same one twice in 3 s', DAMAGE),
  knockback: core('knockback', 'Knockback', 'effect', 'Throws every enemy it hits 2 tiles back · walls stop them', DAMAGE),
  burst: core('burst', 'Burst', 'payload', 'Explodes where it ends · 1.5 tiles, 70% damage', PROJECTILES),
  linger: core('linger', 'Linger', 'payload', 'Leaves a 3 s zone that strikes again every second · 25% damage plus its effects · 25% longer recovery', DAMAGE),
  fire: core('fire', 'Fire', 'element', 'Sets what it hits burning · one element per spell', DAMAGE),
  frost: core('frost', 'Frost', 'element', 'Chills what it hits for 2 s · 40% slower · one element per spell', DAMAGE),
  storm: core('storm', 'Storm', 'element', 'Shocks what it hits and arcs to one neighbour for 30% · one element per spell', DAMAGE),
  earth: core('earth', 'Earth', 'element', 'Staggers what it hits for 2 s · breaks a wind-up · 20% more damage taken, 20% slower · one element per spell', DAMAGE),
  water: core('water', 'Water', 'element', 'Soaks what it hits for 4 s · sets up Storm, Frost and Air reactions · one element per spell', DAMAGE),
  air: core('air', 'Air', 'element', 'A gust pushes what it hits 1 tile · spreads Burn and Soak to neighbours · one element per spell', DAMAGE),
  rapid: core('rapid', 'Rapid', 'tempo', 'Recovers 40% faster · 30% less damage', DAMAGE),
  cluster: core('cluster', 'Cluster', 'payload', 'Scatters 4 small blasts where it ends · 30% damage each · 30% longer recovery', DAMAGE),
  echo: core('echo', 'Echo', 'trigger', 'Casts itself again from the same spot half a second later · 50% longer recovery', DAMAGE),
  mine: core('mine', 'Mine', 'trigger', 'Lays the spell as a trap that goes off when an enemy steps within 1 tile · 3 at most', DAMAGE),
  carry: core('carry', 'Carry', 'trigger', 'Where it ends, casts the next damage spell on your rune bar at 40% damage, free · never Fireball', DAMAGE),
};

const tiles = (px: number): string => `${+(px / TILE_SIZE).toFixed(1)} tile${px === TILE_SIZE ? '' : 's'}`;
const secs = (ticks: number): string => ticks === 30 ? 'half a second' : `${+(ticks / 60).toFixed(1)} s`;
const pct = (bps: number): string => `${Math.round(bps / 100)}%`;
const slower = (bps: number): string => bps > 10_000 ? ` · ${pct(bps - 10_000)} longer recovery` : '';
const times = (n: number): string => n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`;

/** What a core modifier does at these numbers, in one line (the editor and the Magic tab). */
export function modifierSummary(balance: ModifierBalance, id: CoreModifierId): string {
  switch (id) {
    case 'chain': { const n = balance.chain;
      return `On hit, jumps to the nearest enemy within ${tiles(n.radiusPx)}, ${times(n.hops)} · each jump ${pct(10_000 - n.falloffBps)} weaker`; }
    case 'fork': { const n = balance.fork;
      return `Splits into ${n.count} in a ${n.spreadDegrees}° spread · ${n.damageBps === 5_000 ? 'half' : pct(n.damageBps)} damage each`; }
    case 'pierce': return `Passes through up to ${balance.pierce.through} enemies`;
    case 'ricochet': { const n = balance.ricochet;
      return `After a hit, flies on to the next enemy within ${tiles(n.seekPx)} · ${times(n.bounces)}`; }
    case 'stun': return `Stuns every enemy it hits for ${secs(balance.stun.ticks)} · not the same one twice in 3 s`;
    case 'knockback': return `Throws every enemy it hits ${tiles(balance.knockback.px)} back · walls stop them`;
    case 'burst': return `Explodes where it ends · ${tiles(balance.burst.radiusPx)}, ${pct(balance.burst.damageBps)} damage`;
    case 'linger': { const n = balance.linger;
      return `Leaves a ${secs(n.ticks)} zone that strikes again every ${n.pulseTicks === 60 ? 'second' : secs(n.pulseTicks)} · ${pct(n.damageBps)} damage plus its effects${slower(n.cooldownBps)}`; }
    case 'fire': return `Sets what it hits burning · ${balance.fire.burnDamage} damage ${times(balance.fire.burnPulses)} · one element per spell`;
    case 'frost': return `Chills what it hits for ${secs(balance.frost.chillTicks)} · 40% slower · one element per spell`;
    case 'storm': return `Shocks what it hits and arcs to one neighbour for ${pct(balance.storm.arcDamageBps)} · one element per spell`;
    case 'earth': return `Staggers what it hits for ${secs(balance.earth.staggerTicks)} · breaks a wind-up · 20% more damage taken, 20% slower · one element per spell`;
    case 'water': return `Soaks what it hits for ${secs(balance.water.soakTicks)} · sets up Storm, Frost and Air reactions · one element per spell`;
    case 'air': return `A gust pushes what it hits ${tiles(balance.air.gustPx)} · spreads Burn and Soak to neighbours · one element per spell`;
    case 'rapid': return `Recovers ${pct(10_000 - balance.rapid.cooldownBps)} faster · ${pct(10_000 - balance.rapid.damageBps)} less damage`;
    case 'cluster': { const n = balance.cluster;
      return `Scatters ${n.count} small blasts where it ends · ${tiles(n.radiusPx)} each, ${pct(n.damageBps)} damage${slower(n.cooldownBps)}`; }
    case 'echo': return `Casts itself again from the same spot ${secs(balance.echo.delayTicks)} later · ${pct(balance.echo.cooldownBps - 10_000)} longer recovery`;
    case 'mine': return `Lays the spell as a trap that goes off when an enemy steps within ${tiles(balance.mine.triggerPx)} · waits ${secs(balance.mine.lifeTicks)} · ${MAX_SPELL_MINES} at most`;
    case 'carry': return `Where it ends, casts the next damage spell on your rune bar at ${pct(balance.carry.damageBps)} damage, free · never Fireball · waits for the longer recovery`;
  }
}

export const ELEMENT_MODIFIERS: ReadonlySet<SpellModifierId> = new Set<SpellModifierId>(['fire', 'frost', 'storm', 'earth', 'water', 'air']);

/** Glyphs as modifiers: same rule text as before, and the spells GLYPHS says they fit. */
function glyphModifier(id: GlyphId): SpellModifierDefinition {
  return { id, label: GLYPHS[id].label, group: 'glyph', summary: '', fits: GLYPHS[id].fits };
}

export const SPELL_MODIFIER_IDS: readonly SpellModifierId[] = [...CORE_MODIFIER_IDS, ...(Object.keys(GLYPHS) as GlyphId[])];

export function isSpellModifierId(id: string): id is SpellModifierId {
  return (SPELL_MODIFIER_IDS as readonly string[]).includes(id);
}
export function isCoreModifierId(id: string): id is CoreModifierId {
  return Object.prototype.hasOwnProperty.call(CORE_MODIFIERS, id);
}

/** A modifier's definition. Glyph summaries carry live numbers; read them through glyphSummary. */
export function modifierDefinition(id: SpellModifierId): SpellModifierDefinition {
  return isCoreModifierId(id) ? CORE_MODIFIERS[id] : glyphModifier(id);
}


/**
 * Retired mastery paths that carry on as a modifier. Every other path the
 * player had picked is refunded at the re-attune price.
 */
export const PATH_TO_MODIFIER: Readonly<Partial<Record<MasterySpellId, Readonly<Record<string, SpellModifierId>>>>> = {
  lightning: { rapid: 'rapid', 'far-reaching': 'reach' },
  'chain-lightning': { forked: 'chain', focused: 'chain', static: 'stun' },
  fireball: { long: 'reach', ready: 'rapid' },
  'flame-nova': { quickfire: 'rapid' },
  meteor: { impact: 'stun' },
};
