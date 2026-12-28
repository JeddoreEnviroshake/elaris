import { REACTION_MAX_BODIES, REACTION_NUMBERS, reactionsFor, type SpellReactionId } from '../content/spellReactions';
import { practiceDummies, practiceDummy } from './practiceDummies';
import { TILE_SIZE, WORLD_PX } from '../config/platform';
import { SPELL_BURN_PULSE_TICKS, type AreaSpellDefinition, type AreaSpellId } from '../content/spells';
import { isOpeningTuftle } from '../content/onboarding';
import { magicDamageBonus, magicStaffPowerBonus } from './characterProgression';
import { damageRaider, raidGroundBlocked } from './raids';
import { cancelRaiderWindup, counterCreatureHit, counterRaiderHit } from './enemyWindup';
import { damageWildCreature } from './tameChance';
import { provokeCreature } from './creatureCombat';
import { awardCreatureDefeat } from './creatureDefeat';
import { stunTempleAdd } from './temples';
import {
  SPELL_CONTROL_IMMUNITY_TICKS, SPELL_SHOVE_TICKS, currentSpellField, spellStatusesOn, spendSpellMark,
  type SpellFieldState, type SpellStatusEffect, type SpellStatusKind, type SpellTargetKind, type SpellZone,
} from './spellStatus';
import { solidBoundaryBetween } from './buildingCollision';
import { dungeonBossFor, dungeonPathClear } from '../content/dungeons';
import type { GameState } from './state';
import type { RuneId } from '../content/runes';
import { runeBalance } from './runes';
import { noteComboHit } from './grimoire';
import type { MasterworkId } from '../content/masterworks';
import { leavesCreatureCalm, healCaster, recordSpellDamage, siphonMana } from './spellMastery';
import {
  SPELL_PACKET_BUDGET, areaSpellDefinition, extraPayload, packetPayload, scaledPacketDamage,
  type CastResult, type PacketEffect, type PacketPayload, type PacketSpell, type SpellElement, type SpellPacket,
} from './spellPacket';
import { CLUSTER_MAX_TARGETS, MAX_LINGER_ZONES } from '../content/spellModifiers';
import { castPacketSpell } from './spellTriggers';
import { isAreaSpell as isAreaSpellId } from '../content/spells';

/**
 * The one resolver behind every area spell (magic-and-tools-plan.md §2).
 *
 * Area spells hit enemies only: raiders and wild creatures. Never residents,
 * tamed creatures, other players, the caster, resources or buildings. All
 * maths is whole pixels and ticks; ordering is by distance then id, so a
 * replay always picks the same bodies.
 */

export interface SpellHitEvent {
  spell: PacketSpell;
  kind: SpellTargetKind;
  id: string;
  x: number;
  y: number;
  damage: number;
  killed: boolean;
  /** A burn pulse rather than the cast itself. */
  burn?: boolean;
  /** Landed in a raider's opening after a dodged swing (enemyWindup). */
  countered?: boolean;
}

/** Presentation only: what to draw. Points are world pixels. */
export interface SpellVisualEvent {
  spell: PacketSpell;
  /** `chain` starts at the caster; `arc` runs through its points from the first (modifier hops and Storm arcs). */
  kind: 'chain' | 'arc' | 'nova' | 'meteor-cast' | 'meteor-land' | 'burn' | 'zone' | 'reaction';
  points: Array<{ x: number; y: number }>;
  radiusPx: number;
  /** An element modifier's colour, when one changed the spell's own. */
  element?: SpellElement;
  /** `reaction` visuals (and a Steam cloud's pulses): which reaction, for its colour. */
  reaction?: SpellReactionId;
  /** A Masterwork's own colour, over any other. */
  masterwork?: MasterworkId;
}

/** Presentation only: a reaction went off on a body (Phase 4), for its floating name and the practice readout. */
export interface SpellReactionEvent { reaction: SpellReactionId; target: SpellTargetKind; id: string; x: number; y: number }

/** Re-stunning the same body waits this long after its last stun ended. */
export const SPELL_STUN_IMMUNITY_TICKS = SPELL_CONTROL_IMMUNITY_TICKS;
/** Chain Lightning looks for its first body within this cone of the aim. */
export const CHAIN_AIM_CONE_DEGREES = 30;
/** A look this far below level picks a ground point for Meteor. */
const METEOR_GROUND_PITCH_DEGREES = -4;
/** Height of the caster's eye in tiles, for turning a downward look into a ground point. */
const CASTER_EYE_TILES = 1.5;

const hitEvents = new WeakMap<GameState, SpellHitEvent[]>();
const visualEvents = new WeakMap<GameState, SpellVisualEvent[]>();

export function takeSpellHits(state: GameState): SpellHitEvent[] {
  const hits = hitEvents.get(state) ?? [];
  hitEvents.delete(state);
  return hits;
}

const reactionEvents = new WeakMap<GameState, SpellReactionEvent[]>();
export function takeSpellReactions(state: GameState): SpellReactionEvent[] {
  const events = reactionEvents.get(state) ?? [];
  reactionEvents.delete(state);
  return events;
}

export function takeSpellVisuals(state: GameState): SpellVisualEvent[] {
  const visuals = visualEvents.get(state) ?? [];
  visualEvents.delete(state);
  return visuals;
}

function pushHit(state: GameState, hit: SpellHitEvent): void {
  const hits = hitEvents.get(state) ?? [];
  hitEvents.set(state, hits);
  hits.push(hit);
}

/** What colours a cast's visuals: its element, or its Masterwork. */
const lookOf = (cast: { element: SpellElement; masterwork?: MasterworkId | null }): { element: SpellElement; masterwork?: MasterworkId } =>
  cast.masterwork ? { element: cast.element, masterwork: cast.masterwork } : { element: cast.element };
const elementOf = (resolution: PacketResolution) => lookOf(resolution.payload);

export function pushVisual(state: GameState, visual: SpellVisualEvent): void {
  const visuals = visualEvents.get(state) ?? [];
  visualEvents.set(state, visuals);
  if (visuals.length < 64) visuals.push(visual);
}

/** Base + (Magic stat, gear and staff) × the spell's scale, in whole HP. */
export function areaSpellDamage(state: GameState, spell: AreaSpellDefinition): number {
  return spell.baseDamage + Math.floor((magicDamageBonus(state) + magicStaffPowerBonus(state)) * spell.bonusScale);
}

