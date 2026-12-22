import { AREA_SPELLS, type AreaSpellDefinition, type AreaSpellId } from '../content/spells';
import type { GameState } from './state';
import { boltBalance, equippedMagic, spellBalance, type MagicAbility } from './magicStatus';
import { meteorCount, levelledDamage, novaHealPerHit, spellSlots } from './spellMastery';
import { METEOR_SHOWER_SPREAD_TILES, isMasterySpell } from '../content/spellPaths';
import { TILE_SIZE } from '../config/platform';
import { comboKey, createDefaultMasterworkBalance, masterworkFor, type MasterworkId } from '../content/masterworks';
import { doubleShotBps, type RuneBalance, type RuneId } from '../content/runes';
import { castingRunes, runeBalance, speedTicks, type ActiveRune } from './runes';
import { CORE_MODIFIERS, createDefaultModifierBalance, isCoreModifierId, type CoreModifierId, type ModifierBalance, type SpellModifierId } from '../content/spellModifiers';

/**
 * The cast packet (spell-modifiers-plan.md, Phase 1).
 *
 * Every damage spell builds one SpellPacket from its core, runs it through
 * the player's modifiers in a fixed phase order, clamps it to the per-cast
 * budget, and hands it to the launcher for its shape. Modifiers are pure
 * functions over this data and never look at a spell id, which is what lets
 * any modifier compose with any core it fits.
 *
 * Every number is an integer (pixels, ticks, whole HP, basis points) so a
 * packet folded into saved state stays canonical.
 */

/** The main action. `arc` is Chain Lightning until Phase 3 turns it into Bolt + Chain + Storm. */
export type SpellCoreId = 'bolt' | 'fireball' | 'nova' | 'strike' | 'arc';
export type PacketShape = 'projectile' | 'chain' | 'self' | 'ground';
export type SpellElement = 'arcane' | 'fire' | 'storm' | 'frost' | 'earth' | 'water' | 'air';
export const SPELL_ELEMENTS: readonly SpellElement[] = ['arcane', 'fire', 'storm', 'frost', 'earth', 'water', 'air'];

/** The spells that cast through a packet today. */
export type PacketSpell = Extract<MagicAbility, 'lightning' | 'fireball'> | AreaSpellId;

/**
 * How a packet's damage is worked out.
 * - `bolt-table`: Bolt's per-target table, read when it lands (trees, stone and raiders differ).
 * - `per-mana`: Fireball, this many basis points per MP spent, snapshot at the cast.
 * - `flat`: a whole-HP figure snapshot at the cast.
 */
export type PacketDamage =
  | { readonly kind: 'bolt-table' }
  | { readonly kind: 'per-mana'; readonly bps: number }
  | { readonly kind: 'flat'; readonly hp: number };

/** What every hit of the packet does besides damage. */
export type PacketEffect =
  | { readonly kind: 'burn'; readonly damage: number; readonly pulses: number }
  | { readonly kind: 'stun'; readonly ticks: number }
  | { readonly kind: 'heal-caster'; readonly hp: number }
  /** A timed status from spellStatus.ts (Phase 2). */
  | { readonly kind: 'chill' | 'root' | 'soak' | 'shock' | 'mark' | 'weaken' | 'stagger' | 'blind'; readonly ticks: number }
  /** Push away from, or drag toward, the point the hit came from, over SPELL_SHOVE_TICKS. */
  | { readonly kind: 'knockback' | 'pull'; readonly px: number };

