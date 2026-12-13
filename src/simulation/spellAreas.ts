import { TILE_SIZE, WORLD_PX } from '../config/platform';
import { AREA_SPELLS, SPELL_BURN_PULSE_TICKS, type AreaSpellDefinition, type AreaSpellId } from '../content/spells';
import { isOpeningTuftle } from '../content/onboarding';
import { magicDamageBonus, magicStaffPowerBonus } from './characterProgression';
import { damageRaider } from './raids';
import { counterRaiderHit } from './enemyWindup';
import { damageWildCreature } from './tameChance';
import { provokeCreature } from './creatureCombat';
import { awardCreatureDefeat } from './creatureDefeat';
import { stunTempleAdd } from './temples';
import { currentSpellField, type SpellFieldState, type SpellStatusEffect, type SpellTargetKind } from './spellStatus';
import type { GameState } from './state';
import { spellBalance } from './magicStatus';
import { leavesCreatureCalm, healCaster, meteorCount, novaHealPerHit, recordSpellUse, siphonMana } from './spellMastery';
import { METEOR_SHOWER_SPREAD_TILES } from '../content/spellPaths';

/**
 * The one resolver behind every area spell (magic-and-tools-plan.md §2).
 *
 * Area spells hit enemies only: raiders and wild creatures. Never residents,
 * tamed creatures, other players, the caster, resources or buildings. All
 * maths is whole pixels and ticks; ordering is by distance then id, so a
 * replay always picks the same bodies.
 */

export interface SpellHitEvent {
  spell: AreaSpellId;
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
  spell: AreaSpellId;
  kind: 'chain' | 'nova' | 'meteor-cast' | 'meteor-land' | 'burn';
  points: Array<{ x: number; y: number }>;
  radiusPx: number;
}

/** Re-stunning the same body waits this long after its last stun ended. */
export const SPELL_STUN_IMMUNITY_TICKS = 180;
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

function pushVisual(state: GameState, visual: SpellVisualEvent): void {
  const visuals = visualEvents.get(state) ?? [];
  visualEvents.set(state, visuals);
  if (visuals.length < 64) visuals.push(visual);
}

/** Base + (Magic stat, gear and staff) × the spell's scale, in whole HP. */
export function areaSpellDamage(state: GameState, spell: AreaSpellDefinition): number {
  return spell.baseDamage + Math.floor((magicDamageBonus(state) + magicStaffPowerBonus(state)) * spell.bonusScale);
}

/**
 * The spell as it plays now: its shape from content, every number from the
 * published Global Values (Admin → Global Values → Spells). A zero burn or
 * stun switches that effect off.
 */
export function areaSpellDefinition(state: GameState, id: AreaSpellId): AreaSpellDefinition {
  // Published numbers with the player's mastery paths folded in.
  const tuned = spellBalance(state).area?.[id];
  if (!tuned) return AREA_SPELLS[id];
  return {
    id, shape: AREA_SPELLS[id].shape, manaCost: tuned.manaCost, cooldownTicks: tuned.cooldownTicks,
    rangePx: tuned.rangePx, radiusPx: tuned.radiusPx, baseDamage: tuned.baseDamage,
    bonusScale: tuned.bonusScaleBps / 10_000, maxTargets: tuned.maxTargets, delayTicks: tuned.delayTicks,
    hopFalloffBps: tuned.hopFalloffBps,
    ...(tuned.burnDamage > 0 && tuned.burnPulses > 0 ? { burn: { damage: tuned.burnDamage, pulses: tuned.burnPulses } } : {}),
    ...(tuned.stunTicks > 0 ? { stunTicks: tuned.stunTicks } : {}),
  };
}

interface SpellTarget { kind: SpellTargetKind; id: string; x: number; y: number }