export { areaSpellDefinition } from './spellPacket';

export interface SpellTarget { kind: SpellTargetKind; id: string; x: number; y: number }

function hostileTargets(state: GameState): SpellTarget[] {
  const targets: SpellTarget[] = [];
  for (const raider of state.raiders) if (raider.hp > 0) targets.push({ kind: 'raider', id: raider.id, x: raider.x, y: raider.y });
  for (const creature of state.wildCreatures) {
    if (creature.hp > 0 && !isOpeningTuftle(state, creature.id)) targets.push({ kind: 'creature', id: creature.id, x: creature.x, y: creature.y });
  }
  // Practice dummies take every spell like an enemy, so a build can be tried on them (practiceDummies.ts).
  for (const dummy of practiceDummies(state)) targets.push({ kind: 'dummy', id: dummy.id, x: dummy.x, y: dummy.y });
  return targets;
}

function byDistanceFrom(x: number, y: number) {
  return (a: SpellTarget, b: SpellTarget): number => {
    const da = (a.x - x) ** 2 + (a.y - y) ** 2, db = (b.x - x) ** 2 + (b.y - y) ** 2;
    return da - db || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  };
}

/** Targets whose centre lies within the radius, nearest first, capped. */
export function targetsInRadius(state: GameState, x: number, y: number, radiusPx: number, maxTargets: number): SpellTarget[] {
  const radiusSq = radiusPx * radiusPx;
  return hostileTargets(state)
    .filter(target => (target.x - x) ** 2 + (target.y - y) ** 2 <= radiusSq)
    .sort(byDistanceFrom(x, y))
    .slice(0, maxTargets);
}

function ensureField(state: GameState): SpellFieldState {
  const field = currentSpellField(state);
  if (field) return field;
  const fresh: SpellFieldState = { area: state.currentArea.key, nextId: state.spellField?.nextId ?? 0, effects: [], impacts: [] };
  state.spellField = fresh;
  return fresh;
}

/**
 * Apply spell damage to one body. A direct hit that lands earns the spell
 * XP, and counts and toward the best hit of the `combo` that dealt it
 * (burns and reactions belong to none).
 */
function strike(state: GameState, spell: PacketSpell, target: SpellTarget, damage: number, burn = false, combo?: string,
  runes?: readonly RuneId[]): void {
  const removed = strikeBody(state, spell, target, damage, burn);
  if (combo !== undefined) noteComboHit(state, combo, target.kind === 'dummy' ? damage : removed);
  // A burn is nobody's in particular (every one is credited to Flame Nova), so it earns no XP.
  if (!burn) recordSpellDamage(state, spell, removed, !stillAlive(state, target), runes);
  // Siphon glyph: a defeat pays mana back.
  if (removed > 0 && !stillAlive(state, target)) siphonMana(state, spell);
}

/** Returns the HP actually removed. */
function strikeBody(state: GameState, spell: PacketSpell, target: SpellTarget, damage: number, burn: boolean): number {
  if (damage <= 0) return 0;
  if (target.kind === 'dummy') {
    // A dummy shows the hit (Mark included) and keeps standing. It removes no HP, so no rank, Siphon or heal.
    pushHit(state, { spell, kind: 'dummy', id: target.id, x: target.x, y: target.y,
      damage: burn ? damage : spendSpellMark(state, 'dummy', target.id, damage), killed: false, ...(burn ? { burn } : {}) });
    return 0;
  }
  if (target.kind === 'raider') {
    const raider = state.raiders.find(entry => entry.id === target.id);
    if (!raider || raider.hp <= 0) return 0;
    const before = raider.hp, x = raider.x, y = raider.y;
    // A burn pulse is the spell's afterglow, not a fresh hit, so it never
    // spends an opening the player earned by dodging.
    const counter = burn ? { damage, countered: false } : counterRaiderHit(state, raider, damage);
    // A burn pulse is not a fresh hit, so it never spends a Mark either.
    const result = damageRaider(state, raider, counter.damage, `spell:${spell}`, !burn);
    pushHit(state, { spell, kind: 'raider', id: target.id, x, y, damage: before - raider.hp, killed: result.killed, ...(burn ? { burn } : {}), ...(counter.countered ? { countered: true } : {}) });
    return before - raider.hp;
  }
  const creature = state.wildCreatures.find(entry => entry.id === target.id);
  if (!creature || creature.hp <= 0) return 0;
  const before = creature.hp, x = creature.x, y = creature.y;
  const counter = burn ? { damage, countered: false } : counterCreatureHit(state, creature, damage);
  damageWildCreature(state, creature, counter.damage, !burn);
  // Quiet glyph: the spell's hits leave wild creatures calm.
  if (!leavesCreatureCalm(state, spell)) provokeCreature(state, creature);
  const removed = before - creature.hp;
  const killed = creature.hp === 0;
  if (killed) awardCreatureDefeat(state, creature);
  pushHit(state, { spell, kind: 'creature', id: target.id, x, y, damage: removed, killed, ...(burn ? { burn } : {}), ...(counter.countered ? { countered: true } : {}) });
  return removed;
}

function stillAlive(state: GameState, target: SpellTarget): boolean {
  if (target.kind === 'dummy') return practiceDummy(state, target.id) !== undefined;
  return target.kind === 'raider'
    ? state.raiders.some(raider => raider.id === target.id && raider.hp > 0)
    : state.wildCreatures.some(creature => creature.id === target.id && creature.hp > 0);
}

/** Burns refresh rather than stack: the newest burn on a body replaces the old one. */
function applyBurn(state: GameState, target: SpellTarget, burn: NonNullable<AreaSpellDefinition['burn']>): void {
  if (!stillAlive(state, target)) return;
  const field = ensureField(state);
  field.effects = field.effects.filter(effect => !(effect.kind === 'burn' && effect.target === target.kind && effect.id === target.id));
  field.effects.push({ target: target.kind, id: target.id, kind: 'burn',
    untilTick: state.tick + burn.pulses * SPELL_BURN_PULSE_TICKS, nextTick: state.tick + SPELL_BURN_PULSE_TICKS, damage: burn.damage });
}

/** Stun and root wear off into a window where the same one will not take again. */
const CONTROL_STATUSES: ReadonlySet<SpellStatusKind> = new Set(['stun', 'root']);
/** Dungeon bosses shrug off anything that would stop, slow or move them. */
const BOSS_IGNORES: ReadonlySet<SpellStatusKind> = new Set(['stun', 'root', 'chill', 'shove']);