export interface SpellPacket {
  readonly core: SpellCoreId;
  /** The spell as the player knows it: mastery, messages, visuals and temples read this. */
  readonly spell: PacketSpell;
  readonly shape: PacketShape;
  readonly element: SpellElement;
  readonly manaCost: number;
  /** Fireball: needs at least 1 MP and spends all of it. */
  readonly spendsAllMana: boolean;
  readonly cooldownTicks: number;
  readonly rangePx: number;
  /** Blast radius for self and ground shapes; hop distance for chains. */
  readonly radiusPx: number;
  readonly speedPxPerSecond: number;
  /** Ground shapes: telegraph ticks between the cast and the impact. */
  readonly delayTicks: number;
  readonly damage: PacketDamage;
  /** Multiplier on flat and per-mana damage; the budget lowers it when it splits a cast. */
  readonly damageBps: number;
  /** Separate projectiles or impacts this one cast makes. */
  readonly count: number;
  /** Ground shapes: how far extra impacts land from the aim. */
  readonly spreadPx: number;
  /** Most bodies one emission can touch. */
  readonly maxHits: number;
  /** Chains: each hop deals this share of the last, in basis points. */
  readonly hopFalloffBps: number;
  readonly onHit: readonly PacketEffect[];
  /** Chain modifier: after a hit, jump to the nearest enemy not yet hit. */
  readonly chain: PacketChain | null;
  /** Storm: one short arc to a neighbour of each body hit. */
  readonly arc: PacketArc | null;
  /** Projectiles: enemies it passes through before it stops. */
  readonly pierce: number;
  /** Projectiles: walls it bounces off before it stops. */
  readonly bounces: number;
  /** Projectiles: the fan between the outermost of `count` projectiles, in degrees. */
  readonly spreadDegrees: number;
  /** An explosion where it ends. */
  readonly burst: PacketBurst | null;
  /** A zone left where it ends. */
  readonly linger: PacketLinger | null;
  /** Small blasts scattered where it ends (Phase 5). */
  readonly cluster: PacketCluster | null;
  /** The whole cast again from the same spot, this many ticks later. */
  readonly echo: { readonly delayTicks: number } | null;
  /** Laid as a trap instead of cast. */
  readonly mine: PacketMine | null;
  /** Casts the next damage spell on the rune bar where it ends; `spell` is null until withCarry finds one. */
  readonly carry: PacketCarry | null;
  /** The combo this is (content/masterworks.ts): its Grimoire page, and what an Echo, Carry or Mine casts again. */
  readonly combo: string;
  /** The Masterwork the combo holds; its bonus is already in the numbers. */
  readonly masterwork: MasterworkId | null;
  /** The runes it was cast with (runes.ts); they earn its XP. */
  readonly runes: readonly RuneId[];
  /** Extra shots beside the first, each at its own share of the hit. */
  readonly extras: readonly PacketExtra[];
  /** Double Shot: everything it fired, fired once more after a moment (spellTriggers.ts books it). */
  readonly repeat: PacketRepeat | null;
  /** Pulls nearby enemies toward where it hits. */
  readonly gravity: PacketGravity | null;
  /** Fireball's Damage rune: on living enemies only, so temple seals read the plain figure. */
  readonly livingBps: number;
}

/** `degrees` turns the shot off the aim. A ground spell only counts them. */
export interface PacketExtra { readonly degrees: number; readonly damageBps: number }
export interface PacketRepeat { readonly delayTicks: number; readonly damageBps: number }
export interface PacketGravity { readonly radiusPx: number; readonly px: number }
export interface PacketCluster { readonly count: number; readonly radiusPx: number; readonly spreadPx: number; readonly damageBps: number; readonly delayTicks: number }
export interface PacketMine { readonly triggerPx: number; readonly armTicks: number; readonly lifeTicks: number }
/** `hp`: only on casts saved before content 121, when a Fireball could still be carried. */
export interface PacketCarry { readonly spell: PacketSpell | null; readonly hp?: number; readonly combo?: string }

export interface PacketChain { readonly hops: number; readonly radiusPx: number; readonly falloffBps: number }
export interface PacketArc { readonly radiusPx: number; readonly damageBps: number }
export interface PacketBurst { readonly radiusPx: number; readonly damageBps: number }
export interface PacketLinger { readonly ticks: number; readonly pulseTicks: number; readonly radiusPx: number; readonly damageBps: number }

/**
 * What a projectile, a falling meteor or a zone carries until it lands: the
 * part of the packet that still matters after the cast. Saved with it, so a
 * reload lands it the same way. Absent fields mean "none".
 */
export interface PacketPayload {
  spell: PacketSpell;
  element: SpellElement;
  damageBps: number;
  onHit: PacketEffect[];
  chain?: PacketChain;
  arc?: PacketArc;
  burst?: PacketBurst;
  linger?: PacketLinger;
  /** Enemies it may still pass through. */
  pierce?: number;
  /** Walls it may still bounce off. */
  bounces?: number;
  cluster?: PacketCluster;
  /** The spell cast where this one ends (Carry); one per cast. */
  carry?: { spell: PacketSpell; hp?: number; combo?: string };
  /** The combo that was cast, for its best hit. */
  combo?: string;
  /** Its colour on everything the cast draws. */
  masterwork?: MasterworkId;
  runes?: RuneId[];
  gravity?: PacketGravity;
  livingBps?: number;
}