function hostileTargets(state: GameState): SpellTarget[] {
  const targets: SpellTarget[] = [];
  for (const raider of state.raiders) if (raider.hp > 0) targets.push({ kind: 'raider', id: raider.id, x: raider.x, y: raider.y });
  for (const creature of state.wildCreatures) {
    if (creature.hp > 0 && !isOpeningTuftle(state, creature.id)) targets.push({ kind: 'creature', id: creature.id, x: creature.x, y: creature.y });
  }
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

/** Apply spell damage to one body. A direct hit that lands counts toward the spell's mastery. */
function strike(state: GameState, spell: AreaSpellId, target: SpellTarget, damage: number, burn = false): void {
  const removed = strikeBody(state, spell, target, damage, burn);
  if (removed > 0 && !burn) recordSpellUse(state, spell);
  // Siphon glyph: a defeat pays mana back.
  if (removed > 0 && !stillAlive(state, target)) siphonMana(state, spell);
}

/** Returns the HP actually removed. */
function strikeBody(state: GameState, spell: AreaSpellId, target: SpellTarget, damage: number, burn: boolean): number {
  if (damage <= 0) return 0;
  if (target.kind === 'raider') {
    const raider = state.raiders.find(entry => entry.id === target.id);
    if (!raider || raider.hp <= 0) return 0;
    const before = raider.hp, x = raider.x, y = raider.y;
    // A burn pulse is the spell's afterglow, not a fresh hit, so it never
    // spends an opening the player earned by dodging.
    const counter = burn ? { damage, countered: false } : counterRaiderHit(state, raider, damage);
    const result = damageRaider(state, raider, counter.damage);
    pushHit(state, { spell, kind: 'raider', id: target.id, x, y, damage: before - raider.hp, killed: result.killed, ...(burn ? { burn } : {}), ...(counter.countered ? { countered: true } : {}) });
    return before - raider.hp;
  }
  const creature = state.wildCreatures.find(entry => entry.id === target.id);
  if (!creature || creature.hp <= 0) return 0;
  const before = creature.hp, x = creature.x, y = creature.y;
  damageWildCreature(state, creature, damage);
  // Quiet glyph (or Frost's echo): the spell's hits leave wild creatures calm.
  if (!leavesCreatureCalm(state, spell, creature)) provokeCreature(state, creature);
  const removed = before - creature.hp;
  const killed = creature.hp === 0;
  if (killed) awardCreatureDefeat(state, creature);
  pushHit(state, { spell, kind: 'creature', id: target.id, x, y, damage: removed, killed, ...(burn ? { burn } : {}) });
  return removed;
}

function stillAlive(state: GameState, target: SpellTarget): boolean {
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

/** A body stunned recently shrugs off the next stun until its immunity runs out. */
function applyStun(state: GameState, target: SpellTarget, ticks: number): void {
  if (!stillAlive(state, target) || ticks <= 0) return;
  const field = ensureField(state);
  const recent = field.effects.some(effect => effect.kind === 'stun' && effect.target === target.kind && effect.id === target.id
    && effect.untilTick + SPELL_STUN_IMMUNITY_TICKS > state.tick);
  if (recent) return;
  field.effects.push({ target: target.kind, id: target.id, kind: 'stun', untilTick: state.tick + ticks, nextTick: 0, damage: 0 });
}

type CastResult = { ok: boolean; message: string };

/**
 * Cast an area spell along an aim. Checks cooldown and MP, then spends them
 * only when the spell actually goes off.
 */
export function castAreaSpell(state: GameState, id: AreaSpellId, aim: { x: number; y: number }, pitchDegrees = 0,
  lock?: { kind: string; id: string } | null): CastResult {
  const spell = areaSpellDefinition(state, id);
  if (state.pendingRespawn) return { ok: false, message: 'Cannot cast while defeated' };
  if (state.tick < state.actionCooldownUntilTick) return { ok: false, message: 'Not ready yet' };
  if (state.player.mana < spell.manaCost) return { ok: false, message: 'Not enough MP' };
  const result = spell.shape === 'chain' ? castChain(state, spell, aim, lock)
    : spell.shape === 'self' ? castNova(state, spell)
    : castGround(state, spell, aim, pitchDegrees);
  if (!result.ok) return result;
  state.player.mana -= spell.manaCost;
  state.actionCooldownUntilTick = state.tick + spell.cooldownTicks;
  return result;
}

function castChain(state: GameState, spell: AreaSpellDefinition, aim: { x: number; y: number }, lock?: { kind: string; id: string } | null): CastResult {
  const length = Math.hypot(aim.x, aim.y);
  if (!Number.isFinite(length) || length === 0) return { ok: false, message: 'Choose a direction to cast' };
  const ax = aim.x / length, ay = aim.y / length;
  const cone = Math.cos(CHAIN_AIM_CONE_DEGREES * Math.PI / 180);
  const px = state.player.x, py = state.player.y;
  // A locked enemy in reach takes the first arc wherever the aim points; otherwise the nearest in the aim cone.
  const locked = lock ? hostileTargets(state).find(target => target.kind === lock.kind && target.id === lock.id
    && Math.hypot(target.x - px, target.y - py) <= spell.rangePx) : undefined;
  const first = locked ?? hostileTargets(state)
    .filter(target => {
      const dx = target.x - px, dy = target.y - py, distance = Math.hypot(dx, dy);
      return distance <= spell.rangePx && (distance === 0 || (dx * ax + dy * ay) / distance >= cone);
    })
    .sort(byDistanceFrom(px, py))[0];
  if (!first) return { ok: false, message: 'No enemy in reach for Chain Lightning' };
  const chain: SpellTarget[] = [first];
  while (chain.length < spell.maxTargets) {
    const last = chain[chain.length - 1]!;
    const next = targetsInRadius(state, last.x, last.y, spell.radiusPx, 64)
      .find(target => !chain.some(hit => hit.kind === target.kind && hit.id === target.id));
    if (!next) break;
    chain.push(next);
  }
  pushVisual(state, { spell: spell.id, kind: 'chain', points: [{ x: px, y: py }, ...chain.map(({ x, y }) => ({ x, y }))], radiusPx: 0 });
  let damage = areaSpellDamage(state, spell);
  for (const target of chain) {
    strike(state, spell.id, target, damage);
    if (spell.stunTicks) applyStun(state, target, spell.stunTicks);
    // Elemental temples: lightning stuns the Stone Warden's Pebble-mites, chained or not.
    const creature = target.kind === 'creature' ? state.wildCreatures.find(entry => entry.id === target.id) : null;
    if (creature) stunTempleAdd(state, creature);
    damage = Math.max(1, Math.floor(damage * (spell.hopFalloffBps ?? 10_000) / 10_000));
  }
  return { ok: true, message: chain.length > 1 ? `Chain Lightning hit ${chain.length}` : 'Chain Lightning hit' };
}

function castNova(state: GameState, spell: AreaSpellDefinition): CastResult {
  const { x, y } = state.player;
  const targets = targetsInRadius(state, x, y, spell.radiusPx, spell.maxTargets);
  pushVisual(state, { spell: spell.id, kind: 'nova', points: [{ x: Math.round(x), y: Math.round(y) }], radiusPx: spell.radiusPx });
  const damage = areaSpellDamage(state, spell);
  for (const target of targets) {
    strike(state, spell.id, target, damage);
    if (spell.burn) applyBurn(state, target, spell.burn);
  }
  // Phoenix path: the burst gives back a little for every enemy it touched.
  healCaster(state, novaHealPerHit(state) * targets.length);
  return { ok: true, message: targets.length ? `Flame Nova hit ${targets.length}` : 'Flame Nova' };
}

/**
 * Where a ground spell lands. A clear downward look picks the ground point
 * under it; a level look snaps to the nearest enemy near the aim; otherwise it
 * lands at full range straight ahead.
 */
export function groundSpellPoint(state: GameState, spell: AreaSpellDefinition, aim: { x: number; y: number }, pitchDegrees: number): { x: number; y: number } | null {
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

function castGround(state: GameState, spell: AreaSpellDefinition, aim: { x: number; y: number }, pitchDegrees: number): CastResult {
  const point = groundSpellPoint(state, spell, aim, pitchDegrees);
  if (!point) return { ok: false, message: 'Choose a direction to cast' };
  const field = ensureField(state);
  const count = meteorCount(state);
  if (field.impacts.length + count > 16) return { ok: false, message: 'Too many spells already falling' };
  // Shower path: the extra meteors fall evenly round the aim, a fixed spread, so a replay lands them identically.
  const spread = METEOR_SHOWER_SPREAD_TILES * TILE_SIZE;
  const points = count <= 1 ? [point] : Array.from({ length: count }, (_, index) => {
    const angle = (index / count) * Math.PI * 2;
    return { x: Math.max(0, Math.min(WORLD_PX - 1, Math.round(point.x + Math.cos(angle) * spread))),
      y: Math.max(0, Math.min(WORLD_PX - 1, Math.round(point.y + Math.sin(angle) * spread))) };
  });
  const damage = areaSpellDamage(state, spell);
  for (const at of points) {
    field.impacts.push({ id: ++field.nextId, spell: spell.id, x: at.x, y: at.y,
      castAtTick: state.tick, landsAtTick: state.tick + (spell.delayTicks ?? 0), radiusPx: spell.radiusPx, damage });
    pushVisual(state, { spell: spell.id, kind: 'meteor-cast', points: [at], radiusPx: spell.radiusPx });
  }
  return { ok: true, message: count > 1 ? `${count} meteors called` : 'Meteor called' };
}

/**
 * One tick of lingering magic: land due ground spells, pulse burns, expire
 * stuns. Leaving the area drops everything, like arrows in flight.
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
      const spell = areaSpellDefinition(state, impact.spell);
      pushVisual(state, { spell: spell.id, kind: 'meteor-land', points: [{ x: impact.x, y: impact.y }], radiusPx: impact.radiusPx });
      for (const target of targetsInRadius(state, impact.x, impact.y, impact.radiusPx, spell.maxTargets)) {
        strike(state, spell.id, target, impact.damage);
        if (spell.burn) applyBurn(state, target, spell.burn);
        // Impact path: a meteor that stuns instead of burning.
        if (spell.stunTicks) applyStun(state, target, spell.stunTicks);
      }
    }
    changed = true;
  }
  const field = state.spellField ?? saved;
  const kept: SpellStatusEffect[] = [];
  for (const effect of field.effects) {
    const target: SpellTarget | undefined = hostileTargets(state).find(entry => entry.kind === effect.target && entry.id === effect.id);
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
    // Stuns are kept through their immunity window so a re-stun can see them.
    if (!target || effect.untilTick + SPELL_STUN_IMMUNITY_TICKS <= state.tick) { changed = true; continue; }
    kept.push(effect);
  }
  field.effects = kept;
  if (!field.effects.length && !field.impacts.length) { state.spellField = null; changed = true; }
  return changed;
}