function ignoresStatus(state: GameState, target: SpellTarget, kind: SpellStatusKind): boolean {
  // A dummy is planted: it shows every status but is never thrown or dragged.
  if (target.kind === 'dummy') return kind === 'shove';
  return BOSS_IGNORES.has(kind) && target.kind === 'creature' && !!dungeonBossFor(state.currentArea.key, target.id);
}

/**
 * A timed status. Stun and root are refused while the last one is still in
 * its immunity window; every other status refreshes, the newest replacing the old.
 */
function applyStatus(state: GameState, target: SpellTarget, kind: Exclude<SpellStatusKind, 'burn' | 'shove'>, ticks: number): void {
  if (!stillAlive(state, target) || ticks <= 0 || ignoresStatus(state, target, kind)) return;
  const field = ensureField(state);
  const same = (effect: SpellStatusEffect) => effect.kind === kind && effect.target === target.kind && effect.id === target.id;
  if (CONTROL_STATUSES.has(kind)) {
    if (field.effects.some(effect => same(effect) && effect.untilTick + SPELL_CONTROL_IMMUNITY_TICKS > state.tick)) return;
  } else field.effects = field.effects.filter(effect => !same(effect));
  field.effects.push({ target: target.kind, id: target.id, kind, untilTick: state.tick + ticks, nextTick: 0, damage: 0 });
  // Earth's stagger breaks a wind-up: the swing never lands.
  if (kind === 'stagger') {
    const hostile = (target.kind === 'raider' ? state.raiders : state.wildCreatures).find(entry => entry.id === target.id);
    if (hostile) cancelRaiderWindup(hostile);
  }
}

function applyStun(state: GameState, target: SpellTarget, ticks: number): void {
  applyStatus(state, target, 'stun', ticks);
}

/**
 * Knockback (positive px) pushes away from `from`; pull (negative) drags
 * toward it, never past it. Plays out over SPELL_SHOVE_TICKS in whole pixels.
 */
function applyShove(state: GameState, target: SpellTarget, from: { x: number; y: number }, px: number): void {
  if (!stillAlive(state, target) || px === 0 || ignoresStatus(state, target, 'shove')) return;
  let dx = target.x - from.x, dy = target.y - from.y;
  let length = Math.hypot(dx, dy);
  // Already at the middle: there is nowhere to drag it.
  if (length === 0 && px < 0) return;
  if (length === 0) { dx = target.x - state.player.x; dy = target.y - state.player.y; length = Math.hypot(dx, dy); }
  if (length === 0) return;
  const distance = px > 0 ? px : -Math.min(-px, Math.floor(length));
  const perTick = distance / SPELL_SHOVE_TICKS;
  const stepX = Math.round(dx / length * perTick), stepY = Math.round(dy / length * perTick);
  if (stepX === 0 && stepY === 0) return;
  const field = ensureField(state);
  field.effects = field.effects.filter(effect => !(effect.kind === 'shove' && effect.target === target.kind && effect.id === target.id));
  // The tick after the hit is the first step, so the shove covers SPELL_SHOVE_TICKS steps.
  field.effects.push({ target: target.kind, id: target.id, kind: 'shove', untilTick: state.tick + SPELL_SHOVE_TICKS + 1, nextTick: 0, damage: 0, dx: stepX, dy: stepY });
}

/**
 * One tick of a shove. A wall, cliff or water stops it where it is. Like a
 * creature's own step, a body already on blocked ground may still be moved.
 */
function advanceShove(state: GameState, effect: SpellStatusEffect): void {
  const body = effect.target === 'raider'
    ? state.raiders.find(raider => raider.id === effect.id)
    : state.wildCreatures.find(creature => creature.id === effect.id);
  if (!body) return;
  const x = body.x + (effect.dx ?? 0), y = body.y + (effect.dy ?? 0);
  const blocked = (raidGroundBlocked(state, x, y) && !raidGroundBlocked(state, body.x, body.y))
    // Measured from half a pixel behind, so a body resting exactly on a wall line still meets that wall.
    || !!solidBoundaryBetween(state.buildings, body.x - Math.sign(effect.dx ?? 0) / 2, body.y - Math.sign(effect.dy ?? 0) / 2, x, y)
    || !dungeonPathClear(state.currentArea.key, body.x, body.y, x, y);
  if (blocked) { effect.untilTick = state.tick; return; }
  body.x = x; body.y = y;
}

/**
 * Cast an area spell along an aim through its cast packet. Checks cooldown
 * and MP, then spends them only when the spell actually goes off.
 */
export function castAreaSpell(state: GameState, id: AreaSpellId, aim: { x: number; y: number }, pitchDegrees = 0,
  lock?: { kind: string; id: string } | null): CastResult {
  return castPacketSpell(state, id, aim, pitchDegrees, lock);
}

/** Run a chain, self or ground packet. */
export function launchAreaPacket(state: GameState, packet: SpellPacket, aim: { x: number; y: number }, pitchDegrees: number,
  lock?: { kind: string; id: string } | null, groundAt?: { x: number; y: number }): CastResult {
  return packet.shape === 'chain' ? castChain(state, packet, aim, lock)
    : packet.shape === 'self' ? castNova(state, packet)
    : castGround(state, packet, aim, pitchDegrees, groundAt);
}

/** A packet's flat damage with its multiplier, in whole HP. */
function packetHp(packet: SpellPacket): number {
  return packet.damage.kind === 'flat' ? scaledPacketDamage(packet, packet.damage.hp) : 0;
}

/**
 * Everything a packet does to one body it hit, besides damage. `from` is
 * where the hit came from, for knockback and pull. Returns caster healing owed.
 */
function applyHitEffects(state: GameState, packet: SpellPacket, target: SpellTarget, from: { x: number; y: number }, damage: number): number {
  const reactions = reactionsOnHit(state, packet.element, target);
  let heal = 0;
  for (const effect of packet.onHit) heal += applySpellEffect(state, effect, target, from);
  resolveReactions(state, packet.spell, reactions, target, damage);
  return heal;
}