/** The payload a packet leaves behind, or null when it carries nothing beyond the old spell. */
export function packetPayload(packet: SpellPacket): PacketPayload | null {
  const plain = !packet.chain && !packet.arc && !packet.burst && !packet.linger && !packet.cluster && !packet.carry?.spell
    && packet.pierce === 0 && packet.bounces === 0 && packet.combo === packet.spell
    && packet.runes.length === 0;
  if (plain && packet.shape === 'projectile' && packet.onHit.length === 0 && packet.damageBps === 10_000) return null;
  return {
    spell: packet.spell, element: packet.element, damageBps: packet.damageBps, onHit: packet.onHit.map(effect => ({ ...effect })),
    ...(packet.chain ? { chain: { ...packet.chain } } : {}), ...(packet.arc ? { arc: { ...packet.arc } } : {}),
    ...(packet.burst ? { burst: { ...packet.burst } } : {}), ...(packet.linger ? { linger: { ...packet.linger } } : {}),
    ...(packet.pierce > 0 ? { pierce: packet.pierce } : {}), ...(packet.bounces > 0 ? { bounces: packet.bounces } : {}),
    ...(packet.cluster ? { cluster: { ...packet.cluster } } : {}),
    ...(packet.carry?.spell ? { carry: { spell: packet.carry.spell, ...(packet.carry.hp !== undefined ? { hp: packet.carry.hp } : {}),
      ...(packet.carry.combo !== undefined ? { combo: packet.carry.combo } : {}) } } : {}),
    combo: packet.combo, ...(packet.masterwork ? { masterwork: packet.masterwork } : {}),
    ...(packet.runes.length ? { runes: [...packet.runes] } : {}), ...(packet.gravity ? { gravity: { ...packet.gravity } } : {}),
    ...(packet.livingBps !== 10_000 ? { livingBps: packet.livingBps } : {}),
  };
}

/** Modifiers run in this order; inside a phase the order never matters. */
export const MODIFIER_PHASES = ['tempo', 'element', 'delivery', 'effect', 'payload'] as const;
export type ModifierPhase = typeof MODIFIER_PHASES[number];

export interface SpellModifier {
  readonly id: string;
  readonly phase: ModifierPhase;
  /** Whether it does anything for this packet; ill-fitting modifiers are skipped. */
  readonly fits: (packet: SpellPacket) => boolean;
  /** Pure: returns a new packet, never mutates the one it is given. */
  readonly apply: (packet: SpellPacket) => SpellPacket;
}

/**
 * The no-lag rule (no-lag-features): one cast never makes more than this,
 * whatever its modifiers ask for. Going over splits the damage across the
 * cap instead of spawning more.
 */
export const SPELL_PACKET_BUDGET = { maxHits: 12, maxEmissions: 8 } as const;