/** One packet effect on one body. Returns caster healing owed. */
export function applySpellEffect(state: GameState, effect: PacketEffect, target: SpellTarget, from: { x: number; y: number }): number {
  switch (effect.kind) {
    case 'burn': applyBurn(state, target, effect); return 0;
    case 'heal-caster': return target.kind === 'dummy' ? 0 : effect.hp;
    case 'knockback': applyShove(state, target, from, effect.px); return 0;
    case 'pull': applyShove(state, target, from, -effect.px); return 0;
    default: applyStatus(state, target, effect.kind, effect.ticks); return 0;
  }
}

/* -------------------------------------------------------------------------- */
/* Modifier follow-ups (spell-modifiers-plan.md, Phase 3)                      */
/* -------------------------------------------------------------------------- */

/**
 * One cast (or one projectile) resolving: the bodies it has touched, so a
 * chain, arc or burst never takes the same body twice, and the hits it has
 * left under SPELL_PACKET_BUDGET.
 */
export interface PacketResolution { spell: PacketSpell; payload: PacketPayload; touched: Set<string>; hitsLeft: number;
  /** Enemies it has healed the caster from (Leech stops at its cap). */
  healedFrom: number }

export function startResolution(spell: PacketSpell, payload: PacketPayload, touched: Iterable<string> = [], healedFrom = 0): PacketResolution {
  return { spell, payload, touched: new Set(touched), hitsLeft: SPELL_PACKET_BUDGET.maxHits, healedFrom };
}

export const spellBodyKey = (target: { kind: string; id: string }): string => `${target.kind}:${target.id}`;
const at = ({ x, y }: { x: number; y: number }) => ({ x: Math.round(x), y: Math.round(y) });
const scaleHp = (hp: number, bps: number) => Math.max(1, Math.floor(hp * bps / 10_000));

/** A raider or wild creature as a spell target, alive or not (a defeated body still marks where a chain jumps from). */
export function spellTargetOf(state: GameState, kind: string, id: string): SpellTarget | null {
  if (kind === 'dummy') { const dummy = practiceDummy(state, id); return dummy ? { kind: 'dummy', id, x: dummy.x, y: dummy.y } : null; }
  const body = kind === 'raider' ? state.raiders.find(raider => raider.id === id)
    : kind === 'creature' ? state.wildCreatures.find(creature => creature.id === id) : undefined;
  return body ? { kind: kind as SpellTargetKind, id, x: body.x, y: body.y } : null;
}

function nearestUntouched(state: GameState, resolution: PacketResolution, x: number, y: number, radiusPx: number): SpellTarget | undefined {
  return targetsInRadius(state, x, y, radiusPx, 64).find(target => !resolution.touched.has(spellBodyKey(target)));
}

/**
 * A packet landing on one body, then Chain's hops from it, then Storm's arcs
 * from every body the chain reached (so an arc never steals a hop). A
 * projectile has already dealt its first hit (`struck`); everything else
 * strikes here. `damage` is what that first hit was worth; hops and arcs
 * scale from it. Returns caster healing owed.
 */
export function resolvePacketHit(state: GameState, resolution: PacketResolution, target: SpellTarget, damage: number,
  from: { x: number; y: number }, struck: boolean): number {
  let heal = landOne(state, resolution, target, damage, from, struck);
  const reached: Array<{ target: SpellTarget; damage: number }> = [{ target, damage }];
  const chain = resolution.payload.chain;
  if (chain) {
    let current = target, hopDamage = damage;
    for (let hop = 0; hop < chain.hops && resolution.hitsLeft > 0; hop++) {
      const next = nearestUntouched(state, resolution, current.x, current.y, chain.radiusPx);
      if (!next) break;
      hopDamage = scaleHp(hopDamage, chain.falloffBps);
      heal += landOne(state, resolution, next, hopDamage, current, false);
      reached.push({ target: next, damage: hopDamage });
      current = next;
    }
    if (reached.length > 1) pushVisual(state, { spell: resolution.spell, kind: 'arc', points: reached.map(entry => at(entry.target)), radiusPx: 0, ...elementOf(resolution) });
  }
  for (const entry of reached) arcFrom(state, resolution, entry.target, entry.damage);
  return heal;
}

/** Damage (unless already struck) and every on-hit effect on one body. */
function landOne(state: GameState, resolution: PacketResolution, target: SpellTarget, damage: number,
  from: { x: number; y: number }, struck: boolean): number {
  resolution.touched.add(spellBodyKey(target));
  if (!struck && resolution.hitsLeft <= 0) return 0;
  // What was on the body before this hit is what reacts (Phase 4).
  const reactions = reactionsOnHit(state, resolution.payload.element, target);
  if (!struck) {
    resolution.hitsLeft--;
    strike(state, resolution.spell, target, damage, false, resolution.payload.combo, resolution.payload.runes);
  }
  let heal = 0;
  for (const effect of resolution.payload.onHit) {
    const healed = applySpellEffect(state, effect, target, from);
    if (healed <= 0 || resolution.healedFrom >= runeBalance(state).leech.maxBodies) continue;
    resolution.healedFrom++;
    heal += healed;
  }
  resolveReactions(state, resolution.spell, reactions, target, damage);
  // Elemental temples: lightning stuns the Stone Warden's Pebble-mites, however it arrives.
  const creature = resolution.payload.element === 'storm' && target.kind === 'creature' ? state.wildCreatures.find(entry => entry.id === target.id) : null;
  if (creature) stunTempleAdd(state, creature);
  return heal;
}

/** Storm: one short arc from a body to its nearest untouched neighbour, for a share of the hit, shocking it. */
function arcFrom(state: GameState, resolution: PacketResolution, source: SpellTarget, damage: number): void {
  const arc = resolution.payload.arc;
  if (!arc || resolution.hitsLeft <= 0) return;
  const next = nearestUntouched(state, resolution, source.x, source.y, arc.radiusPx);
  if (!next) return;
  resolution.touched.add(spellBodyKey(next));
  resolution.hitsLeft--;
  pushVisual(state, { spell: resolution.spell, kind: 'arc', points: [at(source), at(next)], radiusPx: 0, ...elementOf(resolution) });
  strike(state, resolution.spell, next, scaleHp(damage, arc.damageBps), false, resolution.payload.combo, resolution.payload.runes);
  for (const effect of resolution.payload.onHit) if (effect.kind === 'shock') applySpellEffect(state, effect, next, source);
}

/** Gravity: drags the nearest enemies around a point toward it, never past it. */
export function pullToward(state: GameState, payload: PacketPayload, point: { x: number; y: number }): void {
  const { gravity } = payload;
  if (!gravity) return;
  for (const target of targetsInRadius(state, point.x, point.y, gravity.radiusPx, SPELL_PACKET_BUDGET.maxHits)) {
    applyShove(state, target, point, -gravity.px);
  }
}

/**
 * Where a packet ends: Burst explodes there and Linger leaves a zone. `damage`
 * is the hit the packet was worth. Returns caster healing owed.
 */
export function resolvePacketEnd(state: GameState, resolution: PacketResolution, point: { x: number; y: number }, damage: number): number {
  let heal = 0;
  const burst = resolution.payload.burst;
  if (burst) {
    pushVisual(state, { spell: resolution.spell, kind: 'nova', points: [at(point)], radiusPx: burst.radiusPx, ...elementOf(resolution) });
    const burstDamage = scaleHp(damage, burst.damageBps);
    for (const target of targetsInRadius(state, point.x, point.y, burst.radiusPx, 64)) {
      if (resolution.touched.has(spellBodyKey(target)) || resolution.hitsLeft <= 0) continue;
      heal += landOne(state, resolution, target, burstDamage, point, false);
    }
  }
  const linger = resolution.payload.linger;
  if (linger) {
    const field = ensureField(state);
    const zones = field.zones ?? [];
    // A new zone pushes out the oldest, so one player never keeps more than MAX_LINGER_ZONES.
    while (zones.length >= MAX_LINGER_ZONES) zones.shift();
    const pulse = triggerFreePayload(resolution.payload);
    zones.push({ id: ++field.nextId, ...at(point), radiusPx: linger.radiusPx, damage: scaleHp(damage, linger.damageBps),
      nextTick: state.tick + linger.pulseTicks, untilTick: state.tick + linger.ticks, pulseTicks: linger.pulseTicks, payload: pulse });
    field.zones = zones;
    pushVisual(state, { spell: resolution.spell, kind: 'zone', points: [at(point)], radiusPx: linger.radiusPx, ...elementOf(resolution) });
  }
  const cluster = resolution.payload.cluster;
  if (cluster) {
    // Bomblets fall evenly round the end point, a fixed spread, and carry no trigger of their own.
    const field = ensureField(state);
    const bomblet = triggerFreePayload(resolution.payload);
    const room = Math.max(0, 64 - field.impacts.length);
    for (let index = 0; index < Math.min(cluster.count, room); index++) {
      const angle = (index / cluster.count) * Math.PI * 2;
      field.impacts.push({ id: ++field.nextId, spell: resolution.spell, cluster: true,
        x: Math.max(0, Math.min(WORLD_PX - 1, Math.round(point.x + Math.cos(angle) * cluster.spreadPx))),
        y: Math.max(0, Math.min(WORLD_PX - 1, Math.round(point.y + Math.sin(angle) * cluster.spreadPx))),
        castAtTick: state.tick, landsAtTick: state.tick + Math.max(1, cluster.delayTicks), radiusPx: cluster.radiusPx,
        damage: scaleHp(damage, cluster.damageBps), payload: { ...bomblet, onHit: bomblet.onHit.map(effect => ({ ...effect })) } });
    }
  }
  const carry = resolution.payload.carry;
  if (carry) {
    // The carried spell goes off from here next tick, flying on the way the carrier was heading.
    const field = ensureField(state);
    const aim = carryAim(state, point);
    const casts = field.casts ?? [];
    const skip = [...resolution.touched].slice(0, 16);
    if (casts.length < 16) casts.push({ id: ++field.nextId, from: 'carry', spell: carry.spell, ...(carry.hp !== undefined ? { hp: carry.hp } : {}),
      ...(carry.combo !== undefined ? { combo: carry.combo } : {}),
      atTick: state.tick + 1, ...at(point), aimX: aim.x, aimY: aim.y, pitch: 0, ...(skip.length ? { skip } : {}) });
    field.casts = casts;
  }
  return heal;
}

/** A payload with every trigger taken off, for bomblets and zone pulses: none of them may set off another cast. */
export function triggerFreePayload(payload: PacketPayload): PacketPayload {
  const { linger: _linger, burst: _burst, chain: _chain, cluster: _cluster, carry: _carry, ...rest } = payload;
  return rest;
}

/**
 * Which way a carried spell flies, in thousandths: on along the line from the
 * caster through where the carrier ended; from the caster's own feet (a Nova),
 * toward the nearest enemy, else the way the caster faces.
 */
function carryAim(state: GameState, point: { x: number; y: number }): { x: number; y: number } {
  const unit = (dx: number, dy: number) => { const length = Math.hypot(dx, dy); return { x: Math.round(dx / length * 1000), y: Math.round(dy / length * 1000) }; };
  const dx = point.x - state.player.x, dy = point.y - state.player.y;
  if (Math.hypot(dx, dy) >= TILE_SIZE / 2) return unit(dx, dy);
  const enemy = hostileTargets(state).filter(target => Math.hypot(target.x - point.x, target.y - point.y) > 0).sort(byDistanceFrom(point.x, point.y))[0];
  if (enemy) return unit(enemy.x - point.x, enemy.y - point.y);
  const facing = { up: { x: 0, y: -1000 }, down: { x: 0, y: 1000 }, left: { x: -1000, y: 0 }, right: { x: 1000, y: 0 } } as const;
  return facing[state.player.facing as keyof typeof facing] ?? { x: 0, y: 1000 };
}

/** One pulse of a lingering zone: every enemy inside, with the cast's effects; no chains. */
function pulseZone(state: GameState, zone: SpellZone): void {
  const resolution = startResolution(zone.payload.spell, zone.payload);
  pushVisual(state, { spell: zone.payload.spell, kind: 'zone', points: [{ x: zone.x, y: zone.y }], radiusPx: zone.radiusPx, ...lookOf(zone.payload),
    ...(zone.reaction ? { reaction: zone.reaction } : {}) });
  let heal = 0;
  for (const target of targetsInRadius(state, zone.x, zone.y, zone.radiusPx, SPELL_PACKET_BUDGET.maxHits)) {
    heal += landOne(state, resolution, target, zone.damage, { x: zone.x, y: zone.y }, false);
  }
  healCaster(state, heal);
}

/* -------------------------------------------------------------------------- */
/* Reactions (spell-modifiers-plan.md, Phase 4; content/spellReactions.ts)      */
/* -------------------------------------------------------------------------- */