/** Run modifiers by phase, then id, so slot order never changes the result. Ill-fitting ones are skipped. */
export function applyModifiers(packet: SpellPacket, modifiers: readonly SpellModifier[]): SpellPacket {
  const ordered = [...modifiers].sort((a, b) =>
    MODIFIER_PHASES.indexOf(a.phase) - MODIFIER_PHASES.indexOf(b.phase) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  let result = packet;
  for (const modifier of ordered) if (modifier.fits(result)) result = modifier.apply(result);
  return result;
}

/** Clamp a packet to SPELL_PACKET_BUDGET. Extra emissions fold into the damage of the ones kept. */
export function enforceBudget(packet: SpellPacket): SpellPacket {
  const count = Math.max(1, Math.min(packet.count, SPELL_PACKET_BUDGET.maxEmissions));
  const damageBps = count < packet.count ? Math.max(1, Math.floor(packet.damageBps * packet.count / count)) : packet.damageBps;
  const maxHits = Math.max(1, Math.min(packet.maxHits, SPELL_PACKET_BUDGET.maxHits));
  // Extra shots past the cap hand their share to the ones that fly.
  const room = SPELL_PACKET_BUDGET.maxEmissions - count;
  const extras = packet.extras.length <= room ? packet.extras : packet.extras.slice(0, room)
    .map(extra => ({ ...extra, damageBps: Math.floor(extra.damageBps * packet.extras.length / Math.max(1, room)) }));
  return count === packet.count && maxHits === packet.maxHits && extras === packet.extras ? packet : { ...packet, count, damageBps, maxHits, extras };
}

/** A whole-HP figure with the packet's multiplier applied. */
export function scaledPacketDamage(packet: SpellPacket, hp: number): number {
  return packet.damageBps === 10_000 ? hp : Math.max(1, Math.floor(hp * packet.damageBps / 10_000));
}

/**
 * The area spell as it plays now: its shape from content, every number from
 * the published Global Values (Admin → Global Values → Spells) with the
 * player's spell level on its base damage. A zero burn or stun switches that effect off.
 */
export function areaSpellDefinition(state: GameState, id: AreaSpellId): AreaSpellDefinition {
  const tuned = spellBalance(state).area?.[id];
  if (!tuned) return AREA_SPELLS[id];
  return {
    id, shape: AREA_SPELLS[id].shape, manaCost: tuned.manaCost, cooldownTicks: tuned.cooldownTicks,
    rangePx: tuned.rangePx, radiusPx: tuned.radiusPx, baseDamage: levelledDamage(state, id, tuned.baseDamage),
    bonusScale: tuned.bonusScaleBps / 10_000, maxTargets: tuned.maxTargets, delayTicks: tuned.delayTicks,
    hopFalloffBps: tuned.hopFalloffBps,
    ...(tuned.burnDamage > 0 && tuned.burnPulses > 0 ? { burn: { damage: tuned.burnDamage, pulses: tuned.burnPulses } } : {}),
    ...(tuned.stunTicks > 0 ? { stunTicks: tuned.stunTicks } : {}),
  };
}

const AREA_CORE: Readonly<Record<AreaSpellId, { core: SpellCoreId; shape: PacketShape; element: SpellElement }>> = {
  'chain-lightning': { core: 'arc', shape: 'chain', element: 'storm' },
  'flame-nova': { core: 'nova', shape: 'self', element: 'fire' },
  meteor: { core: 'strike', shape: 'ground', element: 'fire' },
};

/**
 * The packet a spell's core makes before modifiers. `areaDamage` is the area
 * spell's snapshot damage (base + Magic bonus × scale); the caller works it
 * out so this file stays free of combat stats.
 */
export function buildSpellPacket(state: GameState, spell: PacketSpell, areaDamage?: (definition: AreaSpellDefinition) => number): SpellPacket {
  const base = { damageBps: 10_000, count: 1, spreadPx: 0, maxHits: 1, hopFalloffBps: 10_000, delayTicks: 0, radiusPx: 0, onHit: [],
    chain: null, arc: null, pierce: 0, bounces: 0, spreadDegrees: 0, burst: null, linger: null,
    cluster: null, echo: null, mine: null, carry: null, combo: spell, masterwork: null, runes: [], extras: [], repeat: null, gravity: null, livingBps: 10_000 };
  if (spell === 'lightning') {
    const bolt = boltBalance(state);
    return { ...base, core: 'bolt', spell, shape: 'projectile', element: 'arcane', manaCost: bolt.manaCost, spendsAllMana: false,
      cooldownTicks: bolt.cooldownTicks, rangePx: bolt.rangePx, speedPxPerSecond: bolt.speedPxPerSecond, damage: { kind: 'bolt-table' } };
  }
  if (spell === 'fireball') {
    const fireball = spellBalance(state).fireball;
    return { ...base, core: 'fireball', spell, shape: 'projectile', element: 'fire', manaCost: 1, spendsAllMana: true,
      cooldownTicks: fireball.cooldownTicks, rangePx: fireball.rangePx, speedPxPerSecond: fireball.speedPxPerSecond,
      damage: { kind: 'per-mana', bps: fireball.damagePerManaBps } };
  }
  const definition = areaSpellDefinition(state, spell);
  const { core, shape, element } = AREA_CORE[spell];
  // Each core keeps the effects it applied before packets: a chain stuns, a
  // nova burns, a strike burns and stuns. Phase 3 opens these to every core.
  const onHit: PacketEffect[] = [];
  if (definition.burn && core !== 'arc') onHit.push({ kind: 'burn', damage: definition.burn.damage, pulses: definition.burn.pulses });
  if (definition.stunTicks && core !== 'nova') onHit.push({ kind: 'stun', ticks: definition.stunTicks });
  if (core === 'nova') {
    const heal = novaHealPerHit(state);
    if (heal > 0) onHit.push({ kind: 'heal-caster', hp: heal });
  }
  return {
    ...base, core, spell, shape, element, manaCost: definition.manaCost, spendsAllMana: false,
    cooldownTicks: definition.cooldownTicks, rangePx: definition.rangePx, radiusPx: definition.radiusPx, speedPxPerSecond: 0,
    delayTicks: definition.delayTicks ?? 0, damage: { kind: 'flat', hp: areaDamage ? areaDamage(definition) : definition.baseDamage },
    count: core === 'strike' ? meteorCount(state) : 1, spreadPx: METEOR_SHOWER_SPREAD_TILES * TILE_SIZE,
    maxHits: definition.maxTargets, hopFalloffBps: definition.hopFalloffBps ?? 10_000, onHit,
  };
}

/* -------------------------------------------------------------------------- */
/* The modifiers (content/spellModifiers.ts)                                    */
/* -------------------------------------------------------------------------- */

const scaleBps = (value: number, bps: number) => Math.max(1, Math.floor(value * bps / 10_000));
/** Replace any effect of the same kind, so two sources never stack one status. */
const withEffect = (packet: SpellPacket, effect: PacketEffect): SpellPacket =>
  ({ ...packet, onHit: [...packet.onHit.filter(existing => existing.kind !== effect.kind), effect] });
/** An element replaces the core's own: its burn goes, the new element's status comes. */
const withElement = (packet: SpellPacket, element: SpellElement, effect: PacketEffect): SpellPacket =>
  withEffect({ ...packet, element, onHit: packet.onHit.filter(existing => existing.kind !== 'burn') }, effect);

/** Each rule reads the live numbers (`gameBalance.modifiers`, Admin → Global Values). */
const CORE_MODIFIER_RULES: Readonly<Record<CoreModifierId, { phase: ModifierPhase; apply: (packet: SpellPacket, N: ModifierBalance) => SpellPacket }>> = {
  rapid: { phase: 'tempo', apply: (packet, N) => ({ ...packet,
    cooldownTicks: scaleBps(packet.cooldownTicks, N.rapid.cooldownBps), damageBps: scaleBps(packet.damageBps, N.rapid.damageBps) }) },
  fire: { phase: 'element', apply: (packet, N) => withElement(packet, 'fire', { kind: 'burn', damage: N.fire.burnDamage, pulses: N.fire.burnPulses }) },
  frost: { phase: 'element', apply: (packet, N) => withElement(packet, 'frost', { kind: 'chill', ticks: N.frost.chillTicks }) },
  storm: { phase: 'element', apply: (packet, N) => ({ ...withElement(packet, 'storm', { kind: 'shock', ticks: N.storm.shockTicks }),
    arc: { radiusPx: N.storm.arcRadiusPx, damageBps: N.storm.arcDamageBps } }) },
  earth: { phase: 'element', apply: (packet, N) => withElement(packet, 'earth', { kind: 'stagger', ticks: N.earth.staggerTicks }) },
  water: { phase: 'element', apply: (packet, N) => withElement(packet, 'water', { kind: 'soak', ticks: N.water.soakTicks }) },
  // A gust is a light knockback; a Knockback modifier in the same spell throws harder and replaces it.
  air: { phase: 'element', apply: (packet, N) => withElement(packet, 'air', { kind: 'knockback', px: N.air.gustPx }) },
  chain: { phase: 'delivery', apply: (packet, N) => ({ ...packet, chain: { hops: N.chain.hops, radiusPx: N.chain.radiusPx, falloffBps: N.chain.falloffBps } }) },
  fork: { phase: 'delivery', apply: (packet, N) => ({ ...packet, count: packet.count * N.fork.count, spreadDegrees: N.fork.spreadDegrees,
    damageBps: scaleBps(packet.damageBps, N.fork.damageBps) }) },
  pierce: { phase: 'delivery', apply: (packet, N) => ({ ...packet, pierce: N.pierce.through }) },
  ricochet: { phase: 'delivery', apply: (packet, N) => ({ ...packet, bounces: N.ricochet.bounces }) },
  stun: { phase: 'effect', apply: (packet, N) => withEffect(packet, { kind: 'stun', ticks: Math.max(N.stun.ticks,
    packet.onHit.find((effect): effect is Extract<PacketEffect, { kind: 'stun' }> => effect.kind === 'stun')?.ticks ?? 0) }) },
  knockback: { phase: 'effect', apply: (packet, N) => withEffect(packet, { kind: 'knockback', px: N.knockback.px }) },
  burst: { phase: 'payload', apply: (packet, N) => ({ ...packet, burst: { radiusPx: N.burst.radiusPx, damageBps: N.burst.damageBps } }) },
  linger: { phase: 'payload', apply: (packet, N) => ({ ...packet, cooldownTicks: scaleBps(packet.cooldownTicks, N.linger.cooldownBps),
    linger: { ticks: N.linger.ticks, pulseTicks: N.linger.pulseTicks, radiusPx: N.linger.radiusPx, damageBps: N.linger.damageBps } }) },
  cluster: { phase: 'payload', apply: (packet, N) => ({ ...packet, cooldownTicks: scaleBps(packet.cooldownTicks, N.cluster.cooldownBps), cluster: { count: Math.min(N.cluster.count, SPELL_PACKET_BUDGET.maxEmissions),
    radiusPx: N.cluster.radiusPx, spreadPx: N.cluster.spreadPx, damageBps: N.cluster.damageBps, delayTicks: N.cluster.delayTicks } }) },
  echo: { phase: 'tempo', apply: (packet, N) => ({ ...packet, cooldownTicks: scaleBps(packet.cooldownTicks, N.echo.cooldownBps),
    echo: { delayTicks: N.echo.delayTicks } }) },
  mine: { phase: 'payload', apply: (packet, N) => ({ ...packet, mine: { triggerPx: N.mine.triggerPx, armTicks: N.mine.armTicks, lifeTicks: N.mine.lifeTicks } }) },
  carry: { phase: 'payload', apply: packet => ({ ...packet, carry: { spell: null } }) },
};

/** A core modifier as a packet transform. Glyphs act elsewhere (spellMastery.ts) and have none. */
let shippedNumbers: ModifierBalance | null = null;
export function coreModifier(id: CoreModifierId, numbers?: ModifierBalance): SpellModifier {
  const N = numbers ?? (shippedNumbers ??= createDefaultModifierBalance());
  const rule = CORE_MODIFIER_RULES[id];
  return { id, phase: rule.phase, fits: packet => CORE_MODIFIERS[id].fits.includes(packet.spell as never),
    apply: packet => rule.apply(packet, N) };
}

/** The modifiers acting on a spell now: only the slots its level has opened. */
export function comboModifiers(state: GameState, spell: PacketSpell): readonly SpellModifierId[] {
  return isMasterySpell(spell) ? (state.spellMastery?.[spell]?.modifiers ?? []).slice(0, spellSlots(state, spell)) : [];
}

/** The modifiers slotted in a spell, as transforms (spellModifierSlots.ts owns the slots). */
export function playerModifiers(state: GameState, spell: PacketSpell, without?: ReadonlySet<CoreModifierId>,
  modifiers: readonly SpellModifierId[] = comboModifiers(state, spell)): readonly SpellModifier[] {
  return modifiers.filter(isCoreModifierId).filter(id => !without?.has(id)).map(id => coreModifier(id, state.gameBalance.modifiers));
}

const longerEffect = (packet: SpellPacket, kind: 'chill' | 'stagger' | 'stun', ticks: number): SpellPacket =>
  ({ ...packet, onHit: packet.onHit.map(effect => effect.kind === kind ? { kind, ticks: effect.ticks + ticks } : effect) });

/**
 * A Masterwork's bonus on top of its modifiers (content/masterworks.ts). Each
 * one only touches a part its recipe made, so a cast that has dropped that
 * part simply goes without.
 */
const MASTERWORK_RULES: Readonly<Record<MasterworkId, (packet: SpellPacket, n: number, N: ModifierBalance) => SpellPacket>> = {
  tempest: (packet, n) => packet.chain ? { ...packet, chain: { ...packet.chain, hops: packet.chain.hops + n } } : packet,
  // Fork's share of the hit goes up by n, whatever else has scaled it.
  volley: (packet, n, N) => ({ ...packet, damageBps: Math.max(1, Math.floor(packet.damageBps * (N.fork.damageBps + n) / Math.max(1, N.fork.damageBps))) }),
  icicle: (packet, n) => ({ ...packet, pierce: Math.min(16, packet.pierce + n) }),
  sunburst: (packet, n) => packet.burst ? { ...packet, burst: { ...packet.burst, radiusPx: packet.burst.radiusPx + n } } : packet,
  'skipping-stone': (packet, n) => ({ ...packet, bounces: Math.min(16, packet.bounces + n) }),
  'dragons-breath': (packet, n) => packet.linger ? { ...packet, linger: { ...packet.linger, ticks: packet.linger.ticks + n } } : packet,
  'event-horizon': (packet, n) => n > 0 ? withEffect(packet, { kind: 'pull', px: n }) : packet,
  permafrost: (packet, n) => longerEffect(packet, 'chill', n),
  aftershock: (packet, n) => longerEffect(packet, 'stagger', n),
  starfall: (packet, n) => packet.cluster
    ? { ...packet, cluster: { ...packet.cluster, count: Math.min(SPELL_PACKET_BUDGET.maxEmissions, packet.cluster.count + n) } } : packet,
  mountainfall: (packet, n) => longerEffect(packet, 'stun', n),
  tidebreaker: (packet, n) => ({ ...packet, onHit: packet.onHit.map(effect => effect.kind === 'knockback' ? { kind: 'knockback' as const, px: effect.px + n } : effect) }),
};

/** 1, -1, 2, -2, 3…: extra shots alternate sides, so the first always flies straight. */
const eachSide = (index: number): number => (index % 2 === 0 ? 1 : -1) * (Math.floor(index / 2) + 1);

/** Every rune of a slot worked into its packet. Runes never touch MP. */
export function applyRunes(packet: SpellPacket, runes: readonly ActiveRune[], N: RuneBalance): SpellPacket {
  if (!runes.length) return packet;
  let next: SpellPacket = { ...packet, runes: runes.map(rune => rune.id) };
  for (const { id, level } of runes) {
    switch (id) {
      case 'damage': {
        const bps = 10_000 + level * N.damage.perLevelBps;
        next = next.core === 'fireball' ? { ...next, livingBps: bps } : { ...next, damageBps: scaleBps(next.damageBps, bps) };
        break;
      }
      case 'speed': next = { ...next, cooldownTicks: speedTicks(N, level, next.cooldownTicks) }; break;
      case 'range': {
        const bps = 10_000 + level * N.range.perLevelBps;
        // A burst around the caster has no range of its own: its ring grows instead.
        next = next.shape === 'self' ? { ...next, radiusPx: scaleBps(next.radiusPx, bps) } : { ...next, rangePx: scaleBps(next.rangePx, bps) };
        break;
      }
      case 'multishot': next = { ...next, extras: [...next.extras, ...Array.from({ length: level * N.multishot.shotsPerLevel }, (_, index) =>
        ({ degrees: eachSide(index) * N.multishot.spreadDegrees, damageBps: N.multishot.damageBps }))] }; break;
      case 'double-shot': next = { ...next, repeat: { delayTicks: N['double-shot'].delayTicks, damageBps: doubleShotBps(N, level) } }; break;
      case 'ricochet': next = { ...next, bounces: Math.min(16, next.bounces + level * N.ricochet.jumpsPerLevel) }; break;
      case 'piercing': next = { ...next, pierce: Math.min(16, next.pierce + level * N.piercing.enemiesPerLevel) }; break;
      case 'stun': {
        const own = next.onHit.find((effect): effect is Extract<PacketEffect, { kind: 'stun' }> => effect.kind === 'stun')?.ticks ?? 0;
        if (level * N.stun.ticksPerLevel > own) next = withEffect(next, { kind: 'stun', ticks: level * N.stun.ticksPerLevel });
        break;
      }
      case 'knockback': next = withEffect(next, { kind: 'knockback', px: level * N.knockback.pxPerLevel }); break;
      case 'gravity': next = { ...next, gravity: { radiusPx: N.gravity.radiusPx, px: level * N.gravity.pxPerLevel } }; break;
      case 'leech': next = withEffect(next, { kind: 'heal-caster', hp: level * N.leech.hpPerLevel }); break;
    }
  }
  return next;
}

/** The payload of an extra shot: its share of the hit, and no Leech of its own. */
export function extraPayload(payload: PacketPayload, extra: PacketExtra): PacketPayload {
  const { carry: _carry, ...rest } = payload;
  return { ...rest, damageBps: scaleBps(payload.damageBps, extra.damageBps),
    onHit: payload.onHit.filter(effect => effect.kind !== 'heal-caster').map(effect => ({ ...effect })) };
}

export interface PrepareOptions {
  /** The modifiers it was cast with (a wand, or a cast booked earlier); the spell's own slots otherwise. */
  readonly modifiers?: readonly SpellModifierId[];
  /** The runes it is cast with; the slot in hand's otherwise. A wand or a booked cast has none. */
  readonly runes?: readonly ActiveRune[];
  /** The editor leaves a Masterwork's bonus out until it has been found. */
  readonly hideMasterwork?: boolean;
}

/**
 * Core packet → the player's modifiers → a Masterwork's bonus → the budget,
 * then Carry's spell. What actually gets cast, always at the core's own MP. `without` drops slotted modifiers: a carried, echoed or mined
 * cast never triggers twice. The combo is read before anything is dropped.
 */
export function preparePacket(state: GameState, packet: SpellPacket, without?: ReadonlySet<CoreModifierId>, options: PrepareOptions = {}): SpellPacket {
  const acting = options.modifiers ?? comboModifiers(state, packet.spell);
  const masterwork = options.hideMasterwork ? null : masterworkFor(packet.spell, acting);
  let shaped = applyModifiers(packet, playerModifiers(state, packet.spell, without, acting));
  if (acting.length) shaped = { ...shaped, combo: comboKey(packet.spell, acting), masterwork };
  if (masterwork) {
    const bonus = (state.gameBalance.masterworks ?? createDefaultMasterworkBalance())[masterwork];
    shaped = MASTERWORK_RULES[masterwork](shaped, bonus, state.gameBalance.modifiers ?? createDefaultModifierBalance());
  }
  const runes = options.runes ?? (options.modifiers ? [] : castingRunes(state, packet.spell));
  return withCarry(state, enforceBudget(applyRunes(shaped, runes, runeBalance(state))));
}

/** What a carried spell drops: it never carries again (depth 1) and never echoes. */
export const CARRIED_DROPS: ReadonlySet<CoreModifierId> = new Set<CoreModifierId>(['carry', 'echo']);

const PACKET_SPELL_IDS: ReadonlySet<string> = new Set<string>(['lightning', 'fireball', ...Object.keys(AREA_SPELLS)]);
export function isPacketSpell(id: string): id is PacketSpell { return PACKET_SPELL_IDS.has(id); }

/**
 * Carry's spell: the next damage spell on the rune bar after this one, wrapping
 * round; never itself, and never Fireball, whose hit is the MP spent on it.
 */
export function nextCarriedSpell(state: GameState, spell: PacketSpell): PacketSpell | null {
  const bar = equippedMagic(state);
  const start = bar.indexOf(spell);
  for (let step = 1; step <= bar.length; step++) {
    const next = bar[(start + step + bar.length) % bar.length];
    if (next && next !== spell && next !== 'fireball' && isPacketSpell(next)) return next;
  }
  return null;
}

/** Carry: name the spell it casts. It adds no MP; the cast waits for the longer of the two recoveries. */
function withCarry(state: GameState, packet: SpellPacket): SpellPacket {
  if (!packet.carry) return packet;
  const next = nextCarriedSpell(state, packet.spell);
  // Nothing to carry: the slot stays, so the editor can say why it does nothing.
  if (!next) return { ...packet, carry: { spell: null } };
  const carried = preparePacket(state, buildSpellPacket(state, next), CARRIED_DROPS);
  return { ...packet, cooldownTicks: Math.max(packet.cooldownTicks, carried.cooldownTicks), carry: { spell: next, combo: carried.combo } };
}

export type CastResult = { ok: boolean; message: string };

/**
 * The checks and payment every packet shares. The launcher runs after the
 * checks and before payment, so a Fireball reads the MP it is about to spend;
 * MP and recovery are paid only when it reports the spell went off.
 */
export function castWithPacket(state: GameState, packet: SpellPacket, launch: (packet: SpellPacket) => CastResult): CastResult {
  if (state.pendingRespawn) return { ok: false, message: 'Cannot cast while defeated' };
  if (state.tick < state.actionCooldownUntilTick) return { ok: false, message: 'Not ready yet' };
  if (state.player.mana < (packet.spendsAllMana ? 1 : packet.manaCost)) return { ok: false, message: 'Not enough MP' };
  const result = launch(packet);
  if (!result.ok) return result;
  state.player.mana = packet.spendsAllMana ? 0 : state.player.mana - packet.manaCost;
  state.actionCooldownUntilTick = state.tick + packet.cooldownTicks;
  return result;
}

/** The MP a cast of this spell needs, whatever its modifiers; for Blood and the HUD. */
export function packetManaCost(state: GameState, spell: PacketSpell): number {
  return preparePacket(state, buildSpellPacket(state, spell)).manaCost;
}