/** The reactions a hit of this element sets off on this body, read before the hit lands. */
export function reactionsOnHit(state: GameState, element: SpellElement | undefined, target: SpellTarget): SpellReactionId[] {
  if (!element || element === 'arcane' || !currentSpellField(state)) return [];
  return reactionsFor(element, new Set(spellStatusesOn(state, target.kind, target.id)));
}

function statusEffect(state: GameState, target: SpellTarget, kind: SpellStatusKind): SpellStatusEffect | undefined {
  return currentSpellField(state)?.effects.find(effect => effect.kind === kind && effect.target === target.kind
    && effect.id === target.id && effect.untilTick > state.tick);
}

/** A reaction spends the status it reacted with. */
function consumeStatus(state: GameState, target: SpellTarget, kind: SpellStatusKind): void {
  const field = currentSpellField(state);
  if (field) field.effects = field.effects.filter(effect => !(effect.kind === kind && effect.target === target.kind && effect.id === target.id));
}

/** Up to REACTION_MAX_BODIES other bodies near a point, nearest first, that pass the test. */
function reactionNeighbours(state: GameState, source: SpellTarget, radiusPx: number, test: (target: SpellTarget) => boolean = () => true): SpellTarget[] {
  const key = spellBodyKey(source);
  return targetsInRadius(state, source.x, source.y, radiusPx, 64)
    .filter(target => spellBodyKey(target) !== key && test(target)).slice(0, REACTION_MAX_BODIES);
}

/**
 * Set off what this hit reacted with. `damage` is the hit that did it; every
 * share is a plain strike, so a reaction never sets off another.
 */
export function resolveReactions(state: GameState, spell: PacketSpell, reactions: readonly SpellReactionId[], hit: SpellTarget, damage: number): void {
  for (const reaction of reactions) {
    const target = spellTargetOf(state, hit.kind, hit.id) ?? hit;
    const N = REACTION_NUMBERS;
    const events = reactionEvents.get(state) ?? [];
    reactionEvents.set(state, events);
    events.push({ reaction, target: target.kind, id: target.id, ...at(target) });
    pushVisual(state, { spell, kind: 'reaction', reaction, points: [at(target)], radiusPx: TILE_SIZE });
    switch (reaction) {
      case 'electrocute': {
        consumeStatus(state, target, 'soak');
        const soaked = reactionNeighbours(state, target, N.electrocute.radiusPx, other => !!statusEffect(state, other, 'soak'));
        if (soaked.length) pushVisual(state, { spell, kind: 'arc', points: [at(target), ...soaked.map(at)], radiusPx: 0, element: 'storm' });
        for (const other of soaked) {
          consumeStatus(state, other, 'soak');
          strike(state, spell, other, scaleHp(damage, N.electrocute.damageBps));
          applyStatus(state, other, 'shock', state.gameBalance.modifiers.storm.shockTicks);
        }
        break;
      }
      case 'freeze':
        consumeStatus(state, target, 'soak');
        applyStun(state, target, N.freeze.stunTicks);
        break;
      case 'shatter':
        consumeStatus(state, target, 'chill');
        if (stillAlive(state, target)) strike(state, spell, target, scaleHp(damage, N.shatter.damageBps));
        break;
      case 'steam': {
        consumeStatus(state, target, 'burn');
        const field = ensureField(state);
        const zones = field.zones ?? [];
        while (zones.length >= MAX_LINGER_ZONES) zones.shift();
        // A cloud: no damage, and every pulse blinds whatever stands in it. Arcane, so it never reacts itself.
        zones.push({ id: ++field.nextId, ...at(target), radiusPx: N.steam.radiusPx, damage: 0, nextTick: state.tick + N.steam.pulseTicks,
          untilTick: state.tick + N.steam.ticks, pulseTicks: N.steam.pulseTicks, reaction: 'steam',
          payload: { spell, element: 'arcane', damageBps: 10_000, onHit: [{ kind: 'blind', ticks: N.steam.blindTicks }] } });
        field.zones = zones;
        applyStatus(state, target, 'blind', N.steam.blindTicks);
        for (const other of reactionNeighbours(state, target, N.steam.radiusPx)) applyStatus(state, other, 'blind', N.steam.blindTicks);
        break;
      }
      case 'firestorm': {
        const burn = statusEffect(state, target, 'burn');
        if (!burn) break;
        const pulses = Math.max(1, Math.ceil((burn.untilTick - state.tick) / SPELL_BURN_PULSE_TICKS));
        for (const other of reactionNeighbours(state, target, N.firestorm.radiusPx, other => !statusEffect(state, other, 'burn'))) {
          applyBurn(state, other, { damage: burn.damage, pulses });
        }
        break;
      }
      case 'drench': {
        const soak = statusEffect(state, target, 'soak');
        if (!soak) break;
        for (const other of reactionNeighbours(state, target, N.drench.radiusPx, other => !statusEffect(state, other, 'soak'))) {
          applyStatus(state, other, 'soak', soak.untilTick - state.tick);
        }
        break;
      }
      case 'overload':
        consumeStatus(state, target, 'shock');
        for (const other of reactionNeighbours(state, target, N.overload.radiusPx)) {
          strike(state, spell, other, scaleHp(damage, N.overload.damageBps));
          applyShove(state, other, target, N.overload.knockbackPx);
        }
        break;
    }
  }
}

const AREA_SPELL_NAMES: Readonly<Record<AreaSpellId, string>> = {
  'chain-lightning': 'Chain Lightning', 'flame-nova': 'Flame Nova', meteor: 'Meteor',
};

function castChain(state: GameState, packet: SpellPacket, aim: { x: number; y: number }, lock?: { kind: string; id: string } | null): CastResult {
  const spell = packet.spell as AreaSpellId;
  const length = Math.hypot(aim.x, aim.y);
  if (!Number.isFinite(length) || length === 0) return { ok: false, message: 'Choose a direction to cast' };
  const ax = aim.x / length, ay = aim.y / length;
  const cone = Math.cos(CHAIN_AIM_CONE_DEGREES * Math.PI / 180);
  const px = state.player.x, py = state.player.y;
  // A locked enemy in reach takes the first arc wherever the aim points; otherwise the nearest in the aim cone.
  const locked = lock ? hostileTargets(state).find(target => target.kind === lock.kind && target.id === lock.id
    && Math.hypot(target.x - px, target.y - py) <= packet.rangePx) : undefined;
  const first = locked ?? hostileTargets(state)
    .filter(target => {
      const dx = target.x - px, dy = target.y - py, distance = Math.hypot(dx, dy);
      return distance <= packet.rangePx && (distance === 0 || (dx * ax + dy * ay) / distance >= cone);
    })
    .sort(byDistanceFrom(px, py))[0];
  if (!first) return { ok: false, message: `No enemy in reach for ${AREA_SPELL_NAMES[spell]}` };
  const chain: SpellTarget[] = [first];
  while (chain.length < packet.maxHits) {
    const last = chain[chain.length - 1]!;
    const next = targetsInRadius(state, last.x, last.y, packet.radiusPx, 64)
      .find(target => !chain.some(hit => hit.kind === target.kind && hit.id === target.id));
    if (!next) break;
    chain.push(next);
  }
  pushVisual(state, { spell, kind: 'chain', points: [{ x: px, y: py }, ...chain.map(({ x, y }) => ({ x, y }))], radiusPx: 0 });
  let damage = packetHp(packet), heal = 0;
  let from = { x: px, y: py };
  for (const target of chain) {
    strike(state, spell, target, damage);
    heal += applyHitEffects(state, packet, target, from, damage);
    from = { x: target.x, y: target.y };
    // Elemental temples: lightning stuns the Stone Warden's Pebble-mites, chained or not.
    const creature = packet.element === 'storm' && target.kind === 'creature' ? state.wildCreatures.find(entry => entry.id === target.id) : null;
    if (creature) stunTempleAdd(state, creature);
    damage = Math.max(1, Math.floor(damage * packet.hopFalloffBps / 10_000));
  }
  healCaster(state, heal);
  return { ok: true, message: chain.length > 1 ? `${AREA_SPELL_NAMES[spell]} hit ${chain.length}` : `${AREA_SPELL_NAMES[spell]} hit` };
}

function castNova(state: GameState, packet: SpellPacket): CastResult {
  const spell = packet.spell as AreaSpellId;
  const { x, y } = state.player;
  const targets = targetsInRadius(state, x, y, packet.radiusPx, packet.maxHits);
  pushVisual(state, { spell, kind: 'nova', points: [{ x: Math.round(x), y: Math.round(y) }], radiusPx: packet.radiusPx, ...lookOf(packet) });
  const damage = packetHp(packet);
  const payload = packetPayload(packet);
  let heal = 0;
  if (payload) {
    // Modifiers: every body in the ring first, so a Storm arc reaches past the ring rather than double-hitting it.
    const resolution = startResolution(spell, payload, targets.map(spellBodyKey));
    for (const target of targets) {
      strike(state, spell, target, damage, false, packet.combo, packet.runes);
      heal += resolvePacketHit(state, resolution, target, damage, { x, y }, true);
    }
    pullToward(state, payload.gravity ? { ...payload, gravity: { ...payload.gravity, radiusPx: payload.gravity.radiusPx + packet.radiusPx } } : payload, { x, y });
    heal += resolvePacketEnd(state, resolution, { x, y }, damage);
  } else {
    for (const target of targets) {
      strike(state, spell, target, damage, false, packet.combo);
      heal += applyHitEffects(state, packet, target, { x, y }, damage);
    }
  }
  // Phoenix path: the burst gives back a little for every enemy it touched.
  healCaster(state, heal);
  return { ok: true, message: targets.length ? `${AREA_SPELL_NAMES[spell]} hit ${targets.length}` : AREA_SPELL_NAMES[spell] };
}

/**
 * Where a ground spell lands. A clear downward look picks the ground point
 * under it; a level look snaps to the nearest enemy near the aim; otherwise it
 * lands at full range straight ahead.
 */
export function groundSpellPoint(state: GameState, spell: Pick<AreaSpellDefinition, 'rangePx'>, aim: { x: number; y: number }, pitchDegrees: number): { x: number; y: number } | null {
  const length = Math.hypot(aim.x, aim.y);
  if (!Number.isFinite(length) || length === 0 || !Number.isFinite(pitchDegrees)) return null;
  const ax = aim.x / length, ay = aim.y / length;
  const px = state.player.x, py = state.player.y;
  let distance = spell.rangePx;
  if (pitchDegrees <= METEOR_GROUND_PITCH_DEGREES) {
    const eye = CASTER_EYE_TILES + (state.player.elevation ?? 0) / 1000;
    distance = Math.min(spell.rangePx, eye / Math.tan(-pitchDegrees * Math.PI / 180) * TILE_SIZE);
  } else {
    const cone = Math.cos(CHAIN_AIM_CONE_DEGREES * Math.PI / 180);
    const enemy = hostileTargets(state)
      .filter(target => {
        const dx = target.x - px, dy = target.y - py, d = Math.hypot(dx, dy);
        return d > 0 && d <= spell.rangePx && (dx * ax + dy * ay) / d >= cone;
      })
      .sort(byDistanceFrom(px, py))[0];
    if (enemy) return { x: enemy.x, y: enemy.y };
  }
  const clamp = (value: number) => Math.max(0, Math.min(WORLD_PX - 1, Math.round(value)));
  return { x: clamp(px + ax * distance), y: clamp(py + ay * distance) };
}

function castGround(state: GameState, packet: SpellPacket, aim: { x: number; y: number }, pitchDegrees: number,
  groundAt?: { x: number; y: number }): CastResult {
  const spell = packet.spell as AreaSpellId;
  // A carried or mined Meteor falls on the spot it was handed.
  const point = groundAt ? at(groundAt) : groundSpellPoint(state, { rangePx: packet.rangePx }, aim, pitchDegrees);
  if (!point) return { ok: false, message: 'Choose a direction to cast' };
  const field = ensureField(state);
  const { extras } = packet;
  const count = packet.count + extras.length;
  if (field.impacts.length + count > 16) return { ok: false, message: 'Too many spells already falling' };
  // Extra impacts fall evenly round the aim, a fixed spread, so a replay lands them identically.
  const spread = packet.spreadPx;
  // Multishot keeps its first on the aim and rings the extras round it.
  const points = count <= 1 ? [point] : Array.from({ length: count }, (_, index) => {
    if (extras.length && index === 0) return point;
    const angle = (extras.length ? (index - 1) / extras.length : index / count) * Math.PI * 2;
    return { x: Math.max(0, Math.min(WORLD_PX - 1, Math.round(point.x + Math.cos(angle) * spread))),
      y: Math.max(0, Math.min(WORLD_PX - 1, Math.round(point.y + Math.sin(angle) * spread))) };
  });
  const damage = packetHp(packet);
  const payload = packetPayload(packet);
  points.forEach((spot, index) => {
    // Carry goes with the first meteor only: one carried spell per cast.
    const extra = extras[index - packet.count];
    const own = payload && extra ? extraPayload(payload, extra) : payload && index > 0 && payload.carry ? (({ carry: _carry, ...rest }) => rest)(payload) : payload;
    field.impacts.push({ id: ++field.nextId, spell, x: spot.x, y: spot.y,
      castAtTick: state.tick, landsAtTick: state.tick + packet.delayTicks, radiusPx: packet.radiusPx, damage: extra ? scaleHp(damage, extra.damageBps) : damage,
      ...(own ? { payload: { ...own, onHit: own.onHit.map(effect => ({ ...effect })) } } : {}) });
    pushVisual(state, { spell, kind: 'meteor-cast', points: [spot], radiusPx: packet.radiusPx });
  });
  return { ok: true, message: count > 1 ? `${count} meteors called` : 'Meteor called' };
}

/**
 * One tick of lingering magic: land due ground spells, pulse burns, move
 * shoved bodies, expire statuses. Leaving the area drops everything, like arrows in flight.
 */
export function advanceSpellField(state: GameState): boolean {
  const saved = state.spellField;
  if (!saved) return false;
  if (saved.area !== state.currentArea.key) { state.spellField = null; return true; }
  let changed = false;
  const due = saved.impacts.filter(impact => impact.landsAtTick <= state.tick);
  if (due.length) {
    saved.impacts = saved.impacts.filter(impact => impact.landsAtTick > state.tick);
    for (const impact of due) {
      if (impact.cluster || !isAreaSpellId(impact.spell)) {
        // A Cluster bomblet: a small blast with the cast's effects, never another trigger.
        if (!impact.payload) continue;
        pushVisual(state, { spell: impact.spell, kind: 'nova', points: [{ x: impact.x, y: impact.y }], radiusPx: impact.radiusPx, ...lookOf(impact.payload) });
        const bomblet = targetsInRadius(state, impact.x, impact.y, impact.radiusPx, CLUSTER_MAX_TARGETS);
        const resolution = startResolution(impact.spell, impact.payload, bomblet.map(spellBodyKey));
        let heal = 0;
        for (const target of bomblet) {
          strike(state, impact.spell, target, impact.damage, false, impact.payload.combo, impact.payload.runes);
          heal += resolvePacketHit(state, resolution, target, impact.damage, { x: impact.x, y: impact.y }, true);
        }
        healCaster(state, heal);
        continue;
      }
      const spell = areaSpellDefinition(state, impact.spell);
      pushVisual(state, { spell: spell.id, kind: 'meteor-land', points: [{ x: impact.x, y: impact.y }], radiusPx: impact.radiusPx,
        ...(impact.payload ? lookOf(impact.payload) : {}) });
      const targets = targetsInRadius(state, impact.x, impact.y, impact.radiusPx, spell.maxTargets);
      if (impact.payload) {
        // A cast with modifiers lands with the effects it was cast with.
        const resolution = startResolution(spell.id, impact.payload, targets.map(spellBodyKey));
        const point = { x: impact.x, y: impact.y };
        let heal = 0;
        for (const target of targets) {
          strike(state, spell.id, target, impact.damage, false, impact.payload.combo, impact.payload.runes);
          heal += resolvePacketHit(state, resolution, target, impact.damage, point, true);
        }
        pullToward(state, impact.payload.gravity
          ? { ...impact.payload, gravity: { ...impact.payload.gravity, radiusPx: impact.payload.gravity.radiusPx + impact.radiusPx } } : impact.payload, point);
        heal += resolvePacketEnd(state, resolution, point, impact.damage);
        healCaster(state, heal);
        continue;
      }
      for (const target of targets) {
        strike(state, spell.id, target, impact.damage, false, spell.id);
        if (spell.burn) applyBurn(state, target, spell.burn);
        // Impact path: a meteor that stuns instead of burning.
        if (spell.stunTicks) applyStun(state, target, spell.stunTicks);
      }
    }
    changed = true;
  }
  const field = state.spellField ?? saved;
  const kept: SpellStatusEffect[] = [];
  const bodies = field.effects.length ? hostileTargets(state) : [];
  for (const effect of field.effects) {
    const target: SpellTarget | undefined = bodies.find(entry => entry.kind === effect.target && entry.id === effect.id);
    if (effect.kind === 'burn') {
      if (!target || effect.untilTick < state.tick) { changed = true; continue; }
      if (state.tick >= effect.nextTick) {
        pushVisual(state, { spell: 'flame-nova', kind: 'burn', points: [{ x: target.x, y: target.y }], radiusPx: 0 });
        strike(state, 'flame-nova', target, effect.damage, true);
        effect.nextTick += SPELL_BURN_PULSE_TICKS;
        changed = true;
        if (!stillAlive(state, target) || effect.nextTick > effect.untilTick) continue;
      }
      kept.push(effect);
      continue;
    }
    if (!target) { changed = true; continue; }
    if (effect.kind === 'shove' && effect.untilTick > state.tick) { advanceShove(state, effect); changed = true; }
    // Stuns and roots are kept through their immunity window so a repeat can see them.
    const keepUntil = effect.untilTick + (CONTROL_STATUSES.has(effect.kind) ? SPELL_CONTROL_IMMUNITY_TICKS : 0);
    if (keepUntil <= state.tick) { changed = true; continue; }
    kept.push(effect);
  }
  field.effects = kept;
  if (field.zones?.length) {
    for (const zone of [...field.zones]) {
      if (state.tick < zone.nextTick) continue;
      pulseZone(state, zone);
      zone.nextTick += zone.pulseTicks;
      changed = true;
    }
    const live = (state.spellField ?? field).zones?.filter(zone => zone.nextTick <= zone.untilTick) ?? [];
    if (live.length !== field.zones.length) changed = true;
    if (live.length) field.zones = live; else delete field.zones;
  }
  if (!field.effects.length && !field.impacts.length && !field.zones?.length && !field.casts?.length && !field.mines?.length) { state.spellField = null; changed = true; }
  return changed;
}
